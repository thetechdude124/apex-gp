// AI driver. Drives the same physics model as the player. Each track has three
// optimised lines (ideal, left-constrained, right-constrained, >= 2.8 m apart) with
// their own speed profiles. The driver blends between them with a lane value
// u in [-1, 1] (-1 = right line, 0 = ideal, +1 = left line), chosen by a planner that
// scores each lane against every nearby car's predicted position through the next
// corners. That gives real racecraft: dive down the inside, switchback, side-by-side
// through a corner with the inside car slower, one defensive move, slipstream pulls,
// yielding when beaten into a corner, plus DRS/ERS usage and occasional mistakes.

import { G, RHO, TC_BASE, brakingDecel, tyreGrip } from './physics.js';
import { driverRisk, launchParams, NIGHTMARE_FROM } from './difficulty.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm01 = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const LANES = [-1, -0.5, 0, 0.5, 1];
// tyre-grip range the two anchor speed profiles are built for: [dry], [wet]
const G_RANGE = { dry: [0.8, 1.04], wet: [0.6, 0.78], mixed: [0.56, 1.04] }; // mixed: a race in which the weather changes

// The oval's banked turns are wider than the bends we look for on road courses.
const turnCurvature = T => 1 / (T.def.aiTurnRadius ?? 220);

// Find turn-in and exit for the first real bend on the racing line. The distance from
// the grid to turn-in varies by hundreds of metres between circuits.
function firstCorner(T) {
  const threshold = turnCurvature(T);
  let j = T.rl.kappa.findIndex(k => Math.abs(k) > threshold);
  if (j < 0) return { turn: 0, exit: 0, inside: 0 };
  const turn = T.length + j * T.ds, inside = Math.sign(T.rl.kappa[j]);
  while (j < T.N && Math.abs(T.rl.kappa[j]) > 1 / 350) j++;
  return { turn, exit: T.length + j * T.ds + 35, inside };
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
    this.risk = driverRisk(entry.short, opts.risk ?? opts.aggression);
    this.aggr = opts.aggression ?? 0.5;
    this.consistency = opts.consistency ?? 0.95;
    this.brakeEffort = opts.brake ?? 1;
    this.craft = opts.racecraft ?? 1;       // 0..1 racecraft / awareness
    this.startDelay = opts.startDelay ?? 0;
    this.lineBias = opts.lineBias ?? 0;
    this.push = clamp(((opts.level ?? 70) - 70) / 40, 0, 1);
    // The extra clear-air pace (longer sight line, later braking, earlier throttle) and the
    // late lunges belong to Nightmare alone, the level above the slider's 110. Up to Expert
    // the rivals lap as they always have.
    this.expert = clamp(((opts.level ?? 70) - NIGHTMARE_FROM) / 2, 0, 1);
    this.cornerCommitment = this.expert;
    this.form = 1;                          // lap-to-lap pace variation
    this.formLap = -1;
    // Speed profiles for a low and a high tyre-grip level, built once; the profile we drive to is a
    // blend of the two for the grip the tyres have right now (compound x wear), so worn tyres mean
    // earlier braking and lower corner speeds without recomputing anything mid-race.
    [this.gLo, this.gHi] = G_RANGE[race.forecast.mixed ? 'mixed' : race.wet ? 'wet' : 'dry'];
    this.profLo = race.profileFor(this.skill, this.brakeEffort, this.gLo, entry.body.p);
    this.profHi = race.profileFor(this.skill, this.brakeEffort, this.gHi, entry.body.p);
    const n = race.T.N;
    this.prof = { I: { v: new Float32Array(n) }, L: { v: new Float32Array(n) }, R: { v: new Float32Array(n) } };
    this.gq = -1;
    this.setGrip(entry.body.gripMul * tyreGrip(entry.body.tyreWear));
    this.startEnd = 0;
    if (race.mode === 'race' && entry.lap === 0 && !race.racing) {
      const { turn, exit, inside } = firstCorner(race.T);
      this.startTurn = turn;
      this.startEnd = exit;
      this.startInside = inside;
      this.mergeDistance = Math.min(220 + 50 * (1 - this.aggr), (turn - entry.gridS) * 0.65);
    }
    this.stallId = -1;
    this.u = this.startEnd ? Math.sign(entry.gridD) : laneOf(race.T, entry.d, entry.idx);
    this.uTarget = this.u;
    this.mode = 'line';
    this.passId = -1;
    this.passSide = 0;
    this.passUntil = 0;
    this.dive = 0;
    this.late = 0;
    this.brakeAt = -Infinity;
    this.intent = this.craft * (0.08 + 0.62 * this.risk + 0.30 * this.aggr);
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
      // Plan around the practice limit, with room for a learner to pass on a straight.
      if (this.race.practiceKmh) {
        const limit = this.race.practiceKmh / 3.6 * .95;
        for (let i = 0; i < out.length; i++) out[i] = Math.min(out[i], limit);
      }
    }
  }

  vAt(u, j) {
    const p = this.prof;
    const I = p.I.v[j];
    return u >= 0 ? I + (p.L.v[j] - I) * u : I + (p.R.v[j] - I) * -u;
  }

  nextCorner(i, maxDist) {
    const T = this.race.T;
    const n = Math.round(maxDist / T.ds), threshold = turnCurvature(T);
    for (let q = 4; q < n; q++) {
      const j = (i + q) % T.N;
      if (Math.abs(T.rl.kappa[j]) > threshold) return { dist: q * T.ds, side: Math.sign(T.kappa[j] || T.rl.kappa[j]), idx: j };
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

  // Draw once at lights out. A rolling start skips these draws entirely.
  prepareLaunch() {
    const launch = launchParams();
    if (this.startDelay > 0) this.startDelay += launch.delay; // keep scripted instant starts
    this.launchTraction = launch.traction;
    // Bolder drivers favour the inside. Each picks their own path and
    // how far to run straight before peeling out of the grid box.
    const bias = this.startInside * (this.intent - 0.4);
    this.startD = this.e.gridD + bias + (Math.random() - 0.5) * 2.4;
    this.startTarget = this.startD;
    this.pullOut = 20 + 16 * Math.random();
  }

  // Allow time to tuck in behind a rival before the racing lines converge.
  approachingTurn(v) {
    return this.startTurn - this.e.dist < this.mergeDistance + v * 1.4;
  }

  // On the run to Turn 1 there's often room for a third car between
  // the two racing lines. Pick a gap in metres, then commit to it.
  startLine(near, v) {
    const e = this.e, T = this.race.T;
    if (!this.startEnd || e.dist >= this.startEnd || this.race.scOut || e.pitReq) return false;
    if (e.dist - e.gridS > 80 && !near.some(n => Math.abs(n.ds) < 32)) return false;
    if (this.approachingTurn(v)) return true;

    // A car left on its marks needs an earlier move. Keep track of the
    // car itself so we stay clear if it gets going during the pass.
    if (this.stallId >= 0) return true;
    if (this.race.time - this.race.raceStart > 0.48) {
      const stall = near.find(n => n.ds > 0 && n.ds < 40 && n.ov < 0.4 && n.o.lap === 0 && Math.sign(n.o.d) === this.u);
      if (stall) { this.stallId = stall.o.id; return true; }
    }
    if (this.passId >= 0 || v < 10) return true;

    // Pull out if a slow launch ahead would cost us the run. Check both
    // current and intended paths, including cars coming up from behind.
    let ahead = null;
    for (const n of near) {
      if (n.ds <= 6 || Math.abs(n.o.d - e.d) >= 2.5) continue;
      if (!ahead || n.ds < ahead.ds) ahead = n;
    }
    if (!ahead) return true;
    // Once stuck in the tow the speed difference can disappear.
    const { o } = ahead;
    const advantage = o.ai && o.classId !== e.classId ? this.vAt(0, o.idx) - o.ai.vAt(0, o.idx) : 0;
    const gain = Math.max(ahead.closing, advantage * 0.5);
    if (gain < 1.2 || ahead.ds > 10 + gain * (1.8 + this.intent)) return true;
    const target = car => car.ai?.startEnd ? car.ai.startTarget : car.d;
    const other = target(o);
    const edge = (T.halfWidth?.[e.idx] ?? T.width / 2) - 1.4;
    const side = Math.sign(this.startD - other) || -this.u;
    for (const sign of [side, -side]) {
      const d = other + sign * 2.95;
      if (Math.abs(d) > edge || (e.d - o.d) * sign < -0.8) continue;
      if (near.some(n => n !== ahead && n.ds > -10 && n.ds < ahead.ds + 5 &&
          (Math.abs(n.o.d - d) < 2.55 || Math.abs(target(n.o) - d) < 2.55))) continue;
      this.startTarget = d;
      this.passId = o.id;
      break;
    }
    return true;
  }

  // Decide whether to pull out before committing to a lane. A matched-speed
  // tow hides a prototype's advantage, especially at corner exit. Compare both
  // cars' clear-air profiles over the same stretch, including the next bend.
  passingSide(n, corner, v) {
    const { e, race: R } = this, T = R.T, { o, ds, ov, sep } = n;
    const closing = v - ov;
    if (n.troubled || o.pit || o.exitLane || ds > 55 || closing < -3) return 0;
    const committed = this.passId === o.id && R.time < this.passUntil && ds < 28;
    const mixed = e.classId !== o.classId;
    const intent = this.intent * (R.wet ? 0.6 : 1);
    const j1 = (o.idx + Math.round(ov * 0.8 / T.ds)) % T.N;
    const j2 = (o.idx + Math.round(ov * 1.6 / T.ds)) % T.N;
    const advantage = o.ai
      ? (this.vAt(0, o.idx) + this.vAt(0, j1) + this.vAt(0, j2)
        - o.ai.vAt(0, o.idx) - o.ai.vAt(0, j1) - o.ai.vAt(0, j2)) / 3
      : this.vAt(0, o.idx) - ov;
    const faster = mixed && advantage > 2;
    const gain = Math.max(closing, advantage * (faster ? 0.85 : 0.5));
    const turn = corner && corner.dist > v * 0.65 && corner.dist < v * 3.5;
    const reach = 5 + (turn ? 18 : 8) * intent + Math.max(0, gain) * (1.6 + intent);
    // A less experienced driver needs a clearer speed advantage
    // before leaving the tow. Only the boldest take a marginal gap on the inside.
    const marginal = !faster && gain < Math.max(0.8, 3.5 - 5 * intent + 3.5 * (1 - this.craft));
    if (!committed && (ds > reach || (marginal && !(turn && intent > 0.75)))) return 0;
    const theirLane = o.ai ? o.ai.u + clamp(o.ai.uTarget - o.ai.u, -0.65, 0.65) : laneOf(T, o.d, o.idx);

    // A side must be open where we pull out, not just at a single
    // predicted catch point. Reject a move across an occupied lane.
    let best = 0, score = -Infinity;
    for (const side of [-1, 1]) {
      if (sep * side < -1.8) continue;
      const space = side * (laneLat(T, side, o.idx) - o.d);
      const exit = side * (laneLat(T, side, j1) - laneLat(T, theirLane, j1));
      const holding = committed && side === this.passSide;
      if (this.near.some(m => m !== n && m.ds > -12 && m.ds < ds + 12 &&
        (m.sep * side < -1.5 || Math.abs(laneLat(T, side, m.o.idx) - m.o.d) < 2.7))) continue;
      if (holding && sep * side > 2.2) return side;
      if (Math.max(space, exit) < 2.7 || space < -0.6 || exit < 1.8) continue;
      // Some linked bends are flat on the ideal line but require a lift
      // on either side. Stay in the tow until a quicker route opens.
      if (mixed && o.ai && !holding && (this.vAt(side, j1) < o.ai.vAt(0, j1) - 1
          || this.vAt(side, j2) < o.ai.vAt(0, j2) - 2)) continue;
      const inside = turn && corner.side === side;
      if (!holding && marginal && !inside) continue;
      const value = (holding ? 3 : 0) + Math.min(4, space) + Math.min(4, exit) + this.u * side * 2
        + (inside ? intent * 4 : 0) + (this.vAt(side, j2) - this.vAt(0, j2)) * 0.2;
      if (value > score) { best = side; score = value; }
    }
    return best;
  }

  // Once a car shows its nose hold our own side through the corner.
  // The ideal line can cross both passing lines in the space of a bend.
  fightForRoom(corner, v) {
    const { near, ahead, aheadGap, race: R } = this;
    const along = near.find(n => !n.troubled && ((Math.abs(n.ds) < 8 && Math.abs(n.sep) > 1.7)
      || (n.ds < 0 && n.ds > -14 && n.ov >= v - 1 && Math.abs(n.sep) > 2.2)));
    const rival = along || (ahead && aheadGap > 6 && !this.blue && near.find(n => n.o === ahead));
    if (!rival) return false;
    const side = along ? Math.sign(along.sep) : this.passingSide(rival, corner, v);
    if (!side || near.some(n => n !== rival && Math.abs(n.ds) < 12 && n.sep * side < 2.4)) return false;
    if (!along && (this.passId !== ahead.id || this.passSide !== side)) {
      this.passId = ahead.id;
      this.passSide = side;
      this.passUntil = R.time + 2.4 + 1.6 * this.intent;
    }
    this.boxed = false;
    this.mode = along ? 'room' : 'attack';
    this.uTarget = side;
    this.uHold = 0.35;
    // Only brake later once established in a clear inside lane. A late
    // arrival in a queue still has to respect the car ahead's braking.
    if (rival.o === ahead && ahead.id === this.passId && aheadGap < 17 && corner && corner.side === side
        && corner.dist < v * 2.4 && rival.sep * side > 2.6 && !R.wet && !this.crowd) {
      this.dive = sm01((this.intent - 0.45) / 0.5);
    }
    return true;
  }

  think(dt) {
    const R = this.race, T = R.T, e = this.e, N = T.N;
    const v = e.body.speed();
    const launching = R.mode === 'race' && R.time - R.raceStart < 4;
    const corner = this.nextCorner(e.idx, 350);
    this.corner = corner;
    const near = [];
    let behind = null, behindGap = 1e9, ahead = null, aheadGap = 1e9;
    let playerBehind = false, closeCars = 0;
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
      if (ds < -32 || ds > 100) continue;
      if (ds > -9 && ds < 48) closeCars++;
      const ov = o.body.speed();
      let oh = o.body.psi - Math.atan2(T.ty[o.idx], T.tx[o.idx]);
      oh = Math.atan2(Math.sin(oh), Math.cos(oh));
      const troubled = Math.abs(oh) > 0.35 || (!launching && ov < 0.55 * (o.ai ? o.ai.vAt(o.ai.u, o.idx) : v));
      // Measure lateral clearance at the same road station. Cars in line
      // through an S bend can be several metres apart across the track.
      const sep = ds >= 0 ? e.d + laneLat(T, this.u, o.idx) - laneLat(T, this.u, e.idx) - o.d
        : e.d - (o.d + this.otherLat(o, e.idx) - this.otherLat(o, o.idx));
      near.push({ o, ds, ov, troubled, closing: v - ov, sep });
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
      // Save the last bit of grip for a fight. Spend more of it on
      // the last lap when there's no time to set up another opportunity.
      const attack = this.expert * sm01((2 - tA) / 1.5) * (e.lap === R.laps ? 1 : this.intent);
      const target = want > 0
        ? want * ((0.028 + 0.012 * this.aggr) * headroom + 0.012 * attack) * (R.wet ? 0.5 : 1)
        : want * (0.03 - 0.024 * this.expert);
      this.drive += (target - this.drive) * Math.min(1, dt * 0.6);
    }
    this.crowd = closeCars > 1 && aheadGap < 50;
    this.inTraffic = near.some(n => n.ds > -10 && n.ds < 24);
    // Reserve extra grip in a pack or in the wet. Look through a
    // gentle turn-in for a much tighter hairpin before committing.
    this.tightTurn = false;
    const cautious = R.wet || e.lap <= 1 || this.crowd;
    if (cautious && this.inTraffic && corner && corner.dist < 160) {
      for (let q = 0; q * T.ds < 160; q += 4) {
        if (Math.abs(T.rl.kappa[(e.idx + q) % N]) > 1 / 25) { this.tightTurn = true; break; }
      }
    }
    this.ahead = ahead; this.aheadGap = aheadGap;
    // Blue flag. Hold a predictable line and lift to let the leader by.
    this.blue = !!(behind && behindGap < 30 && behind.dist - e.dist > T.length * 0.5);
    // Battery: good racers save it for attack and defence.
    this.useErs = this.craft > 0.35
      ? (ahead && aheadGap < 70) || (behind && behindGap < 25) || e.body.ers > e.body.p.ersCap * (0.8 - 0.7 * this.push)
      : e.body.ers > e.body.p.ersCap * 0.5;

    if (this.startLine(near, v)) {
      this.mode = 'start';
      return;
    }
    this.startEnd = 0;
    const sc = R.scOut;
    const green = R.racing && !sc && !this.pitting && !e.exitLane && e.finishedAt == null && R.flagAt(e.idx, e) !== 'yellow';
    // Judge each braking zone once. A few of the field gamble another
    // fraction of a second on the brakes in clear air, especially chasing.
    // Cancel the gamble as soon as another car or a flag enters the picture.
    const clear = green && R.mode === 'race' && e.lap > 1 && !R.wet && !e.pitReq && !e.dmg
      && this.risk > 0.8 && this.expert > 0 && !near.some(n => n.ds > -22 && n.ds < 45);
    if (!clear) this.late = 0;
    else if (v > 40 && R.time - this.brakeAt > 4 && this.vAt(0, (e.idx + 20) % N) < v - 7) {
      const urge = this.drive > 0 ? 1 : 0.85;
      this.late = Math.random() ** 2.5 * this.risk * this.expert * urge * 0.66;
      this.brakeAt = R.time;
    }
    this.dive = 0;
    if (green && this.fightForRoom(corner, v)) return;
    this.passId = -1;
    this.passSide = 0;

    // In clear air line up linked corners as a sequence. Avoid weaving
    // across a faster class coming through from behind.
    if (!near.length || (behind && behind.classId !== e.classId && near.every(n => n.ds < -14))) {
      this.boxed = false;
      this.uHold = 0;
      this.uTarget = this.pitting && !P.entryTarget ? P.side : 0;
      this.mode = this.uTarget ? 'lane' : 'line';
      return;
    }
    // Race for position within class. A GT holds its normal line until a
    // prototype shows alongside, even if they're still on the same lap.
    const canDefend = green && !this.blue && behind && behind.classId === e.classId;
    if (canDefend && behindGap < 24 && corner && corner.dist > v * 1.5 && this.defendUsed !== corner.idx && this.defendUsed !== -corner.idx - 2) {
      if (behind.body.speed() > v - 1 && Math.random() < 0.20 + this.intent * 0.65) this.defendUsed = corner.idx;
      else this.defendUsed = -corner.idx - 2;
    }
    const defending = canDefend && corner && this.defendUsed === corner.idx && corner.dist > v * 0.9;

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

      if (defending) cost -= Math.max(0, u * corner.side) * 6;
      if (this.blue) cost += Math.abs(u - this.u) * 3; // stay predictable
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
    const gNow = body.gripMul * tyreGrip(body.tyreWear) * (1 - .035 * R.wetness);
    if (Math.abs(gNow - this.gq) > 0.004) this.setGrip(gNow);
    // reaction time at the start
    if (this.startEnd && this.launchTraction == null) this.prepareLaunch();
    if (R.mode === 'race' && R.raceStart != null && R.time - R.raceStart < this.startDelay) return { throttle: 0, brake: 1, steer: 0, hold: true, ers: false, drs: false };
    // nobody drives every lap identically: a little form variation per lap, more for weaker drivers
    if (e.lap !== this.formLap) { this.formLap = e.lap; this.form = 1 + (Math.random() - 0.6) * (0.004 + 0.016 * (1 - this.craft)); }
    this.thinkT += dt;
    if (this.thinkT > 0.12 - 0.05 * this.craft) { this.think(this.thinkT); this.thinkT = 0; }

    const v = body.speed();
    // Commit to the chosen side through La Source, the climb into Massenet
    // and the hotel hairpin. Swapping lanes under load runs the outside car
    // into the barrier before the corner opens up.
    const monaco = T.id === 'monaco';
    const holdLine = T.ardennes && e.s > 220 && e.s < 314 ||
      monaco && (e.s > 515 && e.s < 934 || e.s > 1200 && e.s < 1300);
    const loaded = clamp(Math.abs(body.ayS) / 20, 0, 1);
    const change = this.mode === 'attack' || this.mode === 'room' ? 0.9 + 0.45 * this.intent : 0.55 + 0.35 * this.aggr;
    const du = (holdLine ? .19 : change * (1 - 0.6 * loaded)) * dt;
    this.u += clamp(this.uTarget - this.u, -du, du);

    // ----- steering: pure pursuit to a point on the blended line
    // In clear air look further through the corner. The extra lead lets
    // an expert turn in progressively and unwind the wheel sooner on exit.
    // Keep the short sight line for precise placement in a fight.
    const pace = R.scOut || this.startEnd || this.pitting || e.exitLane ? 0
      : this.expert * (1 - R.wetness) * (this.inTraffic ? 0.35 : 1);
    // On a compressed grid there can be only four metres of clear road
    // behind a stalled car. Look closer to get the steering lock on early.
    const avoiding = this.startEnd && this.stallId >= 0 && v < 10;
    // At low speed the usual preview can already be looking back across
    // the hairpin island or through the other half of a chicane.
    const Ld = avoiding ? 1.5 + v * 0.65
      : monaco ? clamp(2 + v * (.33 + .06 * pace), 6, 32)
      : clamp(5 + v * (0.3 + 0.15 * pace), 7, 34);
    const jf = e.idx + e.frac + Ld / T.ds;
    const j0 = Math.floor(jf) % N, j1 = (j0 + 1) % N, f = jf - Math.floor(jf);
    let lat = laneLat(T, this.u, j0) * (1 - f) + laneLat(T, this.u, j1) * f;
    lat += this.lineBias * (1 - Math.abs(this.u) * 0.65);
    // Fan out once there's speed to steer, and feed back onto the
    // corner lines progressively before the pack has to brake.
    const merging = this.startEnd && this.approachingTurn(v);
    let startWeight = 0;
    if (this.startEnd) {
      startWeight = sm01(2 * (this.startTurn - e.dist) / this.mergeDistance - 1);
      const step = (2.5 + this.intent) * dt;
      this.startD += clamp(this.startTarget - this.startD, -step, step);
      let d = e.gridD + (this.startD - e.gridD) * sm01((e.dist - e.gridS - this.pullOut) / 55);
      if (this.stallId >= 0) d *= sm01((e.dist - R.entries[this.stallId].dist - 7) / 35);
      lat += (d - lat) * startWeight;
      if (startWeight) for (const n of this.near) {
        if (Math.abs(n.ds) > 7 || Math.abs(e.d - n.o.d) < 1.7) continue;
        // Never turn across a car that still has its nose alongside.
        const side = Math.sign(e.d - n.o.d);
        if (side * (lat - n.o.d) < 2.5) lat = n.o.d + side * 2.5;
      }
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
    // At Fairmont the road normal rotates by over 10° per sample. Interpolate
    // it along with the centre so the steering target doesn't jump at each row.
    let px = cx + T.nx[j0] * lat, py = cy + T.ny[j0] * lat;
    if (monaco) {
      px += (T.nx[j1] - T.nx[j0]) * (f * lat);
      py += (T.ny[j1] - T.ny[j0]) * (f * lat);
    }
    const c = Math.cos(body.psi), s = Math.sin(body.psi);
    const dx = px - body.X, dy = py - body.Y;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;
    const kpp = (2 * ly) / Math.max(1, lx * lx + ly * ly);
    let delta = Math.atan(body.p.L * kpp);
    delta += kpp * v * v * (0.00045 + 0.0003 * pace);
    delta -= 0.12 * (body.r - v * kpp);
    const beta = Math.atan2(body.vy, Math.max(3, Math.abs(body.vx)));
    // Aim along the velocity vector as the chassis rotates under load.
    // Stop anticipating slip if the rear lets go and countersteer instead.
    delta -= 0.6 * pace * clamp(beta, -0.055, 0.055) * sm01((v - 16) / 18) * (1 - body.oversteer);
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
      if (reserve && k * speed * speed > 12) {
        // A wide arc may carry more speed by itself, but needs spare
        // grip to stay outside another car through a tightening bend.
        const safe = this.tightTurn ? Math.min(speed, this.vAt(0, j)) : speed;
        return safe * (1 - reserve * sm01((k * speed * speed - 12) / 20));
      }
      if (k > 0.005 || this.vAt(u, (j + 3) % N) < speed - 0.3) return speed;
      const gain = body.drsOpen && k < 0.001 && R.inDrsZone(j) ? drsGain : 1;
      return speed * gain + push * 10 * sm01(1 - k / 0.005);
    };
    let vt = targetAt(this.u, (e.idx + look) % N);
    const downforce = 0.5 * RHO * p.ClA * v * v;
    const decel = (30 + push * clamp(p.mu * (G + downforce / p.mass) - 30, 0, 8 + 4 * pace)) * Math.min(1, this.gq);
    for (let q = look; q < look + 85; q += 5) {
      const j = (e.idx + q) % N;
      const cornerSpeed = targetAt(this.uTarget, j);
      const distance = (q + blend - e.frac) * T.ds;
      const allow = Math.sqrt(cornerSpeed ** 2 + 2 * decel * Math.max(0, distance - v * (0.25 - 0.05 * push - 0.03 * pace)));
      if (allow < vt) vt = allow;
    }
    const kap = Math.abs(T.rl.kappa[(e.idx + look) % N]);
    // dirty air: less downforce when following closely -> carry less speed in corners
    if (e.dirty > 0.05 && kap > 1 / 500) vt *= 1 - 0.09 * e.dirty;
    if (kap > 1 / 400 && (this.boxed || Math.abs(this.u - this.uTarget) > 0.15)) vt *= 0.95;
    if (e.dmg > 0 && kap > 1 / 800) vt *= 1 - 0.09 * e.dmg; // a broken wing
    // Read the slope of the speed profile, in m/s gained over the next
    // 20 m. Trail off the extra commitment under hard braking, then feed
    // in power as the line opens. These are targets for the pedals only.
    if (pace) {
      const gain = this.vAt(this.u, (e.idx + 10) % N) - this.vAt(this.u, e.idx);
      vt *= 1 + pace * (0.055 + 0.025 * sm01(gain / 1.5) - 0.018 * sm01(-gain / 8));
      // Only on the clear ideal line. Use the car's current position so the
      // look-ahead cannot pull a corner adjustment back onto the straight.
      if (this.cornerCommitment && T.def.aiCornerPace && !R.wetness && !this.near.length &&
          !this.u && !this.uTarget && !e.dmg && !e.pitReq && e.finishedAt == null &&
          (R.mode === 'trial' || e.lap > 1) && R.time - this.brakeAt >= 3 && this.error <= 0 && this.mistake <= 0) {
        const extra = T.def.aiCornerPace(e.s, e.classId);
        if (extra && R.flagAt(e.idx, e) !== 'yellow') vt *= 1 + extra * this.cornerCommitment;
      }
    }
    // Keep steering grip in reserve when racing off line between the walls.
    if (monaco) vt *= 1 - .075 * Math.max(this.inTraffic ? .8 : 0, Math.abs(this.u)) * sm01(kap * 200);
    const brakeLimit = brakingDecel(p, this.gq, v);
    // Convert the delayed braking point to the speed the driver would
    // expect to carry at this point. Bound it by the car's braking ability.
    if (this.late && R.time - this.brakeAt < 3) {
      const loss = this.vAt(this.u, e.idx) - this.vAt(this.u, (e.idx + 10) % N);
      vt += Math.min(0.4 * brakeLimit, Math.max(0, loss) * v * this.late / (10 * T.ds));
    }
    vt *= this.form * (1 + this.drive);
    if (holdLine && Math.abs(this.u) > .15) vt = Math.min(vt, this.vAt(0, (e.idx + look) % N));
    if (R.wetness && T.wetPace) vt *= 1 + (T.wetPace[e.idx] - 1) * R.wetness;
    // first lap in the rain, in the pack: nobody can see and nobody can stop, so everyone is careful
    if (R.wet && e.lap <= 1 && this.ahead && this.aheadGap < 40 && kap > 1 / 400) vt *= 0.95;
    if (this.dive && this.vAt(this.u, (e.idx + 10) % N) < v - 1) vt *= 1 + 0.075 * this.dive;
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
    // At Fairmont, 9 m along the centreline is only about 6 m between
    // two cars on the inside. Open the gap progressively on the approach.
    const extraGap = monaco ? 3 * sm01((e.s - 1160) / 50) * sm01((1290 - e.s) / 20) : 0;
    for (const n of this.near) {
      const o = n.o;
      const ds = trackGap(e.s, o.s, T.length);
      if (ds < -6.5) continue;
      const ov = o.body.speed();
      if (ds > (merging ? 0 : 0.5)) {
        const offset = e.d - laneLat(T, this.u, e.idx);
        const line = laneLat(T, this.u, o.idx) + offset * clamp(1 - ds / 35, 0, 1);
        const path = line + (lat - line) * startWeight;
        // In a braking queue the lines can converge before the driver
        // has time to finish pulling out. Check that path as well.
        let space = Math.abs(o.d - path);
        // Sort out three-wide runs before turn-in. The trailing car
        // eases off while there is still space to run side by side.
        if (merging && o.ai?.startEnd && this.u === o.ai.u) space = 0;
        if (startWeight && ds < 10) {
          const clearance = Math.abs(e.d - o.d);
          if (o.id !== this.stallId || clearance < 1.25) space = Math.min(space, clearance);
        }
        if (this.crowd && ds > 6 && ds < 32 && v > ov && o.body.axS < -5) {
          const j = (o.idx + Math.round(0.4 * ov / T.ds)) % N;
          space = Math.min(space, Math.abs(laneLat(T, this.u, j) - this.otherLat(o, j)));
        }
        if (space < (n.troubled && !this.startEnd ? 3.1 : 2.35)) {
          // Leave time to react to braking up the queue. Close the last
          // few metres progressively instead of racing up to the rear wing.
          const margin = this.startEnd ? 0.14 : this.crowd ? 0.15 : 0.07 - 0.04 * this.intent + 0.095 * (1 - this.craft) ** 2;
          // Accelerating together needs less space than a braking queue.
          // Avoid a wave of unnecessary lifts all the way down the grid.
          const launch = startWeight * (1 - sm01((-o.body.axS - 1) / 4));
          const headway = (margin + 0.05 * (1 - this.craft) + (R.wet ? 0.08 : 0)) * (1 - 0.88 * launch);
          const gap = ds - 6.4 - v * headway - extraGap;
          const closing = Math.min(gap * 1.45, Math.sqrt((R.wet ? 11 : 17) * Math.max(0, gap)));
          const braking = clamp(-o.body.axS, 0, 40);
          vt = Math.min(vt, Math.max(0, ov + closing - braking * (this.crowd ? 0.22 : 0.1)));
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
    if (pitR !== null) vt = Math.min(vt, Math.sqrt((P.approachSpeed ?? 60) ** 2 + 2 * 24 * Math.max(0, P.e0 - pitR)));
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
    const input = { throttle, brake, steer, ers, drs };
    if (this.startEnd && e.dist - e.gridS < 90) {
      // Blend back to normal traction control once, before Turn 1.
      input.launchTraction = TC_BASE + (this.launchTraction - TC_BASE) * (1 - sm01((e.dist - e.gridS - 40) / 50));
    }
    return input;
  }
}
