"""Extract crank-synchronous pressure waves from the untrimmed f1.m4a.

Run with Python 3, NumPy and FFmpeg. All times are seconds from the start
of the source, including the titles. No continuous onboard audio is shipped.
"""
import argparse
from pathlib import Path
import struct
import subprocess
import numpy as np

RATE = 44100
PERIOD = 512
ORDERS = 96
CENTRES = np.array([50, 56, 61, 66, 71, 75, 79, 83, 87, 91, 94, 97, 99.5, 102, 104.2])
# Each trace contains start, end and approximate 720 degree frequency at
# either end. Avoid the teaser, voice, kerbs (e.g. 47.5-48.6, 464.5-465.5),
# cuts, adjacent cars at the start and the bell at the end.
LIFT = [
    (403.58, 404.28, 51, 49), (61.38, 62.24, 74, 52),
    (376.04, 377.18, 75, 62), (43.45, 44.64, 78, 63),
    (474.08, 476.27, 89, 73), (471.82, 473.23, 92, 81),
    (329.75, 330.38, 94, 83), (285.70, 286.25, 99, 91),
    (41.91, 42.17, 103, 95), (60.04, 60.29, 103, 99),
    (465.63, 465.95, 104, 96),
]
PART = [
    (404.18, 405.45, 49, 65), (331.62, 332.67, 59, 66),
    (223.13, 224.33, 67, 67), (440.4, 441.87, 70, 76),
    (467.31, 468.34, 76, 80), (364.52, 365.83, 78, 89),
    (366.03, 367.86, 91, 85), (287.12, 287.90, 82, 82),
    (40.31, 40.68, 91, 92), (328.54, 328.93, 97, 96),
]
PULL = [
    (404.34, 405.89, 51, 70), (332.04, 334.32, 60, 80),
    (45.95, 47.35, 70, 92), (441.75, 443.84, 76, 88),
    (468.11, 468.87, 78, 91), (286.67, 287.35, 87, 81),
    (37.76, 39.96, 88, 102), (40.72, 41.44, 92, 94),
    (48.87, 49.39, 97, 103), (49.78, 50.54, 94, 103),
    (50.88, 53.38, 92, 106), (53.74, 56.2, 96, 103),
    (56.28, 58.07, 103, 104), (59.05, 59.38, 104, 104),
    (339.66, 340.86, 93, 102), (410.03, 411.63, 92, 102),
]


def pressure(audio, trace):
    """Follow 13 comb teeth at 5 ms hops, then resample in crank angle."""
    a, b, low, high = trace
    times = np.arange(a-.045, b+.051, .005)
    window = np.hanning(3072)
    around = (times * RATE).round().astype(int)[:, None] + np.arange(-1536, 1536)
    spec = np.abs(np.fft.rfft(audio[around]*window, 8192))
    teeth = np.array([2, 3, 4, 5, 6, 7, 9, 10, 12, 15, 18, 24, 30])
    seeds = np.interp(times, [a, b], [low, high])
    grid = seeds[:, None] + np.arange(-5, 5.01, .1)
    idx = grid[:, :, None] * teeth * 8192 / RATE
    i = idx.astype(int)
    t = np.arange(len(times))[:, None, None]
    power = (spec[t, i]*(1-(idx-i)) + spec[t, i+1]*(idx-i))
    score = np.log1p(power).sum(axis=2) - .046 * (grid-seeds[:, None])**2
    hz = grid[np.arange(len(times)), np.argmax(score, axis=1)]
    hz = np.convolve(np.pad(hz, 4, mode='edge'), np.hanning(9)/4, 'valid')
    # Refine the comb by demodulating the actual harmonic phases. Different
    # exhaust resonances dominate at different loads, so use a weighted fit.
    for _ in range(2):
        phase = np.cumsum(np.interp(around / RATE, times, hz), axis=1) / RATE
        angle = phase - phase[:, 1536:1537]
        carrier = np.cumsum(hz)*.005
        drift, weight = 0, 0
        for n in (3, 4, 6, 7, 9, 15, 24):
            z = np.sum(audio[around]*window*np.exp(-2j*np.pi*n*angle), axis=1)
            residual = z * np.exp(-2j*np.pi*n*carrier)
            delta = np.angle(residual[2:]*residual[:-2].conj())/(.02*np.pi*n)
            w = np.minimum(abs(z[2:]), abs(z[:-2]))**2 * n
            drift += w*np.clip(delta, -1.5, 1.5)
            weight += w
        hz[1:-1] += .86*drift/np.maximum(1e-10, weight)
    clock = np.arange(round(a*RATE), round(b*RATE))
    phase = np.cumsum(np.interp(clock / RATE, times, hz)) / RATE
    cycles = int(phase[-1])
    wave = np.interp(np.arange(cycles*PERIOD)/PERIOD, phase, audio[clock])
    # Take only exact integer orders. The local inter-order bins estimate
    # the incoherent floor. A weighted eight-cycle average rejects isolated
    # events and most asynchronous gear, wheel and wind energy.
    window = np.hanning(8*PERIOD)
    frames = np.lib.stride_tricks.sliding_window_view(wave, len(window))[::PERIOD]
    stft = np.fft.rfft(frames*window, axis=1) * (2/window.sum())
    centres = np.arange(1, ORDERS+1)*8
    z = stft[:, centres]
    floor = (abs(stft[:, centres-4])**2 + abs(stft[:, centres+4])**2)*.5
    at = np.interp(np.arange(len(frames))+4, phase, clock/RATE)
    return np.interp(at, times, hz), z, floor


