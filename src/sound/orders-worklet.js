// Engine voice built from measurements of a real car.
//
// A table says how loud every half engine order is at each engine speed, on and off the throttle;
// how loud the transmission whine and its harmonics are; and how much noise lies between, band by
// band. This processor plays exactly that: one sine per order, each with a level that wanders the
// way a real one does, a whine that follows road speed, and noise shaped to the measured spectrum
// and shaken at the engine's own rate. No recorded sound is used, only the numbers.
//
// Output channels match engine-worklet.js: 0 engine, 1 (silent), 2 noise, 3 transmission, 4 (silent).
// Parameters: rpm, load, cut, finalHz (whine frequency), pitch; the others are accepted and ignored.
const TAU = Math.PI * 2;
function bandpass(f, q, sr) {
  const w = TAU * Math.min(f, sr * 0.45) / sr, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a;
  return { b0: a / a0, b2: -a / a0, a1: -2 * c / a0, a2: (1 - a) / a0, z1: 0, z2: 0 };
}
function tick(f, x) { const y = f.b0 * x + f.z1; f.z1 = -f.a1 * y + f.z2; f.z2 = f.b2 * x - f.a2 * y; return y; }

class Orders extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 1000], ['load', 0], ['cut', 0], ['gearHz', 0], ['finalHz', 0], ['drive', 0], ['pitch', 1], ['regen', 0]]
      .map(([name, defaultValue]) => ({ name, defaultValue, automationRate: 'k-rate' }));
  }
  constructor(options) {
    super();
    const v = (this.v = options.processorOptions.voice), d = v.data, sr = sampleRate;
    this.seed = 991;
    // 'stop': disposed (a processor that keeps returning true runs for ever). 'sleep' / 'wake': parked, costing nothing, until a car needs it again.
    this.port.onmessage = (e) => { if (e.data === 'stop') this.dead = true; else this.asleep = e.data === 'sleep'; };
    this.K = d.orders.length;                     // orders 0.5, 1, 1.5, ...
    this.ph = 0; this.wph = 0;
    this.theta = Float32Array.from({ length: this.K }, () => this.rnd() * TAU);
    this.wth = [0, 1.3, 2.9, 0.7];
    this.wander = new Float32Array(this.K); this.wslow = new Float32Array(this.K);
    this.amp = new Float32Array(this.K); this.ampT = new Float32Array(this.K);
    this.wh = new Float32Array(4); this.whT = new Float32Array(4); this.wwob = 0;
    this.bands = d.noiseHz.map((f) => bandpass(f, 4.2, sr)); // third-octave filters
    this.ng = new Float32Array(this.bands.length); this.ngT = new Float32Array(this.bands.length);
    this.rpm = v.rpmIdle || 3000; this.load = 0; this.cutS = 0; this.fin = 0; this.rough = 0;
    this.kR = 1 - Math.exp(-TAU * 22 / sr); this.kL = 1 - Math.exp(-TAU * 14 / sr);
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  // a row of the table at this engine speed (linear between the measured speeds, held beyond them)
  row(tab, rpm, out, scale) {
    const r = this.v.data.rpm, n = r.length;
    let i = 0; while (i < n - 2 && rpm > r[i + 1]) i++;
    const t = Math.max(0, Math.min(1, (rpm - r[i]) / (r[i + 1] - r[i]))), a = tab[i], b = tab[i + 1];
    for (let k = 0; k < out.length; k++) out[k] = (a[k] + (b[k] - a[k]) * t) * scale;
  }

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const out = outputs[0], N = out[0].length, sr = sampleRate, v = this.v, d = v.data, K = this.K;
    const rpmT = p.rpm[0], loadT = p.load[0], pitch = p.pitch[0], cut = p.cut[0] > 0.5, finT = p.finalHz[0];
    const on = Math.min(1, Math.max(0, loadT * 3));          // 0 off the throttle .. 1 on it
    // targets for this block
    const tmpA = (this.tmpA ||= new Float32Array(K)), tmpB = (this.tmpB ||= new Float32Array(K));
    this.row(d.on, this.rpm, tmpA, 1); this.row(d.off, this.rpm, tmpB, 1);
    const idle = Math.min(1, Math.max(0.25, (this.rpm - (v.rpmIdle || 3000)) / 2500 + 0.25)); // below the measured range the engine is simply quieter
    for (let k = 0; k < K; k++) this.ampT[k] = (tmpB[k] + (tmpA[k] - tmpB[k]) * on) * (cut ? 0.25 : 1) * idle;
    const w4a = (this.w4a ||= new Float32Array(4)), w4b = (this.w4b ||= new Float32Array(4));
    this.row(d.whineOn, this.rpm, w4a, 1); this.row(d.whineOff, this.rpm, w4b, 1);
    const moving = Math.min(1, finT / 200);
    for (let h = 0; h < 4; h++) this.whT[h] = (w4b[h] + (w4a[h] - w4b[h]) * on) * moving;
    const nA = (this.nA ||= new Float32Array(this.ng.length)), nB = (this.nB ||= new Float32Array(this.ng.length));
    this.row(d.noiseOn, this.rpm, nA, 1); this.row(d.noiseOff, this.rpm, nB, 1);
    for (let b = 0; b < this.ng.length; b++) this.ngT[b] = (nB[b] + (nA[b] - nB[b]) * on) * (0.35 + 0.65 * moving) * (v.noise ?? 1);
    const o0 = out[0], o1 = out[1], o2 = out[2], o3 = out[3], o4 = out[4];
    const live = v.live ?? 0.3, kW = 0.0016, kA = 0.003;

    for (let i = 0; i < N; i++) {
      this.rpm += (rpmT - this.rpm) * this.kR;
      this.fin += (finT - this.fin) * 0.004;
      const f0 = (this.rpm / 120) * pitch;                  // half-order base
      this.ph += f0 / sr; if (this.ph >= 1) this.ph -= 1;
      // ---- engine orders
      let e = 0; const base = TAU * this.ph;
      for (let k = 0; k < K; k++) {
        if ((i & 15) === 0) {
          // each order's level drifts on its own, a few times a second
          this.wander[k] += ((this.rnd() * 2 - 1) - this.wander[k]) * kW * 16;
          this.wslow[k] += (this.wander[k] - this.wslow[k]) * 0.2;
        }
        this.amp[k] += (this.ampT[k] * (1 + live * 6 * this.wslow[k]) - this.amp[k]) * kA;
        if (this.amp[k] > 1e-5 && f0 * (k + 1) < sr * 0.45) e += this.amp[k] * Math.sin(base * (k + 1) + this.theta[k]);
      }
      // ---- whine: follows road speed, its pitch never quite still, and the firing pulses cut into it
      this.wwob += ((this.rnd() * 2 - 1) - this.wwob) * 0.0006;
      this.wph += this.fin * pitch * (1 + 0.012 * this.wwob) / sr; if (this.wph >= 1) this.wph -= 1;
      const fire = Math.sin(base * 6 + this.theta[5]);        // 3rd order: once per cylinder
      let w = 0; const wb = TAU * this.wph;
      for (let h = 0; h < 4; h++) {
        this.wh[h] += (this.whT[h] - this.wh[h]) * kA;
        if (this.fin * (h + 1) < sr * 0.45) w += this.wh[h] * Math.sin(wb * (h + 1) + this.wth[h]);
      }
      w *= 1 + (v.ripple ?? 0.3) * fire;
      // ---- noise between the lines: measured band by band, and shaken at the crank's rate (it is
      // machinery and tyres, not a steady rush of air)
      const white = this.rnd() * 2 - 1; let nz = 0;
      for (let b = 0; b < this.bands.length; b++) { this.ng[b] += (this.ngT[b] - this.ng[b]) * kA; nz += tick(this.bands[b], white) * this.ng[b]; }
      this.rough += ((this.rnd() * 2 - 1) - this.rough) * 0.004;
      nz *= 1 + (v.shake ?? 0.35) * (0.6 * Math.sin(base * 3 + 1) + 0.4 * fire) + 2.5 * this.rough;
      o0[i] = e * v.gain; if (o1) o1[i] = 0; if (o2) o2[i] = nz * v.gain; if (o3) o3[i] = w * v.gain; if (o4) o4[i] = 0;
    }
    return true;
  }
}
registerProcessor('apex-orders', Orders);
