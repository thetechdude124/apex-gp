// A car in a straight line, enough to exercise an engine: it accelerates through its real gears
// (the game's ratios, power, mass and drag), shifts by itself, brakes and blips on the way down.
//
//   const d = createDrive(carParams('porsche'), { hybrid, drs });
//   const s = d.step(dt, { throttle, brake });   // or d.auto(dt) for the scripted lap
//   s: { rpm, throttle, gear, speed, drive, cut, regen, drs, brake }   and   d.onShift = (dir) => ...
export function createDrive(p, { hybrid = false, drs = false, seamless = false } = {}) {
  const initial = { v: 0, gear: 1, rpm: p.rpmIdle, thr: 0, brake: 0, cutT: 0, blipT: 0, shiftT: 0, lim: 0, neutral: false };
  const st = { ...initial };
  const top = p.gears.length, vTop = p.gears[top - 1];
  const cutLen = seamless ? 0.028 : 0.075;
  const api = { onShift: null, state: st, vTop };
  const power = (rpm) => { const x = (rpm - p.rpmIdle) / (p.rpmMax - p.rpmIdle); return p.P * Math.max(0.3, Math.min(1, 0.52 + 0.62 * x - 0.18 * x ** 4)); };
  const geared = (g) => (st.v / p.gears[g - 1]) * p.rpmMax;

  api.neutral = (on) => { st.neutral = on; if (!on) { st.gear = 1; while (st.gear < top && st.v > p.gears[st.gear - 1] * 0.9) st.gear++; } };
  api.reset = () => {
    Object.assign(st, initial, { neutral: st.neutral });
    script.t = script.n = 0;
    api.phase = script.phase = 'idle';
  };

  api.step = (dt, inp) => {
    let thr = Math.max(0, Math.min(1, inp.throttle)), brake = Math.max(0, Math.min(1, inp.brake));
    st.cutT -= dt; st.blipT -= dt; st.shiftT -= dt;
    st.brake = brake;
    if (st.neutral) {
      // free revving: the engine against its own inertia and friction
      const want = p.rpmIdle + thr * (p.rpmMax * 1.02 - p.rpmIdle);
      st.rpm += (want - st.rpm) * Math.min(1, dt * (want > st.rpm ? 5.5 : 2.6));
      if (st.rpm >= p.rpmMax) { st.lim = 0.04; st.rpm = p.rpmMax * 0.985; }
      st.lim -= dt; st.v *= 1 - Math.min(1, dt * 0.2); st.thr = thr;
      return { rpm: st.rpm, throttle: thr, gear: 0, speed: st.v, drive: 0, cut: st.lim > 0, regen: 0, drs: false, brake };
    }
    // gearbox
    if (st.shiftT <= 0) {
      if (geared(st.gear) > p.rpmMax * 0.975 && st.gear < top && thr > 0.15) { st.gear++; st.cutT = cutLen; st.shiftT = 0.14; api.onShift?.(1); }
      else if (st.gear > 1) {
        const low = geared(st.gear - 1);
        if (low < p.rpmMax * (brake > 0.2 ? 0.9 : thr > 0.9 ? 0.74 : 0.62)) { st.gear--; st.blipT = 0.1; st.shiftT = brake > 0.2 ? 0.16 : 0.2; api.onShift?.(-1); }
      }
    }
    const g = st.gear;
    let rpmT = geared(g);
    if (g === 1) {
      // The clutch bites after the initial flare. Blend into wheel speed
      // continuously so the launch doesn't sit on a fixed note.
      const slip = Math.max(0, 1 - st.v / (p.gears[0] * .67));
      const flare = p.rpmIdle + thr * (p.rpmMax * .69 - p.rpmIdle);
      rpmT += slip * (flare - rpmT);
    }
    rpmT = Math.max(p.rpmIdle, Math.min(p.rpmMax, rpmT));
    st.rpm += (rpmT - st.rpm) * Math.min(1, dt * 22);
    // limiter in top gear
    let cut = st.cutT > 0;
    if (g === top && st.v >= vTop * 0.998 && thr > 0.5) { st.lim += dt; if ((st.lim * 17) % 1 < 0.45) cut = true; } else st.lim = 0;
    // forces
    const aero = 0.5 * 1.2 * st.v * st.v, grip = p.mass * 9.81 + aero * p.ClA;
    const open = drs && thr > 0.95 && g >= top - 2 && p.drsCd > 0;
    let F = 0;
    if (!cut && thr > 0) F = Math.min((power(st.rpm) + (hybrid && thr > 0.8 ? p.ersP : 0)) * thr / Math.max(st.v, 9), grip * p.mu * 0.56);
    F -= aero * (p.CdA - (open ? p.drsCd : 0)) + 180;
    if (thr < 0.05) F -= 1400 * (st.rpm / p.rpmMax);
    F -= Math.min(brake * p.brakeForce, grip * p.mu * 0.95);
    st.v = Math.max(0, st.v + (F / p.mass) * dt);
    st.thr = thr;
    const audioThr = st.blipT > 0 ? Math.max(thr, 0.75) : thr;
    const rf = st.rpm / p.rpmMax;
    const drive = audioThr > 0.05 ? audioThr : st.v > 2 ? -(0.3 + 0.45 * rf + 0.25 * brake) : 0;
    return { rpm: st.rpm, throttle: audioThr, gear: g, speed: st.v, drive, cut, regen: hybrid ? (brake > 0.1 ? Math.min(1, 0.4 + brake) : thr < 0.05 && st.v > 20 ? 0.3 : 0) : 0, drs: open, brake };
  };

  // the scripted lap: a standing start, then straights and corners of different speeds
  const corners = [0.34, 0.6, 0.24, 0.46];
  const script = { t: 0, phase: 'idle', n: 0 };
  api.auto = (dt) => {
    script.t += dt;
    const c = corners[script.n % corners.length] * vTop, t = script.t;
    let thr = 0, brake = 0;
    const next = (ph) => { script.phase = ph; script.t = 0; };
    switch (script.phase) {
      case 'idle': if (t > 0.55) next('launch'); break;
      case 'launch': thr = Math.min(1, t * 3.4); if (thr === 1) next('go'); break;
      case 'go': thr = 1; if (st.v > vTop * (script.n % 4 === 3 ? 0.97 : 0.8) || t > (script.n % 4 === 3 ? 16 : 9)) next('lift'); break;
      case 'lift': if (t > 0.35) next('brake'); break;
      case 'brake': brake = Math.min(1, t * 8); if (st.v <= c) next('coast'); break;
      case 'coast': if (t > 0.45) next('feather'); break;
      case 'feather': thr = 0.22 + 0.2 * Math.sin(t * 5); if (t > 1.5) next('squeeze'); break;
      case 'squeeze': thr = Math.min(1, 0.3 + t * 1.4); if (t > 0.6) { script.n++; next('go'); } break;
    }
    api.phase = script.phase;
    return api.step(dt, { throttle: thr, brake });
  };
  return api;
}
