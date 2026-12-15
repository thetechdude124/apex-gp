// Stereo engine on channels 0/1, transmission on 3. Each recording is
// indexed by crank angle so even a fast blip stays in phase across bands.
const TAU = 2 * Math.PI;
const GAIN = 2.31;
const clamp = x => Math.max(0, Math.min(1, x));

// Peak amplitude of the rising line in the onboard spectrogram, in 25 Hz
// steps from 625 to 1350 Hz. The casing sings especially strongly at 875 Hz.
const WHINE = [.009, .023, .039, .008, .011, .029, .032, .028, .04, .046, .062,
  .034, .011, .015, .028, .026, .045, .039, .033, .033, .027, .015, .036,
  .022, .037, .047, .044, .029, .021, .018];
function resonance(hz) {
  const x = Math.max(0, Math.min(WHINE.length - 1, (hz - 625) / 25));
  const i = Math.floor(x);
  return WHINE[i] + ((WHINE[i + 1] ?? WHINE[i]) - WHINE[i]) * (x - i);
}

// Four-point cubic interpolation keeps the high orders clear when the audio
// device runs at a different rate, or the car passes the trackside microphone.
function cubic(pcm, i, a, b, c, f) {
  const x = pcm[a], y = pcm[i], z = pcm[b], w = pcm[c];
  return y + .5 * f * (z - x + f * (2*x - 5*y + 4*z - w + f * (3*(y - z) + w - x)));
}

function weights(rows, hz, level, correlation = .56) {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1].hz < hz) i++;
  const lo = rows[i], hi = rows[i + 1];
  const angle = clamp((hz - lo.hz) / (hi.hz - lo.hz)) * Math.PI / 2;
  // Neighbouring RPM bands share about 56% of their power after alignment.
  const gain = level / Math.sqrt(1 + correlation * Math.sin(2 * angle));
  lo.target = hz < hi.hz ? gain * Math.cos(angle) : 0;
  hi.target = gain * Math.sin(angle);
}

// Whole-cycle offsets in one recording are more correlated than adjacent
// RPM bands. Compensate only for the uncorrelated part of the linear fade,
// or every random change of read position gives the bass a short boost.
const fadeGain = (t, correlation) => 1 / Math.sqrt(1 - 2 * (1 - correlation) * t * (1 - t));

