// AI driver. Drives the same physics model as the player. Each track has three
// optimised lines (ideal, left-constrained, right-constrained, >= 2.8 m apart) with
// their own speed profiles. The driver blends between them with a lane value
// u in [-1, 1] (-1 = right line, 0 = ideal, +1 = left line), chosen by a planner that
// scores each lane against every nearby car's predicted position through the next
// corners. That gives real racecraft: dive down the inside, switchback, side-by-side
// through a corner with the inside car slower, one defensive move, slipstream pulls,
// yielding when beaten into a corner, plus DRS/ERS usage and occasional mistakes.

import { G, RHO, brakingDecel, tyreGrip } from './physics.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm01 = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const LANES = [-1, -0.5, 0, 0.5, 1];
// tyre-grip range the two anchor speed profiles are built for: [dry], [wet]
const G_RANGE = { dry: [0.8, 1.04], wet: [0.6, 0.78], mixed: [0.56, 1.04] }; // mixed: a race in which the weather changes

// Find the exit of the first real bend on the racing line. The distance from
// the grid to turn-in varies by hundreds of metres between circuits.
function firstCornerExit(T) {
  let j = T.rl.kappa.findIndex(k => Math.abs(k) > 1 / 220);
  if (j < 0) return 0;
  while (j < T.N && Math.abs(T.rl.kappa[j]) > 1 / 350) j++;
  return T.length + j * T.ds + 35;
}

const sc0 = (R) => !!R.scOut;
function trackGap(from, to, length) {
  const ds = to - from;
  return ds > length / 2 ? ds - length : ds < -length / 2 ? ds + length : ds;
}

export function laneLat(T, u, j) {
  const I = T.rl.alpha[j];
  return u >= 0 ? I + (T.lineL.alpha[j] - I) * u : I + (T.lineR.alpha[j] - I) * -u;
}

// estimate which lane value best describes a car at lateral d at index i
export function laneOf(T, d, i) {
  let best = 0, bd = 1e9;
  for (let u = -1; u <= 1.001; u += 0.25) {
    const e = Math.abs(laneLat(T, u, i) - d);
    if (e < bd) { bd = e; best = u; }
  }
  return best;
}

export class AIDriver {
  constructor(entry, race, opts) {
    this.e = entry;
    this.race = race;
    this.skill = opts.skill;
    this.aggr = opts.aggression ?? 0.5;
    this.consistency = opts.consistency ?? 0.95;
    this.brakeEffort = opts.brake ?? 1;
    this.craft = opts.racecraft ?? 1;       // 0..1 racecraft / awareness
    this.startDelay = opts.startDelay ?? 0;
    this.lineBias = opts.lineBias ?? 0;
    this.push = clamp(((opts.level ?? 70) - 70) / 40, 0, 1);
    this.form = 1;                          // lap-to-lap pace variation
    this.formLap = -1;
    // Speed profiles for a low and a high tyre-grip level, built once; the profile we drive to is a
    // blend of the two for the grip the tyres have right now (compound x wear), so worn tyres mean
    // earlier braking and lower corner speeds without recomputing anything mid-race.
    [this.gLo, this.gHi] = G_RANGE[race.weatherPlan === 'raining' || race.weatherPlan === 'drying' ? 'mixed' : race.wet ? 'wet' : 'dry'];
    this.profLo = race.profileFor(this.skill, this.brakeEffort, this.gLo, entry.body.p);
    this.profHi = race.profileFor(this.skill, this.brakeEffort, this.gHi, entry.body.p);
    const n = race.T.N;
    this.prof = { I: { v: new Float32Array(n) }, L: { v: new Float32Array(n) }, R: { v: new Float32Array(n) } };
    this.gq = -1;
    this.setGrip(entry.body.gripMul * tyreGrip(entry.body.tyreWear));
    this.startEnd = race.mode === 'race' && entry.lap === 0 && !race.racing ? firstCornerExit(race.T) : 0;
    this.stalledAt = 0;
    this.u = this.startEnd ? Math.sign(entry.gridD) : laneOf(race.T, entry.d, entry.idx);
    this.uTarget = this.u;
    this.mode = 'line';
    this.defendUsed = -1;
    this.mistake = 0;
    this.error = 0;
    this.stuckT = 0;
    this.thinkT = 1;
    this.near = [];
    this.uHold = 0;
    this.drive = 0;                         // racing the cars around us: + chasing or under attack, - alone and looking after the car
  }

