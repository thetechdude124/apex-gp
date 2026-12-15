"""Create the C190 GT3 Evo stereo order bank from merc.m4a.

python sound/tools/build-amg.py path/to/merc.m4a
Requires ffmpeg, NumPy and SciPy. The original recording stays local.
"""
from pathlib import Path
from io import BytesIO
import subprocess
import sys

import numpy as np
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.interpolate import CubicSpline
from scipy.signal import butter, sosfiltfilt

RATE = 48000
PERIOD = 768  # samples per 720 degrees
TEXTURES = 12
# Avoid shifts, kerbs and the change of microphone at 158 s. Groups of
# multiple pulls through each speed keep individual events out of the fit.
PULL = [(4.48, 5.25), (5.69, 8.37), (8.88, 12.08), (16.63, 18.43),
        (18.83, 20.23), (20.69, 22.65), (23.21, 26.42), (26.91, 30.01),
        (35.34, 37.1), (40.32, 48.43), (54.76, 56.43), (59.12, 61.95),
        (62.45, 64.17), (70.12, 72.63), (76.19, 79.36), (79.84, 82.42),
        (88.74, 92.72), (93.29, 96.59), (105.13, 108.67), (111.3, 113.58),
        (114.12, 115.92), (119.52, 123.54), (124.13, 129.41), (147.08, 148.94),
        (149.44, 151.12), (151.66, 153.89), (154.45, 156.32)]
COAST = [(12.32, 12.76), (13.08, 13.51), (14.22, 16.45), (48.82, 49.29),
         (50.45, 50.99), (57.16, 57.96), (65.53, 66.57), (67.51, 69.86),
         (74.09, 75.85), (85.57, 86.12), (96.99, 97.88), (108.98, 109.31),
         (109.72, 110.26), (142.37, 143.31), (143.63, 144.56), (145.68, 146.91)]
BANDS = [20, 28, 35, 39, 42, 45, 48, 50, 52, 54, 56, 58, 60, 62, 7600/120]
ORDERS = np.arange(1, 247)
WHINE = [21, 42]