class Falke extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 2900], ['load', 0], ['cut', 0], ['gearHz', 0], ['finalHz', 0],
      ['drive', 0], ['pitch', 1], ['regen', 0]]
      .map(([name, defaultValue]) => ({ name, defaultValue, automationRate: 'k-rate' }));
  }
  constructor({ processorOptions: { bank, voice, start, seed } }) {
    super();
    this.bank = bank;
    this.v6 = voice.onboard.model === '296';
    this.coherence = this.v6 ? .82 : .69;
    this.gain = this.v6 ? 2.06 : GAIN;
    this.seed = seed;
    const prepare = row => ({
      ...row, weight: 0, target: 0, fade: 0, skip: 0,
      untilFade: row.frames * .57,
      offset: Math.floor(this.random() * row.frames / bank.period) * bank.period,
    });
    this.pull = bank.pull.map(prepare);
    this.lift = bank.lift.map(prepare);
    this.bands = [...this.pull, ...this.lift];
    // The 296 shifts around 66 cycles/s and the RSR around 78.
    this.hzPerRpm = voice.onboard.cyclesAtLimit / voice.rpmMax;
    this.hz = start.rpm * this.hzPerRpm;
    this.angle = this.mesh = this.final = this.gearHz = this.finalHz = 0;
    this.level = this.torque = this.ripple = this.cut = 0;
    this.shift = null;
    this.kCut = 1 - Math.exp(-1 / (.004 * sampleRate));
    this.port.onmessage = ({ data }) => {
      if (data === 'stop') this.dead = true;
      if (data === 'sleep') { this.asleep = true; this.shift = null; }
      if (data === 'wake') this.asleep = false;
      if (data === 'up' || data === 'down') {
        this.shift = bank[data];
        this.time = 0;
      }
    };
  }

  random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  read(row, offset, gain, end, rate, dh, left, right) {
    const { pcm, frames } = row, n = left.length;
    let pos = this.angle + offset;
    const delta = (end - gain) / n;
    for (let i = 0; i < n; i++) {
      if (pos >= frames) pos -= frames;
      const index = Math.floor(pos), f = pos - index;
      const j = 2 * index, a = j ? j - 2 : pcm.length - 2;
      const b = j + 2 < pcm.length ? j + 2 : 0, c = b + 2 < pcm.length ? b + 2 : 0;
      gain += delta;
      left[i] += gain * cubic(pcm, j, a, b, c, f);
      right[i] += gain * cubic(pcm, j+1, a+1, b+1, c+1, f);
      pos += rate * (this.hz + i * dh);
    }
  }

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const [left, right, , gears] = outputs[0], n = left.length;
    const load = clamp(p.load[0]), pitch = p.pitch[0], cut = p.cut[0];
    const hz = Math.max(15, Math.min(84, p.rpm[0] * this.hzPerRpm));
    const gear = p.gearHz[0] * pitch, final = p.finalHz[0] * pitch;
    const moving = clamp(gear / 350) * clamp(final / 420);
    const drive = moving * (.25 + .75 * clamp(Math.abs(p.drive[0])));
    // In the 296 the coasting 1.36/2.72/4.09 kHz triplet follows
    // the wheels. The much louder 875 Hz peak follows the engine.
    const target = this.v6
      ? drive * (.006 + .004 * Math.exp(-(((p.finalHz[0] - 1360) / 195) ** 2))) * (1.2 - .46 * load)
      : drive * resonance(p.finalHz[0]) * (.58 + .42 * load);
    const step = this.bank.period * pitch / sampleRate;
    const dh = (hz - this.hz) / n, df = (final - this.finalHz) / n;
    const dg = (gear - this.gearHz) / n, dl = (target - this.level) / n;
    const dt = (drive - this.torque) / n;
    for (const row of this.bands) row.target = 0;
    // The V6 banks share phase even across throttle states. Compensate
    // for that common component, particularly at half throttle.
    if (this.v6) {
      const angle = load * Math.PI / 2;
      const gain = 1 / Math.sqrt(1 + .56 * Math.sin(2 * angle));
      weights(this.pull, hz, gain * Math.sin(angle), .64);
      weights(this.lift, hz, load === 1 ? 0 : gain * Math.cos(angle), .67);
    } else {
      weights(this.pull, hz, Math.sqrt(load));
      weights(this.lift, hz, Math.sqrt(1 - load));
    }
    const idle = clamp((46 - hz) / 19) * (1 - load);
    // Keep the idle slightly uneven. The speed of the transaxle is unaffected.
    this.ripple += (this.random() * 2 - 1 - this.ripple) * .055;
    const rate = step * (1 + this.ripple * (.0018 + idle * .064));
    const advance = rate * n * (this.hz + .5 * (n - 1) * dh);
    const scale = this.gain / 32768;
    for (const row of this.bands) {
      if (!row.weight && !row.target) continue;
      // At a sustained RPM the engine texture would repeat every few tenths
      // of a second. Crossfade to another whole crank cycle before it can
      // recur. Both stereo channels share the same read heads and gains.
      row.untilFade -= advance;
      if (row.untilFade > 0) {
        this.read(row, row.offset, row.weight, row.target, rate, dh, left, right);
      } else {
        const period = this.bank.period;
        if (!row.fade) {
          row.skip = Math.round((.2 + .6 * this.random()) * row.frames / period) * period;
        }
        const a = row.fade, b = Math.min(1, a + n / (.079 * sampleRate));
        const from = row.weight * fadeGain(a, this.coherence);
        const to = row.target * fadeGain(b, this.coherence);
        const next = (row.offset + row.skip) % row.frames;
        this.read(row, row.offset, from * (1-a), to * (1-b), rate, dh, left, right);
        this.read(row, next, from * a, to * b, rate, dh, left, right);
        row.fade = b;
        if (b === 1) {
          row.offset = next;
          row.untilFade = row.frames * (.34 + .37 * this.random());
          row.fade = 0;
        }
      }
      row.weight = row.target;
    }
    this.angle += advance;
    // Advance *all* loops by whole turns, including those currently inaudible.
    const period = this.bank.period;
    if (this.angle >= period) {
      const turns = Math.floor(this.angle / period) * period;
      this.angle -= turns;
      for (const row of this.bands) row.offset = (row.offset + turns) % row.frames;
    }
    this.hz = hz;
    for (let i = 0; i < n; i++) {
      this.cut += (cut - this.cut) * this.kCut;
      const gain = scale * (1 - .74 * this.cut);
      left[i] *= gain;
      right[i] *= gain;
      if (this.shift) {
        const j = 2 * Math.floor(this.time), pcm = this.shift.pcm;
        const f = this.time % 1;
        left[i] += scale * (pcm[j] + f * (pcm[j + 2] - pcm[j]));
        right[i] += scale * (pcm[j + 1] + f * (pcm[j + 3] - pcm[j + 1]));
        this.time += 44100 * pitch / sampleRate;
        if (this.time >= this.shift.frames - 1) this.shift = null;
      }
      this.gearHz += dg;
      this.finalHz += df;
      this.level += dl;
      this.mesh = (this.mesh + this.gearHz / sampleRate) % 1;
      this.final = (this.final + this.finalHz * (1 + .003 * this.ripple) / sampleRate) % 1;
      const a = this.final * TAU;
      const whine = this.level * (1 + this.ripple * .65) * Math.sin(a);
      this.torque += dt;
      if (this.v6) {
        const teeth = this.level * (.77 * Math.sin(2*a + .32) + .48 * Math.sin(3*a + .7)
          + .31 * Math.sin(this.mesh * TAU));
        gears[i] = this.gain * (whine + teeth) * (1 - .82 * this.cut);
        continue;
      }
      const teeth = this.torque * (.009 * Math.sin(2*a + .7) + .005 * Math.sin(3*a + .4)
        + .0035 * Math.sin(4*a) + .004 * Math.sin(this.mesh * TAU));
      gears[i] = GAIN * (whine + teeth) * (1 - .81 * this.cut);
    }
    return true;
  }
}
registerProcessor('apex-falke', Falke);
