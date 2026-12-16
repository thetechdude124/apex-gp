// Five mono stems: tailpipe, airbox, block, driveline and turbo. The rig places
// the microphones. All timing here is in seconds or four-stroke (720°) cycles.
const TAU = 2 * Math.PI;
const pole = hz => 1 - Math.exp(-TAU * hz / sampleRate);
function bandpass(hz, q) {
  const w = TAU * Math.min(hz / sampleRate, .45), a = Math.sin(w) / (2 * q);
  return { b: a / (1 + a), a1: -2 * Math.cos(w) / (1 + a), a2: (1 - a) / (1 + a), z1: 0, z2: 0 };
}
function tick(f, x) {
  const y = f.b * x + f.z1;
  f.z1 = -f.a1 * y + f.z2;
  f.z2 = -f.b * x - f.a2 * y;
  return y;
}
const clamp = x => Math.max(0, Math.min(1, x));
const MASK = 4095;

class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 1000], ['load', 0], ['cut', 0], ['gearHz', 0], ['finalHz', 0], ['drive', 0], ['pitch', 1], ['regen', 0]]
      .map(([name, defaultValue]) => ({ name, defaultValue, automationRate: 'k-rate' }));
  }
  constructor({ processorOptions: { voice, seed = 22222, start, recording } }) {
    super();
    this.port.onmessage = ({ data }) => {
      if (data === 'stop') this.dead = true;
      this.asleep = data === 'sleep';
    };
    this.v = voice;
    this.seed = seed;
    this.phase = (this.rand() + 1) * .5;
    this.rpm = start?.rpm ?? voice.rpmIdle;
    this.load = start?.load ?? 0;
    this.cut = this.drive = this.regen = 0;
    this.lift = this.popGap = this.afterfire = this.attack = 0;
    this.armed = false;
    this.shaft = this.flow = this.grain = this.rasp = this.raspLow = 0;
    this.shaftK = pole(13);
    this.flowK = pole(74);
    this.grainK = pole(930);
    this.roughK = pole(5400);
    this.roughLowK = pole(1350);
    this.dcK = pole(47);
    this.jetK = pole(1850);
    this.front = 0;
    this.crankcase = bandpass(voice.ex.bodyHz * 1.75, 1.2);
    this.rpmK = pole(31);
    this.loadK = pole(21);
    this.cutK = pole(230);
    this.gearK = pole(65);
    this.tickDecay = Math.exp(-1 / (.00053 * sampleRate));
    // A voice may trim the pressure of each cylinder (the pattern sets how strong the orders below the firing
    // frequency are) and pull its runner lengths toward their mean, without touching the crank it was built on.
    const runner = voice.cyl.reduce((sum, c) => sum + c[3], 0) / voice.cyl.length, travel = voice.travel ?? 1;
    this.cyl = voice.cyl.map(([angle, bank, pressure, ms], i) => ({
      angle: angle / 720, bank, pressure: voice.press?.[i] ?? pressure, runner: (runner + (ms - runner) * travel) * .001,
      age: 1, width: 0, amp: 0, drift: 0,
      // Different paths through the block to the microphone.
      coupling: 1 + ([1.65, .62, .82, 1.26, .45, 1.12, .75, 1.43][i] - 1) * (voice.lump ?? 1),
    }));
    const ex = voice.ex;
    this.pipes = ex.pipeMs.map(ms => ({
      data: new Float32Array(MASK + 1),
      delay: Math.min(MASK, Math.round(ms * sampleRate / 1000)), wall: 0,
    }));
    this.head = 0;
    if (ex.collector) {
      this.secondary = new Float32Array(Math.max(2, Math.round(ex.collector.ms * sampleRate / 1000)));
      this.secondaryHead = this.reflected = 0;
      this.lossK = pole(ex.collector.hz);
      this.bark = bandpass(ex.collector.hz * .62, 1.55);
    }
    this.wallK = pole(3300);
    this.formants = ex.formants.map(([f, q, gain]) => ({ filter: bandpass(f, q), gain }));
    this.pressure = this.ex1 = this.ex2 = this.dc = 0;
    this.block = bandpass(ex.bodyHz, .9);
    this.shell = bandpass(ex.bodyHz * .58, 1.28);
    this.intake = bandpass(voice.intake.hz, 1.7);
    this.trumpet = bandpass(voice.intake.hz * 2.57, 2.4);
    // Round two adds a shared inlet plenum. The reflected depression from
    // one bank reaches the next open valve after a fixed travel time.
    if (voice.intake.returnMs) {
      const { returnMs, hz } = voice.intake;
      this.runner = new Float32Array(Math.max(2, Math.round(returnMs * sampleRate / 1000)));
      this.runnerHead = this.returnPressure = 0;
      this.inletK = pole(1650);
      this.plenum = bandpass(hz * .59, 1.12);
      this.mount = bandpass(ex.bodyHz * 1.2, 1.45);
      this.recovery = 0;
    }
    this.valves = bandpass(voice.mech.hz, 1.2);
    this.knock = bandpass(voice.mech.hz * .34, 1.45);
    this.tick = 0;
    this.gearHz = this.finalHz = this.gear = this.final = this.motor = 0;
    const spur = voice.trans.straight;
    if (spur) {
      this.counter = this.contact = 0;
      this.case = bandpass(spur.caseHz, 3.2);
      this.bearing = bandpass(spur.caseHz * .48, 2.1);
      this.contactK = pole(47);
    }
    this.spool = this.load * clamp((this.rpm / voice.rpmMax - .32) * 2.4);
    this.release = this.surge = 0;
    if (voice.turbo) {
      this.inlet = bandpass(voice.turbo.rush[0], 1);
      this.outlet = bandpass(voice.turbo.rush[1], 1.12);
    }
    if (recording) {
      this.recording = recording;
      this.loopCycles = this.phase * recording[recording.length - 1].hz; // vary the start for nearby cars
      this.loopLow = 0;
    }
    if (voice.flatSix) this.initFlatSix(voice);
  }

  initFlatSix(voice) {
    // Pure-procedural 4.2 L NA flat-six (911 RSR character):
    // Primary voice is 6 independent stochastic biphasic EVO/IVO blowdown pulses with
    // embedded firing-locked exhaust turbulence, routed through two slightly asymmetric
    // 3-into-1 Inconel header waveguides (naturally producing 1.5/4.5/7.5 boxer fifths
    // alongside the 3/6/9/12 firing series), two-stage asymmetric shockwave steepening,
    // and broad titanium/cabin modal resonators. A subordinate, bandwidth-modulated
    // additive harmonic layer reinforces the soaring high-RPM header sing without turning
    // the engine into a static organ or kazoo.
    const H = 48; // up to crank order 24.0; crisp biphasic pulses + shockwave clip supply 3-9 kHz
    this.fsH = H;
    this.fsCur = new Float32Array(H + 1);
    this.fsTgt = new Float32Array(H + 1);
    this.fsPhiC = new Float32Array(H + 1);
    this.fsPhiS = new Float32Array(H + 1);
    this.fsKind = new Uint8Array(H + 1); // 0=sum(3m), 1=odd(1.5+3n), 2=minor
    this.fsBand = new Uint8Array(H + 1);
    for (let k = 1; k <= H; k++) {
      let phi;
      if (k % 6 === 0) {
        const m = k / 6;
        this.fsKind[k] = 0;
        phi = -0.58 - 0.18 * m + 0.14 * Math.sin(m * 1.9);
      } else if (k % 6 === 3) {
        const n = (k - 3) / 6;
        this.fsKind[k] = 1;
        phi = -0.35 - 0.22 * n + 0.18 * Math.cos(n * 2.3);
      } else {
        this.fsKind[k] = 2;
        phi = k * 2.399963;
      }
      this.fsPhiC[k] = Math.cos(phi);
      this.fsPhiS[k] = Math.sin(phi);
      this.fsBand[k] = Math.min(7, Math.floor((k - 1) / 6));
    }
    this.fsMod = new Float32Array(8);
    // Six independent cylinder EVO (exhaust) & IVO (intake) impulse states with subtle per-cylinder
    // runner/bend variance (no two cylinders sound like stamped clones).
    this.fsCyl = [0, 1, 2, 3, 4, 5].map(i => ({
      angle: i / 6,
      bank: i & 1,
      age: 1, width: 0.11, amp: 0, rise: 0.08, split: 0.5, decay: 6.5, drift: 0,
      inAmp: 1, inWidth: 0.14,
      wMul: [0.92, 1.07, 0.96, 1.09, 0.94, 1.03][i],
      dMul: [1.10, 0.90, 1.04, 0.88, 1.06, 0.96][i],
      runner: [0.00005, 0.00032, 0.00018, 0.00048, 0.00011, 0.00038][i],
      // Per-cylinder damped metallic EVO valve-crack ping (mimics thin-wall titanium header shock).
      pingEnv: 0, pingPh: 0, pingHz: 1800,
    }));
    // Pure feedforward asymmetric right-bank arrival delay (~0.52 ms) + no-notch allpass dispersion
    // (avoids comb-notching crank orders 4.5 & 12 while giving the authentic dual-bank boxer fifth!).
    this.fsBankR = new Float32Array(128);
    this.fsBankRDelay = Math.max(4, Math.round(0.00052 * sampleRate));
    this.fsBankRHead = 0;

    this.fsLoadAtk = pole(72);
    this.fsLoadRel = pole(24);
    this.fsCutK = pole(320);
    this.fsPrevCut = 0;
    this.fsPrevLoad = 0;
    this.fsWasCoast = 0;
    this.fsSnap = 0;
    this.fsShiftCrack = 0;
    this.fsShiftPhase = 0;
    this.fsShiftHz = 165;
    this.fsPopEnv = 0;
    this.fsPopPhase = 0;
    this.fsPopHz = 190;
    this.fsPopCrack = 0;
    this.fsPopGap = 0;
    this.fsPopLeft = 0;
    this.fsCycleJitter = 1;
    this.fsCycleLp = 1;
    this.fsCycleK = pole(135);
    this.fsFlutter = 0;
    this.fsFlutterK = pole(240);
    this.fsRpmDrift = 0;
    this.fsRpmDriftK = pole(28);
    // Dedicated turbulence & transient filters (never double-ticked).
    this.fsTurbLo = bandpass(720, 0.8);
    this.fsTurbMid = bandpass(1950, 0.9);
    this.fsTurbHi = bandpass(3800, 1.0);
    this.fsPopBp = bandpass(210, 1.3);
    this.fsPopCrackBp = bandpass(1080, 0.85);
    this.fsShiftBp = bandpass(420, 0.78);
    this.fsShiftCrackBp = bandpass(1650, 0.9);
    this.fsMidPre = bandpass(1420, 0.9);
    this.fsImpLp = 0;
    // 6-band broad parallel Inconel/titanium header + cabin body modal resonators.
    this.fsSub = bandpass(125, 0.85);
    this.fsChest = bandpass(265, 1.0);
    this.fsThroat = bandpass(640, 1.15);
    this.fsHowl = bandpass(1290, 1.35);
    this.fsScream = bandpass(2380, 1.45);
    this.fsEdge = bandpass(3850, 1.25);
    this.fsExLp1 = 0;
    this.fsExLp2 = 0;
    this.fsDc1 = 0;
    this.fsDc2 = 0;
    this.fsDcK = pole(42);
    // Short additive metallic exhaust-bay / cabin early reflections.
    this.fsCabBuf = new Float32Array(1024);
    this.fsCabHead = 0;
    this.fsCabTaps = [
      Math.max(4, Math.round(0.0017 * sampleRate)),
      Math.max(8, Math.round(0.0036 * sampleRate)),
      Math.max(12, Math.round(0.0063 * sampleRate)),
      Math.max(16, Math.round(0.0104 * sampleRate)),
    ];
    // 6-ITB carbon airbox resonators.
    this.fsInBox = bandpass(390, 1.15);
    this.fsInStack = bandpass(990, 1.3);
    this.fsInBark = bandpass(1980, 1.25);
    this.fsInDc = 0;
    // Solid-lifter valvetrain / block.
    this.fsMechLo = bandpass(920, 1.15);
    this.fsMechHi = bandpass(2950, 1.3);
    this.fsBlkBody = bandpass(250, 1.1);
    // Straight-cut sequential transaxle coupled casing resonances + steel tooth-contact grit.
    const cHz = voice.trans.straight?.caseHz ?? 1480;
    this.fsCase1 = bandpass(cHz, 1.55);
    this.fsCase2 = bandpass(cHz * 1.72, 1.85);
    this.fsBearing = bandpass(cHz * 0.52, 1.4);
    this.fsGearGrit = bandpass(2750, 0.9);
    this.fsGearRasp = bandpass(4300, 1.1);
    this.fsShaft2 = 0;
  }

  straightCutFlatSix(trans, force, sr, nz) {
    const s = trans.straight;
    this.counter += this.finalHz * s.ratio / (trans.finalTeeth * sr);
    if (this.counter >= 1) this.counter--;
    this.fsShaft2 += this.finalHz * 0.618 / (trans.finalTeeth * sr);
    if (this.fsShaft2 >= 1) this.fsShaft2--;
    const coast = Math.max(0, -this.drive), drive = Math.max(0, this.drive);
    const load = (drive + s.coast * coast) * (1 - this.cut);
    this.contact += (load - this.contact) * this.contactK;
    const r1 = Math.sin(TAU * this.counter);
    const r2 = Math.sin(2 * TAU * this.counter + 0.9) + 0.55 * Math.sin(TAU * this.fsShaft2);
    const grit = tick(this.fsGearGrit, nz);
    const rasp = tick(this.fsGearRasp, nz);
    // Small narrowband phase roughness blurs pure-sine whistle without smearing the mesh peak.
    const side = 0.20 * r1 + 0.09 * r2 + 0.16 * force + 0.18 * grit;
    const a = TAU * this.gear + side;
    const gHz = this.gearHz;
    const s1 = Math.sin(a);
    const h2 = gHz * 2 < sr * 0.42 ? (s.edge + 0.26 * coast) * Math.sin(2 * a + 0.65) : 0;
    const h3 = gHz * 3 < sr * 0.42 ? (0.16 + 0.16 * coast) * Math.sin(3 * a + 1.3) : 0;
    const h4 = gHz * 4 < sr * 0.42 ? (0.07 + 0.08 * coast) * Math.sin(4 * a + 2.1) : 0;
    // Steel tooth-contact roughness ring-modulated by mesh phase for gritty Holinger/Xtrac texture.
    const chatter = (grit * 0.60 + rasp * 0.40) * (0.38 + 0.68 * Math.abs(s1) + 0.42 * force);
    const am = 0.78 + 0.15 * r1 + 0.09 * r2 + 0.22 * force;
    const tooth = (s1 * 0.78 + h2 + h3 + h4 + chatter) * am;
    const fa = TAU * this.final + 0.14 * r1 + 0.12 * grit;
    const fs1 = Math.sin(fa);
    const fh2 = this.finalHz * 2 < sr * 0.42 ? (0.24 + 0.10 * coast) * Math.sin(2 * fa + 0.4) : 0;
    const fh3 = this.finalHz * 3 < sr * 0.42 ? 0.10 * Math.sin(3 * fa + 1.1) : 0;
    const crown = (fs1 + fh2 + fh3 + grit * (0.20 + 0.22 * Math.abs(fs1))) * (0.86 + 0.14 * r1);
    const primary = 0.36 * tooth + 0.62 * tick(this.fsCase1, tooth) + 0.48 * tick(this.fsCase2, tooth);
    const secondary = 0.56 * crown + 0.46 * tick(this.fsBearing, crown);
    const pressure = 0.036 + this.contact;
    return trans.gain * clamp(this.finalHz / 225) * (
      clamp(gHz / 180) * primary * pressure +
      s.final * secondary * (pressure + 0.12 * coast + 0.05));
  }

  processFlatSix(outputs, p) {
    const [exhaust, airbox, block, box, turbo] = outputs[0];
    const { pulse, trans, overrun } = this.v;
    const sr = sampleRate, size = exhaust.length, dt = size / sr;
    const rpmT = Math.max(500, p.rpm[0]), loadT = clamp(p.load[0]), cutT = clamp(p.cut[0]);
    const pitch = p.pitch[0], gearT = p.gearHz[0] * pitch, finalT = p.finalHz[0] * pitch;
    const driveT = p.drive[0];

    // Detect lift-off (including right after a downshift blip) for hollow titanium overrun burbles.
    if (loadT > 0.42) {
      this.armed = true;
      this.fsPopLeft = 0;
    }
    if (this.armed && loadT < 0.16) {
      this.armed = false;
      this.lift = 1;
      const fromBlip = this.fsWasCoast > 0.2;
      this.fsPopGap = 0.015 + 0.024 * (this.rand() + 1) * 0.5;
      this.fsPopLeft = this.rpm / this.v.rpmMax > 0.32
        ? (fromBlip ? 1 + Math.floor((this.rand() + 1) * 0.9) : 4 + Math.floor((this.rand() + 1) * 1.8))
        : 0;
    }
    this.lift *= Math.exp(-dt / (overrun.hold ?? 0.48));
    this.fsPopGap -= dt;

    // Detect upshift ignition cut & post-cut re-ignition bang.
    if (this.fsPrevCut <= 0.5 && cutT > 0.5 && this.load > 0.30) {
      this.fsShiftCrack = 1.35;
      this.fsShiftPhase = 0;
      this.fsShiftHz = 170 + 35 * this.rand();
    } else if (this.fsPrevCut > 0.5 && cutT <= 0.5 && loadT > 0.30) {
      this.fsShiftCrack = 1.45;
      this.fsShiftPhase = 0;
      this.fsShiftHz = 145 + 30 * this.rand();
    }
    this.fsPrevCut = cutT;

    // Sharp snap on throttle tip-in, downshift blip (from coast), and post-cut re-ignition.
    const dLoad = Math.max(0, loadT - this.fsPrevLoad);
    const isBlip = dLoad > 0.18 && this.fsPrevLoad < 0.18 && (this.fsWasCoast > 0.12 || this.drive < -0.08);
    this.fsPrevLoad = loadT;
    this.fsWasCoast = this.drive < -0.08 ? Math.min(1, this.fsWasCoast + dt * 9) : Math.max(0, this.fsWasCoast - dt * 3.5);
    this.fsSnap = Math.max(
      this.fsSnap * Math.exp(-dt / (isBlip ? 0.095 : 0.072)),
      (pulse.snap ?? 2.5) * Math.max(dLoad * 2.6, loadT - this.load),
      isBlip ? 1.55 : 0,
      (pulse.rebound ?? 0.82) * Math.max(0, this.cut - cutT),
    );
    const snap = Math.min(1.65, this.fsSnap);

    const rf = clamp((this.rpm - this.v.rpmIdle) / Math.max(1, this.v.rpmMax - this.v.rpmIdle));
    const hi = clamp((rf - 0.24) / 0.76);
    const scream = hi * hi;
    const load = this.load;
    const idle = clamp((0.28 - rf) / 0.28) * (1 - load);
    const coast = Math.max(0, -this.drive) * (1 - load);
    const cyclesEst = this.rpm / 120 * pitch;
    const nyqStart = sr * 0.32, nyqEnd = sr * 0.42;
    const H = this.fsH, tgt = this.fsTgt, cur = this.fsCur, kind = this.fsKind, band = this.fsBand;
    const maxK = Math.min(H, Math.floor(nyqEnd / Math.max(10, cyclesEst)));

    // 8 independent fast organic shimmer bands so the supporting harmonic layer never locks into static cosines.
    const mod = this.fsMod;
    const modAmt = 0.32 + 0.22 * idle + 0.16 * coast + 0.18 * load;
    for (let b = 0; b < 8; b++) mod[b] += (this.rand() - mod[b]) * 0.68;

    // Subordinate flat-six harmonic weights: huge 1.5 & 4.5 boxer fifths alongside 3/6/9/12/15.
    let normSq = 0;
    for (let k = 1; k <= H; k++) {
      if (k > maxK) { tgt[k] = 0; continue; }
      const o = k * 0.5;
      const hz = k * cyclesEst;
      let w = 0;
      const kd = kind[k];
      if (kd === 0) {
        const m = k / 6; // crank orders 3, 6, 9, 12, 15, 18, 21, 24
        if (m === 1) w = 1.04 + 0.18 * (1 - hi) + 0.16 * coast;
        else if (m === 2) w = 0.78 + 0.34 * load + 0.42 * hi + 0.28 * scream;
        else if (m === 3) w = 0.46 + 0.32 * load + 0.40 * hi + 0.32 * scream;
        else if (m === 4) w = 0.32 + 0.28 * load + 0.34 * hi + 0.28 * scream;
        else if (m === 5) w = 0.18 + 0.18 * load + 0.24 * hi + 0.20 * scream;
        else w = (0.11 + 0.13 * load + 0.16 * hi) * Math.pow(m - 3.6, -(1.6 - 0.38 * load - 0.28 * hi));
      } else if (kd === 1) {
        const n = (k - 3) / 6; // crank orders 1.5, 4.5, 7.5, 10.5, 13.5, 16.5, ...
        if (n === 0) w = 1.32 + 0.36 * (1 - hi) + 0.56 * coast + 0.48 * idle;
        else if (n === 1) w = 1.02 + 0.38 * load + 0.30 * hi + 0.46 * coast + 0.24 * idle;
        else if (n === 2) w = 0.52 + 0.30 * load + 0.30 * hi + 0.18 * scream;
        else if (n === 3) w = 0.26 + 0.20 * load + 0.22 * hi + 0.14 * scream;
        else w = (0.13 + 0.13 * load + 0.14 * hi) * Math.pow(n - 1.8, -(1.75 - 0.38 * load - 0.28 * hi));
      } else {
        // Organic half-order roughness & cam-lope harmonics (gives gnarly race-cam idle & gritty coast).
        if (o === 0.5) w = 0.08 + 0.42 * idle + 0.14 * coast;
        else if (o === 1.0) w = 0.18 + 0.38 * idle + 0.18 * coast;
        else if (o === 2.0) w = 0.14 + 0.28 * idle + 0.14 * coast;
        else w = 0.14 * Math.pow(o, -0.62) * (0.45 + 0.65 * load + 0.95 * idle + 0.62 * coast);
      }
      const shimmerScale = kd === 2 ? 2.2 : (o >= 6 ? 1.75 : 1.1);
      w *= Math.max(0.12, 1 + mod[band[k]] * modAmt * shimmerScale);
      if (hz > nyqStart) {
        const u = (hz - nyqStart) / (nyqEnd - nyqStart);
        w *= 0.5 + 0.5 * Math.cos(Math.PI * u);
      }
      if (hz > 4400) w *= Math.exp(-(hz - 4400) / (2500 + 2100 * load));
      tgt[k] = w;
      normSq += w * w;
    }
    const invNorm = 1 / Math.sqrt(Math.max(1.0, normSq));
    for (let k = 1; k <= H; k++) tgt[k] *= invNorm;
    const ampStep = 4 / size;

    const impLpK = pole(3600 + 5200 * load + 3800 * hi + 2000 * snap);
    const exLp1K = pole(2800 + 4400 * load + 3800 * hi + 2400 * snap - 750 * coast);
    const exLp2K = pole(4200 + 5800 * load + 3400 * hi - 950 * coast);
    const phiC = this.fsPhiC, phiS = this.fsPhiS;
    const baseCoast = pulse.coast ?? 0.54;
    const cutFloor = pulse.cut ?? 0.16;
    const cyls = this.fsCyl;
    const bankRBuf = this.fsBankR, bankRDel = this.fsBankRDelay;
    const cab = this.fsCabBuf, [t1, t2, t3, t4] = this.fsCabTaps;
    const pingDecay = Math.exp(-1 / (0.0012 * sr));
    // Compensate impulse RMS for shorter duty-cycle at lower RPM so idle & midrange hit with real authority.
    const rpmNorm = 1 / Math.sqrt(Math.max(0.32, cyclesEst / 58));
    const impWeight = (1.40 + 0.26 * load + 0.45 * idle + 0.36 * snap) * rpmNorm;
    const harmWeight = 0.30 + 0.36 * hi + 0.26 * scream + 0.14 * load + 0.16 * coast;

    for (let i = 0; i < size; i++) {
      this.rpm += (rpmT - this.rpm) * this.rpmK;
      this.load += (loadT - this.load) * (loadT > this.load ? this.fsLoadAtk : this.fsLoadRel);
      this.cut += (cutT - this.cut) * this.fsCutK;
      this.drive += (driveT - this.drive) * this.loadK;
      const ld = this.load, cut = this.cut;
      const cst = Math.max(0, -this.drive) * (1 - ld);

      // Micro-pitch life: slow crank-speed drift + fast torsional flutter (breaks sterile synth lock).
      const nz = this.rand();
      this.fsRpmDrift += (this.rand() - this.fsRpmDrift) * this.fsRpmDriftK;
      this.fsFlutter += (nz - this.fsFlutter) * this.fsFlutterK;
      const fm = (0.0042 + 0.0135 * idle + 0.0034 * ld + 0.0048 * cst) * this.fsRpmDrift * 4.5 + 0.0038 * this.fsFlutter;
      const cycles = this.rpm / 120 * pitch * (1 + fm);
      const step = cycles / sr;
      this.phase += step;
      if (this.phase >= 1) this.phase--;

      // Band-limited exhaust gas turbulence (injected strictly inside each blowdown pulse -> zero static hiss!).
      const tLo = tick(this.fsTurbLo, nz);
      const tMid = tick(this.fsTurbMid, nz);
      const tHi = tick(this.fsTurbHi, nz);
      const turb = 0.46 * tLo + 0.66 * tMid * (0.45 + 0.55 * ld + 0.42 * hi) + 0.46 * tHi * (0.25 + 0.75 * hi) * (0.35 + 0.65 * ld);
      const turbAmt = 0.32 + 0.62 * ld + 0.28 * hi + 0.36 * snap + 0.28 * cst;

      // Layer 1: 6 independent stochastic biphasic EVO blowdown + IVO suction impulses.
      let impL = 0, impR = 0, inImp = 0, instForce = 0;
      for (let j = 0; j < 6; j++) {
        const c = cyls[j];
        let a = this.phase - c.angle;
        if (a < 0) a++;
        if (a < step) {
          const pNom = this.v.press?.[j] ?? 1;
          c.drift += (this.rand() - c.drift) * 0.44;
          // Real combustion variance: ±24% at WOT, gnarly cam lope at idle, raw uneven coast on overrun.
          const pJit = 0.22 + 0.30 * idle + 0.26 * cst;
          const skip = (idle > 0.30 && this.rand() < -0.50) ? 0.38
            : (cst > 0.22 && ld < 0.12 && this.rand() < -0.44) ? 0.34 : 1;
          const tJit = (0.0056 + 0.0135 * idle + 0.0055 * cst) * this.rand();
          const wJit = 1 + (0.14 + 0.18 * idle) * this.rand();
          c.amp = pNom * skip * Math.max(0.18, 1 + 0.18 * c.drift + pJit * this.rand());
          // Crisp blowdown width in 720° cycles (~5.5 ms at idle, ~1.7 ms at 8500 RPM WOT).
          c.width = (0.096 + 0.00052 * cycles) * (1.24 - 0.32 * ld) * c.wMul * wJit;
          c.rise = 0.086 - 0.040 * ld;
          c.split = 0.54 - 0.10 * ld;
          c.decay = (5.0 + 3.2 * ld + 1.8 * hi) * c.dMul * (1 + 0.18 * this.rand());
          c.age = a - c.runner * cycles - tJit;
          // Trigger randomized thin-wall titanium EVO shock ping (~1.3–3.4 kHz, ~1.2 ms decay).
          c.pingEnv = c.amp * (0.16 + 0.32 * ld + 0.18 * hi + 0.22 * snap) * (1 - 0.65 * cut);
          c.pingHz = (1350 + 2050 * (this.rand() + 1) * 0.5) * (0.88 + 0.28 * hi);
          c.pingPh = 0;
          this.fsCycleJitter = c.amp;
          this.tick = (0.40 + 0.62 * ld) * (1 - 0.65 * cut);
          c.inAmp = pNom * Math.max(0.28, 1 + 0.22 * this.rand());
          c.inWidth = 0.145 * (1 + 0.12 * this.rand());
        } else {
          c.age += step;
        }
        let eTot = 0;
        if (c.age >= 0 && c.age < c.width) {
          const x = c.age / c.width;
          let sh;
          if (x < c.split) {
            const u = x / c.split;
            sh = u < c.rise ? 0.5 - 0.5 * Math.cos(Math.PI * u / c.rise)
              : Math.exp(-(u - c.rise) * c.decay) * (1 - u) / (1 - c.rise);
          } else {
            const u = (x - c.split) / (1 - c.split);
            sh = -0.38 * Math.sin(Math.PI * u) * Math.exp(-1.6 * u);
          }
          const e = sh * c.amp;
          const pos = sh > 0 ? e : 0;
          eTot = e + pos * turb * turbAmt;
          instForce += pos;
        }
        if (c.pingEnv > 1e-4) {
          c.pingPh += c.pingHz / sr;
          eTot += Math.sin(TAU * c.pingPh) * c.pingEnv;
          c.pingEnv *= pingDecay;
        }
        if (c.bank) impR += eTot; else impL += eTot;
        // Biphasic IVO intake gulp pulse.
        let ia = a - 0.48;
        if (ia < 0) ia++;
        if (ia < c.inWidth) {
          const x = ia / c.inWidth;
          inImp += Math.sin(TAU * x) * (1 - x) * 1.45 * c.inAmp;
        }
      }
      this.fsCycleLp += (this.fsCycleJitter - this.fsCycleLp) * this.fsCycleK;

      // Pure feedforward right-bank offset (~0.52 ms) + strong dual-bank asymmetry (0.74 / 0.26) ->
      // unmistakable raw Porsche flat-six 1.5/4.5/7.5 fifths with ZERO destructive comb-notching!
      const bh = this.fsBankRHead;
      const bankR = bankRBuf[(bh - bankRDel) & 127];
      bankRBuf[bh] = impR;
      this.fsBankRHead = (bh + 1) & 127;
      const asym = 0.72 + 0.08 * idle + 0.06 * cst - 0.04 * scream;
      const rawImp = asym * impL + (1 - asym) * bankR;
      this.fsImpLp += (rawImp - this.fsImpLp) * impLpK;

      // Layer 2: Subordinate band-limited flat-six singing harmonic core (phase-modulated by fast flutter).
      const ang = TAU * this.phase + 0.11 * this.fsFlutter + 0.045 * tLo;
      const cs = Math.cos(ang), sn = Math.sin(ang);
      let rc = 1, rs = 0;
      let sumCore = 0, inHarm = 0;
      for (let k = 1; k <= maxK; k++) {
        const nc = rc * cs - rs * sn;
        rs = rs * cs + rc * sn;
        rc = nc;
        const a = (cur[k] += (tgt[k] - cur[k]) * ampStep);
        if (a < 1e-5) continue;
        const v = (rc * phiC[k] - rs * phiS[k]) * a;
        sumCore += v;
        if (k <= 18 && (k === 3 || k === 6 || k === 9 || k === 12 || k === 18)) {
          inHarm += v * (k === 6 ? 1.0 : k === 3 ? 0.92 : k === 9 ? 0.72 : k === 12 ? 0.48 : 0.26);
        }
      }

      // Layer 3: Subtle residual firing-gated exhaust gas blast (quadratic on instForce -> zero hiss floor).
      const roarGate = clamp(instForce * 0.95);
      const gasRoar = turb * roarGate * roarGate * (0.20 + 0.50 * ld + 0.30 * snap + 0.18 * cst) * (0.45 + 0.55 * rf);

      // Bold clustered hollow titanium overrun burbles (dedicated filters, never double-ticked).
      let pop = 0;
      if (this.fsPopLeft > 0 && this.fsPopGap <= 0 && cut < 0.3 && ld < 0.14) {
        this.fsPopLeft--;
        this.fsPopGap = 0.028 + 0.056 * (this.rand() + 1) * 0.5;
        this.fsPopEnv = (0.90 + 0.62 * (this.rand() + 1) * 0.5) * (0.48 + 0.52 * this.lift);
        this.fsPopHz = 140 + 115 * (this.rand() + 1) * 0.5;
        this.fsPopPhase = 0;
        this.fsPopCrack = this.fsPopEnv * (0.95 + 0.50 * this.rand());
      }
      if (this.fsPopEnv > 1e-4) {
        this.fsPopPhase += this.fsPopHz / sr;
        this.fsPopHz *= Math.exp(-1 / (0.015 * sr));
        this.fsPopEnv *= Math.exp(-1 / (0.025 * sr));
        this.fsPopCrack *= Math.exp(-1 / (0.005 * sr));
        const thump = tick(this.fsPopBp, Math.sin(TAU * this.fsPopPhase) + 0.55 * nz) * this.fsPopEnv;
        const crack = tick(this.fsPopCrackBp, nz) * Math.max(0, this.fsPopCrack);
        pop = thump * 1.45 + crack * 1.05;
      }

      // Explosive dry sequential-shift exhaust bang (cut entry & post-cut re-ignition).
      let shiftPop = 0;
      if (this.fsShiftCrack > 1e-4) {
        this.fsShiftPhase += this.fsShiftHz / sr;
        this.fsShiftHz *= Math.exp(-1 / (0.011 * sr));
        this.fsShiftCrack *= Math.exp(-1 / (0.015 * sr));
        const sBody = tick(this.fsShiftBp, Math.sin(TAU * this.fsShiftPhase) + 0.72 * nz);
        const sSnap = tick(this.fsShiftCrackBp, nz);
        shiftPop = (sBody * 1.30 + sSnap * 0.95) * this.fsShiftCrack;
      }

      // Master combustion energy envelope: punchy snarling idle, raw audible coast, ferocious WOT & blip.
      const envDrive = baseCoast * (1.20 + 0.52 * cst + 0.52 * idle) + (1 - baseCoast) * Math.pow(ld, 0.52) + 0.38 * snap;
      const cutMul = 1 - (1 - cutFloor) * cut;
      const comb = (
        this.fsImpLp * impWeight * 0.72
        + sumCore * harmWeight * this.fsCycleLp
        + gasRoar * 0.32
      ) * envDrive * cutMul + pop * 1.24 + shiftPop * 0.96;

      // Two-stage asymmetric exhaust shockwave steepening (warm roaring/ripping titanium, never fuzz).
      this.fsDc1 += (comb - this.fsDc1) * this.fsDcK;
      const ac = comb - this.fsDc1;
      const drv = 1.65 + 1.48 * ld + 0.55 * hi + 0.62 * snap;
      const u = ac * drv;
      const st1 = u >= 0 ? Math.tanh(u * 1.24) * 0.84 : Math.tanh(u * 0.68) * 1.12;
      const midRing = tick(this.fsMidPre, st1) * (0.20 + 0.44 * ld * (0.4 + 0.6 * hi) + 0.28 * snap);
      const sat = Math.tanh((st1 + midRing) * (1.06 + 0.26 * ld));

      // Tight metallic exhaust-bay / cabin early reflections (additive, zero destructive notches).
      const ch = this.fsCabHead;
      const refl = 0.20 * cab[(ch - t1) & 1023] - 0.14 * cab[(ch - t2) & 1023]
        + 0.10 * cab[(ch - t3) & 1023] - 0.07 * cab[(ch - t4) & 1023];
      cab[ch] = sat + refl * 0.15;
      this.fsCabHead = (ch + 1) & 1023;
      const wave = sat + refl * 0.34;

      // 6-band broad parallel Inconel/titanium header + cabin body formants (heavy 125-300 Hz chest under screaming 1.3-3.8 kHz top).
      let tail = 0.40 * wave
        + tick(this.fsSub, wave) * (0.56 + 0.32 * idle + 0.34 * cst + 0.16 * ld)
        + tick(this.fsChest, wave) * (0.70 + 0.24 * (1 - hi) + 0.42 * cst + 0.32 * idle + 0.14 * ld)
        + tick(this.fsThroat, wave) * (0.54 + 0.28 * ld + 0.40 * cst + 0.22 * idle + 0.38 * snap)
        + tick(this.fsHowl, wave) * (0.22 + 0.62 * ld * (0.32 + 0.68 * hi) + 0.24 * cst + 0.40 * snap)
        + tick(this.fsScream, wave) * (0.05 + 0.46 * ld * (0.22 + 0.78 * hi) + 0.38 * scream * ld + 0.24 * snap)
        + tick(this.fsEdge, wave) * (0.02 + 0.30 * ld * hi + 0.26 * scream * ld + 0.14 * snap);

      // Gentle 2-pole dynamic low-pass + DC block (calibrated so WOT sits ~ -10.5 dB full, peak <= 0.85).
      this.fsExLp1 += (tail - this.fsExLp1) * exLp1K;
      this.fsExLp2 += (this.fsExLp1 - this.fsExLp2) * exLp2K;
      this.fsDc2 += (this.fsExLp2 - this.fsDc2) * this.fsDcK;
      const exOut = (this.fsExLp2 - this.fsDc2) * (0.215 - 0.015 * hi + 0.08 * idle + 0.045 * cst);
      exhaust[i] = Math.tanh(exOut);

      // 6-ITB carbon airbox induction (hollow throaty gulp on WOT & downshift blip).
      const inEnv = (0.06 + 0.94 * Math.pow(ld, 1.0)) * (0.45 + 0.55 * rf) * (1 - 0.80 * cut) + 0.48 * snap * (1 - 0.72 * cut);
      const inRaw = (inImp * 0.58 + inHarm * 0.48 + tMid * clamp(Math.abs(inImp)) * 0.55 * ld) * this.fsCycleLp;
      this.fsInDc += (inRaw - this.fsInDc) * this.fsDcK;
      const inAc = inRaw - this.fsInDc;
      const inTone = 0.64 * tick(this.fsInBox, inAc)
        + 0.62 * tick(this.fsInStack, inAc) * (0.42 + 0.58 * hi)
        + 0.36 * tick(this.fsInBark, inAc) * ld * (0.35 + 0.65 * hi);
      airbox[i] = Math.tanh(inTone * 1.55) * inEnv * 0.26;

      // Solid-lifter valvetrain & block rattle (firing-locked mechanical texture).
      const valve = this.tick * nz;
      this.tick *= this.tickDecay;
      block[i] = (0.50 * tick(this.fsMechLo, valve) + 0.50 * tick(this.fsMechHi, valve) + 0.24 * tick(this.fsBlkBody, ac)) * 0.044;

      // Straight-cut 6-speed sequential transaxle + crown-wheel final drive.
      this.gearHz += (gearT - this.gearHz) * this.gearK;
      this.finalHz += (finalT - this.finalHz) * this.gearK;
      this.gear += this.gearHz / sr;
      this.final += this.finalHz / sr;
      if (this.gear >= 1) this.gear--;
      if (this.final >= 1) this.final--;
      box[i] = trans.straight ? this.straightCutFlatSix(trans, clamp(instForce * 0.6) * envDrive * cutMul, sr, nz) : 0;
      turbo[i] = 0;
    }
    return true;
  }

  rand() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }

  // Latch the energy, duration and arrival time once per firing. Moving an
  // already travelling pulse as the revs change produces a synthetic pitch bend.
  fire(c, cyclesPerSec, overshoot, rf) {
    const { pulse, overrun } = this.v, load = this.load;
    const idle = clamp((.5 - rf) * 6) * (1 - load);
    const coast = Math.max(0, -this.drive), scatter = pulse.scatter ?? 1;
    const base = pulse.coast ?? .18;
    let a = base + .06 * idle + (1 - base) * Math.sqrt(load) + .18 * this.attack;
    let width = pulse.width + pulse.ms * .001 * cyclesPerSec;
    if (this.cut > .5) {
      a *= pulse.cut ?? .07;
    } else if (load < .1 && rf > .43) {
      // Weak pumping pulses on the overrun. A few stronger, closely spaced
      // firings as residual charge burns off, then just the driveline.
      a *= .7 + .45 * coast;
      if (this.afterfire > 0 || (this.popGap <= 0 && this.rand() + 1 < 2 * overrun.rate * this.lift)) {
        if (!this.afterfire) {
          this.afterfire = 1 + Math.floor((this.rand() + 1) * 1.65);
          this.popGap = .054 + .037 * this.rand();
        }
        this.afterfire--;
        a += overrun.level * (.8 + .35 * this.rand()) * (.4 + .6 * this.lift);
        width *= .68;
      } else if (this.rand() < -.35) a *= 1 - (overrun.skip ?? .79);
    }
    c.drift += (this.rand() - c.drift) * .38;
    c.amp = a * c.pressure * (1 + (pulse.drift ?? .49) * c.drift + (pulse.jitter + .15 * idle) * this.rand());
    c.width = width * (1 + .115 * scatter * this.rand());
    c.age = overshoot - c.runner * cyclesPerSec - (.013 + .006 * idle) * (1 + scatter * this.rand());
    this.tick = .42 + .37 * c.amp;
  }

  // Gear and crown wheel have independent phases. The selected gear drops
  // in pitch on an upshift, while the crown wheel tracks road speed.
  straightCut(trans, force) {
    const s = trans.straight;
    this.counter += this.finalHz * s.ratio / (trans.finalTeeth * sampleRate);
    if (this.counter >= 1) this.counter--;
    const coast = Math.max(0, -this.drive), drive = Math.max(0, this.drive);
    // Unload both faces on the cut. The opposite face takes up the load
    // when the wheels start driving the engine.
    const load = (drive + s.coast * coast) * (1 - this.cut);
    this.contact += (load - this.contact) * this.contactK;
    const runout = Math.sin(TAU * this.counter);
    const a = TAU * this.gear + .24 * runout + .32 * this.flow + .18 * force;
    const tooth = Math.sin(a) + (s.edge + .18 * coast) * Math.sin(2 * a + .7);
    const chatter = (this.rasp - this.raspLow) * (.12 + .38 * force);
    const input = (tooth + chatter) * (.81 + .16 * runout + .32 * force + .34 * this.grain);
    const crown = Math.sin(TAU * this.final + .14 * runout) * (1 + .45 * this.grain);
    const primary = .71 * input + .62 * tick(this.case, input);
    const secondary = .76 * crown + .5 * tick(this.bearing, crown);
    const pressure = .054 + this.contact;
    return trans.gain * clamp(this.finalHz / 225) * (
      clamp(this.gearHz / 180) * primary * pressure +
      s.final * secondary * (pressure + .16 * coast + .09));
  }

  gearbox(gearT, finalT, force, cycles) {
    const { trans, elec } = this.v, sr = sampleRate;
    // Keep both mesh phases moving even while the gears are unloaded.
    this.gearHz += (gearT - this.gearHz) * this.gearK;
    this.finalHz += (finalT - this.finalHz) * this.gearK;
    this.gear += this.gearHz * (1 + .004 * this.flow) / sr;
    this.final += this.finalHz / sr;
    if (this.gear >= 1) this.gear--;
    if (this.final >= 1) this.final--;
    let mesh;
    if (trans.straight) {
      mesh = this.straightCut(trans, force);
    } else {
      const torque = .14 + Math.abs(this.drive) * (.55 + .64 * force);
      mesh = (this.gearHz > 20 ? Math.sin(this.gear * TAU) : 0) + .58 * Math.sin(this.final * TAU);
      mesh *= clamp(this.finalHz / 220) * trans.gain * torque;
    }
    if (elec) {
      this.motor += 2 * cycles * elec.order / sr;
      if (this.motor >= 1) this.motor--;
      mesh += Math.sin(TAU * this.motor) * (this.load * elec.drive + this.regen * elec.regen) * (.85 + .55 * this.grain);
    }
    return mesh;
  }

  loopSample({ hz, samples }) {
    const index = (this.loopCycles * sampleRate / hz) % samples.length;
    const i = Math.floor(index), next = i + 1 === samples.length ? 0 : i + 1;
    return samples[i] + (samples[next] - samples[i]) * (index - i);
  }

  processRecording(outputs, p) {
    const [engine, , , box] = outputs[0], loops = this.recording;
    const pitch = p.pitch[0], gearT = p.gearHz[0] * pitch, finalT = p.finalHz[0] * pitch;
    const rpmT = Math.max(500, p.rpm[0]), loadT = clamp(p.load[0]), cutT = clamp(p.cut[0]);
    const limit = loops[loops.length - 1].hz;
    const filter = pole(850 + 5900 * loadT);
    for (let i = 0; i < engine.length; i++) {
      this.rpm += (rpmT - this.rpm) * this.rpmK;
      this.load += (loadT - this.load) * this.loadK;
      this.cut += (cutT - this.cut) * this.cutK;
      this.drive += (p.drive[0] - this.drive) * this.loadK;
      this.regen += (p.regen[0] - this.regen) * this.loadK;

      // Both cars reach the highest recorded pitch at their own limiter.
      // A shared cycle counter keeps the loops moving through shifts, even
      // outside the audible pair. Doppler affects playback, not loop selection.
      const rf = this.rpm / this.v.rpmMax, hz = limit * rf;
      this.loopCycles += hz * pitch / sampleRate;
      let k = 0;
      while (k < loops.length - 2 && loops[k + 1].hz < hz) k++;
      const lo = loops[k], hi = loops[k + 1];
      const mix = clamp((hz - lo.hz) / (hi.hz - lo.hz)) * Math.PI / 2;
      const raw = this.loopSample(lo) * Math.cos(mix) + this.loopSample(hi) * Math.sin(mix);
      this.loopLow += (raw - this.loopLow) * filter;
      const level = (.28 + .22 * rf + .68 * this.load) * (1 - .84 * this.cut);
      engine[i] = (this.loopLow + (raw - this.loopLow) * this.load) * level;
      box[i] = this.gearbox(gearT, finalT, Math.abs(engine[i]), this.rpm / 120 * pitch);
    }
    return true;
  }

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    if (this.v.flatSix) return this.processFlatSix(outputs, p);
    if (this.recording) return this.processRecording(outputs, p);
    const [exhaust, airbox, block, box, turbo] = outputs[0];
    const { ex, pulse, cyl, turbo: tb } = this.v;
    const sr = sampleRate, size = exhaust.length, dt = size / sr;
    const rpmT = Math.max(500, p.rpm[0]), loadT = clamp(p.load[0]), cutT = clamp(p.cut[0]);
    const pitch = p.pitch[0], gearT = p.gearHz[0] * pitch, finalT = p.finalHz[0] * pitch;
    const driveT = p.drive[0], regenT = p.regen[0];
    // The host ramps the throttle over many blocks. A single-block edge test
    // misses real lifts. Re-arm only after a proper application of power.
    if (loadT > .57) {
      this.armed = true;
      this.afterfire = 0;
    }
    if (this.armed && loadT < .17) {
      this.armed = false;
      this.lift = 1;
      this.surge = 0;
      this.release = this.spool ** 2;
    }
    this.lift *= Math.exp(-dt / this.v.overrun.hold);
    this.popGap -= dt;
    // (how hard the exhaust barks as the throttle opens, and as the ignition comes back after a shift, is the voice's)
    const snap = this.v.pulse.snap ?? 1, rebound = this.v.pulse.rebound ?? 1;
    this.attack = Math.max(this.attack * Math.exp(-dt / .083), snap * (loadT - this.load), rebound * (this.cut - cutT));
    const rf = clamp(this.rpm / this.v.rpmMax);
    const [l0, l1, l2] = ex.lp;
    const lp = pole(l0 + l1 * this.load + l2 * rf);
    const wobble = (.25 + .52 * clamp((.52 - rf) * 5) * (1 - this.load)) * (pulse.wobble ?? 1);
    const spoolTarget = tb ? Math.max(loadT * clamp((rf - .32) * 2.4), tb.held * rf) : 0;
    const releaseK = tb ? Math.exp(-1 / (sr * (tb.type === 'flutter' ? .24 : .12))) : 0;
    const [pipeL, pipeR] = this.pipes;
    const response = this.v.response ?? 0, churn = ex.churn ?? 1;
    // The pressure surge after a shift is short. Let it fall away even
    // while the driver keeps the pedal down through the next gear.
    if (this.runner) {
      this.recovery = Math.max(this.recovery * Math.exp(-dt / .085),
        rebound * (this.cut - cutT), 2.4 * (loadT - this.load));
    }
    const surge = response * Math.min(1, this.recovery || 0);
    for (let i = 0; i < size; i++) {
      this.rpm += (rpmT - this.rpm) * this.rpmK;
      this.load += (loadT - this.load) * this.loadK;
      this.cut += (cutT - this.cut) * this.cutK;
      this.drive += (driveT - this.drive) * this.loadK;
      this.regen += (regenT - this.regen) * this.loadK;
      const load = this.load;
      this.shaft += (this.rand() - this.shaft) * this.shaftK;
      const cycles = this.rpm / 120 * pitch * (1 + wobble * this.shaft);
      const step = cycles / sr;
      this.phase += step;
      if (this.phase >= 1) this.phase--;
      let left = 0, right = 0, induction = 0, inletBalance = 0, force = 0;
      for (let j = 0; j < cyl.length; j++) {
        const c = this.cyl[j];
        let angle = this.phase - c.angle;
        if (angle < 0) angle++;
        if (angle < step) this.fire(c, cycles, angle, rf);
        else c.age += step;
        if (c.age >= 0 && c.age < c.width) {
          const x = c.age / c.width, r = pulse.rise;
          const pulseShape = x < r ? .5 - .5 * Math.cos(Math.PI * x / r) :
            Math.exp(-(x - r) * pulse.decay) * (1 - x) / (1 - r);
          const energy = pulseShape * c.amp;
          if (c.bank) right += energy;
          else left += energy;
          force += energy * c.coupling;
        }
        // Each inlet is heard separately through the plenum. The soft attack
        // and sharper valve closure give a different spectrum from the exhaust.
        if (angle > .45 && angle < .62) {
          const x = (angle - .45) / .17;
          const draw = x * x * (1 - x) * 6.75 * c.coupling;
          induction += draw;
          inletBalance += c.bank ? draw : -draw;
        }
      }

      // Turbulence follows the gas front. Modulate the pressure before the
      // pipe and the turbine so it has the same resonances as the exhaust.
      const gas = this.rand();
      this.flow += (this.rand() - this.flow) * this.flowK;
      this.grain += (gas - this.grain) * this.grainK;
      this.rasp += (gas - this.rasp) * this.roughK;
      this.raspLow += (this.rasp - this.raspLow) * this.roughLowK;
      const jet = 1 + ex.rasp * (3.6 * churn * this.flow + 1.47 * this.grain + 1.48 * (this.rasp - this.raspLow));
      const h = this.head;
      pipeL.wall += (pipeL.data[(h - pipeL.delay) & MASK] - pipeL.wall) * this.wallK;
      pipeR.wall += (pipeR.data[(h - pipeR.delay) & MASK] - pipeR.wall) * this.wallK;
      const l = pipeL.data[h] = left * jet - ex.refl * pipeL.wall;
      const r = pipeR.data[h] = right * jet - ex.refl * pipeR.wall;
      this.head = (h + 1) & MASK;
      let collector = l * ex.bal[0] + r * ex.bal[1];
      if (this.secondary) {
        // Return the low-passed pressure wave from the common outlet to
        // both banks. A closing throttle exposes the last few reflections.
        const k = this.secondaryHead, path = ex.collector;
        this.reflected += (this.secondary[k] - this.reflected) * this.lossK;
        this.secondary[k] = collector - (.44 - .17 * load) * this.reflected;
        this.secondaryHead = k + 1 === this.secondary.length ? 0 : k + 1;
        collector -= path.amount * this.reflected;
      }
      this.ex1 += (collector - this.ex1) * lp;
      this.ex2 += (this.ex1 - this.ex2) * lp;
      this.pressure += (this.ex2 - this.pressure) * this.dcK;
      const wave = Math.tanh((this.ex2 - this.pressure) * ex.drive);
      let tail = .49 * wave;
      if (this.secondary) {
        // The sharp leading edge excites the collector as the throttle
        // reopens. Use cylinder energy so it disappears on an ignition cut.
        tail += tick(this.bark, wave) * ex.collector.bite * (load * rf + surge);
      }
      for (let j = 0; j < this.formants.length; j++) {
        const f = this.formants[j];
        tail += tick(f.filter, wave) * f.gain;
      }
      // The initial pressure step escapes most clearly under load. Radiate
      // its leading edge separately from the slower, muffled collector.
      this.front += (this.ex1 - this.front) * this.jetK;
      tail += .83 * Math.tanh((this.ex1 - this.front) * ex.rasp * load * (1.1 + 1.6 * rf));
      const impact = force * (1 + 1.45 * this.grain);
      const body = .76 * tick(this.block, impact) + .86 * tick(this.shell, impact);
      const vibration = tick(this.crankcase, this.grain * (1 + impact)) * (.12 + .65 * load);
      const gulp = induction * (1 + 1.65 * this.grain + 2.4 * this.flow);
      let inlet = gulp, resonance = 0;
      if (this.runner) {
        const h = this.runnerHead;
        this.returnPressure += (this.runner[h] - this.returnPressure) * this.inletK;
        // Flow through the open valve is turbulent. Use the same fluctuations
        // as the current induction stroke so they stop as the throttle shuts.
        const draw = gulp * (1 + 1.25 * this.grain) + .21 * inletBalance;
        this.runner[h] = draw - (.54 - .26 * load) * this.returnPressure;
        this.runnerHead = h + 1 === this.runner.length ? 0 : h + 1;
        const amount = this.v.intake.fullness;
        inlet = .82 * draw - amount * .4 * this.returnPressure;
        resonance = tick(this.plenum, draw + .48 * this.returnPressure) * amount * .55;
        // The driver hears some of the engine through the mounts. Emphasize
        // the actual uneven bank impulses on pickup and under engine braking.
        const kick = tick(this.mount, (left - right) * jet);
        tail += kick * (surge * 2.6 + .54 * response * Math.max(0, -this.drive));
        tail += response * (.13 * load + .22 * surge) * Math.tanh((left - right) * 3);
      }
      this.dc += (tail - this.dc) * this.dcK;
      const out = (tail - this.dc + ex.body * (body + vibration)) * (.35 + .15 * rf) * ex.gain;
      exhaust[i] = Math.tanh(out);
      const roar = tick(this.intake, inlet) + .69 * tick(this.trumpet, inlet) + resonance;
      airbox[i] = -Math.tanh(roar * 1.45) * (.09 + .91 * load) * (1 - (this.v.intake.cut ?? .61) * this.cut) * this.v.intake.gain * .36;
      const valve = this.tick * this.rand();
      this.tick *= this.tickDecay;
      block[i] = (tick(this.valves, valve) + tick(this.knock, valve) + .4 * body) * this.v.mech.gain;

      box[i] = this.gearbox(gearT, finalT, force, cycles);
      if (tb) {
        this.spool += (spoolTarget - this.spool) * (spoolTarget > this.spool ? tb.up : tb.down) / sr;
        const air = this.rand(), s = this.spool;
        const rush = tick(this.inlet, air) * (1 - s) + tick(this.outlet, air) * s;
        this.release *= releaseK;
        this.surge += tb.flutterHz * (.48 + .52 * this.release) / sr;
        if (this.surge >= 1) this.surge--;
        const vent = tb.type === 'held' ? .12 : tb.type === 'flutter' ? Math.max(0, 1 - 2.2 * this.surge) : .59;
        turbo[i] = rush * tb.gain * (.044 * s * s + this.release * vent * tb.blowGain);
      } else turbo[i] = 0;
    }
    return true;
  }
}

registerProcessor('apex-engine', Engine);
