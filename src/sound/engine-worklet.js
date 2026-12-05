// Engine voice, computed sample by sample.
//
// Nothing here is a recording or a wavetable. The crank turns; every cylinder throws a pressure
// pulse into its bank's exhaust when its turn in the firing order comes; the pulses run down a
// pipe that rings at its own fixed frequencies; a turbo, where there is one, smooths them. The
// intake, the valvetrain, the gearbox and the turbo are modelled alongside, and each leaves on its
// own output channel so that the mix can be different for every camera position:
//
//   channel 0  exhaust       1  intake       2  engine mechanical       3  transmission (gear whine,
//   electric motor)          4  turbo (compressor whistle, rush of air, blow-off or flutter)
//
// Parameters (all k-rate, smoothed here):
//   rpm      crank speed            load     0..1 throttle
//   cut      1 while the ignition is cut (upshift, limiter)
//   gearHz   tooth-mesh frequency of the engaged gear pair, 0 in neutral
//   finalHz  tooth-mesh frequency of the final drive (follows road speed, not the gear)
//   drive    -1..1 torque through the gearbox (negative on the overrun)
//   pitch    Doppler factor, 1 when the listener travels with the car
//   regen    0..1 electric motor harvesting under braking
//
// The voice (firing order, pipes, resonances, ...) arrives as processorOptions.voice; see voices.js.
const TAU = Math.PI * 2;

function bandpass(f, q, sr) {
  const w = TAU * Math.min(f, sr * 0.45) / sr, a = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + a;
  return { b0: a / a0, b2: -a / a0, a1: -2 * c / a0, a2: (1 - a) / a0, z1: 0, z2: 0 };
}
function tick(f, x) { const y = f.b0 * x + f.z1; f.z1 = -f.a1 * y + f.z2; f.z2 = f.b2 * x - f.a2 * y; return y; }
const pole = (hz, sr) => 1 - Math.exp(-TAU * hz / sr);

