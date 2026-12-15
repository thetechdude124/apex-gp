"""Rebuild with python3 sound/tools/build-cadillac.py prototype.m4a (ffmpeg, numpy, scipy).

Only crank-synchronous spectra leave this file. No timeline, rumble, shifts,
road noise or irregular events are copied into the motor, even on overrun.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, median_filter

SR = 44100
PERIOD = 512                       # two crank revolutions
GRID = [23.33, 30, 35, 40, 45, 49, 52, 55, 58, 60, 61.5, 62.8, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73.08]
# Hand-selected windows in seconds. Exclude the perspective change at
# 232.5, brake squeal, shifts, impacts, other traffic and the flybys.
# Rows are lift, maintenance throttle and positive acceleration.
INSIDE = [
    [(10.22, 11.43), (27.05, 27.99), (40.50, 41.15), (48.94, 49.75),
     (76.25, 77.07), (104.8, 105.43), (108.15, 108.83), (128.2, 128.57),
     (130.19, 130.45), (131.65, 133.94), (159.15, 159.54), (162.27, 162.66),
     (170.35, 172.18), (190.95, 191.72), (201.1, 202.25), (222.56, 223.34)],
    [(28.08, 28.72), (29.68, 30.92), (42.61, 43.89), (50.05, 50.56),
     (78.58, 80.49), (105.83, 106.52), (107.22, 107.94), (109, 109.61),
     (134.1, 134.95), (162.69, 163.41), (172.26, 173.1), (195.35, 195.93),
     (198.96, 199.91), (204.19, 204.73), (219.31, 219.76)],
    [(13.47, 13.96), (14.33, 15.32), (15.71, 17.29), (17.71, 19.6),
     (20.21, 23.61), (32.35, 33.53), (33.96, 34.76), (35.21, 37),
     (37.43, 39.49), (44, 47.36), (47.88, 48.27), (50.78, 52.95),
     (53.43, 55.61), (56.06, 59.59), (60.19, 74.08), (80.66, 81.56),
     (82.06, 83.45), (84, 85.49), (85.96, 88.92), (89.39, 93.71),
     (94.37, 102.43), (109.75, 110.65), (111, 112.07), (112.56, 114.43),
     (115.07, 117.45), (118.08, 121.5), (122.08, 127.91), (134.99, 135.47),
     (136.1, 136.64), (137.02, 138.09), (138.56, 140.57), (141.06, 143.98),
     (144.64, 149.06), (149.67, 158.03), (164.39, 166.19), (166.66, 167.55),
     (173.2, 173.77), (174.13, 175.04), (175.64, 176.64), (177.15, 179.09),
     (179.61, 181.94), (182.51, 185.78), (186.36, 189.62), (192.55, 194.88),
     (206.43, 208.39), (209.84, 211.2), (213.11, 216.54), (225.49, 227.34),
     (227.85, 228.7), (229.23, 231.02)]]
OUTSIDE = [
    [(239.05, 239.44), (241.17, 242.15), (252.99, 253.29), (253.6, 255),
     (256.99, 257.86), (289.21, 290.64), (291.25, 291.69), (292.61, 293.4),
     (316.14, 316.52), (317.71, 318.45), (319.46, 321.23), (343.3, 343.62),
     (344.5, 345.2), (346.2, 346.64)],
    [(242.38, 243.32), (243.54, 245.48), (255.22, 256.67), (258.01, 258.67),
     (262.43, 264.04), (291.98, 292.43), (293.65, 294.03), (318.52, 319.26),
     (336.4, 341.57)],
    [(233.72, 236.98), (245.67, 246.48), (247, 247.86), (248.48, 249.37),
     (250.19, 252.67), (258.86, 261.99), (264.27, 266.21), (266.74, 268.9),
     (269.42, 272.43), (273.17, 287.1), (294.23, 296.39), (296.96, 298.64),
     (299.18, 301.44), (302.1, 306.47), (306.97, 315.86), (322.59, 324.12),
     (324.68, 325.58), (326.18, 327.52), (328.02, 330.13), (330.83, 335.52),
     (346.94, 348), (348.51, 349.29), (350.5, 350.93), (351.34, 352.7),
     (353.22, 355.23), (355.8, 358.99), (359.61, 369.25)]]


def track(pcm, start, end):
    # Spectral whitening prevents the strong 125 Hz cabin mode from pulling
    # the octave estimate down on a fast sweep through 7,500 rpm.
    t = np.arange(start, end, .01)
    freq = np.arange(31, 78 if start > 232 else 74, .05)
    if end < 12:
        freq = np.arange(32, 37, .05)
    bins = np.rint(freq[:, None] * np.arange(1, 27) * 16384 / SR).astype(int)
    results = []
    for block in np.array_split(t, 1 + len(t) // 64):
        frames = pcm[np.rint(block[:, None]*SR).astype(int) + np.arange(-2048, 2048)].mean(2)
        level = np.log1p(abs(np.fft.rfft(frames*np.hanning(4096), 16384))[:, :950] / .7)
        comb = (level - gaussian_filter1d(level, 12, axis=1))[:, bins]
        score = comb.sum(2) + .6*comb[:, :, [1, 2, 4, 6, 12]].sum(2)
        results.extend(freq[score.argmax(1)])
    return t, gaussian_filter1d(median_filter(results, 7), 1.5)


def analyse(pcm, spans):
    # Six-turn-pair Hann windows put every crank harmonic on an exact DFT
    # bin. The intervening bins measure the local contamination floor.
    frequencies, spectra = [], []
    for start, end in spans:
        t, hz = track(pcm, start, end)
        idx = np.arange(round(start*SR), round(end*SR))
        phase = np.cumsum(np.interp(idx/SR, t, hz))/SR
        centers = np.arange(3, phase[-1]-3, 1.5)
        angles = centers[:, None] + np.arange(-3*PERIOD, 3*PERIOD)/PERIOD
        pos = np.interp(angles, phase, idx)
        y = np.stack([np.interp(pos, idx, c) for c in pcm[idx].T], -1)
        f = np.fft.rfft(y*np.hanning(6*PERIOD)[None, :, None], axis=1)/(3*PERIOD)
        spectra.extend(f[:, :6*171])
        frequencies.extend(np.interp(np.interp(centers, phase, idx)/SR, t, hz))
    return np.array(frequencies), np.array(spectra).reshape(-1, 171, 6, 2)


def profile(data, hz):
    freqs, spectra = data
    near = np.argsort(abs(freqs-hz))
    # Use robust power, keeping the left/right balance of the pair. Estimate
    # the diffuse component on either side, never keeping inter-order audio.
    rows = spectra[near[:min(190, max(14, (abs(freqs-hz) < .63).sum()))]]
    tone = np.mean(np.sort(abs(rows[:, :, 0])**2, axis=0)[len(rows)//8:-len(rows)//8], 0)
    floor = np.median(abs(rows[:, :, 2:5])**2, axis=(0, 2))
    power = np.maximum(.06*tone, tone - .91*floor)
    power[0] = 0
    return power, floor


def make_bank(pcm, out):
    records = [[analyse(pcm, spans) for spans in view] for view in (INSIDE, OUTSIDE)]
    # Copy the phase of a clean loaded cycle. A single phase origin for
    # every load/speed lets strong orders interpolate without comb filtering.
    hz, spec = records[0][-1]
    near = np.where(abs(hz-68) < .75)[0]
    best = near[np.argmax(abs(spec[near, 1:22, 0].mean(2)).sum(1))]
    origin = spec[best, :, 0]
    phase = np.angle(origin.mean(1))
    stereo = .5*np.angle(origin[:, 1]*origin[:, 0].conj())
    stereo = np.clip(stereo, -.44, .44)
    hz, spec = records[1][-1]
    near = np.where(abs(hz-68) < .75)[0]
    best = near[np.argmax(abs(spec[near, 1:19, 0].mean(2)).sum(1))]
    tail_phase = np.angle(spec[best, :, 0].mean(1))
    phase = np.stack([phase-stereo, phase+stereo, tail_phase], 1)
    rng = np.random.default_rng(55)
    order = np.arange(171)[:, None]
    order_phase = rng.uniform(0, 2*np.pi, (171, 1))
    # Store the mean cycle and a pair in quadrature. The worklet moves
    # continuously through them, with more variance on the upper orders.
    def write(x):
        assert np.isfinite(x).all() and np.max(abs(x)) < 1
        np.rint(x*32767).astype('<i2').tofile(out)

    np.array([0xca01, PERIOD, len(GRID), 31], '<u2').tofile(out)
    np.rint(np.array(GRID)*100).astype('<u2').tofile(out)
    for h in GRID:
        for load in range(3):
            cabin, floor = profile(records[0][load], h)
            back, air = profile(records[1][load], h)
            if h < 49:
                # The second mic position never sees idle. Carry the relative
                # shape of the low-speed cockpit orders into that octave.
                low, _ = profile(records[0][0 if h <= 35 else 1], h)
                w = np.clip((49-h)/14, 0, 1)
                cabin = cabin*(1-w)+low*w
                back = back*(1-.75*w)+low*.75*w
            power = np.column_stack((cabin, back.mean(1)))
            # Reject subharmonic road vibration, leaving the stable engine
            # half order, and keep the narrow inlet and exhaust resonances.
            power[1] *= .6
            # Cabin resonances around 126 and 205 Hz trade prominence
            # as the V8 climbs out of the lower half of each gear.
            power[2:16, :2] *= np.array([1.17,.68,.58,1.02,.52,1.31,.62,.97,.94,.84,.69,1.5,.78,1.08])[:,None]
            power[2, :2] *= 1 + 1.65*np.exp(-((h-62.85)/1.83)**2)
            power[3, :2] *= 1.27 - .85*np.exp(-((h-63)/2.9)**2)
            power[7, :2] *= .48 + 1.8*np.exp(-((h-65.46)/.85)**2)
            power[15:28,:2] *= 1.17
            power[3, :2] *= 1.22
            # On lift and part throttle, the third and fourth half orders
            # carry more weight relative to the cabin's lowest resonance.
            if load < 2:
                power[2, :2] *= .92
                power[3, :2] *= 1.62
                power[4:7, :2] *= 1.28
            power[2, 2] *= 1.4
            power[3:10, 2] *= [1.14, 1.29, 1.18, .95, .89, .9, .82]
            var = np.column_stack((floor, air.mean(1)))
            ratio = var / (power + 1e-10)
            movement = np.minimum(.86, .18 + .011*order + .62*np.sqrt(ratio))
            movement[:7] = .091
            movement[7:14] = np.minimum(.46, movement[7:14])
            # Restore stochastic combustion energy above the tonal bass. No
            # phase, timing or dynamics from the noise floor are preserved.
            amp = np.sqrt(power + var*np.clip((order-8)/18, 0, 1)*1.22)
            amp *= np.exp(-.5*(order*h/10400)**6)
            # Match the close outlet's broad dip above the exhaust bark.
            amp[:, 2] *= np.interp(order[:, 0]*h, [600, 1200, 2200, 4000, 6800, 10500],
                                   [1, .85, .65, .7, .84, 1])
            amp[:, :2] *= np.interp(order*h, [600, 930, 1600, 3000, 8500], [1, .87, .98, 1.09, 1.23])
            if h < 40:
                amp *= np.interp(order, [0, 5, 19, 50, 120], [1, 1, .96, 1.15, 1.57])
            # Phase lag through the cabin changes with engine speed. Avoid
            # locking the upper pulses to one bright, static waveform.
            lag = (.44+np.clip(order/11, 0, 1)) * np.sin(order*1.4 + (h-62)*.46)
            lag += .47*np.cos(order*.67+(h-52)*.55+.52*load)
            cycle = amp*np.exp(1j*(phase+lag))
            modulated = cycle*movement*np.exp(1j*order_phase)
            components = [cycle*np.sqrt(1-movement**2), modulated, 1j*modulated]
            wave = np.fft.irfft(components, n=PERIOD, axis=1)*PERIOD
            # Preserve the level change on lift while avoiding big jumps
            # where a floor resonance or a sparse window skews the estimate.
            rms = np.sqrt(np.sum(wave[0]**2+.5*(wave[1]**2+wave[2]**2), axis=0)/PERIOD)
            targets = np.interp(h, [25,35,45,52,59,63,68,73.08],
                [[.022,.028,.037,.035,.042,.048,.049,.051],
                 [.031,.038,.046,.052,.058,.065,.067,.069],
                 [.047,.053,.063,.069,.078,.085,.085,.083]][load])
            gain = (targets/np.maximum(.001, rms))**.82
            gain[:2] = gain[:2].mean()
            write(wave*gain)
    # Decorrelated, combustion-coloured residual. Generate it once in crank
    # coordinates. Two offset readers selected at random avoid a loop beat.
    for i, view in enumerate(records):
        power, floor = profile(view[-1], 67)
        env = gaussian_filter1d(np.sqrt(floor.mean(1)), 1.2)
        f = np.fft.rfftfreq(31*PERIOD)*PERIOD
        env = np.interp(f, order[:, 0], env)*np.clip((f-2.8)/3.5, 0, 1)*np.clip((170-f)/35, 0, 1)
        # Allow stochastic sidebands around order peaks. Low-frequency
        # impact energy is excluded, including when pitched down to idle.
        env *= (.64+.53*np.cos(2*np.pi*f)**2)*np.minimum(1, (f/5)**2)
        if i:
            env *= np.interp(f, [2, 12, 30, 70, 120], [1, 1, .57, .68, 1])
        noise = rng.normal(size=(31*PERIOD, 2))
        noise = np.fft.irfft(np.fft.rfft(noise, axis=0)*env[:, None], axis=0)
        write(noise*(.073/noise.std()))


if __name__ == '__main__':
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-t', '370',
                                   '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'])
    with (Path(__file__).resolve().parents[2] / 'assets/sound/cadillac.bin').open('wb') as target:
        make_bank(np.frombuffer(raw, '<f4').reshape(-1, 2), target)
