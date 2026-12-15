"""Build the ORECA 07 stereo order bank. Run at repo root with the supplied
lmp2.m4a as argv[1]. Requires ffmpeg, numpy and scipy. No source clips or
time-domain residuals are stored, even for the gear changes.
"""
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import ndimage

RATE, PERIOD, CYCLES, ORDERS = 44100, 512, 32, 210
# Uninterrupted runs in seconds. Load is inferred from the order spectra and
# speed trace. Exclude shift dropouts, rev blips, octave errors and impacts.
PULL = [(0.18, 2.55), (3.4, 6.47), (13.19, 14.25), (14.5, 15.34),
        (15.74, 16.9), (17.34, 18.76), (19.22, 21.32), (21.78, 25.95),
        (26.29, 30.41), (36.08, 37.72), (37.96, 38.9), (39.38, 40.53),
        (46.12, 47.99), (52.92, 54.74), (55.27, 57.21), (57.68, 61.3),
        (61.7, 65.92), (74.14, 76.31), (76.83, 80.72), (81.22, 86.21),
        (91.92, 93.98), (94.45, 96.8), (97.33, 101.34)]
PART = [(41.28, 41.83), (69.13, 70.29), (70.68, 71.23), (73.12, 73.99),
        (89.28, 90.06), (90.14, 91.38)]
LIFT = [(6.68, 6.91), (8.57, 8.98), (9.24, 9.62), (10.08, 10.7),
        (11.34, 12.39), (32.46, 32.98), (34.24, 34.79), (42.68, 44.07),
        (49.56, 49.93), (50.09, 50.64), (50.8, 51.02), (87.4, 87.99),
        (88.42, 89.08)]
# 720-degree cycles/s = RPM / 120. Gain follows the broad trend of the
# onboard rather than the level of a particular corner or microphone knock.
ROWS = [(LIFT, [37, 41, 45, 49, 52, 55, 58, 62, 67], [.08,.084,.089,.094,.098,.104,.114,.126,.139]),
        (PART, [48, 51, 54, 57, 59, 62], [.115,.126,.146,.163,.171,.181]),
        (PULL, [40, 44, 48, 52, 55, 58, 60, 62, 63.5, 64.5, 65.5, 66.5, 67.5, 68.5, 69.5, 70.7],
         [.144,.15,.159,.169,.181,.197,.216,.239,.287,.262,.239,.214,.243,.277,.298,.286])]


def trace(mono):
    # Viterbi on whitened order combs, allowing jumps at shifts. The 2nd
    # crank order is especially strong. A single-peak tracker octave jumps.
    time = np.arange(.06, len(mono)/RATE-.07, .01)
    grid = np.arange(28, 79, .125)
    bins = np.rint(grid[:, None]*np.arange(1, 33)*16384/RATE).astype(int)
    weight = np.ones(32)
    weight[[1, 7, 9, 11]], weight[3] = 3, 6
    paths = []
    cost = .22*np.minimum(25, abs(np.subtract.outer(np.arange(len(grid)), np.arange(len(grid)))))
    score = np.zeros(len(grid))
    for batch in np.array_split(time, 60):
        frames = mono[np.round(batch[:, None]*RATE).astype(int)+np.arange(-2048, 2048)]
        power = abs(np.fft.rfft(frames*np.hanning(4096), 16384))[:, :1500]/1024
        spec = np.log1p(180*power)
        spec -= ndimage.gaussian_filter1d(spec, 21, axis=1)
        for row in (spec[:, bins]*weight).sum(axis=-1):
            candidates = score-cost
            paths.append(candidates.argmax(1))
            score = row+candidates.max(1)
    path = [score.argmax()]
    for prev in paths[:0:-1]:
        path.append(prev[path[-1]])
    return time, ndimage.gaussian_filter1d(ndimage.median_filter(grid[path[::-1]], 5), 1.5)