  setGrip(g) {
    this.gq = g;
    const w = (g - this.gLo) / (this.gHi - this.gLo);
    for (const k of ['I', 'L', 'R']) {
      const lo = this.profLo[k].v, hi = this.profHi[k].v, out = this.prof[k].v;
      for (let i = 0; i < out.length; i++) out[i] = lo[i] + (hi[i] - lo[i]) * w;
    }
  }

  vAt(u, j) {
    const p = this.prof;
    const I = p.I.v[j];
    return u >= 0 ? I + (p.L.v[j] - I) * u : I + (p.R.v[j] - I) * -u;
  }

  nextCorner(i, maxDist) {
    const T = this.race.T;
    const n = Math.round(maxDist / T.ds);
    for (let q = 4; q < n; q++) {
      const j = (i + q) % T.N;
      if (Math.abs(T.rl.kappa[j]) > 1 / 220) return { dist: q * T.ds, side: Math.sign(T.kappa[j] || T.rl.kappa[j]), idx: j };
    }
    return null;
  }

  // predicted lateral for another car at index j
  otherLat(o, j) {
    const T = this.race.T;
    if (o.pit || (o.exitLane && o.s < T.pit.x1)) return o.d; // still merging
    const u = o.ai ? o.ai.u : laneOf(T, o.d, o.idx);
    return laneLat(T, u, j);
  }

  // Use the separated lines through the first braking zone when the pack
  // is tight. Release each car to the normal planner as soon as it has room.
  holdGridLine(near, corner, v) {
    const e = this.e;
    if (!this.startEnd || e.dist >= this.startEnd || this.race.scOut || e.pitReq) return false;
    const stall = near.find(n => n.ds > 0 && n.ds < 40 && n.ov < 1 && n.o.lap === 0 && Math.sign(n.o.d) === this.u);
    if (stall && v > 5) this.stalledAt = e.dist + stall.ds;
    if (e.dist - e.gridS < 125 || e.dist < this.stalledAt + 42) return true;
    if (!near.some(n => Math.abs(n.ds) < 30)) return false;
    if (corner && corner.dist < 2.5 * v) return true;
    // A faster car can pull out of its column on a long run to Turn 1.
    const catching = near.some(n => n.ds > 0 && n.ds < 40 && n.closing > 2 && Math.abs(n.o.d - e.d) < 2.5);
    return !catching || near.some(n => n.ds > -16 && n.ds < 24 && Math.abs(n.o.d - e.d) >= 2.5);
  }

