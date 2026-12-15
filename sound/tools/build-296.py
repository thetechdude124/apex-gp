"""Extract F163CE combustion orders from the supplied ferrari.m4a.

Run python sound/tools/build-296.py ferrari.m4a (ffmpeg, numpy, scipy).
No time-domain audio from the lap or stationary background is looped.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d, median_filter

RATE = 44100
PERIOD = 640  # samples in two turns
TURNS = 44    # independent realisations of the sidebands per table
# Seconds and approximate 720-degree frequencies. The microphone perspective
# changes at ~156 s. Avoid particularly dirty sections at 32, 84, 93 and 110 s.
PULL = [
    (146.91, 147.26, 39), (147.27, 147.96, 43), (55.86, 56.48, 46),
    (56.66, 57.72, 50), (87.29, 88.26, 54), (43.01, 44.04, 56), (45.91, 47.90, 57),
    (28.46, 28.81, 58), (28.87, 29.24, 59), (125.47, 126.13, 59), (119.90, 120.69, 60),
    (37.38, 38.67, 61), (129.42, 130.81, 62), (40.88, 41.80, 63),
    (122.32, 122.93, 64), (27.44, 28.04, 65), (24.20, 24.49, 66),
]
LIFT = [
    (145.63, 146.68, 35), (15.93, 16.38, 38), (53.94, 54.27, 42),
    (66.36, 67.42, 45), (50.99, 51.88, 47), (102.24, 103.33, 50),
    (109.23, 110.03, 52), (85.90, 86.39, 54), (74.69, 75.47, 55),
    (97.99, 98.46, 57), (97.69, 97.96, 59), (108.39, 108.65, 62),
]


def cycles(audio, start, stop, centre):
    """Follow a whitened harmonic comb at 5 ms intervals, then warp to angle."""
    t = np.arange(start, stop+.005, .005)
    frames = audio[np.rint(t[:, None]*RATE).astype(int) + np.arange(-2048, 2048)]
    x = abs(np.fft.rfft(frames.mean(2)*np.hanning(4096), 16384))[:, :1300]
    x = np.log1p(x/1.5)
    x -= gaussian_filter1d(x, 18, axis=1)
    grid = np.arange(centre-5, centre+5, .02)
    comb = x[:, np.rint(grid[:, None]*np.arange(1, 37)*16384/RATE).astype(int)]
    score = comb.sum(2) + comb[:, :, [1, 2, 5, 8, 9, 11, 14]].sum(2)
    hz = gaussian_filter1d(median_filter(grid[score.argmax(1)], 9), 4)
    segment = audio[round(start*RATE):round(stop*RATE)]
    angle = np.cumsum(np.interp(start+np.arange(len(segment))/RATE, t, hz))/RATE
    wave = CubicSpline(angle, segment)(np.arange(int(angle[-1])*PERIOD)/PERIOD)
    return hz.mean(), wave.reshape(-1, PERIOD, 2)


def extract(audio, span):
    """Order power above the local, non-synchronous floor. Preserve mic phase."""
    hz, y = cycles(audio, *span)
    # Reject cycles with atypical energy including short floor strikes. Use
    # overlapping eight-cycle windows so only persistent lines contribute.
    y = np.lib.stride_tricks.sliding_window_view(y, 8, axis=0).transpose(0, 3, 1, 2)
    y = y.reshape(len(y), 8*PERIOD, 2)
    y = y[np.mean(y*y, axis=(1, 2)) <= np.quantile(np.mean(y*y, axis=(1, 2)), .76)]
    f = np.fft.rfft(y*np.hanning(8*PERIOD)[None, :, None], axis=1) / (2*PERIOD)
    n = np.arange(1, 211)
    k = 8*n
    power = np.median(abs(f)**2, axis=0)
    floor = np.minimum(power[k-4], power[k+4])
    line = np.maximum(0, power[k] - 1.2*floor)
    # Common phase rotation per order for all bands. Keep the difference
    # between the microphones but limit it where coherence is poor.
    delay = np.angle(np.mean(f[:, k, 1]*f[:, k, 0].conj(), axis=0))
    stereo = np.exp(1j*np.clip(delay, -1.3, 1.3)[:, None]*[-.5, .5])
    angle = np.angle(f[:, k].mean(2).mean(0))
    # Softly limit the bandwidth, including some Doppler headroom.
    taper = np.clip((14000-n*hz)/3500, 0, 1)[:, None]
    return hz, np.sqrt(line)*stereo*taper, angle


def table(hz, lines, phase, rms, rng):
    n = np.arange(1, len(lines)+1)
    f = np.zeros((TURNS*PERIOD//2+1, 2), complex)
    # The narrow bass peaks must remain exactly crank synchronous. Higher
    # orders have skirts that widen with frequency. Reconstruct their
    # diffuse energy with independent random phases, never a fragment of
    # tyre, kerb, wind or road noise from between the harmonic peaks.
    spread = np.interp(n, [1, 6, 12, 22, 45, 95, 160], [.042,.061,.41,.77,1.64,3.5,5.3])
    f[n*TURNS] = lines*np.exp(1j*phase[:, None]) / np.maximum(1, spread[:,None])
    delta = np.arange(1, TURNS//2)/TURNS
    width = np.interp(n, [1, 12, 60], [.075,.19,.43])[:, None]
    envelope = np.exp(-.5*(delta/width)**2)
    envelope /= np.sqrt(2*np.sum(envelope**2, axis=1, keepdims=True))
    energy = np.sqrt(gaussian_filter1d(abs(lines)**2, 2, axis=0))
    for s in (-1, 1):
        i = n[:, None]*TURNS + s*np.arange(1, TURNS//2)
        angle = rng.uniform(-np.pi, np.pi, (*i.shape, 1))
        diffuse = np.exp(1j*(angle + rng.normal(0, .53, (*i.shape, 2))))
        f[i] = energy[:, None, :]*(spread[:, None]*envelope)[:, :, None]*diffuse
    y = np.fft.irfft(f, axis=0)
    return y * rms / np.sqrt(np.mean(y*y))


def dog(shift, rng):
    # Rebuild only the short metallic edge of engagement (24.56, 97.4 s).
    # The cut, blip and change of pitch are driven by the game. A recorded
    # shift would carry the previous and next gears at a fixed speed.
    t = np.arange(round(RATE*.109))/RATE
    attack = (1-np.exp(-t/.0015))*np.exp(-t/.019)*np.clip((.109-t)/.013, 0, 1)
    ring = sum(np.sin(2*np.pi*t*f*shift)/np.sqrt(i+1)
               for i, f in enumerate([452, 873, 1362, 1996, 2724, 4097]))
    tick = signal.sosfilt(signal.butter(2,[1100,6100],fs=RATE,btype='bandpass',output='sos'),
                         rng.standard_normal((len(t),2)),axis=0)
    return attack[:, None]*(.035*ring[:, None]+.071*tick)


def build(path):
    pcm = subprocess.check_output(['ffmpeg','-v','error','-i',path,'-t','156',
                                   '-ar',str(RATE),'-ac','2','-f','f32le','-'])
    audio = np.frombuffer(pcm,'<f4').reshape(-1,2)
    rng = np.random.default_rng(296)
    phase = extract(audio, (28.81,29.34,59))[2]
    rows = []
    for spans, levels in [(PULL,[.048,.063,.078,.086,.091]), (LIFT,[.035,.045,.052,.056,.061])]:
        last = 0
        for span in spans:
            hz, lines, _ = extract(audio, span)
            # The 344 Hz resonance at 98.2 s is 5-8 dB hotter than in
            # neighbouring coasts. Temper it to keep upper orders audible
            # when interpolating through the resonance at part throttle.
            if spans is LIFT and 56 < hz < 60:
                lines[5] *= .76
                lines[15:] *= 1.14
            rms = np.interp(hz,[35,43,50,56,65],levels)
            y = table(hz, lines, phase, rms, rng)
            harmonic = np.mean(y.reshape(-1,PERIOD,2),axis=0)
            print('%6.2f Hz  %4d rpm  peak %.3f  coherent %.3f  strongest' %
                  (hz, hz*120, abs(y).max(), np.mean(harmonic**2)/rms**2),
                  np.argsort(abs(lines[:,0]))[-1:-5:-1]+1)
            assert hz > last
            rows.append((round(hz*100), y))
            last = hz
    rows.extend((0, dog(shift,rng)) for shift in (1,.87))
    target = Path(__file__).resolve().parents[2] / 'assets/sound/296.bin'
    with target.open('wb') as out:
        np.array([0xfa01, PERIOD, len(PULL), len(LIFT)],'<u2').tofile(out)
        for freq,y in rows:
            assert np.max(abs(y)) < 1
            np.array([freq, len(y)],'<u2').tofile(out)
            np.rint(y*32767).astype('<i2').tofile(out)


if __name__ == '__main__':
    build(sys.argv[1])
