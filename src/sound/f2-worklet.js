// Mecachrome V634T. Channels 0/1 are the stereo pressure trace, 3 is
// the gearbox. All bands follow a single continuous 720 degree clock.
const TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const follow = seconds => 1 - Math.exp(-1 / (sampleRate * seconds));

// Constant-peak bandpass for turbulent induction and the short dog engagement.
// The frequencies follow engine speed or the gearbox, never track position.
class Resonator {
  constructor() { this.a = this.b = this.x = this.y = 0; }
  tune(hz, q) {
    const w = TAU * Math.min(hz / sampleRate, .4);
    const alpha = Math.sin(w) / (2 * q), k = 1 / (1 + alpha);
    this.c = alpha * k;
    this.d = 2 * Math.cos(w) * k;
    this.e = (1 - alpha) * k;
  }
  tick(input) {
    const out = this.c * (input - this.y) + this.d * this.a - this.e * this.b;
    this.y = this.x; this.x = input;
    this.b = this.a; this.a = out;
    return out;
  }
}

// Covariance on the recorded cycles measures the actual cancellation in
// each blend, including simultaneous changes of throttle and engine speed.
function covariance(a, b, n) {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += a[i] * b[i];
  return sum;
}

class Mecachrome extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 3000], ['load', 0], ['cut', 0], ['gearHz', 0], ['finalHz', 0],
      ['drive', 0], ['pitch', 1], ['regen', 0]].map(([name, defaultValue]) =>
        ({ name, defaultValue, automationRate: 'k-rate' }));
  }

  constructor({processorOptions: { bank, seed, start }}) {
    super();
    const {period, layers} = bank;
    this.period = period;
    this.layers = layers;
    this.rows = layers.flat();
    for (const [i, row] of this.rows.entries()) {
      row.index = i;
      row.gain = row.target = 0;
      row.cross ||= this.rows.map(other => covariance(row.pcm, other.pcm, 2*period)); // (the loader has normally measured these already)
      row.norm = Math.sqrt(row.cross[i]);
    }
    this.active = [];
    this.seed = seed;
    this.rpm = start.rpm;
    this.load = this.spool = start.load;
    this.angle = this.random() * .5 + .5;
    this.gear = this.final = this.gearHz = this.finalHz = this.level = 0;
    this.a = this.b = this.jitter = this.cut = 0;
    this.drift = this.offset = this.sinLow = this.cosLow = 0;
    this.ripple = this.muffledL = this.muffledR = this.recovery = this.muted = 0;
    this.muffle = follow(1 / (TAU * 850));
    this.breath = this.tick = this.blip = this.kick = 0;
    this.attack = follow(.003);
    this.kickDecay = 1 - follow(.026);
    this.blipDecay = 1 - follow(.062);
    this.airDecay = 1 - follow(.105);
    this.collector = new Resonator();
    this.body = new Resonator();
    this.air = new Resonator();
    this.dogs = new Resonator();
    this.port.onmessage = ({data}) => {
      if (data === 'stop') this.dead = true;
      if (data === 'sleep') {
        this.asleep = true;
        this.kick = this.blip = this.breath = this.tick = this.recovery = 0;
      }
      if (data === 'wake') this.asleep = false;
      if (data === 'up' || data === 'down') {
        this.recovery = 1;
        this.kick = data === 'up' ? 1 : .74;
        this.dogs.tune((data === 'up' ? 670 : 940) + 100*this.random(), 1.02);
        if (data === 'down') this.blip = 1;
      }
    };
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }

  select(rows, rpm, gain) {
    if (!gain) return;
    let i = 0;
    while (i < rows.length-2 && rpm > rows[i+1].rpm) i++;
    const a = rows[i], b = rows[i+1];
    const f = clamp((rpm - a.rpm) / (b.rpm - a.rpm));
    a.target = gain * (1-f);
    b.target = gain * f;
    this.active.push(a, b);
  }

  mix(rpm, load) {
    for (const row of this.active) row.target = 0;
    this.active.length = 0;
    const high = load > .38;
    const t = high ? (load - .38) / .62 : load / .38;
    this.select(this.layers[high ? 1 : 0], rpm, 1-t);
    this.select(this.layers[high ? 2 : 1], rpm, t);
    let rms = 0, power = 0;
    for (const a of this.active) {
      rms += a.norm * a.target;
      for (const b of this.active) power += a.cross[b.index] * a.target * b.target;
    }
    const makeup = rms / Math.sqrt(Math.max(1, power));
    for (const row of this.active) row.target *= makeup;
  }

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const [left, right, , gears] = outputs[0], n = left.length;
    const rpm = Math.min(9000, Math.max(1800, p.rpm[0])), pitch = p.pitch[0];
    const throttle = clamp(p.load[0]), load = Math.max(throttle, this.blip*.86);
    const dt = n / sampleRate;
    const warm = clamp((rpm - 3000) / 4500), idle = clamp((4200-rpm) / 1200);
    this.spool += (warm * throttle - this.spool) * (1 - Math.exp(-dt * (throttle > this.load ? 6 : 3)));
    // A short release of boost on lift, with the shift cut handled separately.
    this.breath = Math.min(1, this.breath + this.spool * Math.max(0, this.load - throttle));
    this.load = throttle;
    this.mix(rpm, load);
    const f = pitch * rpm / 20;
    this.collector.tune((.41+.354*idle)*f, 1.69+idle);
    this.body.tune(f, 2.88 + 1.8 * load);
    this.air.tune((1450 + 350 * this.spool - 540 * this.breath) * pitch, 1.44);
    const step = this.period * pitch / (120 * sampleRate);
    const dr = (rpm - this.rpm) / n;
    // Measured sideband energy, regenerated without any timed road events.
    // Keep ignition scatter continuous across render quanta and both mics.
    this.jitter += (this.random() - this.jitter) * (1 - Math.exp(-dt * 77));
    const rate = step * (1 + this.jitter * (.007 + idle*.037));
    const da = (this.random() - this.a) * (1 - Math.exp(-dt*160)) / n;
    const db = (this.random() - this.b) * (1 - Math.exp(-dt*263)) / n;
    // A slowly wandering phase broadens orders below firing frequency.
    // Filtering twice bounds the rate of drift, even at low engine speeds.
    this.drift += (this.random()-this.drift)*(1-Math.exp(-dt*139));
    this.offset += (this.drift-this.offset)*(1-Math.exp(-dt*235));
    const phi = this.offset*(1.99+warm*1.11) + .59*this.a;
    const sinLow = Math.sin(phi), cosLow = Math.cos(phi)-1;
    const ds = (sinLow-this.sinLow)/n, dc = (cosLow-this.cosLow)/n;
    const stride = 2 * this.period, mask = stride-1;
    for (const row of this.rows) {
      if (!row.gain && !row.target) continue;
      const pcm = row.pcm;
      let phase = this.angle, gain = row.gain, a = this.a, b = this.b;
      let c = this.cosLow, s = this.sinLow;
      const dg = (row.target-gain) / n;
      for (let i = 0; i < n; i++) {
        const j = Math.floor(phase), frac = phase-j, x = (2*j)&mask, y = (x+2)&mask;
        a += da; b += db; c += dc; s += ds; gain += dg;
        const g0 = gain*(1-frac), g1 = gain*frac;
        left[i] += g0*(pcm[x]+a*pcm[x+stride]+b*pcm[x+2*stride]+c*pcm[x+3*stride]+s*pcm[x+4*stride])
                 + g1*(pcm[y]+a*pcm[y+stride]+b*pcm[y+2*stride]+c*pcm[y+3*stride]+s*pcm[y+4*stride]);
        right[i] += g0*(pcm[x+1]+a*pcm[x+stride+1]+b*pcm[x+2*stride+1]+c*pcm[x+3*stride+1]+s*pcm[x+4*stride+1])
                  + g1*(pcm[y+1]+a*pcm[y+stride+1]+b*pcm[y+2*stride+1]+c*pcm[y+3*stride+1]+s*pcm[y+4*stride+1]);
        phase += rate * (this.rpm + dr*i);
      }
      row.gain = row.target;
    }
    this.a += da*n; this.b += db*n;
    this.sinLow = sinLow; this.cosLow = cosLow;
    this.angle = (this.angle + rate*n*(this.rpm+dr*(n-1)*.5)) % this.period;
    this.rpm = rpm;
    const gear = pitch*p.gearHz[0], final = pitch*p.finalHz[0];
    const dg = (gear-this.gearHz)/n, df = (final-this.finalHz)/n;
    const drive = clamp(gear/650)*clamp(final/380)*(.2+.8*clamp(Math.abs(p.drive[0])))*(.69+.31*load);
    const dl = (drive-this.level)/n, cut = clamp(p.cut[0]);
    // Pressure in the common collector and asymmetric pulse trains from
    // the two banks. Modulate the excitation with the measured pulse.
    const rumble = (.093+.089*warm+.038*load)*(1-.14*idle);
    const rasp = (.12+.03*load+.098*this.breath)*(1-.23*idle);
    const airLevel = (.003 + .006*warm + .011*load)*(1-.92*idle);
    // The upper partials soften immediately after engagement, then return
    // with boost. Keep the output-shaft tones independent of that change.
    const muted = clamp(.65*(1-this.spool) + .57*this.recovery + .13*idle);
    const dm = (muted-this.muted) / n;
    this.recovery *= Math.exp(-dt*4.2);
    for (let i = 0; i < n; i++) {
      this.cut += this.attack*(cut-this.cut);
      const noise = this.random();
      const pulse = Math.min(1, Math.abs(left[i])/4900);
      const body = this.collector.tick(noise) * rumble
        + this.body.tick(this.random()*(.56+1.4*pulse))*rasp;
      const hiss = this.air.tick(this.random()) * (airLevel + .026*this.breath);
      const gain = 1.63*(1-.59*this.cut)*(1+.06*this.blip);
      // A short pressure tail falls away in the ignition cut. On overrun
      // the exhaust pulses have a rougher edge and the compressor unloads.
      this.ripple += (noise-this.ripple)*.094;
      const pressure = gain * (body+hiss + this.ripple*(.002+.015*this.cut+.007*this.blip));
      const l = gain/32768 * left[i] + pressure;
      const r = gain/32768 * right[i] + .962*pressure + .018*hiss;
      this.muffledL += (l-this.muffledL)*this.muffle;
      this.muffledR += (r-this.muffledR)*this.muffle;
      this.muted += dm;
      left[i] = l + this.muted*(this.muffledL-l);
      right[i] = r + this.muted*(this.muffledR-r);
      this.level += dl;
      this.gearHz += dg; this.finalHz += df;
      this.gear = (this.gear + this.gearHz / sampleRate) % 1;
      this.final = (this.final + this.finalHz / sampleRate) % 1;
      this.tick += (this.kick-this.tick)*this.attack;
      const dogs = this.tick > .0001 ? this.dogs.tick(noise)*.234*this.tick : 0;
      gears[i] = dogs + this.level*(1-.71*this.cut)*(.0082*Math.sin(TAU*this.gear)
        + .0043*Math.sin(TAU*this.final) + .0021*Math.sin(2*TAU*this.final+.43));
      this.kick *= this.kickDecay;
      this.blip *= this.blipDecay;
      this.breath *= this.airDecay;
    }
    return true;
  }
}
registerProcessor('apex-f2', Mecachrome);
