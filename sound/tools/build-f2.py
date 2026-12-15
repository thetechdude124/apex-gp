"""Extract crank-synchronous stereo cycles from f2.m4a. Requires ffmpeg, numpy, scipy.

python3 sound/tools/build-f2.py /path/to/f2.m4a
The recording is only a build input. No road-time waveform or event is shipped.
"""
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import signal, ndimage
from scipy.interpolate import CubicSpline

RATE, PERIOD = 44100, 512
# Interior of each run, in seconds, with approximate RPM at each end.
# Avoid shifts, the stationary field around the start, and the kerbs
# (particularly the bursts at 672.6, 836.6 and 849.8 seconds).
IDLE = (62.57, 64.62, 2930, 2930)
PULL = [
    (740.39, 741.99, 5000, 6830), (846.10, 846.87, 5100, 6050),
    (837.03, 838.14, 5350, 6000), (632.51, 633.11, 5900, 6240),
    (819.89, 821.94, 6080, 6800), (625.08, 626.78, 6780, 7900),
    (87.5, 88.68, 6830, 8100), (89.37, 91.58, 7060, 8520),
    (92.28, 98.37, 7440, 8670), (99.12, 101.13, 7400, 7570),
    (310.36, 312.48, 7050, 8490), (656.83, 658.69, 7180, 8500),
    (659.4, 663.34, 7440, 8640), (663.98, 666.03, 7390, 7610),
    (637.06, 637.91, 7960, 8500), (638.28, 642.65, 7370, 8580),
]
# Lower dynamic range and slowly changing pitch around corner apexes.
# Pedal travel isn't recorded, so the middle row is a light-load estimate.
HOLD = [
    (739.9, 740.36, 4760, 5020), (723.8, 724.28, 5170, 5310),
    (837.4, 837.94, 5520, 5720), (631.36, 632.43, 5900, 5980),
    (670.66, 671.83, 6230, 6160), (721.33, 722.13, 6400, 6380),
    (842.07, 843.78, 6460, 6440), (655.15, 656.29, 7150, 7000),
]
LIFT = [
    (1117.61, 1118.17, 4080, 3860), (178.49, 179.84, 4700, 4440),
    (1116.66, 1117.31, 5690, 4910), (738.02, 738.68, 5980, 5270),
    (844.19, 844.61, 6200, 5380), (386.79, 387.44, 6620, 5440),
    (669.77, 670.44, 7110, 6300), (667.95, 668.39, 7360, 6650),
    (629.14, 629.8, 7410, 6450), (102.05, 102.39, 7380, 6560),
    (666.36, 667.04, 7560, 7020), (1114.14, 1114.41, 7660, 7140),
    (456.34, 456.65, 8020, 7650),
]


def extract(audio, span):
    """Fit half-order pitch, then analyse in crank angle to remove chirp."""
    a, b, start, end = span
    x = audio[round((a-.11)*RATE):round((b+.11)*RATE)]
    times = np.arange(.07, len(x)/RATE-.065, .01)
    frames = x[(times[:, None]*RATE).astype(int)+np.arange(-1792, 1792)].mean(axis=2)
    spectral = np.log1p(abs(np.fft.rfft(frames*np.hanning(3584), 16384))[:, :1260])
    spectral -= ndimage.uniform_filter1d(spectral, 24, axis=1)
    # Weighted harmonic comb. The V6 fires six times in 720 degrees.
    grid = np.arange(min(start,end)-580, max(start,end)+570, 6)
    score = np.zeros((len(times), len(grid)))
    for n in range(1, 39):
        bins = np.rint(grid*n/120*16384/RATE).astype(int)
        score += spectral[:, bins] * (2.8 if n == 6 else 1)
    anchor = np.interp(times, [.11, b-a+.11], [start, end])
    score -= ((grid-anchor[:, None])/278)**2
    pitch = grid[ndimage.gaussian_filter1d(score, 1.9, axis=0).argmax(1)]
    rpm = ndimage.gaussian_filter1d(ndimage.median_filter(pitch.astype(float), 7), 2)
    phase = np.cumsum(np.interp(np.arange(len(x))/RATE, times, rpm))/(120*RATE)
    # Overlapping eight-cycle Hann windows. Integer lobes contain the
    # coherent part. Estimate contamination from both flanks of each lobe.
    centers = np.arange(4.5, phase[-1]-4, 1.5)
    angles = centers[:, None]+np.arange(-4*PERIOD, 4*PERIOD)/PERIOD
    clean = signal.sosfiltfilt(signal.butter(6, [42, 6400], fs=RATE, btype='bandpass', output='sos'), x, axis=0)
    cycles = CubicSpline(phase, clean)(angles)
    sp = np.fft.rfft(cycles*np.hanning(8*PERIOD)[None, :, None], axis=1)/(2*PERIOD)
    ix = 8*np.arange(1, 97)
    tones = sp[:, ix]
    floor = (abs(sp[:, ix-3])+abs(sp[:, ix+3]))*.5
    return np.interp(centers, phase, np.interp(np.arange(len(x))/RATE,times,rpm)), tones, floor


