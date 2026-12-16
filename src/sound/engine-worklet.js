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
  constructor({ processorOptions: { voice, seed = 22222, start } }) {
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

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const [exhaust, airbox, block, box, turbo] = outputs[0];
    const { ex, pulse, cyl, trans, elec, turbo: tb } = this.v;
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
        mesh += Math.sin(TAU * this.motor) * (load * elec.drive + this.regen * elec.regen) * (.85 + .55 * this.grain);
      }
      box[i] = mesh;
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
