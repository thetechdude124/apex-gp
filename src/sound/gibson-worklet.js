// GK428. The same 720-degree pressure waveform runs through every RPM
// and load blend. Only the high-order sidebands get a new read position.
// Channels 0/1 are the engine, 3 is the independently driven gearbox.
const TAU = 2 * Math.PI;
const clamp = x => Math.max(0, Math.min(1, x));
const scale = .72 / 24576;

function weights(rows, rpm, gain) {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1].rpm < rpm) i++;
  const a = rows[i], b = rows[i + 1];
  const t = clamp((rpm - a.rpm) / (b.rpm - a.rpm));
  a.target = gain * (1 - t);
  b.target = gain * t;
}

function cubic(pcm, j, f) {
  const mask = pcm.length - 1;
  const a = pcm[(j - 2) & mask], b = pcm[j & mask], c = pcm[(j + 2) & mask], d = pcm[(j + 4) & mask];
  return b + .5 * f * (c - a + f * (2*a - 5*b + 4*c - d + f * (3*(b - c) + d - a)));
}

class Gibson extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 2800], ['load', 0], ['cut', 0], ['gearHz', 0], ['finalHz', 0],
      ['drive', 0], ['pitch', 1], ['regen', 0]]
      .map(([name, defaultValue]) => ({ name, defaultValue, automationRate: 'k-rate' }));
  }

  constructor({ processorOptions: { bank, seed, start } }) {
    super();
    this.seed = seed;
    this.period = bank.period;
    this.cycles = bank.cycles;
    const prepare = band => ({ ...band, gain: 0, target: 0 });
    this.lift = bank.lift.map(prepare);
    this.part = bank.part.map(prepare);
    this.pull = bank.pull.map(prepare);
    this.rows = [...this.lift, ...this.part, ...this.pull];
    this.position = this.random() * this.cycles * this.period;
    this.rate = this.period * start.rpm * start.pitch / (120 * sampleRate);
    this.offset = this.next = this.fade = this.until = 0;
    this.ripple = this.cut = this.shift = this.time = 0;
    this.noise = this.ringA = this.ringB = 0;
    this.wa = 2 * .995 * Math.cos(TAU * 1655 / sampleRate);
    this.wb = 2 * .994 * Math.cos(TAU * 1880 / sampleRate);
    this.prevA = this.prevB = 0;
    this.mesh = this.final = this.gearHz = this.finalHz = this.torque = 0;
    this.smoothing = 1 - Math.exp(-146 / sampleRate);
    this.port.onmessage = ({ data }) => {
      if (data === 'stop') this.dead = true;
      if (data === 'wake' || data === 'sleep') this.asleep = data === 'sleep';
      if (data === 'up' || data === 'down') {
        this.shift = data === 'up' ? 1 : -1;
        this.time = 0;
      }
    };
  }

  random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const [left, right, , transmission] = outputs[0], n = left.length;
    const rpm = Math.max(2200, Math.min(9300, p.rpm[0]));
    const load = clamp(p.load[0]), pitch = p.pitch[0], cut = clamp(p.cut[0]);
    const low = clamp((4400 - rpm) / 1600);
    // Slightly irregular firing under load. Keep the mean pitch on the
    // telemetry trace and vary only the engine, never road speed.
    this.ripple += (2 * this.random() - 1 - this.ripple) * Math.min(1, n / sampleRate * 55);
    const rate = this.period * rpm * pitch / (120 * sampleRate) * (1 + (.011 + low * (1 - load) * .016) * this.ripple);
    const dr = (rate - this.rate) / n;
    const advance = n * this.rate + .5 * n * (n - 1) * dr;

    // Unlike sample loops, the adjacent spectra share a phase basis,
    // including their stereo image. Linear weights preserve shared orders.
    for (const row of this.rows) row.target = 0;
    const full = clamp((load - .42) / .58);
    const coast = clamp(1 - load / .42);
    weights(this.lift, rpm, coast * (1 - .33 * low));
    weights(this.part, rpm, (1 - full - coast) * (1 - .32 * low));
    weights(this.pull, rpm, full * (1 - .26 * low));

    // Sidebands are decorrelated at widely separated whole cycles. Change
    // offsets *before* one revolution through the texture, at equal power.
    if (this.until <= 0 && this.fade === 0) {
      const jump = Math.floor(this.cycles * (.25 + .5 * this.random()));
      this.next = (this.offset + jump * this.period) % (this.cycles * this.period);
      this.until = this.period * (8 + 9 * this.random());
    }
    const fade = this.next === this.offset ? 0 : Math.min(1, this.fade + advance / (5 * this.period));
    const a = Math.cos(this.fade * Math.PI / 2), b = Math.sin(this.fade * Math.PI / 2);
    const da = (Math.cos(fade * Math.PI / 2) - a) / n, db = (Math.sin(fade * Math.PI / 2) - b) / n;
    for (const row of this.rows) {
      if (!row.gain && !row.target) continue;
      const { core, grain } = row;
      const dg = (row.target - row.gain) / n;
      let pos = this.position, gain = row.gain;
      for (let i = 0; i < n; i++) {
        const x = Math.floor(pos), j = 2 * x, f = pos - x;
        const u = j + 2 * this.offset, v = j + 2 * this.next;
        const ca = a + i * da, cb = b + i * db;
        gain += dg;
        left[i] += gain * (cubic(core,j,f) + ca*cubic(grain,u,f) + (cb ? cb*cubic(grain,v,f) : 0));
        right[i] += gain * (cubic(core,j+1,f) + ca*cubic(grain,u+1,f) + (cb ? cb*cubic(grain,v+1,f) : 0));
        pos += this.rate + i * dr;
      }
      row.gain = row.target;
    }
    this.position = (this.position + advance) % (this.period * this.cycles);
    this.rate = rate;
    this.until -= advance;
    this.fade = fade;
    if (fade === 1) { this.offset = this.next; this.fade = 0; }

    // Final-drive pitch follows the wheels through the ignition cut. The
    // second mesh changes with gear and is quieter than the V8's own howl.
    const gear = p.gearHz[0] * pitch, final = p.finalHz[0] * pitch;
    const moving = clamp(gear / 400) * clamp(final / 440);
    const torque = moving * (.24 + .76 * clamp(Math.abs(p.drive[0])));
    const dg = (gear - this.gearHz) / n, df = (final - this.finalHz) / n;
    const dt = (torque - this.torque) / n;
    for (let i = 0; i < n; i++) {
      this.cut += (cut - this.cut) * this.smoothing;
      this.gearHz += dg;
      this.finalHz += df;
      this.torque += dt;
      this.mesh = (this.mesh + this.gearHz / sampleRate) % 1;
      this.final = (this.final + this.finalHz / sampleRate) % 1;
      const phase = this.final * TAU;
      let whine = this.torque * (1 - .77 * this.cut) * (
        .009 * Math.sin(phase) + .004 * Math.sin(2 * phase + .4) +
        .011 * Math.sin(this.mesh * TAU + .12 * Math.sin(phase)));
      let g = scale * (1 - .754 * this.cut);
      let hit = 0;
      if (this.shift) {
        // Dog engagement and the short torque recovery. No recorded knocks.
        const t = this.time, up = this.shift > 0;
        const decay = Math.exp(-t * 32) * Math.min(1, t * 400);
        hit = decay * (this.random() - .5);
        whine += .06 * decay * Math.sin(TAU*t*((up ? 178 : 155) - 600*t)) + .024 * hit;
        g *= 1 + (up ? .16 : .12) * Math.sin(Math.PI * t / .116);
        this.time += pitch / sampleRate;
        if (this.time >= .116) this.shift = 0;
      }
      left[i] *= g;
      right[i] *= g;
      // Narrow fixed peaks around 1.66 and 1.88 kHz stay in place
      // through the gear changes. Excite the case with the engine's
      // own upper orders and a brief engagement pulse.
      const mono = (left[i] + right[i]) * .5;
      const force = this.torque * (mono - this.noise) * .0061 + hit * .0035;
      this.noise = mono;
      const a = this.wa * this.ringA - .990025 * this.prevA + force;
      const b = this.wb * this.ringB - .988036 * this.prevB + force;
      this.prevA = this.ringA; this.ringA = a;
      this.prevB = this.ringB; this.ringB = b;
      transmission[i] = whine + a + b;
    }
    return true;
  }
}
registerProcessor('apex-gibson', Gibson);