def measure(audio, spans, targets):
    speeds, tones, neighbors = [np.concatenate(col) for col in zip(*(extract(audio,s) for s in spans))]
    result = []
    for rpm in targets:
        i = np.argsort(abs(speeds-rpm))
        sel = i[:max(6, min(88, np.sum(abs(speeds-rpm)<155)))]
        # A median over several windows rejects isolated impacts even when
        # a short pulse happens to have energy directly on an engine order.
        amp = np.median(abs(tones[sel]), axis=0)
        noise = np.median(neighbors[sel], axis=0)
        power = np.maximum(0, amp**2 - 1.16*noise**2)
        level = np.sqrt(power)
        level *= np.clip((amp/(noise+.00001)-1)/.75, 0, 1)
        # No subharmonic rumble. Only retain the once-per-rev component
        # below 100 Hz if it stands above the local floor on both channels.
        level[0] = 0
        if rpm < 4700:
            level[1:4] *= .22
        if rpm == 3000:
            # The energy around the fifth half-order spreads across
            # neighbouring bins at idle. Recover its weaker shoulder.
            level[4] = np.maximum(level[4], level[5]*.172)
        # Matched pressure cycles for stereo phase, referenced to the pull
        # at peak power. Preserve the inter-microphone delay separately.
        j = sel[np.argmax(np.sum(abs(tones[sel, 5]),axis=1))]
        diff = np.angle(np.sum(tones[sel,:,1]*tones[sel,:,0].conj(),axis=0))
        # Measure stochastic pressure changes separately from mean level.
        # Only synthesise variation on lines which survived the comb.
        scatter = np.median(abs(abs(tones[sel])-amp),axis=0).mean(axis=1)
        spread = np.minimum(.52, scatter/(amp.mean(axis=1)+.0001))
        spread[:5] = 0
        spread[5] = min(spread[5], .052)
        result.append((rpm, level, np.angle(tones[j,:,0]), diff, spread))
        print('%4d rpm  measured %4d  %3d windows  %5.1f dB   orders 2/3/6/12/19/24:' %
              (rpm, speeds[sel].mean(), len(sel), 10*np.log10(np.sum(power)/4)),
              np.round(20*np.log10(.00001+level[[1,2,5,11,18,23],0])).astype(int))
    return result


def build(path):
    pcm = subprocess.check_output(['ffmpeg','-v','error','-i',path,'-t','1119',
                                   '-ac','2','-ar',str(RATE),'-f','f32le','-'])
    audio = np.frombuffer(pcm, dtype='<f4').reshape(-1,2)
    idle = measure(audio, [IDLE], [3000])
    pull = measure(audio, PULL, [5000,5400,5800,6200,6600,6900,7200,7500,7750,8000,8250,8500,8750])
    hold = measure(audio, HOLD, [4800,5200,5600,5900,6200,6450,7050])
    lift = measure(audio, LIFT, [3950,4500,5000,5450,5900,6300,6700,7100,7450,7900])
    banks = {'lift':idle+lift, 'hold':idle+hold, 'pull':idle+pull}
    # Two quadrature components excite different groups of harmonics.
    # Randomising them in time never replays a piece of track audio.
    signs = np.random.default_rng(634).choice([-1., 1.], (2,96,1))
    target = Path(__file__).resolve().parents[2]/'assets/sound/f2.bin'
    with target.open('wb') as fp:
        np.array([0xf202, PERIOD, *map(len,banks.values())],'<u2').tofile(fp)
        for name,strength,reference in [('lift', .067, .051), ('hold', .083, .069), ('pull', .105, .092)]:
            bank = banks[name]
            # Smooth the measured envelope across narrow recording notches.
            amps = np.stack([row[1] for row in bank])
            amps = ndimage.gaussian_filter1d(amps, .51, axis=0, mode='nearest')
            for i, (rpm, _, _, diff, spread) in enumerate(bank):
                amp = amps[i] if i else idle[0][1]
                # Retain the stronger bank alternation on the lower part
                # of a pull and the softer harmonics on a closed throttle.
                amp = amp.copy()
                if name == 'lift' and i:
                    amp[11:] *= .7
                if name == 'hold' and i:
                    amp[1] *= 1 + .52*np.exp(-((rpm-6450)/330)**2)
                if name == 'pull' and i:
                    amp[[8,11]] *= 1 + .57*np.clip((6600-rpm)/1250,0,1)
                phase = pull[-2][2][:,None]+np.stack([np.zeros_like(diff),np.clip(diff,-.42,.42)],axis=1)
                # Shared harmonic phase ensures linear interpolation cannot
                # null the firing note on load changes or between RPM bands.
                rms = np.sqrt(np.sum(amp**2)/4)
                gain = .052 if i==0 else strength*(.68+.32*np.clip((rpm-4000)/4000,0,1))
                # Preserve the rise in recorded pressure towards the
                # limiter while compressing individual narrow resonances.
                if i:
                    gain *= np.clip((rms/reference)**.44, .82, 1.135)
                amp = amp*gain/max(rms, .001)
                bins = amp*np.exp(1j*phase)
                # The lower lines spread out considerably more than the
                # firing order. Rotate just this part in the worklet so its
                # energy is independent of the instantaneous phase offset.
                low = bins.copy()
                low[5:] = 0
                modes = [bins, *(bins*1j*s*spread[:, None] for s in signs), low, low*1j]
                wave = np.fft.irfft(np.pad(modes, ((0,0),(1,0),(0,0))), PERIOD, axis=1)*PERIOD*.5
                assert np.max(abs(wave)) < .95
                np.array([rpm],'<u2').tofile(fp)
                np.rint(wave*32767).astype('<i2').tofile(fp)


if __name__ == '__main__':
    build(sys.argv[1])