def extract(audio, traces):
    freq, z, noise = map(np.concatenate, zip(*(pressure(audio, t) for t in traces)))
    rows = []
    for centre in CENTRES:
        # Never extrapolate a bank by combining unrelated frequencies.
        delta = abs(freq-centre)
        idx = delta < max(1.7, np.partition(delta, 18)[18]+.01)
        level = abs(z[idx])**2
        power = np.median(level, axis=0)
        baseline = np.median(noise[idx], axis=0)
        clean = np.sqrt(np.maximum(power-.86*baseline, .021*power))
        # A single gear line crossing an order should not become a partial.
        clean[0] = min(clean[0], .004)
        clean[1] = min(clean[1], .035)
        clean[2:] = np.minimum(clean[2:], .118)
        clean *= np.clip((98-np.arange(1, ORDERS+1))/19, 0, 1)
        rows.append(clean)
    return np.array(rows)


def build(audio):
    bands = np.array([extract(audio, traces) for traces in [LIFT, PART, PULL]])
    # There is no sustained part-load example above 96 Hz. Keep the
    # measured part-load spectrum below that point and blend toward the
    # two measured extremes at higher speeds.
    t = np.clip((CENTRES[:, None]-90)/7, 0, 1)
    bands[1] = bands[1]*(1-t) + (.49*bands[0]+.51*bands[2])*t
    padded = np.pad(bands, ((0,0),(1,1),(0,0)), mode='edge')
    bands = .72*bands+.14*(padded[:, :-2]+padded[:, 2:])
    # Extract eight actual sets of inter-order phase relationships. Anchor
    # to the fourth order (the strong 415 Hz resonance) before rotating.
    # Use the circular mean and measured scatter to bound the less certain
    # partials. Adjacent RPM and load points always use the SAME phase.
    _, cycles, _ = pressure(audio, (56.28, 58.07, 103, 104))
    reference = np.unwrap(np.angle(cycles[:, 3])) / 4
    aligned = np.angle(cycles) - reference[:, None]*np.arange(1, ORDERS+1)
    mean = np.mean(np.exp(1j*aligned), axis=0)
    offset = np.angle(np.exp(1j*aligned[12::22])*mean.conj())
    limit = np.minimum(1.12, 2*np.sqrt(2*(1-abs(mean)).clip(min=0)))
    phase = np.angle(mean) + np.clip(offset[:8], -limit, limit)
    assert len(phase) == 8
    spectrum = np.zeros((8, *bands.shape[:2], PERIOD//2+1), complex)
    spectrum[..., 1:ORDERS+1] = bands*np.exp(1j*phase[:,None,None,:])
    waves = np.fft.irfft(spectrum, axis=-1)*PERIOD/2
    return waves


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parents[2]/'assets/sound/sf21.bin')
    args = parser.parse_args()
    data = subprocess.check_output(['ffmpeg', '-loglevel','error','-i',args.source,
                                    '-ar',str(RATE),'-ac','1','-f','f32le','-'])
    audio = np.frombuffer(data, dtype='<f4')
    if not 489 < len(audio)/RATE < 490:
        raise ValueError('Expected the untrimmed 489 s onboard recording')
    waves = build(audio)
    if not np.isfinite(waves).all() or abs(waves).max() >= 1:
        raise ValueError('Invalid cycles or PCM overload')
    with args.out.open('wb') as f:
        f.write(struct.pack('<4sHH', b'SF21', PERIOD, len(CENTRES)))
        f.write(CENTRES.astype('<f4').tobytes())
        f.write(np.rint(waves*32767).astype('<i2').tobytes())
    for i, hz in enumerate(CENTRES):
        print(round(hz*120), 'rpm, lift/part/pull dBFS', np.round(10*np.log10((waves[0,:,i]**2).mean(axis=1)),1))


if __name__ == '__main__':
    main()