  think(dt) {
    const R = this.race, T = R.T, e = this.e, N = T.N;
    const v = e.body.speed();
    const launching = R.mode === 'race' && R.time - R.raceStart < 4;
    const corner = this.nextCorner(e.idx, 350);
    this.corner = corner;
    const near = [];
    let behind = null, behindGap = 1e9, ahead = null, aheadGap = 1e9;
    let playerBehind = false;
    let rivalAhead = 1e9, rivalBehind = 1e9; // metres to the nearest car we are racing for position, however far
    const P = T.pit;
    for (const o of R.entries) {
      if (o === e || o.dsq || o.gone || o.ghost > 0) continue;
      if (o.pit && o.pit.r < P.x0) continue;
      if (P.wall[o.idx] && P.onEntry?.(P.rel(o.s), o.d * P.side)) continue;
      // The divider stops at Eau Rouge. A driver crossing the grass can
      // approach the racing surface before the marked opening on Kemmel.
      if (o.exitLane && o.s < P.x0 && (o.s < P.lim1 || -o.d > (T.halfWidth?.[o.idx] ?? T.width / 2) + 3)) continue; // (Vallmar and Hallberg have one width, no halfWidth table)
      const ds = trackGap(e.s, o.s, T.length);
      if (!o.dnf && !o.pit && Math.abs(o.dist - e.dist) < T.length * 0.5) {
        if (ds > 0) rivalAhead = Math.min(rivalAhead, ds); else { rivalBehind = Math.min(rivalBehind, -ds); if (o.isPlayer && !o.autopilot && -ds < 12 * Math.max(25, v)) playerBehind = true; }
      }
      if (ds < (this.startEnd ? -32 : -14) || ds > 100) continue;
      const ov = o.body.speed();
      let oh = o.body.psi - Math.atan2(T.ty[o.idx], T.tx[o.idx]);
      oh = Math.atan2(Math.sin(oh), Math.cos(oh));
      const troubled = Math.abs(oh) > 0.35 || (!launching && ov < 0.55 * (o.ai ? o.ai.vAt(o.ai.u, o.idx) : v));
      // A faster car tucked up behind a slower class has already matched
      // its speed. Include the pace it could make in clear air when planning
      // a pass. Braking and collision avoidance still use actual speeds.
      let closing = v - ov;
      if (ds >= 6.5 && ds < 40 && closing > -2 && (!corner || corner.dist > v * 2.5)) {
        const theirPace = o.ai ? o.ai.vAt(o.ai.u, o.idx) : ov;
        const advantage = this.vAt(this.u, o.idx) - theirPace;
        if (advantage > 4) closing = Math.max(closing, 0.5 * advantage);
      }
      near.push({ o, ds, ov, troubled, closing });
      if (ds < -2 && -ds < behindGap) { behindGap = -ds; behind = o; }
      if (ds > 2 && ds < aheadGap) { aheadGap = ds; ahead = o; }
    }
    this.near = near;
    // Race the cars around us. A driver with a car in sight ahead digs deeper to catch and pass it,
    // one with a car filling the mirrors does the same to stay ahead, and one alone on the road
    // looks after the tyres. This is what keeps rivals in fights instead of strung out at their own
    // pace: the leader no longer drives away from a pack that has no reason to follow.
    {
      const secs = (m) => m / Math.max(25, v), tA = secs(rivalAhead), tB = secs(rivalBehind);
      let want = 0;
      if (R.mode === 'race' && R.racing && e.finishedAt == null && !sc0(R) && R.time - R.raceStart > 8) {
        want = tA < 1.2 ? 1 : tA < 12 ? 0.9 : 0;                  // a car to catch
        if (tB < 0.7) want = Math.max(want, 0.6);                 // a car to keep behind
        // nobody to catch and nobody close behind: back off, more the bigger the cushion. Never with
        // the driver behind: rivals do not wait for the player, the chosen difficulty stays honest.
        if (tA >= 12 && tB > 0.7 && !playerBehind) want = -sm01((tB - 0.7) / 2.5);
      }
      const headroom = clamp((1.03 - this.skill) / 0.2, 0.3, 1); // (a driver already at the limit has less to find)
      const target = want > 0 ? want * (0.028 + 0.012 * this.aggr) * headroom * (R.wet ? 0.5 : 1) : want * 0.03;
      this.drive += (target - this.drive) * Math.min(1, dt * 0.6);
    }
    this.inTraffic = near.some(n => n.ds > -10 && n.ds < 24);
    this.ahead = ahead; this.aheadGap = aheadGap;
    // blue flag: a car a lap ahead is right behind us -> no defending, ease off line
    this.blue = !!(behind && behindGap < 30 && behind.dist - e.dist > T.length * 0.5);
    // Battery: good racers save it for attack and defence.
    this.useErs = this.craft > 0.35
      ? (ahead && aheadGap < 70) || (behind && behindGap < 25) || e.body.ers > e.body.p.ersCap * (0.8 - 0.7 * this.push)
      : e.body.ers > e.body.p.ersCap * 0.5;

    if (this.holdGridLine(near, corner, v)) {
      this.mode = 'start';
      return;
    }
    this.startEnd = 0;
    // one defensive move per corner, decided on the straight
    if (behind && behindGap < 18 && corner && corner.dist < 350 && corner.dist > v * 1.3 && this.defendUsed !== corner.idx && this.defendUsed !== -corner.idx - 2 && R.racing) {
      if (behind.body.speed() > v - 1 && Math.random() < 0.5 + this.aggr * 0.45) this.defendUsed = corner.idx;
      else this.defendUsed = -corner.idx - 2; // decided not to
    }
    const sc = R.scOut;
    const defending = !sc && !this.blue && corner && this.defendUsed === corner.idx && corner.dist > v * 0.9;

    const fut = [0, 15, 35, 60, Math.max(90, v * 2.2)].map((m) => (e.idx + Math.round(m / T.ds)) % N);
    const myLatNow = e.d;
    let best = this.u, bestCost = 1e9;
    let leastBad = this.u, leastBadSep = -Infinity;
    const costs = [];
    const lap1 = e.lap <= 1 && R.racing;
    const sepReq = (lap1 ? 3.0 : 2.7) + (1 - this.craft) * 0.35 + (R.wet ? 0.3 : 0); // weaker drivers (and everyone in the rain) leave more room
    let ti = 0;
    for (let q = 0; q < 120; q += 8) { const j = (e.idx + q) % N; ti += (T.ds * 8 * (1 - T.kappa[j] * laneLat(T, 0, j))) / Math.max(5, this.vAt(0, j)); }
    for (const u of LANES) {
      let cost = Math.abs(u) * (sc ? 6 : 1.0) + Math.abs(u - this.u) * 0.8; // (single file behind the safety car)
      // time cost of the lane over the next stretch
      let tl = 0;
      for (let q = 0; q < 120; q += 8) { const j = (e.idx + q) % N; tl += (T.ds * 8 * (1 - T.kappa[j] * laneLat(T, u, j))) / Math.max(5, this.vAt(u, j)); }
      cost += (tl - ti) * 12;
      let blocked = false, minSep = 99;
      const latNow = laneLat(T, u, e.idx);
      for (const n of near) {
        const o = n.o, closing = v - n.ov;
        const along = Math.abs(n.ds) < 6.5 || (Math.abs(n.ds) < 13 && Math.abs(o.d - myLatNow) > 2.3 && Math.abs(n.ds - closing * 0.6) < 8);
        if (along) {
          // Signed clearance keeps a boxed driver on their own side, even
          // if a lane on the far side of the other car looks wide open.
          const side = Math.sign(myLatNow - o.d) || 1;
          minSep = Math.min(minSep, side * (latNow - o.d));
          for (const j of fut) minSep = Math.min(minSep, side * (laneLat(T, u, j) - this.otherLat(o, j)));
          if (minSep < sepReq) blocked = true;
        } else if (n.ds >= 6.5 && n.troubled) {
          const j = (e.idx + Math.round(n.ds / T.ds)) % N;
          if (Math.abs(laneLat(T, u, j) - o.d) < 4.0) cost += 30;
        } else if (n.ds >= 6.5) {
          const tCatch = n.closing > 0.3 ? (n.ds - 6) / n.closing : 99;
          if (tCatch < 4) {
            const j = (e.idx + Math.round((n.ds + n.ov * tCatch) / T.ds)) % N;
            const sep = Math.abs(laneLat(T, u, j) - this.otherLat(o, j));
            if (sep < 2.5) cost += 10 * (1 - tCatch / 4) + 3;
          } else if (n.ds < 60) {
            const j = (e.idx + Math.round(n.ds / T.ds)) % N;
            const behindThem = Math.abs(laneLat(T, u, j) - this.otherLat(o, j)) < 2.3;
            const onStraight = !corner || corner.dist > 220;
            if (behindThem && onStraight && n.ds > 9 && !sc) cost -= 1.3 * this.craft;   // take the tow
            else if (behindThem && n.ds < 35) cost += 0.6;                          // dirty air in corners
          }
        } else if (n.ds < -6.5 && n.ds > -14) {
          // don't chop across someone right behind us
          if (Math.abs(latNow - o.d) < 2.2 && Math.abs(u - this.u) > 0.1 && n.ov > v) cost += 4;
        }
      }
      if (blocked) {
        costs.push(1e9);
        if (minSep > leastBadSep) { leastBadSep = minSep; leastBad = u; }
        continue;
      }
      if (!sc && corner && ahead && aheadGap < 50 && v - ahead.body.speed() > -2) {
        cost -= Math.max(0, u * corner.side) * (1.5 + 2 * this.aggr) * (corner.dist < 250 ? 1 : 0.5);
      }
      if (defending) cost -= Math.max(0, u * corner.side) * 6;
      if (this.blue) cost -= Math.abs(u) * 3; // move off the racing line
      costs.push(cost);
      if (cost < bestCost) { bestCost = cost; best = u; }
    }
    this.boxed = bestCost >= 1e9;
    this.uHold -= dt;
    if (!this.boxed && best !== this.uTarget) {
      const curIdx = LANES.indexOf(this.uTarget);
      const curCost = curIdx >= 0 ? costs[curIdx] : 1e9;
      const committed = corner && corner.dist < v * 0.7 && !near.some(n => n.troubled);
      if (curCost >= 1e9 || (!committed && this.uHold <= 0 && bestCost < curCost - 0.4)) {
        this.uTarget = best;
        this.uHold = 1.15 - 0.5 * this.aggr;
      }
    }
    if (this.boxed) this.uTarget = leastBad;
    else if (this.pitting) this.uTarget = P.entryTarget ? 0 : P.side;
    // In clear air, line up the linked corners as a sequence. The short
    // planning horizon can otherwise strand a car on a passing line.
    else if (!near.length) this.uTarget = 0;
    this.mode = this.boxed ? 'boxed' : defending ? 'defend' : Math.abs(this.uTarget) > 0.1 ? 'lane' : 'line';
  }

