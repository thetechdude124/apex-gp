"""Extract stereo 720S GT3 EVO crank orders from mclaren.m4a.

python3 sound/tools/build-marlow.py /path/to/mclaren.m4a
Needs ffmpeg, NumPy and SciPy. No time-domain passages go into the bank.
"""
from pathlib import Path
import sys
import subprocess

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d, median_filter

FS, PERIOD, ORDERS = 44100, 1024, 148
# Start, end, expected 720-degree frequency (Hz). Follow the two slow
# corners through the power band, then use the long, slower sweeps.
PULL = [
    (94.91, 95.24, 34), (95.48, 95.83, 38), (95.92, 96.30, 42),
    (96.36, 96.69, 47), (96.73, 97.06, 51), (17.30, 18.14, 53),
    (6.1, 6.96, 56), (7.06, 7.6, 59), (8.11, 8.69, 61),
    (9.16, 9.78, 63),
]
LIFT = [
    (93.67, 94.11, 33), (92.73, 93.12, 37), (91.91, 92.12, 41),
    (51.04, 51.46, 47), (15.07, 15.56, 50), (14.37, 14.68, 52),
    (14.14, 14.33, 55), (48.59, 48.81, 57), (13.27, 13.57, 60),
    (48.30, 48.46, 62),
]


def extract(audio, start, end, centre):
    times = np.arange(start-.02, end+.03, .005)
    frames = audio[np.rint(times[:, None]*FS).astype(int) + np.arange(-2048, 2048)].mean(2)
    spec = abs(np.fft.rfft(frames * np.hanning(4096), 16384))[:, :1100]
    y = np.log1p(spec)
    y -= gaussian_filter1d(y, 18, axis=1)
    # A single-frequency tracker jumps to tyre harmonics in the braking
    # zones. Vote across 32 half-orders, then follow the local slope.
    grid = np.arange(centre-5, centre+5, .025)
    bins = grid[:, None] * np.arange(1, 33) * 16384 / FS
    score = np.array([np.interp(bins, np.arange(len(row)), row) @
                      np.where(np.isin(np.arange(1, 33), [2, 4, 8]), 2., 1.) for row in y])
    pitch = gaussian_filter1d(median_filter(grid[score.argmax(1)], 7), 2)
    t = np.arange(start, end, 1/FS)
    phase = np.cumsum(np.interp(t, times, pitch))/FS
    n = int(phase[-1])
    pcm = audio[round(start*FS):round(start*FS)+len(t)]
    cycles = CubicSpline(phase, pcm)(np.arange(n*PERIOD)/PERIOD).reshape(n, PERIOD, 2)
    # Robust, overlapping five-cycle Fourier projections. Reject energy
    # between orders, including tyre/kerb impulses and road-speed whine.
    frames = np.stack([cycles[i:i+5].reshape(-1, 2) for i in range(n-4)])
    win = np.hanning(5*PERIOD)
    z = np.fft.rfft(frames*win[None, :, None], axis=1)*2/win.sum()
    i = np.arange(1, ORDERS+1)*5
    power = np.median(abs(z[:, i])**2, axis=0)
    floor = np.median((abs(z[:, i-2])**2+abs(z[:, i+2])**2)/2, axis=0)
    mag = np.sqrt(np.maximum(.045*power, power-floor))
    # Keep broadband variation out of the bass. Only the upper orders
    # use quadrature modulation to reproduce the changing exhaust edge.
    mag[0] *= .25
    mag[1:9] = np.maximum(mag[1:9], np.sqrt(power[1:9])*.68)
    mag *= np.clip((15700-np.arange(1, ORDERS+1)[:, None]*pitch.mean())/2500, 0, 1)
    return pitch.mean(), mag, np.mean(z[:, i], axis=0)


def build(source):
    pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', source, '-t', '100',
                                   '-ar', str(FS), '-ac', '2', '-f', 'f32le', '-'])
    audio = np.frombuffer(pcm, '<f4').reshape(-1, 2)
    groups = [[extract(audio, *span) for span in spans] for spans in [PULL, LIFT]]
    # All bands share measured phases, including interaural delay. Their
    # complex amplitudes interpolate linearly without cancellation.
    ref = groups[0][7][2]
    phase = np.angle(ref)
    order = np.arange(1, ORDERS+1)[:, None]
    # Keep low frequencies centred. Avoid extreme phase differences where
    # the reference order was weak in one microphone.
    ipd = np.angle(ref[:, 1]*ref[:, 0].conj())
    phase[:, 1] = phase[:, 0]+np.clip(1.28*ipd, -1.35, 1.35)*np.minimum(1, order[:, 0]/10)
    modulation = .64*np.clip((order-8)/35, 0, 1)**.65
    quadrature = np.random.default_rng(720).uniform(-np.pi, np.pi, (ORDERS, 1))
    path = Path(__file__).resolve().parents[2]/'assets/sound/marlow.bin'
    data = [np.array([0x720e, PERIOD, len(PULL), len(LIFT)], '<u2').tobytes()]
    for load, group in zip([1, 0], groups):
        assert all(a[0] < b[0] for a, b in zip(group, group[1:])), [x[0] for x in group]
        # Smooth narrow microphone nulls across adjacent bands without
        # smearing the difference between a pull and a closed throttle.
        mags = gaussian_filter1d(np.array([row[1] for row in group]), .62, axis=0)
        for (hz, _, _), amp in zip(group, mags):
            # Restore the coherent share lost to the off-bin estimator.
            # Keep the dominant second order unchanged. At the last lift
            # point the camera catches the start of a cut, not a steady note.
            amp = .74*amp+.26*amp.mean(1, keepdims=True)
            amp[1:3] *= 1.46
            amp[4:14] *= 1.23 if load else 1.85
            amp[14:40] *= 1.1 if load else 1.55
            if not load and hz > 61:
                amp[3] = .36*amp[3]+.64*mags[-2, 3]
            z = amp*np.exp(1j*phase)
            varying = z*modulation*np.exp(1j*quadrature)
            spectra = np.array([z*np.sqrt(1-modulation**2), varying, 1j*varying])
            tables = np.fft.irfft(np.pad(spectra, ((0, 0), (1, 0), (0, 0))),
                                  n=PERIOD, axis=1)*PERIOD/2
            rms = np.sqrt(np.mean(amp**2, axis=1).sum()/2)
            print('pull' if load else 'lift', '%4d rpm  %5.1f dBFS  2E %5.1f  4E %5.1f' %
                  (hz*120, 20*np.log10(rms), 20*np.log10(amp[3].mean()), 20*np.log10(amp[7].mean())))
            assert np.max(abs(tables)) < 1
            data += [np.array([round(hz*100)], '<u2').tobytes(), np.rint(tables*32767).astype('<i2').tobytes()]
    path.write_bytes(b''.join(data))


if __name__ == '__main__':
    build(sys.argv[1])
