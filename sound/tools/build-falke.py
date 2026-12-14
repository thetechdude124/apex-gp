"""Prepare the 911 RSR crank-synchronous stereo bank from the supplied Spa onboard.

python3 sound/tools/build-falke.py path/to/onboard.m4a
Requires ffmpeg, NumPy and SciPy. Only the resulting bank is needed to play.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.interpolate import CubicSpline

RATE = 44100
PERIOD = 640  # samples per 720 crank degrees, independent of playback rate
# Seconds into the cockpit camera, approximate half order (Hz) and, where
# present, the ratio of the road-speed line to that half order in this gear.
# The latter changes with gear and must not be baked into the engine loops.
# Use steady stretches. The original 51.3 s timbre jump, 53.6 s rumble
# and 82.5 s impact would recur at unrelated points on the player's lap.
PULL = [
    (160.37, 161.18, 48, 0), (84.75, 85.53, 58, 0),
    (85.55, 86.30, 63, 0), (141.18, 142.41, 68, 18.22),
    (39.99, 40.74, 69, 16), (40.85, 41.87, 72, 16),
    (94.59, 95.42, 74, 13.38), (42.20, 43.05, 76, 16),
    (51.47, 52.22, 78, 16),
]
LIFT = [
    (159.72, 160.28, 45, 0), (158.31, 158.80, 52, 0),
    (83.09, 83.86, 54, 0), (81.10, 82.04, 58, 0),
    (112.12, 112.97, 61, 0), (80.26, 80.72, 65, 11.6),
    (154.45, 154.80, 69, 11.6), (110.50, 110.78, 73, 16),
]
# Short ignition interruptions and the gearbox taking up backlash. These
# play once per shift in real time, independent of engine speed.
SHIFTS = [(52.307, 52.412), (110.907, 111.026)]


def track(audio, start, stop, centre):
    """Comb of 32 half orders, whitened against the local spectral floor."""
    times = np.arange(start, stop + .01, .01)
    frames = audio[(times[:, None] * RATE).astype(int) + np.arange(-2048, 2048)].mean(axis=2)
    spectrum = abs(np.fft.rfft(frames * np.hanning(4096), n=16384))
    level = np.log1p(spectrum[:, :1250] / 1.536)
    level -= gaussian_filter1d(level, 23, axis=1)
    grid = np.arange(centre - 8, centre + 8, .05)
    bins = np.rint(grid[:, None] * np.arange(1, 33) * 16384 / RATE).astype(int)
    comb = level[:, bins]
    scores = comb.sum(axis=-1) + comb[:, :, [0, 1, 2, 5, 11]].sum(axis=-1)
    hz = gaussian_filter1d(median_filter(grid[scores.argmax(axis=1)], 9), 2)
    return np.interp(np.arange(start, stop, 1 / RATE), times, hz)


def isolate_engine(spec, order, cycles):
    """Keep bass locked to the crank. Tyre impacts come from live contact."""
    # An integer number of engine cycles puts each harmonic exactly on
    # an FFT bin. Attenuate the rumble between them by 18 dB, tapering
    # back to the full recorded texture above the 14th cycle harmonic.
    fade = .5 * (1 + np.cos(np.pi * np.clip((order - 6) / 8, 0, 1)))
    gain = 1 - .88 * fade
    gain[0] = 0
    power = np.sum(abs(spec)**2, axis=1)
    # Small tracking errors spread each tone across a few neighbouring
    # bins. Return that energy to the centre, limiting gain on weak tones.
    # One gain for both microphones preserves the stereo phase.
    radius = int(.09 * cycles)
    for n in range(1, 14):
        k = n * cycles
        nearby = power[k-radius:k+radius+1].sum() - power[k]
        gain[k] = min(2.5, np.sqrt(1 + (1 - gain[k]**2) * nearby / max(power[k], 1e-15)))
    # Two narrow recorded whines beat against the game's own transmission.
    for centre in (17.3, 34.6):
        gain *= 1 - .8 * np.exp(-.5 * ((order - centre) / .05)**2)
    # Keep the weight of the original exhaust, with at most 2 dB of makeup.
    low = order <= 6.5
    retained = np.sum(power[low] * gain[low]**2)
    makeup = min(1.26, np.sqrt(power[low].sum() / max(retained, 1e-15)))
    gain *= 1 + (makeup - 1) * fade
    spec *= gain[:, None]


def make_loop(audio, start, end, estimate, mesh):
    hz = track(audio, start, end, estimate)
    phase = np.cumsum(hz) / RATE
    cycles = int(phase[-1])
    # Band-limit before moving from time to angle, particularly at low speed.
    raw = audio[round(start * RATE):round(start * RATE) + len(hz)]
    filt = signal.butter(5, [25, min(15500, hz.min() * PERIOD * .44)],
                         btype='bandpass', fs=RATE, output='sos')
    raw = signal.sosfiltfilt(filt, raw, axis=0)
    y = CubicSpline(phase, raw)(np.arange(cycles * PERIOD) / PERIOD)
    # Overlap a whole number of firing cycles. End and start share both
    # waveform and slope. No crossfade or sample scheduling on the main thread.
    overlap = min(cycles // 4, 10) * PERIOD
    w = np.linspace(0, np.pi / 2, overlap)[:, None]
    y[:overlap] = (y[-overlap:] * np.cos(w) + y[:overlap] * np.sin(w)) / np.sqrt(1 + .32 * np.sin(2 * w))
    y = y[:-overlap]
    cycles = len(y) // PERIOD
    spec = np.fft.rfft(y, axis=0)
    order = np.arange(len(spec)) / cycles
    if mesh:
        for n in range(1, 5):
            delta = abs(order - mesh * n) / (.12 * n)
            spec *= np.minimum(1, .035 + delta ** 4)[:, None]
    isolate_engine(spec, order, cycles)
    return round(100 * hz.mean()), np.fft.irfft(spec, axis=0)


def align(loops):
    # Use the measured phase of a clean, high-load pull as the reference.
    # Rotate only the coherent tones, leaving sidebands and the phase
    # difference between the two mics intact. Otherwise strong orders can
    # cancel during a crossfade and leave audible holes in the acceleration.
    _, reference = min(loops, key=lambda row: abs(row[0] - 7430))
    orders = np.arange(1, 17)
    def phases(y):
        cycle = y.reshape(-1, PERIOD, 2).mean(axis=(0, 2))
        return np.angle(np.fft.rfft(cycle)[orders])
    target = phases(reference)
    for _, y in loops:
        spec = np.fft.rfft(y, axis=0)
        spec[orders * (len(y) // PERIOD)] *= np.exp(1j * (target - phases(y)))[:, None]
        y[:] = np.fft.irfft(spec, axis=0)


def build(path):
    pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-t', '172',
                                   '-ar', str(RATE), '-ac', '2', '-f', 'f32le', '-'])
    audio = np.frombuffer(pcm, dtype='<f4').reshape(-1, 2)
    banks = []
    for spans in (PULL, LIFT):
        loops = [make_loop(audio, *span) for span in spans]
        assert all(l[0] < r[0] for l, r in zip(loops, loops[1:]))
        banks.extend(loops)
    align(banks)
    for start, end in SHIFTS:
        clip = audio[round(start * RATE):round(end * RATE)]
        banks.append((0, clip * signal.windows.tukey(len(clip), .55)[:, None]))
    target = Path(__file__).resolve().parents[2] / 'assets/sound/falke.bin'
    target.parent.mkdir(exist_ok=True)
    with target.open('wb') as output:
        # Little-endian uint16 header, then centihertz, frame count and
        # interleaved signed stereo PCM for each band and the two transients.
        np.array([0xfa01, PERIOD, len(PULL), len(LIFT)], '<u2').tofile(output)
        for freq, y in banks:
            print(f'{freq / 100:5.2f} Hz   {len(y):5d} frames   {10 * np.log10(np.mean(y*y)):5.1f} dBFS')
            assert len(y) <= 65535 and np.max(abs(y)) < 1
            np.array([freq, len(y)], '<u2').tofile(output)
            np.rint(y * 32767).astype('<i2').tofile(output)


if __name__ == '__main__':
    build(sys.argv[1])