def track(audio, start, end):
    # Whiten locally before summing the half-order comb. An isolated
    # loud transmission line or road resonance is a poor RPM estimator.
    times = np.arange(start-.06, end+.07, .01)
    grid = np.arange(33, 65, .05)
    bins = np.rint(grid[:, None] * np.arange(1, 25) * 16384/RATE).astype(int)
    out = []
    for t in np.array_split(times, 1+len(times)//120):
        frame = audio[np.rint(t[:, None]*RATE).astype(int)+np.arange(-3072, 3072)]
        spectrum = abs(np.fft.rfft(frame.mean(axis=2)*np.hanning(6144), n=16384))
        db = np.log(spectrum[:, :560]+.7)
        comb = (db-gaussian_filter1d(db, 9, axis=1))[:, bins]
        score = comb.sum(axis=2) + comb[:, :, [2, 4, 7, 9, 12]].sum(axis=2)
        out.extend(grid[score.argmax(axis=1)])
    hz = gaussian_filter1d(median_filter(out, 7), 1.35)
    sample = np.arange(round(start*RATE), round(end*RATE))
    return sample, np.interp(sample/RATE, times, hz)


def measure(audio, spans):
    # Six-cycle Hann projections put the test frequencies exactly on
    # FFT bins. Midway bins estimate the incoherent floor on either side.
    rows = []
    for start, end in spans:
        sample, hz = track(audio, start, end)
        phase = np.cumsum(hz)/RATE
        cycles = int(phase[-1])
        y = CubicSpline(phase, audio[sample])(np.arange(cycles*PERIOD)/PERIOD)
        for i in range(0, cycles-5, 2):
            block = y[i*PERIOD:(i+6)*PERIOD]
            w = np.hanning(len(block))[:, None]
            X = np.fft.rfft(block*w, axis=0)*(2/w.sum())
            centre = X[6*ORDERS]
            floor = .5*(abs(X[6*ORDERS-3])**2+abs(X[6*ORDERS+3])**2)
            # Exclude frames dominated by non-harmonic low frequency energy.
            coherence = (abs(centre[:15])**2).sum()/floor[:15].sum()
            if coherence > 2.5:
                rows.append((np.interp(i+3, phase, hz), centre, floor))
    return tuple(np.stack(x) for x in zip(*rows))


def envelope(rows, hz, pull):
    speed, coeff, floor = rows
    take = np.argsort(abs(speed-hz))[:max(14, min(110, (abs(speed-hz)<.96).sum()))]
    power = np.median(abs(coeff[take])**2, axis=0)
    background = np.median(floor[take], axis=0)
    # Preserve the resolved orders. Above the resolvable region retain
    # only a smoothed excitation envelope and regenerate its fine texture.
    strength = np.maximum(0, power-background*.91)
    # Keep the two narrow tooth orders out of the excitation envelope.
    # A smoothed estimate from the resolved engine lines compensates for
    # phase drift within the analysis window at high order.
    harmonic = strength.copy()
    harmonic[np.array(WHINE)-1] = 0
    texture = gaussian_filter1d(harmonic, 3.1, axis=0)
    tone = ORDERS[:, None] * hz
    texture *= np.interp(tone, [0, 1400, 2250, 3150, 5000, 9100, 12800, 16000],
                        [.76, .81, 1.55, 6, 12, 17, 8, 0])
    # Let only a small fraction of the middle orders decorrelate
    # between successive firings. The bottom end stays phase locked.
    texture *= np.interp(ORDERS[:, None], [3, 5, 9, 13, 26], [0, .042, .102, .253, 1])**2
    strength *= 1-.52*np.clip((ORDERS[:, None]-19)/25, 0, 1)
    amp = np.sqrt(strength)
    # No clean idle or unloaded limiter in the onboard. Continue the
    # observed pressure spectrum, reducing high orders and combustion
    # level at low speed instead of slowing down an entire lap recording.
    low = np.clip((41-hz)/21, 0, 1)
    high = np.clip((hz-55)/8, 0, 1)
    scale = (1-(.32 if pull else .55)*low)*(1-.4*low*(ORDERS[:, None]>14))
    if not pull:
        scale *= .84-.1*high
    # Compensate the window loss in fast sweeps. Keep transaxle lines
    # separately controllable in the cockpit and Engine Lab.
    amp *= scale*(1.04+.3*np.clip(ORDERS[:, None]/50, 0, 1))
    # Broad lower-midrange body resonance is partially lost to the
    # coherence gate. Recover it without boosting the dominant 1.5 order.
    amp *= np.interp(tone, [80, 165, 210, 340, 480, 565, 800],
                    [1, .925, 1.088, 1.195, 1.103, .981, 1])
    teeth = amp[np.array(WHINE)-1].mean(axis=1)
    teeth *= [.93, 1.19]
    amp[np.array(WHINE)-1] = 0
    # Even on a constant pull the two channels are not equally loud.
    # Limit left/right changes due to small samples of rapid gear sweeps.
    amp = .78*amp + .22*amp.mean(axis=1, keepdims=True)
    return amp, scale*np.sqrt(texture)*1.58, teeth


def build(path):
    pcm = subprocess.check_output(['ffmpeg','-v','error','-i',path,'-t','158',
                                   '-ar',str(RATE),'-ac','2','-f','f32le','-'])
    audio = np.frombuffer(pcm, '<f4').reshape(-1, 2)
    audio = sosfiltfilt(butter(6, [29, 12800], fs=RATE, btype='bandpass', output='sos'), audio, axis=0)
    pull, coast = (measure(audio, spans) for spans in (PULL, COAST))
    # Use the phase relationships of a clean pressure cycle at road
    # speed. One phase basis across all RPMs and throttle positions makes
    # interpolation linear, including the phase difference between mics.
    _, ref, _ = measure(audio, [(24.37, 24.91)])
    angle = np.angle(ref[len(ref)//2])
    # Preserve stereo width without cancelling the bass on mono devices.
    angle[:, 1] = angle[:, 0] + .797*np.clip(np.angle(np.exp(1j*(angle[:, 1]-angle[:, 0]))), -1.35, 1.35)
    rng = np.random.default_rng(190)
    phase = rng.uniform(-np.pi, np.pi, (TEXTURES, len(ORDERS), 1))
    jitter = rng.normal(0, .78, phase.shape)
    basis = np.exp(1j*np.concatenate([angle[None], np.concatenate([phase, phase+jitter], axis=2)]))
    target = Path(__file__).resolve().parents[2]/'assets/sound/mercedes.bin'
    curves = [[envelope(source, hz, on) for hz in BANDS]
              for on, source in enumerate([coast, pull])]
    with BytesIO() as output:
        output.write(np.array([0x1901, PERIOD, TEXTURES, len(BANDS)], '<u2').tobytes())
        for i, hz in enumerate(BANDS):
            for on, curve in enumerate(curves):
                # Smooth isolated resonances in RPM, especially as the
                # 21st order comes up through 1.1 kHz in higher gears.
                a, b, c = curve[max(i-1,0)], curve[i], curve[min(i+1,len(BANDS)-1)]
                level, breath, teeth = [(x + 3*y + z) * .2 for x,y,z in zip(a,b,c)]
                X = np.zeros((1+TEXTURES, PERIOD//2+1, 2), complex)
                X[0, ORDERS] = basis[0]*level
                X[1:, ORDERS] = basis[1:]*breath
                y = np.fft.irfft(X, axis=1)*(PERIOD/2)
                print(f'{hz*120:4.0f} {on}   ' + ' '.join(f'{np.std(v):.4f}' for v in (y[0],y[1:]))
                      + f'    {teeth[0]:.4f} {teeth[1]:.4f}')
                assert np.max(abs(y)) < 1
                output.write(np.array([round(120*hz), *np.rint(teeth*65535)], '<u2').tobytes())
                output.write(np.rint(y*32767).astype('<i2').tobytes())
        temporary = target.with_suffix('.tmp')
        temporary.write_bytes(output.getvalue())
        temporary.replace(target)


if __name__ == '__main__':
    build(sys.argv[1])
