"""Build the Vantage stereo order bank from aston.m4a (ffmpeg, NumPy, SciPy).

Run python3 sound/tools/build-vantage.py /path/to/aston.m4a
The output contains crank-synchronous cycles and newly generated excitation.
No time-domain excerpts, including shift events, go into the game.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.signal import butter, sosfiltfilt

FS, PERIOD, TURNS = 44100, 640, 19
BANDS = [24, 29, 33, 37, 41, 45, 48, 50, 52, 54, 56, 59]
# Inferred states, not telemetry. Start, stop, expected 720-degree cycles/s
# at either end. Avoid edits, traffic and the vertical impact stripes near
# 48-50, 141-142, 161-163, 203-204 and 221-224 seconds.
LIFT = [(205.15, 207.25, 38, 29), (60.1, 63.45, 47, 33),
        (173.04, 175.86, 42, 34), (185, 186.45, 42, 38),
        (38.03, 39.52, 51, 47), (25.54, 26.52, 54, 46),
        (47.43, 48.04, 57, 52), (58.55, 59.24, 57, 48),
        (171.03, 171.47, 59, 49)]
PART = [(118.89, 120.23, 28, 31), (207.35, 208.62, 29, 32),
        (63.55, 64.98, 33, 37), (164.21, 166.31, 37, 39),
        (50.44, 52.72, 41, 43), (31.25, 33.7, 38, 48),
        (39.55, 40.72, 47, 48), (150.42, 154.05, 52, 50),
        (37.01, 37.65, 52, 54), (123.55, 124.15, 56, 57)]
PULL = [(119.81, 123.43, 29, 56), (230.22, 233.82, 31, 58),
        (64.68, 67.31, 35, 58), (165.8, 170.93, 38, 59),
        (187.35, 191.85, 39, 58), (19.65, 20.91, 48, 57),
        (21.26, 23.06, 49, 58), (124.88, 127.16, 49, 58),
        (127.46, 130.64, 50, 59), (131.16, 134.56, 52, 58),
        (135.15, 140.21, 51, 55), (197.18, 197.99, 55, 59)]
ORDERS = np.arange(1, 202)


def track(audio, start, stop, lo, hi):
    """Find ridges common to both microphones using a whitened V8 comb."""
    t = np.arange(start, stop, .01)
    ns = np.arange(-2205, 2205)
    freq = np.arange(min(lo, hi)-5, max(lo, hi)+5, .05)
    bins = np.rint(freq[:, None]*np.arange(1, 28)*16384/FS).astype(int)
    peaks = []
    for chunk in np.array_split(t, 1 + len(t)//60):
        frames = audio[np.rint(FS*chunk[:, None]).astype(int)+ns]
        fft = np.fft.rfft(frames*np.hanning(len(ns))[None, :, None], 16384, axis=1)
        v = np.log1p(np.linalg.norm(fft[:, :900], axis=2)*.56)
        comb = (v-gaussian_filter1d(v, 14, axis=1))[:, bins]
        score = comb.sum(-1)+comb[:, :, [1, 2, 3, 4, 5, 7, 10]].sum(-1)
        guide = np.interp(chunk, [start, stop], [lo, hi])
        score -= .18*(freq[None, :]-guide[:, None])**2
        peaks.extend(freq[np.argmax(score, axis=1)])
    return t, gaussian_filter1d(median_filter(peaks, 5), 1.75)


def cycles(audio, span):
    t, hz = track(audio, *span)
    start, stop = map(round, np.array(span[:2])*FS)
    phase = np.cumsum(np.interp(np.arange(start, stop)/FS, t, hz))/FS
    count = int(phase[-1])
    filt = butter(6, [24, min(14600, hz.min()*PERIOD*.435)], fs=FS, btype='bandpass', output='sos')
    clean = sosfiltfilt(filt, audio[start:stop], axis=0)
    y = CubicSpline(phase, clean)(np.arange(count*PERIOD)/PERIOD)
    # Six complete cycles put every engine order on a bin, and leave two
    # independent samples of the inter-order floor on either side of it.
    w = np.hanning(6*PERIOD)
    for j in range(0, count-5, 2):
        step = y[j*PERIOD:(j+6)*PERIOD]
        c = np.fft.rfft(step*w[:, None], axis=0)*2/w.sum()
        level = np.interp(j+3, phase, np.interp(np.arange(start, stop)/FS, t, hz))
        yield level, c[6*ORDERS], np.mean(abs(c[6*ORDERS[:, None]+[-3, -2, 2, 3]])**2, axis=1)


def measure(samples, hz):
    # Use many independent observations per speed. A single impact, gear
    # change or passing car cannot supply the timbre of a whole band.
    speeds, tones, skirt = samples
    delta = abs(speeds-hz)
    take = delta <= max(np.partition(delta, 18)[18], 1.25)
    power = np.median(abs(tones[take])**2, axis=0)
    floor = np.median(skirt[take], axis=0)
    # Subtract the local floor. Clip isolated weak partials at the noise
    # estimate and retain only synchronous bass, never the original residual.
    harmonic = np.sqrt(np.maximum(power-floor*.92, power*.035))
    # After subtraction the dominant low-frequency partial is too far
    # above the adjacent orders in a loudness-matched comparison.
    harmonic[2] *= .86
    harmonic *= np.minimum(1, hz*ORDERS[:, None]/48)
    # Median excitation spectrum for the roughness between firing lines.
    # Recreate it from independent random phases; no recorded time course.
    texture = gaussian_filter1d(np.sqrt(floor), 2.15, axis=0)
    texture *= np.clip((ORDERS[:, None]-5)/15, 0, 1)
    # Estimate the microphone phase difference with a circular mean.
    # Amplitude weighting would give isolated loud frames too much influence.
    cross = tones[take, :, 1]*tones[take, :, 0].conj()
    coherence = np.mean(cross/(abs(cross)+1e-10), axis=0)
    # Bias uncertain estimates towards the nearly quadrature midrange of
    # the recording. Keep bass near centre and avoid cancellation in mono.
    prior = np.minimum(1, ORDERS*hz/135)*1.34
    delta = np.angle(coherence+.30*np.exp(1j*prior))
    jitter = np.minimum(.139*harmonic[:13], .53*np.sqrt(floor[:13]))
    return harmonic, texture, np.clip(delta+.082*np.minimum(1, ORDERS*hz/140), -.95, 2.14), jitter


def build(source):
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', source, '-t', '235',
                                    '-ar', str(FS), '-ac', '2', '-f', 'f32le', '-'])
    audio = np.frombuffer(data, dtype='<f4').reshape(-1, 2)
    banks = []
    for group in [LIFT, PART, PULL]:
        all_cycles = [cycle for span in group for cycle in cycles(audio, span)]
        samples = tuple(np.asarray(c) for c in zip(*all_cycles))
        banks.append([measure(samples, hz) for hz in BANDS])
    # Retain the pulse shape from a clean loaded cycle. Anchor the centre
    # phase in every row. Split changes in mic delay equally across ears,
    # keeping neighbouring anchors coherent even during four-way blends.
    _, ref, _ = list(cycles(audio, (125.24, 125.83, 50.5, 53.1)))[5]
    centre = np.angle(ref[:, 0])+.5*np.angle(ref[:, 1]*ref[:, 0].conj())
    rng = np.random.default_rng(2024)
    k = np.arange(1, TURNS*ORDERS[-1])
    order = k/TURNS
    random = np.exp(2j*np.pi*rng.random((len(k), 2)))
    # Pair the sidebands in quadrature with their respective firing
    # orders. Small timing deviations give the low partials a finite
    # bandwidth without modulating the engine level like a road impact.
    offsets = np.arange(1, TURNS//2)
    spread = np.exp(2j*np.pi*rng.random((13, len(offsets), 1)))
    spread *= (1/np.sqrt(offsets))[None, :, None]
    spread /= np.sqrt(2*np.sum(1/offsets))
    centres = ORDERS[:13, None]*TURNS
    rows = []
    for load, bank in enumerate(banks):
        # Tame local level jumps in sparsely sampled lift and part-throttle
        # bands, while retaining the gradual build towards the limiter.
        log_rms = np.log([np.linalg.norm(tone) for tone, _, _, _ in bank])
        trim = np.exp(.69*(gaussian_filter1d(log_rms, 1.12, mode='nearest')-log_rms))
        for hz, (tone, noise, delay, jitter), gain in zip(BANDS, bank, trim):
            phase = centre[:, None]+delay[:, None]*np.array([-.5, .5])
            # Extrapolate timbre below the lowest observed cycles for idle.
            tilt = np.clip((hz-24)/5, 0, 1)
            level = gain*[.81, .84, .94][load]*(.67+.33*tilt)
            coherent = np.zeros((PERIOD//2+1, 2), complex)
            coherent[ORDERS] = tone*np.exp(1j*phase)
            cycle = np.fft.irfft(coherent, axis=0)*PERIOD/2
            spectrum = np.zeros((PERIOD*TURNS//2+1, 2), complex)
            for ch in range(2):
                spectrum[k, ch] = random[:, ch]*np.interp(order, ORDERS, noise[:, ch])
            spectrum *= np.sqrt(3.8/TURNS)
            modulation = (1j*np.exp(1j*phase[:13])*jitter)[:, None, :]
            spectrum[centres+offsets] += modulation*spread
            spectrum[centres-offsets] += modulation*spread.conj()
            grit = np.fft.irfft(spectrum, axis=0)*PERIOD*TURNS/2
            wave = level*np.concatenate([cycle, grit])
            print(load, hz, *[round(10*np.log10(np.mean(a*a)), 1) for a in (cycle, grit)])
            rows.append(wave)
    scale = min(1, .97/np.max(np.abs(rows)))
    target = Path(__file__).resolve().parents[2]/'assets/sound/vantage.bin'
    with target.open('wb') as out:
        np.array([0xa301, PERIOD, TURNS, len(BANDS), *BANDS], '<u2').tofile(out)
        np.rint(np.array(rows)*scale*32767).astype('<i2').tofile(out)
    print('Bank scale', scale)


if __name__ == '__main__':
    build(sys.argv[1])