class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 1000], ['load', 0], ['cut', 0], ['gearHz', 0], ['finalHz', 0], ['drive', 0], ['pitch', 1], ['regen', 0]]
      .map(([name, defaultValue]) => ({ name, defaultValue, automationRate: 'k-rate' }));
  }

  constructor(options) {
    super();
    this.seed = 22222;
    // 'stop': disposed (a processor that keeps returning true runs for ever). 'sleep' / 'wake': parked, costing nothing, until a car needs it again.
    this.port.onmessage = (e) => { if (e.data === 'stop') this.dead = true; else this.asleep = e.data === 'sleep'; };
    this.setup(options.processorOptions.voice);
  }

  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  setup(v) {
    const sr = sampleRate;
    this.v = v; v.h = v.h || {};
    const n = (this.n = v.cyl.length);
    this.off = Float32Array.from(v.cyl, (c) => c[0] / 720);
    this.bank = Uint8Array.from(v.cyl, (c) => c[1]);
    this.cg = Float32Array.from(v.cyl, (c) => c[2] ?? 1);        // each cylinder's own strength: no two are alike
    this.runner = Float32Array.from(v.cyl, (c) => (c[3] ?? 0) / 1000); // header length, as seconds of travel
    this.lastP = new Float32Array(n).fill(1);
    this.amp = new Float32Array(n); this.wid = new Float32Array(n).fill(v.pulse.width); this.nz = new Float32Array(n);
    this.tk = new Float32Array(n); this.drift = new Float32Array(n); this.nzB = 0;
    // how strongly each cylinder reaches the listener through the structure: very unequal (some are right next to the ear, some at the far end)
    this.bw = Float32Array.from(v.cyl, (c, i) => [1.7, 0.35, 1.15, 0.5, 1.45, 0.8, 0.3, 1.25, 0.6, 1.5][i % 10]); this.bodyLp = 0; this.bodyLp2 = 0; this.bodyDc = 0; this.bodyPrev = 0;
    this.ph = 0;
    // exhaust pipes: one per bank (a delay line whose open end reflects the pulse back inverted)
    const L = 4096;
    this.pipe = [new Float32Array(L), new Float32Array(L)];
    this.pipeD = v.ex.pipeMs.map((ms) => Math.max(2, Math.min(L - 2, Math.round(ms * sr / 1000))));
    this.pipeLp = [0, 0]; this.pw = 0;
    this.pipeK = pole(v.ex.pipeLp ?? 2600, sr); this.bodyK = pole(v.h.bodyHz ?? 200, sr);
    this.exLp = [0, 0]; this.exDc = 0; this.exPrev = 0;
    this.formants = (v.ex.formants || []).map(([f, q, g]) => ({ f: bandpass(f, q, sr), g }));
    this.hiss = bandpass(v.ex.hissHz ?? 2400, 0.8, sr);
    // intake
    this.inRes = bandpass(v.intake.hz, v.intake.q, sr);
    this.inRes2 = bandpass(v.intake.hz * 2.35, v.intake.q * 1.2, sr);
    this.inLp = 0; this.inDc = 0; this.inPrev = 0;
    // mechanical
    this.mechF = bandpass(v.mech.hz ?? 3200, 1.1, sr);
    this.mechF2 = bandpass((v.mech.hz ?? 3200) * 0.31, 1.6, sr);
    // gearbox
    this.gph = 0; this.fph = 0; this.sph = 0; this.eph = 0; this.wob = 0; this.tq = 0; this.tqAvg = 0; this.gearS = 0; this.finalS = 0;
    this.rattle = bandpass(1700, 1.5, sr); this.lashEnv = 0;
    // turbo
    this.spool = 0; this.tph = 0; this.fl = 0; this.flPh = 0; this.bov = 0; this.lastLoad = 0;
    this.rush = bandpass(1400, 0.9, sr); this.rushHz = 0; this.whF = bandpass(5000, 14, sr); this.whHz = 0;
    // smoothed inputs
    this.rpm = v.rpmIdle || 1000; this.load = 0; this.cutS = 0; this.drv = 0; this.pop = 0; this.reg = 0;
    this.blownS = 0; this.nzLp = 0; this.pre1 = 0; this.pre2 = 0;
    this.rz1 = 0; this.rz2 = 0; this.fz1 = 0; this.fz2 = 0;
    this.raspHi = pole(v.h.raspHz?.[1] ?? 7000, sr); this.raspLo = pole(v.h.raspHz?.[0] ?? 900, sr); this.flutK = pole(v.h.flutterHz ?? 45, sr);
  }

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const out = outputs[0], N = out[0].length, sr = sampleRate, v = this.v;
    const rpmT = p.rpm[0], loadT = p.load[0], cutT = p.cut[0], gearT = p.gearHz[0], finalT = p.finalHz[0], drvT = p.drive[0], pitch = p.pitch[0], regT = p.regen[0];
    const kR = pole(22, sr), kL = pole(16, sr), kC = pole(260, sr), kG = pole(60, sr);
    const ex = v.ex, pu = v.pulse, n = this.n, tr = v.trans, tb = v.turbo, el = v.elec;
    const rpmMax = v.rpmMax;
    // throttle shut after being open: unburnt fuel reaches the pipe for a moment (pops and crackle)
    if (this.lastLoad > 0.35 && loadT < 0.08) {
      this.pop = 1;
      if (tb && this.spool > 0.45) { if (tb.type === 'flutter') { this.fl = this.spool; this.flPh = 0; } else if (tb.type === 'bov') this.bov = this.spool; }
    }
    this.lastLoad = loadT;
    this.pop *= Math.exp(-N / sr / (v.overrun.hold ?? 0.9));
    const o0 = out[0], o1 = out[1] || o0, o2 = out[2] || o0, o3 = out[3] || o0, o4 = out[4] || o0;
    const single = out.length < 5;
    const mask = 4095;

    for (let i = 0; i < N; i++) {
      this.rpm += (rpmT - this.rpm) * kR;
      this.load += (loadT - this.load) * kL;
      this.cutS += (cutT - this.cutS) * kC;
      this.drv += (drvT - this.drv) * kL;
      this.reg += (regT - this.reg) * kL;
      const rpm = this.rpm, load = this.load, rf = Math.min(1.1, rpm / rpmMax);
      const fc = (rpm / 120) * pitch; // engine cycles (two crank turns) per second
      this.ph += fc / sr; if (this.ph >= 1) this.ph -= 1;

      // ---------------------------------------------------------------- cylinders
      let b0 = 0, b1 = 0, intake = 0, mech = 0, torque = 0, bodyIn = 0;
      // gas turbulence: a low rumble of randomness, never a hiss
      this.nzLp += ((this.rnd() * 2 - 1) * 3.2 - this.nzLp) * (v.h.nzK ?? 0.06);
      const wAngle = pu.width, wTime = (pu.ms ?? 0) / 1000 * fc; // part of a pulse's length is set by the valve, part by the gas
      const blownOn = v.blown && load < 0.3 && rf > (v.blown.from ?? 0.42);
      this.blownS += ((blownOn ? 1 : 0) - this.blownS) * 0.002;
      for (let c = 0; c < n; c++) {
        let q = this.ph - this.off[c] - this.runner[c] * fc; q -= Math.floor(q);
        if (q < this.lastP[c]) {
          // this cylinder's turn: decide how hard it fires
          let a = 0.1 + 0.9 * Math.pow(load, 0.75), w = Math.min(0.45, wAngle + wTime), nz = pu.noise * (0.35 + 0.65 * load);
          if (this.cutS > 0.5) { a = 0.04; nz = pu.noise * 0.2; }
          else if (load < 0.08) {
            a = v.overrun.base ?? 0.08;
            const pr = v.overrun.rate * this.pop * (rf > (v.overrun.from ?? 0.45) ? 1 : 0);
            if (this.rnd() < pr) { a = v.overrun.level * (0.35 + 0.65 * this.rnd()) * (0.5 + 0.5 * this.pop); w *= 0.55; nz = 0.6; }
            else if (this.rnd() < (v.overrun.crackle ?? 0) * this.pop) { a = v.overrun.level * 0.3 * this.rnd(); w *= 0.4; nz = 0.8; }
          }
          if (blownOn && this.cutS <= 0.5) {
            // hot blowing: the engine keeps firing late, into the open exhaust valve, with the
            // throttle shut; some cylinders are dropped, which is where the stutter comes from
            const b = v.blown, skip = b.pattern ? b.pattern[(this.fireN = (this.fireN || 0) + 1) % b.pattern.length] === 0 : this.rnd() < b.cut;
            a = skip ? 0.05 : b.level * (0.7 + 0.5 * this.rnd()) * (0.6 + 0.4 * rf);
            w = Math.min(0.5, w * (b.wide ?? 1.5)); nz = b.rough;
          }
          // every cylinder also drifts on its own, cycle to cycle: mixture, charge, the last cycle's leftovers
          this.drift[c] += ((this.rnd() * 2 - 1) - this.drift[c]) * 0.35;
          this.amp[c] = a * this.cg[c] * (1 + pu.jitter * (this.rnd() * 2 - 1) + (v.h.drift ?? 0) * this.drift[c]);
          this.wid[c] = w * (1 + (pu.timeJitter ?? 0.04) * (this.rnd() * 2 - 1));
          this.nz[c] = nz;
          this.tk[c] = 1;
        }
        this.lastP[c] = q;
        const w = this.wid[c];
        if (q < w) {
          // blow-down: a steep front, then the gas drains
          const x = q / w, r = pu.rise;
          const s = x < r ? 0.5 - 0.5 * Math.cos(Math.PI * x / r) : Math.exp(-(x - r) * pu.decay) * (1 - x) / (1 - r);
          const e = this.amp[c] * s * (1 + this.nz[c] * this.nzLp) ;
          if (this.bank[c]) b1 += e; else b0 += e;
          torque += this.amp[c] * s; bodyIn += e * this.bw[c];
        }
        // intake stroke, most of a turn later: a soft gulp, only as deep as the throttle allows
        let qi = q + 0.52; if (qi >= 1) qi -= 1;
        if (qi < 0.26) { const s = Math.sin(Math.PI * qi / 0.26); intake -= s * s * this.cg[c]; }
        // valves seating and the injector: a tick per event
        if (this.tk[c] > 0.001) { mech += this.tk[c] * (this.rnd() * 2 - 1); this.tk[c] *= 0.9965; }
      }

      // ---------------------------------------------------------------- exhaust
      const pw = this.pw, g = ex.refl, in0s = b0, in1s = b1;
      {
        const d0 = this.pipe[0][(pw - this.pipeD[0]) & mask]; this.pipeLp[0] += (d0 - this.pipeLp[0]) * this.pipeK;
        const d1 = this.pipe[1][(pw - this.pipeD[1]) & mask]; this.pipeLp[1] += (d1 - this.pipeLp[1]) * this.pipeK;
        const x = ex.cross ?? 0; // a balance pipe lets each bank hear the other
        const in0 = b0, in1 = b1;
        b0 = in0 + x * in1 - g * this.pipeLp[0];
        b1 = in1 + x * in0 - g * this.pipeLp[1];
        this.pipe[0][pw & mask] = b0; this.pipe[1][pw & mask] = b1;
        this.pw = (pw + 1) & mask;
      }
      let e = b0 * ex.bal[0] + b1 * ex.bal[1];
      // the body of the sound: the same gas, heard through the car and the ground rather than out of the tailpipe.
      // Only its slow part survives, which is where the uneven, cylinder-by-cylinder beat lives.
      this.nzB += ((this.rnd() * 2 - 1) * 2.5 - this.nzB) * 0.16;
      e += this.nzB * this.tq * (v.h.turb ?? 0) * (0.3 + 0.7 * load);
      this.bodyLp += (bodyIn - this.bodyLp) * this.bodyK; this.bodyLp2 += (this.bodyLp - this.bodyLp2) * this.bodyK;
      const bodyRaw = this.bodyLp2, body = bodyRaw - this.bodyPrev + 0.997 * this.bodyDc; this.bodyPrev = bodyRaw; this.bodyDc = body;
      // the turbine (or a silencer) takes the edge off every pulse; an open pipe keeps it
      if ((i & 31) === 0) this.exK = pole(Math.min(18000, ex.lp[0] + ex.lp[1] * load + (ex.lp[2] ?? 0) * rf), sr);
      this.exLp[0] += (e - this.exLp[0]) * this.exK; this.exLp[1] += (this.exLp[0] - this.exLp[1]) * this.exK;
      e = this.exLp[1];
      // Rasp: the gas tears as it leaves the valve and runs down the pipe. Broadband, but only there
      // while a pulse is passing, so it is heard as the edge on each firing and never as a steady
      // hiss. Flutter: the whole flow breathes a little, a few dozen times a second.
      if (v.h.rasp) {
        const wn = this.rnd() * 2 - 1;
        this.rz1 += (wn - this.rz1) * this.raspHi; this.rz2 += (this.rz1 - this.rz2) * this.raspLo;
        e += (this.rz1 - this.rz2) * (in0s + in1s) * v.h.rasp * (0.25 + 0.75 * load);
      }
      if (v.h.flutter) {
        this.fz1 += ((this.rnd() * 2 - 1) - this.fz1) * this.flutK; this.fz2 += (this.fz1 - this.fz2) * this.flutK;
        e *= 1 + v.h.flutter * 40 * this.fz2 * (0.4 + 0.6 * load);
      }
      // (the pulses all push one way: take the standing pressure out first, or the saturation
      // below flattens their tips, and the tips are where the brightness is)
      { const y = e - this.pre1 + 0.995 * this.pre2; this.pre1 = e; this.pre2 = y; e = y; }
      const dg = ex.drive * 0.4 * (0.45 + 0.55 * load + (v.blown ? this.blownS * 0.5 : 0));
      e = Math.tanh(e * dg) / Math.tanh(Math.max(0.4, ex.drive * 0.4 * 0.8));
      let ef = e * (ex.dry ?? 0.6);
      for (const f of this.formants) ef += tick(f.f, e) * f.g;
      ef += tick(this.hiss, this.rnd() * 2 - 1) * (ex.hiss ?? 0.02) * 0.08 * (0.15 + load) * rf * rf;
      const eo = ef - this.exPrev + 0.9975 * this.exDc; this.exPrev = ef; this.exDc = eo;
      const exOut = (eo + body * (v.h.body ?? 0) * (0.4 + 0.6 * load)) * (0.55 + 0.6 * rf) * ex.gain;

      // ---------------------------------------------------------------- intake
      const thr = 0.04 + 0.96 * Math.pow(load, 1.3);
      let a = intake * thr + (this.rnd() * 2 - 1) * (v.intake.hiss ?? 0.15) * 0.02 * thr * rf;
      this.inLp += (a - this.inLp) * 0.25; a = this.inLp;
      a = a * (v.intake.dry ?? 0.35) + tick(this.inRes, a) * 1.3 + tick(this.inRes2, a) * 0.6;
      const ao = a - this.inPrev + 0.9975 * this.inDc; this.inPrev = a; this.inDc = ao;
      const inOut = Math.tanh(ao * 1.4) * (0.4 + 0.8 * rf) * v.intake.gain * 0.4;

      // ---------------------------------------------------------------- mechanical
      const mOut = (tick(this.mechF, mech) + tick(this.mechF2, mech) * 0.7) * (0.25 + 0.75 * rf) * v.mech.gain * 0.06;

      // ---------------------------------------------------------------- transmission
      let tOut = 0;
      this.tq += (torque - this.tq) * 0.12; this.tqAvg += (this.tq - this.tqAvg) * 0.0006;
      if (tr) {
        this.gearS += (gearT - this.gearS) * kG; this.finalS += (finalT - this.finalS) * kG;
        // teeth are never cut perfectly: the pitch wanders a hair, and wobbles once per shaft turn
        this.wob += ((this.rnd() * 2 - 1) - this.wob) * 0.0008;
        this.sph += (rpm / 60) * pitch / sr; if (this.sph >= 1) this.sph -= 1;
        const fm = 1 + 0.004 * this.wob * 8 + (tr.ecc ?? 0.0025) * Math.sin(TAU * this.sph);
        this.gph += this.gearS * pitch * fm / sr; if (this.gph >= 1) this.gph -= 1;
        this.fph += this.finalS * pitch * fm / sr; if (this.fph >= 1) this.fph -= 1;
        const d = this.drv, pull = d >= 0 ? d : -d * (tr.coast ?? 0.5), lv = 0.12 + 0.88 * Math.pow(Math.min(1, pull), 0.6);
        // the engine's torque arrives in pulses, and the teeth pass every one of them on: the
        // whine is cut up at the firing rate, which is the engine heard through the gears
        const rip = this.tqAvg > 1e-4 ? (this.tq - this.tqAvg) / (this.tqAvg + 0.05) : 0;
        const am = 1 + tr.ripple * Math.max(-0.9, Math.min(1.5, rip));
        const h = d >= 0 ? tr.harm : tr.harmCoast || tr.harm;
        let s = 0, gp = TAU * this.gph;
        if (this.gearS > 20) for (let k = 0; k < h.length; k++) { const f = this.gearS * (k + 1); if (f < sr * 0.42) s += h[k] * Math.sin(gp * (k + 1) + k * 0.7); }
        let fd = 0, fp = TAU * this.fph;
        if (this.finalS > 20) { fd = Math.sin(fp) + 0.45 * Math.sin(fp * 2 + 0.4) + 0.2 * Math.sin(fp * 3 + 1.1); }
        const moving = Math.min(1, this.finalS / 250);
        tOut = (s * tr.gear + fd * tr.final) * lv * am * moving;
        // backlash: with the load off, the dogs and teeth chatter
        this.lashEnv += ((d < 0.05 && d > -0.3 ? 1 : 0) - this.lashEnv) * 0.001;
        tOut += tick(this.rattle, (this.rnd() * 2 - 1) * (0.4 + 0.6 * Math.abs(rip))) * (tr.lash ?? 0) * this.lashEnv * moving * rf;
        tOut *= tr.gain;
      }
      if (el) {
        // electric motor and its inverter: a clean tone that follows the crank, loudest when it
        // is driving or harvesting
        this.eph += (rpm / 60) * el.order * pitch / sr; if (this.eph >= 1) this.eph -= 1;
        const lvl = el.idle + el.drive * Math.max(0, this.drv) * load + el.regen * this.reg;
        tOut += (Math.sin(TAU * this.eph) + 0.3 * Math.sin(TAU * this.eph * 2)) * lvl * el.gain;
      }

      // ---------------------------------------------------------------- turbo
      let uOut = 0;
      if (tb) {
        const want = Math.max(load * Math.min(1, Math.max(0, (rf - tb.from) / (tb.full - tb.from))), (tb.held ?? 0) * rf);
        this.spool += (want - this.spool) * (want > this.spool ? tb.up : tb.down) / sr;
        const s = this.spool, hz = (tb.whistle[0] + s * (tb.whistle[1] - tb.whistle[0])) * pitch;
        this.tph += hz / sr; if (this.tph >= 1) this.tph -= 1;
        const nz = this.rnd() * 2 - 1;
        if ((i & 63) === 0) {
          const rh = tb.rush[0] + s * (tb.rush[1] - tb.rush[0]);
          if (Math.abs(rh - this.rushHz) > 15) { const z1 = this.rush.z1, z2 = this.rush.z2; this.rush = bandpass(rh, 0.9, sr); this.rush.z1 = z1; this.rush.z2 = z2; this.rushHz = rh; }
          if (Math.abs(hz - this.whHz) > 20) { const z1 = this.whF.z1, z2 = this.whF.z2; this.whF = bandpass(hz, 16, sr); this.whF.z1 = z1; this.whF.z2 = z2; this.whHz = hz; }
        }
        // the whistle is a tone with breath in it, not a sine
        uOut = tick(this.whF, nz) * 0.8 * s * s * tb.whistleGain + tick(this.rush, nz) * s * s * tb.rushGain * 0.12;
        if (this.fl > 0.01) {
          // compressor surge on a closed throttle: the air backs out through the wheel in a flutter
          this.flPh += (tb.flutterHz * (0.55 + 0.45 * this.fl)) / sr; if (this.flPh >= 1) this.flPh -= 1;
          const chop = Math.pow(Math.max(0, 1 - this.flPh * 1.9), 2);
          uOut += tick(this.rush, nz) * chop * this.fl * tb.blowGain * 2.4;
          this.fl *= 1 - 3.2 / sr;
        }
        if (this.bov > 0.01) { uOut += tick(this.rush, nz) * this.bov * tb.blowGain * 1.6; this.bov *= 1 - 7 / sr; }
        uOut *= tb.gain;
      }

      if (single) o0[i] = exOut + inOut + mOut + tOut + uOut;
      else { o0[i] = exOut; o1[i] = inOut; o2[i] = mOut; o3[i] = tOut; o4[i] = uOut; }
    }
    return true;
  }
}

registerProcessor('apex-engine', Engine);