  control(dt) {
    const R = this.race, T = R.T, e = this.e, body = e.body, N = T.N;
    // on the grid: foot on the brake, wheels straight, until the lights go out
    if (!R.racing && e.finishedAt == null) return { throttle: 0, brake: 1, steer: 0, hold: true, ers: false, drs: false };
    if (e.dnf) return { throttle: 0, brake: 1, steer: 0, ers: false, drs: false };
    // lost it: off the road toward the barrier, wheels locked
    if (e.losing != null) { const t = R.time - e.losing; return { throttle: t < 0.5 ? 1 : 0, brake: t < 0.5 ? 0 : 1, steer: t < 0.9 ? e.loseSide : -e.loseSide * 0.4, ers: false, drs: false }; }
    // tyres: a worn or harder set has less grip, so use the speed profile for the grip we have
    // (in the rain everyone leaves a margin: kerbs and paint are treacherous and the profile cannot see them)
    const gNow = body.gripMul * tyreGrip(body.tyreWear) * (R.wet ? 0.965 : 1);
    if (Math.abs(gNow - this.gq) > 0.004) this.setGrip(gNow);
    // reaction time at the start
    if (R.mode === 'race' && R.raceStart != null && R.time - R.raceStart < this.startDelay) return { throttle: 0, brake: 1, steer: 0, hold: true, ers: false, drs: false };
    // nobody drives every lap identically: a little form variation per lap, more for weaker drivers
    if (e.lap !== this.formLap) { this.formLap = e.lap; this.form = 1 + (Math.random() - 0.6) * (0.004 + 0.016 * (1 - this.craft)); }
    this.thinkT += dt;
    if (this.thinkT > 0.12 - 0.05 * this.craft) { this.think(this.thinkT); this.thinkT = 0; }

    const v = body.speed();
    // Commit to the chosen side at La Source. A full lane change at the
    // apex runs the outside car off the road as the hairpin opens up.
    const hairpin = T.ardennes && e.s > 220 && e.s < 314;
    const loaded = clamp(Math.abs(body.ayS) / 20, 0, 1);
    const du = (hairpin ? .19 : (0.55 + 0.35 * this.aggr) * (1 - 0.6 * loaded)) * dt;
    this.u += clamp(this.uTarget - this.u, -du, du);

    // ----- steering: pure pursuit to a point on the blended line
    const Ld = clamp(5 + v * 0.3, 7, 34);
    const jf = e.idx + e.frac + Ld / T.ds;
    const j0 = Math.floor(jf) % N, j1 = (j0 + 1) % N, f = jf - Math.floor(jf);
    let lat = laneLat(T, this.u, j0) * (1 - f) + laneLat(T, this.u, j1) * f;
    // The grid box seldom lies on a precomputed line. Follow its offset
    // along the road first, then ease across as speed and sight distance grow.
    lat += this.lineBias * (1 - Math.abs(this.u) * 0.65);
    if (this.startEnd) {
      const release = 30 + 25 * (1 - this.aggr);
      lat = e.gridD + (lat - e.gridD) * sm01((e.dist - e.gridS - release) / 90);
      // The middle is free between the two starting columns. Commit to
      // passing a stalled car there until our rear wheels are clear.
      if (this.stalledAt) lat *= sm01((e.dist - this.stalledAt - 7) / 35);
    }
    // pit stop this lap: move across to the pit side and peel off into the entry road
    const P = T.pit;
    let pitR = null;
    this.pitting = false;
    if (e.pitReq && R.racing && e.finishedAt == null) {
      const r = P.rel(e.s);
      if (r > P.e0 - 340 && r < P.e0 + 70) {
        this.pitting = true; pitR = r;
        if (!this.boxed) {
          const target = P.entryTarget ? P.entryTarget(r + Ld) : P.side * (T.width / 2 - 1.8);
          lat += (target - lat) * sm01((r - (P.e0 - 340)) / 230);
        }
      }
    }
    const cx = T.x[j0] * (1 - f) + T.x[j1] * f, cy = T.y[j0] * (1 - f) + T.y[j1] * f;
    const px = cx + T.nx[j0] * lat, py = cy + T.ny[j0] * lat;
    const c = Math.cos(body.psi), s = Math.sin(body.psi);
    const dx = px - body.X, dy = py - body.Y;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;
    const kpp = (2 * ly) / Math.max(1, lx * lx + ly * ly);
    let delta = Math.atan(body.p.L * kpp);
    delta += kpp * v * v * 0.00045;
    delta -= 0.12 * (body.r - v * kpp);
    // countersteer: point the front wheels along the velocity when the rear steps out
    const beta = Math.atan2(body.vy, Math.max(3, Math.abs(body.vx)));
    if (Math.abs(beta) > 0.04) delta += (beta - Math.sign(beta) * 0.04) * 1.1;
    let steer = clamp(delta / body.p.steerMax, -1, 1);
    if (lx < 0) steer = Math.sign(ly) || 1;

    // ----- speed target from the blended profile, with braking look-ahead
    const p = body.p;
    const push = this.push * (R.wet ? 0.4 : 1) * (this.boxed ? 0.5 : 1);
    // GTs need to start shedding speed sooner to keep the rear stable.
    // Interpolate between samples to avoid pulsing the pedals every two metres.
    const preview = e.classId === 'gtc' ? 0.21 : 0.16 - 0.03 * push;
    const lookF = e.frac + (v * preview + 3) / T.ds;
    const look = Math.floor(lookF), blend = lookF - look;
    const drsGain = body.drsOpen ? Math.cbrt(p.CdA / (p.CdA - p.drsCd)) : 1;
    const reserve = this.inTraffic ? (e.lap <= 1 || R.wet ? 0.055 : 0.03) : 0.035 * Math.abs(this.u); // (the pack is careful on the opening lap, then races)
    // The forward pass models acceleration with engine power alone. On
    // straights an expert can beat that estimate with ERS, DRS or a tow.
    // Keep the braking and corner limits, including those on the next lane.
    const targetAt = (u, j) => {
      const speed = this.vAt(u, j) * (1 - blend) + this.vAt(u, (j + 1) % N) * blend;
      const k = Math.max(Math.abs(T.rl.kappa[j]), Math.abs(u) * Math.abs((u > 0 ? T.lineL : T.lineR).kappa[j]));
      // Leave some lateral grip to hold a tighter line in fast corners.
      // Apply this ahead of turn-in, while we can still brake in a straight line.
      if (reserve && k * speed * speed > 12) return speed * (1 - reserve * sm01((k * speed * speed - 12) / 20));
      if (k > 0.005 || this.vAt(u, (j + 3) % N) < speed - 0.3) return speed;
      const gain = body.drsOpen && k < 0.001 && R.inDrsZone(j) ? drsGain : 1;
      return speed * gain + push * 10 * sm01(1 - k / 0.005);
    };
    let vt = targetAt(this.u, (e.idx + look) % N);
    const downforce = 0.5 * RHO * p.ClA * v * v;
    const decel = (30 + push * clamp(p.mu * (G + downforce / p.mass) - 30, 0, 8)) * Math.min(1, this.gq);
    for (let q = look; q < look + 85; q += 5) {
      const j = (e.idx + q) % N;
      const cornerSpeed = targetAt(this.uTarget, j);
      const distance = (q + blend - e.frac) * T.ds;
      const allow = Math.sqrt(cornerSpeed ** 2 + 2 * decel * Math.max(0, distance - v * (0.25 - 0.05 * push)));
      if (allow < vt) vt = allow;
    }
    const kap = Math.abs(T.rl.kappa[(e.idx + look) % N]);
    // dirty air: less downforce when following closely -> carry less speed in corners
    if (e.dirty > 0.05 && kap > 1 / 500) vt *= 1 - 0.09 * e.dirty;
    if (kap > 1 / 400 && (this.boxed || Math.abs(this.u - this.uTarget) > 0.15)) vt *= 0.95;
    if (e.dmg > 0 && kap > 1 / 800) vt *= 1 - 0.09 * e.dmg; // a broken wing
    vt *= this.form * (1 + this.drive);
    if (hairpin && Math.abs(this.u) > .15) vt = Math.min(vt, this.vAt(0, (e.idx + look) % N));
    if (R.wet && T.wetPace) vt *= T.wetPace[e.idx];
    // first lap in the rain, in the pack: nobody can see and nobody can stop, so everyone is careful
    if (R.wet && e.lap <= 1 && this.ahead && this.aheadGap < 40 && kap > 1 / 400) vt *= 0.95;
    // attacking down the inside: brake that little bit later
    if (this.mode === 'lane' && this.ahead && this.aheadGap < 16 && this.corner && this.corner.dist < v * 2.2 && Math.sign(this.u) === this.corner.side) vt *= 1 + 0.02 * this.aggr * this.craft;
    if (this.blue && kap < 1 / 150) vt *= 0.94;
    // Drivers get it wrong: now and then one misses a braking point (arrives a bit too fast and runs
    // wide). Never with a car close in front (a missed braking point there is a rear-ending, which
    // the driver in front could do nothing about), nor on the first lap, when a laptop driver in the
    // pack has enough to deal with. Rivals who lose the car altogether are planned by the race
    // (Race.crashPlan), away from the driver.
    if (this.error > 0) { vt *= 1.12; this.error -= dt; }
    else if (R.damage && R.racing && !this.startEnd && !R.scOut && e.finishedAt == null && e.lap >= 2 && this.corner && this.corner.dist < v * 2.2 && v > 45 && !(this.ahead && this.aheadGap < 30)) {
      if (Math.random() < (1 - this.consistency + 0.012) * dt * (R.wet ? 2 : 1) * 0.06) this.error = 0.7 + Math.random() * 0.5;
    }
    if (this.mistake > 0) { vt *= 1.05; this.mistake -= dt; }
    else if (R.racing && kap > 1 / 100 && Math.random() < (1 - this.consistency) * dt * 0.3) this.mistake = 0.7;

    // Refresh the actual gap every physics step. Compare lines at the SAME
    // point on the road: through a hairpin the car in the other lane can be
    // at our current lateral offset without being in our path.
    const corner = this.corner;
    const brakeLimit = brakingDecel(p, this.gq, v);
    for (const n of this.near) {
      const o = n.o;
      const ds = trackGap(e.s, o.s, T.length);
      if (ds < -6.5) continue;
      const ov = o.body.speed();
      if (ds > 0.5) {
        const offset = e.d - laneLat(T, this.u, e.idx);
        const path = this.startEnd && e.dist < this.stalledAt + 7 ? 0 : laneLat(T, this.u, o.idx) + offset * clamp(1 - ds / 35, 0, 1);
        if (Math.abs(o.d - path) < (n.troubled && !this.startEnd ? 3.1 : 2.35)) {
          // Leave time to react to braking up the queue. Close the last
          // few metres progressively instead of racing up to the rear wing.
          const headway = (this.startEnd ? 0.14 : 0.07) + 0.05 * (1 - this.craft) + (R.wet ? 0.08 : 0);
          const gap = ds - 6.4 - v * headway;
          const closing = Math.min(gap * 1.45, Math.sqrt((R.wet ? 11 : 17) * Math.max(0, gap)));
          const braking = clamp(-o.body.axS, 0, 40);
          vt = Math.min(vt, Math.max(0, ov + closing - braking * 0.1));
          // If the leader can outbrake us, our stopping distance must fit
          // inside theirs plus the spare road between the two cars.
          if (braking > brakeLimit) {
            const available = ov * ov / (2 * braking) + Math.max(0, gap);
            vt = Math.min(vt, Math.sqrt(2 * brakeLimit * available));
          }
        }
      }
      if (!this.startEnd && ds < 9 && corner && corner.dist < v * 2.0) {
        const outside = Math.sign(e.d - o.d) !== corner.side;
        const behindThem = ds > 1.5 || (ds > -1.0 && outside);
        if (behindThem && (this.boxed || Math.abs(this.otherLat(o, corner.idx) - laneLat(T, this.u, corner.idx)) < 2.8)) {
          vt = Math.min(vt, Math.max(ov - 3.5, vt * 0.6, 10));
        }
      }
    }
    // Safety car: no overtaking. Close up on whatever is ahead on the road and sit behind it; until
    // then a reduced pace. When it has gone in, the leader holds its pace up to the last stretch
    // before the line, then goes.
    if (R.scOut && e.finishedAt == null && !e.retired) {
      const c = R.sc, q = R.queueAhead(e);
      if (!q && c.phase === 'restart') { const r = P.rel(e.s); if (!(r > -140 && r < 300)) vt = Math.min(vt, R.scPace(e.idx)); }
      else vt *= q || c.phase === 'lead' || c.phase === 'inlap' ? 0.95 : 0.8; // (a held pace until it is out; then catch the queue)
      if (q) { const d = q.gap - (11 + 0.2 * v); vt = Math.min(vt, Math.max(0, q.v + Math.sign(d) * Math.sqrt(8 * Math.abs(d)) * 0.8)); }
    }
    if (pitR !== null) vt = Math.min(vt, Math.sqrt(60 * 60 + 2 * 24 * Math.max(0, P.e0 - pitR)));
    if (!R.racing) vt = 0;

    let throttle = 0, brake = 0;
    const err = vt - v;
    if (err > 0) throttle = clamp(0.25 + err * (0.4 + 0.38 * push), 0, 1);
    else if (err > -1.2) throttle = clamp(0.25 + err * 0.2, 0, 1);
    else brake = clamp(-err * 0.22, 0, 1);
    const rearSlip = Math.abs(Math.atan2(body.vy - body.p.b * body.r, Math.max(3, Math.abs(body.vx))));
    if (rearSlip > 0.07) throttle *= Math.max(0, 1 - (rearSlip - 0.07) * 9);
    // When the front washes wide on a long bend, wait for it to bite
    // before following the speed profile back onto the throttle.
    if (body.understeer > 0) {
      const wide = Math.sign(steer) * (laneLat(T, this.u, e.idx) - e.d);
      throttle *= 1 - body.understeer * sm01(wide / 1.5);
    }
    // progressive throttle on low-speed exits (no stamping on it in 2nd gear with lock on)
    if (v < 40 && Math.abs(steer) > 0.3) throttle = Math.min(throttle, 0.35 + (1 - Math.abs(steer)) * 0.8);
    if (body.spinR) throttle *= 0.6;

    // stuck / spun recovery
    const hd = Math.atan2(T.ty[e.idx], T.tx[e.idx]);
    let herr = body.psi - hd;
    herr = Math.atan2(Math.sin(herr), Math.cos(herr));
    if (R.racing && !e.retired && (v < 3 || Math.abs(herr) > 1.6)) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    if (this.stuckT > 3.5) { R.recover(e); this.stuckT = 0; this.u = laneOf(T, e.d, e.idx); this.uTarget = this.u; }

    const drs = e.drsAvail && R.inDrsZone(e.idx);
    // Save the battery when the tyres cannot even put engine power down.
    const rearLoad = p.mass * G * p.a / p.L + downforce * (1 - p.aeroBal);
    const ers = this.useErs && !R.scOut && p.ersP > 0 && v * p.mu * this.gq * rearLoad > p.P;
    return { throttle, brake, steer, ers, drs };
  }
}