def analyse(audio, time, hz, spans):
    # Resample around eight complete four-stroke cycles, on a uniform angle
    # grid even under acceleration. Retain the complex integer bins and
    # estimate the local floor halfway to each adjacent order.
    phase = np.cumsum(np.interp(np.arange(len(audio))/RATE, time, hz))/RATE
    centers = np.concatenate([np.arange(a, b, .023) for a, b in spans])
    idx = np.interp(centers, time, hz)
    lines, floors = [], []
    for chunk in np.array_split(centers, 1+len(centers)//96):
        base = np.interp(chunk, np.arange(len(audio))/RATE, phase)
        angle = base[:, None]+np.arange(-4*PERIOD, 4*PERIOD)/PERIOD
        samples = np.stack([np.interp(angle, phase, ch) for ch in audio.T], -1)
        fft = np.fft.rfft(samples*np.hanning(8*PERIOD)[None, :, None], axis=1)/(2*PERIOD)
        bins = 8*np.arange(1, ORDERS+1)
        lines.extend(fft[:, bins])
        floors.extend((abs(fft[:, bins-4])**2+abs(fft[:, bins+4])**2)*.5)
    return idx, np.array(lines), np.array(floors)


def spectrum(data, hz, load):
    speed, lines, floors = data
    # Robust to one bad frame. The neighbouring bins are *only* a noise
    # estimate. Neither their phase nor their waveform goes into the bank.
    dist = abs(speed-hz)
    keep = dist <= max(.46 if hz >= 62 else .95, np.sort(dist)[min(22, len(dist)-1)])
    power = np.median(abs(lines[keep])**2, axis=0)
    floor = np.median(floors[keep], axis=0)
    excess = np.maximum(power-floor, 0)
    # At high orders pitch spread distributes a partial over several bins.
    # Estimate that envelope across several ridges. Apply a fixed taper
    # before resampling for the fastest pass-by.
    order = np.arange(1, ORDERS+1)[:, None]
    blur = np.clip((order-18)/34, 0, 1)
    smooth = ndimage.gaussian_filter1d(excess, 2.1, axis=0)
    energy = (1-blur)*excess + blur*smooth
    # Broaden the *projected* envelope across adjacent weak lines. A
    # hard gate here produced holes at weak orders on trailing throttle.
    energy = np.maximum(energy, np.minimum(excess*.85 + smooth*.077, power*.59))
    energy *= np.clip((ORDERS-order)/34, 0, 1)**2
    # Measured cycle-to-cycle scatter excites narrow sidebands. Almost all
    # bass stays phase-locked, so the re-seeding below cannot pump the lows.
    scatter = np.minimum(1, floor/(power+1e-10))
    width = np.clip((order-4)/16, 0, 1)
    diffuse = np.minimum(.985, (.012+.43*width+.55*blur)*np.sqrt(scatter*2.7))
    diffuse = np.minimum(.99, diffuse + (.224 + .10*(load == 0))*np.clip((order-5)/6, 0, 1))
    diffuse *= np.interp(order, [1, 4, 8, 14], [.44, .42, .73, 1])
    energy *= 1+width*scatter*(1.9+2.7*blur)
    # Compensate the fall-off of angular resampling and eight-cycle
    # averaging in the upper octaves. Increase diffuse power, leaving
    # the clean low-order waveform and stereo phase unchanged.
    tilt = np.interp(order, [1, 6, 13, 25, 37, 55, 82, 113, 154, 210],
                     [0, 0, .35, 1, 1.7, 4.7, 6.4, 8.5, 10, 12])
    tilt += np.clip((62-hz)/9, 0, 1)*np.interp(order, [1, 7, 18, 40, 91], [0, .6, 1.65, 3.2, 2.4])
    # Compensate the high-order fall-off in the long, high-gear pulls.
    tilt += np.clip((hz-60)/5, 0, 1)*np.clip((order-94)/22, 0, 1)*8
    tilt += np.clip((58-hz)/7, 0, 1)*np.interp(order, [1, 8, 21, 36, 73], [0, 0, 1.6, 1.8, 0])
    # The cockpit has a strong 254 Hz response and a distinct notch at
    # 266 Hz. Preserve it through the upper gears without transferring
    # the unrelated low-frequency energy present on the straight.
    if load == 2 and hz >= 62:
        tilt[3] += np.interp(hz, [62, 63.5, 64.5, 66.5, 68, 69.5], [0, 1.5, 0, -2.5, 0, 1])
        tilt[4] += 3
        tilt[9] += np.interp(hz, [62, 64, 66.5, 68.5], [2, 0, 1.8, 0])
    energy *= 10**(tilt/10)
    return energy*(1-diffuse), energy*diffuse


def build(audio, time, hz, output):
    data = [analyse(audio, time, hz, spans) for spans, _, _ in ROWS]
    speeds, lines, _ = data[2]
    # Use one recorded stereo phase profile throughout, anchoring the
    # pressure pulse while its harmonic envelope changes with speed/load.
    near = np.flatnonzero(abs(speeds-65)<1)
    med = np.median(abs(lines[near, :24, :]), axis=0)
    chosen = near[np.argmin(np.sum((abs(lines[near, :24])-med)**2, axis=(1, 2)))]
    phase = np.exp(1j*np.angle(lines[chosen]))
    rng = np.random.default_rng(428)
    n = PERIOD*CYCLES
    k = np.arange(1, ORDERS+1)
    spread = np.r_[-15:0, 1:16]
    profile = np.exp(-.5*(spread/(3.1+np.minimum(k[:, None]*.39, 10)))**2)
    profile /= np.sqrt(np.sum(profile**2, axis=1, keepdims=True))
    angle = rng.uniform(0, 2*np.pi, profile.shape)
    stereo = rng.normal(0, 1.01, profile.shape)
    carrier = profile[..., None]*np.exp(1j*np.stack((angle, angle+stereo), -1))
    bank = []
    for load, (group, (_, bands, levels)) in enumerate(zip(data, ROWS)):
        for speed, level in zip(bands, levels):
            direct, texture = spectrum(group, speed, load)
            main = np.zeros((PERIOD//2+1, 2), complex)
            main[k] = np.sqrt(direct)*phase
            side = np.zeros((n//2+1, 2), complex)
            side[k[:, None]*CYCLES+spread] = np.sqrt(texture)[:, None, :]*carrier
            core = np.fft.irfft(main, axis=0)*PERIOD/2
            grain = np.fft.irfft(side, axis=0)*n/2
            scale = level/np.sqrt(np.mean(core**2)+np.mean(grain**2))
            bank.append((speed, np.vstack((core, grain))*scale))
    peak = max(np.max(abs(b)) for _, b in bank)
    print('peak', peak, 'rows', len(bank))
    with output.open('wb') as f:
        np.array([0x4701, PERIOD, CYCLES, *[len(bands) for _, bands, _ in ROWS]], '<u2').tofile(f)
        for speed, row in bank:
            np.array([round(120*speed)], '<u2').tofile(f)
            pcm = np.round(row*24576)
            assert np.max(abs(pcm)) <= 32767
            pcm.astype('<i2').tofile(f)


if __name__ == '__main__':
    raw = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', sys.argv[1], '-ar', str(RATE),
                                   '-ac', '2', '-f', 'f32le', '-'])
    audio = np.frombuffer(raw, '<f4').reshape(-1, 2)
    if abs(len(audio)/RATE-101.54) > .08:
        raise ValueError('Time selections require the supplied 101.54 s onboard')
    build(audio, *trace(audio.mean(1)), Path('assets/sound/gibson.bin'))
