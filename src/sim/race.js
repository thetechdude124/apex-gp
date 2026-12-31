// Race manager: physics substeps, track surfaces, walls, car-to-car contact,
// slipstream/dirty air, DRS detection, laps/sectors/gaps, track limits, results.
import { CarBody, CAR, SURF, SURF_WET, COMPOUNDS, diffPercent, computeProfile, tyreGrip, warmGrip, WARM } from './physics.js';
import { forecastFor, initialConditions, advanceConditions } from './conditions.js';
import { SETUPS, VEHICLES, vehicleId, carParams, damagePart } from './vehicles.js';
import {
  ASSIST_DECEL, ASSIST_MARGIN, BOX_LENGTH, BOX_WIDTH, JUMP_WAIT, SERVICE_TIME,
  boxBrake, boxError, boxOffset, brakingAt, brakingDistance, bypassBraking, manualBoxInput, overPitLimit, pitProjection,
} from './pit.js';
import { lineFromOffsets, project } from './trackgen.js';
import { bankPose, roadHeading } from './banking.js';
import { AIDriver, laneOf } from './ai.js';
import { gridStep } from './grid.js';
import { markPracticeBraking } from './practice.js';
import { placeMomentCar, resumeMoment } from './moments.js';

export const SUBSTEP = 1 / 240;
const CAR_R = 0.95;
const WALL_RADIUS = 1, WALL_HALF_LENGTH = 2.2; // rounded ends and half the straight section
// Damage, by level. Speeds are m/s straight into a wall, or closing on another car.
//   'on' (FORGIVING, the default): people race on laptop keyboards and touch things. Only a real
//        blow with the nose breaks the front wing, the wing never costs more than a fifth of the
//        downforce, and contact never ends anybody's race. A car hit from behind or alongside is
//        the victim and keeps its wing. No car-to-car damage in the first 15 s of the race.
//   'full' (REALISTIC): lower thresholds, a very hard hit ends the race, the tail counts too.
// A single touch is many contact points over several physics steps: it counts once, at its
// hardest (see hit), instead of once per point per step as before.
const DAMAGE = {
  // (the default: a real knock is needed, about 60 km/h into a wall or 50 km/h closing on a car, a first touch costs a
  //  tenth and not a quarter, and the car can never lose more than half)
  on: { wing: 17, carWing: 14, span: 16, base: 0.1, gain: 0.4, out: Infinity, cap: 0.5, tail: false, startGrace: 15 },
  full: { wing: 9, carWing: 8, span: 11, base: 0.25, gain: 0.55, out: 20, cap: 1, tail: true, startGrace: 4 },
};
const CIRCLES = [1.75, 0.2, -1.6];
const IDLE = { throttle: 0, brake: 0, steer: 0 };
const WRECK = { throttle: 0, brake: 1, steer: 0, hold: true, ers: false, drs: false }; // (hold: a wreck sits on its brakes, it does not select reverse)

const sm01 = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// How hard the reference car of a late pit entry brakes, as a share of the braking estimate (see entryRef).
const REF_BRAKE = 0.9;
const HELD_LAUNCH = 0.35; // seconds after lights out before a held throttle launches the car
export class Race {
  constructor(T, opts) {
    if (T.forGrid) {
      const field = opts.eventField ? opts.grid.concat(opts.eventField) : opts.grid;
      T = T.forGrid(field.map(g => VEHICLES[vehicleId(g.vehicle)].classId));
    }
    this.T = T;
    this.opts = opts;
    this.laps = opts.laps ?? 5;
    this.mode = opts.mode ?? 'race'; // 'race' | 'trial'
    // One-shot qualifying also runs on an empty track with a rolling start.
    this.isTimeTrial = this.mode === 'trial' && !opts.qualifying;
    this.practiceKmh = opts.practice && !opts.qualifying ? (T.def.practiceKmh ?? 0) : 0;
    if (this.isTimeTrial) this.trialLaps = [];
    this.time = 0;
    this.raceTime = 0;
    this.state = 'grid'; // grid -> lights -> racing -> finished
    // pit stops: 'off' | 'optional' | 'required' (must stop once and use two compounds)
    const D = Race.defaults;
    this.forecast = opts.forecast ?? forecastFor(T, { ...opts, weather: opts.weather ?? D.weather });
    this.weatherPlan = this.forecast.plan;
    Object.assign(this, initialConditions(this.forecast));
    this.everWet = false;
    this.updateSurface();
    // online: every machine runs its race on the room's shared clock (seconds, same zero for all)
    this.clock = opts.clock || null;
    this.lightsAt = null;
    // track limits: 'on' | 'off' (off: never warned, never penalised, laps always count)
    this.trackLimits = (opts.trackLimits ?? D.trackLimits) === 'off' ? 'off' : 'on';
    this.pitLimit = opts.pitLimit !== 'off' && opts.pitLimit !== false;
    this.pitAssist = opts.pitAssist !== 'off' && opts.pitAssist !== false;
    this.pitRule = this.isTimeTrial ? 'optional' : this.mode === 'race' ? (opts.pits ?? 'off') : 'off';
    if (this.pitRule === 'required' && this.laps < 3) this.pitRule = 'optional';
    // Weather that changes mid-race needs a tyre change to be possible: with stops switched off they become optional.
    if (!opts.moment && this.pitRule === 'off' && this.mode === 'race' && this.forecast.mixed) this.pitRule = 'optional';
    // tyre life is scaled to the race distance; with pit stops switched off every set lasts the race
    this.wearLaps = Math.max(this.laps, 5) * (this.pitRule === 'off' ? 1.8 : 1);
    this.lightsT = 0;
    this.lightsOn = 0;
    this.lightsOutAt = 0;
    this.racing = false;
    this.profiles = new Map();
    this.entries = [];
    this.leaderCP = new Map();
    this.cpEvery = 25; // samples
    this.finishOrder = [];
    this.events = []; // {t, type, text}
    this.drsEnabled = this.mode === 'trial' && T.drs.length > 0; // time trial: DRS every lap; race: from lap 2
    this.acc = 0;
    // flags and the safety car (see safetyCar): local yellows wherever a car is stopped on the road,
    // and, in some races, a car that breaks down and brings the safety car out
    this.sc = null; this.hazards = []; this.greenUntil = 0; this.drsLap = 2; this.scPlan = null;
    const scOpt = opts.safetyCar ?? D.safetyCar ?? 'off';
    const solo = this.mode === 'race' && !this.clock && !opts.grid.some(g => g.remote);
    // damage: a hard hit on a wall or another car breaks the front wing (less grip until it is changed
    // in the pits); a very hard one puts the car out of the race where it stops
    const dmgOpt = opts.damage ?? D.damage ?? 'off';
    this.damageModel = solo ? DAMAGE[dmgOpt] || null : null;
    this.damage = !!this.damageModel;
    this.scOn = solo && !!scOpt && scOpt !== 'off'; // a wreck beside the road brings the safety car out
    if (solo && opts.grid.length >= 4) {
      if (scOpt && typeof scOpt === 'object') this.scPlan = { lap: scOpt.lap, frac: scOpt.frac ?? 0.3 };
      else if (scOpt === 'on' && this.laps >= 5 && Math.random() < 0.6) this.scPlan = { lap: 2 + Math.floor(Math.random() * (this.laps - 4)), frac: 0.1 + Math.random() * 0.8 };
    }
    // Rivals crash on their own as well, whatever the damage level (except off): each race draws how
    // many (on average one every ten laps, at most three) and when. Who is chosen when the moment
    // comes, among rivals well away from the driver (300 m either way) with nobody right behind, so a
    // rival's crash is something the driver sees the result of, not something that takes them out.
    this.crashPlan = [];
    if (!opts.moment && solo && this.damageModel && opts.grid.length >= 4 && this.laps >= 2) {
      let n = 0; const lambda = 0.1 * this.laps;
      for (let p = Math.exp(-lambda), u = Math.random(); u > p && n < 3; n++) u *= Math.random();
      for (let k = 0; k < n; k++) {
        const at = 1.25 + Math.random() * (this.laps - 1.75); // (not in the first quarter of lap 2's run-up, not on the last half lap)
        this.crashPlan.push({ lap: Math.floor(at), frac: at % 1 });
      }
    }
    this.scUsed = 0;
    const boxOf = new Map();

    const n = opts.grid.length;
    const step = gridStep(n);
    opts.grid.forEach((g, k) => {
      const vehicle = vehicleId(g.vehicle);
      const body = new CarBody(carParams(vehicle, g.setup?.downforce, g.isPlayer || g.friend, T.def.steerLock));
      if (g.isPlayer) body.diff = diffPercent(g.setup?.diff ?? D.diff);
      body.compound = this.wet ? 'W' : (COMPOUNDS[g.compound] && g.compound !== 'W' ? g.compound : 'M');
      body.gripMul = COMPOUNDS[body.compound].mu;
      body.manual = !!g.manual;
      const e = {
        id: k, vehicle, classId: VEHICLES[vehicle].classId, name: g.name, short: g.short, team: g.team, color: g.color, color2: g.color2, number: g.number,
        isPlayer: !!g.isPlayer, body, ai: null,
        // online: a remote car is driven on someone else's machine; here it only follows the
        // positions that machine sends (see remoteStep)
        remote: !!g.remote, net: null, friend: !!g.friend,
        idx: 0, frac: 0, s: 0, d: 0, lap: 0, dist: 0,
        lapStart: null, lastLap: null, bestLap: null, curSectors: [], lastSectors: [], bestSectors: [null, null, null],
        sectorStart: 0, sectorIdx: 0,
        gap: 0, interval: 0, pos: k + 1, startPos: k + 1, finishedAt: null,
        drsAvail: false, drsArmedFor: -1, limits: 0, penalty: 0, limitCool: 0, lapValid: true,
        slip: 0, dirty: 0, ghost: 0, impact: 0, surfF: SURF.track, surfR: SURF.track,
        assists: g.assists ?? { tc: true, abs: true },
        lapTrace: null, bestTrace: null, retired: false, overtakes: 0,
        pit: null, pitReq: false, pitCompound: null, stops: 0, used: new Set([body.compound]), stintLap: 0,
        drsNote: null, classPos: 1, dmg: 0,
        launchPending: !!g.isPlayer && this.mode === 'race', launchHeld: false, reaction: null,
        driveThroughDue: 0, dsq: false,
      };
      if (!boxOf.has(g.team)) boxOf.set(g.team, boxOf.size % 10);
      e.box = boxOf.get(g.team);
      this.entries.push(e);
      // grid slot
      const rolling = this.mode === 'trial';
      const runUp = this.isTimeTrial && opts.rollBack == null;
      let back = rolling ? (opts.rollBack ?? T.def.trialRollBack ?? 60) : 12 + k * step;
      // A qualifying lap starts as a flying lap would arrive: on the racing line, pointing along it, at the
      // speed a full lap carries there, and from a straight piece of road so the first input is not a save.
      const flying = !!opts.qualifying;
      if (flying) back = this.flyingStart(T.def.qualifyingRollBack ?? back);
      e.gridS = runUp && T.def.trialStartMetres != null ? T.def.trialStartMetres : T.length - back;
      const gi = Math.round(e.gridS / T.ds) % T.N;
      const side = runUp || flying ? T.rl.alpha[gi]
        : rolling ? 0 : (k % 2 === 0 ? 1 : -1) * 2.7 * this.poleSide();
      e.gridD = side;
      let v0 = rolling && !this.practiceKmh ? (opts.rollV ?? (runUp && this.wet ? 34 : 40)) : 0, yaw = 0;
      if (flying) {
        const pv = computeProfile(T, T.rl, body.p, 0.93, this.wet ? 0.8 : 1, 0.6).v;
        v0 = pv[gi];
        // No straight anywhere near the line: the car is put down with its wheels straight on a bend, so it
        // gets the slowest speed of the next 60 m less a margin, not the speed of a car already turning.
        if (this.flyingK > 1 / 600) { for (let q = 1; q * T.ds <= 60; q++) v0 = Math.min(v0, pv[(gi + q) % T.N]); v0 *= 0.85; }
        v0 *= this.wet ? 0.92 : 1;
        yaw = Math.atan2(T.rl.alpha[(gi + 1) % T.N] - T.rl.alpha[(gi - 1 + T.N) % T.N], 2 * T.ds);
      }
      if (opts.moment) placeMomentCar(this, e, opts.moment);
      else this.place(e, e.gridS, side, v0, yaw);
      // Some approaches (Ardennes, Santerno) start just past the DRS detection line.
      if (runUp && body.p.drsCd) {
        const zone = T.drs.find(z => z.detect <= e.idx && e.idx < z.start);
        if (zone) { e.drsAvail = true; e.drsArmedFor = zone.start; }
      }
      e.plan = this.planStop(e);
      if (!e.isPlayer && !e.remote) {
        e.ai = new AIDriver(e, this, g);
        // The qualifying run-up can begin mid-corner. Give the driver a
        // speed they can turn in at from the initial straight-wheel pose.
        if (this.mode === 'trial') {
          const j = (e.idx + Math.round(15 / T.ds)) % T.N;
          const limit = Math.min(e.ai.vAt(e.ai.u, e.idx), e.ai.vAt(e.ai.u, j));
          if (body.vx > limit) this.place(e, e.gridS, side, limit, yaw);
        }
      }
    });
    this.mixed = new Set(this.entries.map((e) => e.classId)).size > 1;
    this.boxTeams = [...boxOf.keys()]; // team name per pit box, in pit-lane order
    if (this.mode === 'trial') { this.state = 'racing'; this.racing = true; }
    this.player = this.entries.find((e) => e.isPlayer) || null;
    if (opts.moment) resumeMoment(this, opts.moment);
  }

  static defaults = {}; // test / URL overrides: { weather, trackLimits, diff }

  // How far before the line a qualifying lap begins: at least `min` metres, moved back until the racing
  // line is straight there and for the next 120 m (never into a corner, as 280 m is at some circuits).
  // Where the last corner ends inside `min` (Hallberg: 280 m is still Turn 15, and there is no straight
  // for 900 m behind it) the start moves toward the line instead, onto the pit straight; and if there
  // is no straight at all, to the straightest stretch there is. this.flyingK: the tightest curvature of
  // the stretch chosen, for the start speed.
  flyingStart(min) {
    const T = this.T, k = T.rl.kappa, ahead = Math.round(120 / T.ds);
    const worst = (back) => {
      const i = Math.round((T.length - back) / T.ds);
      let w = 0;
      for (let q = -2; q <= ahead; q++) w = Math.max(w, Math.abs(k[((i + q) % T.N + T.N) % T.N]));
      return w;
    };
    let best = min, bestK = Infinity;
    for (let back = min; back <= min + 900; back += T.ds) {
      const w = worst(back);
      if (w <= 1 / 600) { this.flyingK = w; return back; }
      if (w < bestK) { bestK = w; best = back; }
    }
    // (toward the line the road only gets straighter, so go on to where it really is: 150 m, two seconds, at the least)
    let near = 0, nearK = 0;
    for (let back = min - T.ds; back >= Math.min(min, 150); back -= T.ds) {
      const w = worst(back);
      if (w <= 1 / 2000) { this.flyingK = w; return back; }
      if (w <= 1 / 600 && !near) { near = back; nearK = w; }
      if (w < bestK) { bestK = w; best = back; }
    }
    this.flyingK = near ? nearK : bestK;
    return near || best;
  }

  poleSide() {
    if (this.T.def.poleSide) return this.T.def.poleSide;
    // pole on the inside of T1
    const T = this.T;
    for (let i = 0; i < T.N; i++) if (Math.abs(T.kappa[i]) > 1 / 200) return Math.sign(T.kappa[i]);
    return 1;
  }

  // grip: tyre state (compound x wear), so a driver on worn tyres brakes earlier and corners slower
  profileFor(skill, brake = 1, grip = 1, p = this.player?.body.p ?? CAR) {
    const ks = Math.round(skill * 400) / 400, kb = Math.round(brake * 25) / 25, kg = Math.round(grip * 50) / 50;
    const key = `${p.profileKey}:${ks}:${kb}:${kg}`;
    if (!this.profiles.has(key)) {
      const T = this.T;
      this.profiles.set(key, { I: computeProfile(T, T.rl, p, ks, kg, kb), L: computeProfile(T, T.lineL, p, ks, kg, kb), R: computeProfile(T, T.lineR, p, ks, kg, kb) });
    }
    return this.profiles.get(key);
  }

  drivingLine() {
    return this.player?.exitLane ? this.exitLine() : this.T.rl;
  }

  exitLine() {
    if (this._exitLine) return this._exitLine;
    const T = this.T, P = T.pit;
    if (P.exitLine) {
      const line = P.exitLine();
      // Track geometry is cached across races with different rules.
      const { alpha, x, y, h, ds, kappa } = line;
      this._exitLine = this.pitLimit ? line : { alpha, x, y, h, ds, kappa };
    } else {
      // Keep the exit guide on the pit side of the wall until the merge.
      const offsets = T.rl.alpha.slice();
      for (let i = 0; i * T.ds < P.x1 + 80; i++) {
        const r = i * T.ds, weight = sm01((r - P.lim1 + 60) / 50) * sm01((P.x1 + 80 - r) / 80);
        offsets[i] += (P.side * P.lat(r) - offsets[i]) * weight;
      }
      this._exitLine = lineFromOffsets(T, offsets);
      if (this.pitLimit) this._exitLine.release = { i: Math.round(P.lim1 / T.ds), speed: P.speed };
    }
    return this._exitLine;
  }

  exitSpeed(e, r) {
    const T = this.T, b = e.body;
    const grip = Math.round(b.gripMul * tyreGrip(b.tyreWear) * 50) / 50;
    const skill = Math.min(.97, e.ai?.skill ?? .95);
    const key = 'exit:' + b.p.profileKey + ':' + grip + ':' + skill;
    if (!this.profiles.has(key)) this.profiles.set(key, computeProfile(T, this.exitLine(), b.p, skill, grip));
    const { v } = this.profiles.get(key), u = r / T.ds, i = Math.floor(u);
    return v[i] + (v[i + 1] - v[i]) * (u - i);
  }

  // What a human on a keyboard can follow: a little under the grip limit and braking at ~60% of
  // the car's maximum, so braking zones start earlier and there is margin for error.
  humanProfile(grip = 1) {
    const kg = Math.round(grip * 50) / 50, line = this.drivingLine();
    const key = (this.player?.body.p.profileKey ?? '') + (line === this.T.rl ? ':' : ':exit:') + kg;
    this._human = this._human || new Map();
    if (!this._human.has(key)) {
      const speeds = computeProfile(this.T, line, this.player?.body.p ?? CAR, 0.93, kg, 0.6).v;
      if (this.practiceKmh && line === this.T.rl) markPracticeBraking(this.T, speeds);
      this._human.set(key, speeds);
    }
    return this._human.get(key);
  }

  // ------------------------------------------------------------------ strategy
  // Which lap a driver plans to stop on and what goes on the car. Softs come in early,
  // hards run long; the second set is picked to last the rest of the race.
  planStop(e) {
    const c = e.body.compound, n = this.laps;
    const win = { S: [0.28, 0.45], M: [0.42, 0.6], H: [0.58, 0.76], W: [0.36, 0.66] }[c];
    const f = win[0] + Math.random() * (win[1] - win[0]);
    const lap = Math.max(1, Math.min(n - 1, Math.round(f * n)));
    const to = this.nextCompound(e, lap);
    return { lap, to, window: [Math.max(1, Math.round(win[0] * n)), Math.max(1, Math.min(n - 1, Math.round(win[1] * n)))] };
  }

  // The tyres a car gets at its stop are chosen for it: the softest (fastest) compound that will
  // still last from the end of lap `lap` to the flag, and a different compound from the one it
  // has used so far when the two-compound rule applies.
  nextCompound(e, lap = e.lap) {
    if (this.wantWets()) return 'W'; // in the rain it is wets (and the two-compound rule is waived)
    if (this.isTimeTrial) {
      const dry = this.opts.grid[e.id].compound;
      return ['S', 'M', 'H'].includes(dry) ? dry : 'M';
    }
    const rest = Math.max(0, this.laps - lap) / this.wearLaps;
    let c = rest < 0.55 ? 'S' : rest < 0.9 ? 'M' : 'H';
    if (this.pitRule === 'required' && e.used.size < 2 && e.used.has(c)) c = { S: 'M', M: rest < 0.42 ? 'S' : 'H', H: 'M' }[c];
    return c;
  }

  // ------------------------------------------------------------------ weather
  // Choose tyres for the next stint a little ahead of the crossover. Both
  // compounds are competitive on damp asphalt. Only call out a clear mismatch.
  wantWets() { return this.wetness > (this.wetting ? .36 : .54); }
  wrongTyres(e) {
    return this.mode === 'race' && (e.body.compound === 'W' ? this.wetness < .2 : this.wetness > .7);
  }
  changingTyres(e) { return (e.body.compound === 'W') !== this.wantWets(); }
  tyreFit(c) {
    const w = this.wetness;
    return c === 'W' ? 1 + .18 * (1 - w) : 1 - w * (.2 + .22 * w);
  }

  updateSurface() {
    const w = this.wetness;
    this.wet = w > .5;
    this.everWet ||= this.wet;
    this.weather = this.wet ? 'wet' : 'dry'; // leaderboard class
    if (w === 0 || w === 1) {
      this.surf = w ? SURF_WET : SURF;
      return;
    }
    // Interpolate paint, kerbs and runoff too, without mutating another
    // session's surface table or allocating materials on every frame.
    if (!this.damp) {
      this.damp = {};
      for (const name in SURF) this.damp[name] = { ...SURF[name], name };
    }
    for (const name in SURF) {
      const a = SURF[name], b = SURF_WET[name], surface = this.damp[name];
      surface.mu = a.mu + (b.mu - a.mu) * w;
      surface.drag = a.drag + (b.drag - a.drag) * w;
    }
    this.surf = this.damp;
  }

  weatherUpdate(dt) {
    if (!this.racing || dt <= 0) return;
    const lead = this.order?.[0];
    const laps = lead ? Math.max(0, lead.dist / this.T.length - 1) : 0;
    const water = this.wetness;
    advanceConditions(this, dt, laps);
    if (water !== this.wetness) this.updateSurface();
    if (!this.forecast.mixed || !this.changing || this.pitRule === 'off') return;

    this.wxT = (this.wxT || 0) + dt;
    if (this.wxT < 1) return;
    this.wxT = 0;
    for (const e of this.entries) {
      if ((e.isPlayer && !e.autopilot) || e.remote || e.pitReq || e.pit || e.finishedAt != null || e.lap >= this.laps) continue;
      if (!this.changingTyres(e)) continue;
      // Drivers have different tolerances for the crossover and avoid stacking.
      e.wxNerve ??= Math.random() * .25;
      const margin = e.body.compound === 'W' ? .54 - this.wetness : this.wetness - .36;
      if (margin < e.wxNerve) continue;
      if (this.entries.some(o => o !== e && o.box === e.box && (o.pitReq || (o.pit && !o.pit.serviced)))) continue;
      e.pitReq = true;
    }
  }

  // called as a car starts lap e.lap: decide whether it comes in at the end of this lap
  strategy(e) {
    if (this.mode !== 'race') return;
    if (e.driveThroughDue && (!e.isPlayer || e.autopilot)) { e.pitReq = true; return; }
    if (this.pitRule === 'off' || !this.racing || e.finishedAt != null) return;
    const left = this.laps - e.lap + 1; // laps still to run, including this one
    const w = e.body.tyreWear;
    const perLap = e.stintLap > 0 ? w / e.stintLap : 0;
    e.stintLap++;
    if (e.isPlayer && !e.autopilot) {
      // race engineer
      const say = (text, type = 'radio') => this.events.push({ t: this.time, type, text });
      if (this.pitRule === 'required' && e.stops === 0) {
        if (left === 1) say('NO PIT STOP MADE: +20s AT THE FLAG', 'warn');
        else if (left === 2) say('LAST CHANCE: MAKE YOUR PIT STOP THIS LAP', 'warn');
        else if (e.lap === e.plan.window[0]) say(`PIT WINDOW OPEN: LAP ${e.plan.window[0]}${e.plan.window[1] > e.plan.window[0] ? '–' + e.plan.window[1] : ''}`);
      } else if (left >= 3 && w + perLap * left > 1.0 && w > 0.55 && !e.pitReq) say('TYRES ARE GOING OFF: PIT AT THE END OF THE LAP');
      return;
    }
    if (e.pitReq || left < 2) return;
    if (e.dmg > 0.35 && this.pitRule !== 'off') { e.pitReq = true; return; }
    if (this.sc && this.sc.phase !== 'yellow' && this.scStop(e)) { e.pitReq = true; return; }
    let go = false;
    if (this.pitRule === 'required' && e.stops === 0) {
      go = e.lap >= e.plan.lap || (w > 0.8 && left > 2);
      // do not stack behind the team mate unless it is the last chance
      const mate = this.entries.find((o) => o !== e && o.box === e.box && (o.pitReq || o.pit));
      if (go && mate && left > 2 && w < 0.9) go = false;
    } else if (left >= 3 && w > 0.6 && w + perLap * left > 1.08) go = true; // tyres will not make it
    if (go) e.pitReq = true;
  }

  requestPit(e, on = !e.pitReq) {
    if (this.pitRule === 'off' || e.pit || e.finishedAt != null) return false;
    e.pitReq = on;
    if (this.mode === 'race' && on && e.isPlayer && e.stops === 0 && Math.max(1, e.lap) < e.plan.window[0] && !this.changingTyres(e)) this.events.push({ t: this.time, type: 'warn', text: `PIT WINDOW OPENS ON LAP ${e.plan.window[0]}: A STOP NOW WILL BE SLOW` });
    return true;
  }

  place(e, s, d, v = 0, yaw = 0) {
    const T = this.T;
    e.exitLane = false;
    e.bypassU = null;
    s = ((s % T.length) + T.length) % T.length;
    const fi = s / T.ds;
    const i = Math.floor(fi) % T.N, j = (i + 1) % T.N, f = fi - Math.floor(fi);
    const entry = T.pit.placeEntry?.(T.pit.rel(s), d);
    if (entry) {
      e.bypassU = entry.u;
      e.body.setPose(entry.x, entry.y, entry.psi + yaw, v);
    } else {
      const x = T.x[i] + (T.x[j] - T.x[i]) * f + T.nx[i] * d;
      const y = T.y[i] + (T.y[j] - T.y[i]) * f + T.ny[i] * d;
      e.body.setPose(x, y, Math.atan2(T.ty[i], T.tx[i]) + yaw, v);
    }
    e.idx = i;
    this.updateTrackPos(e);
    e.dist = e.lap * T.length + e.s;
    e.snap = true; // teleported: don't interpolate across the jump
  }

  recover(e) {
    this.recoveries = (this.recoveries || 0) + 1;
    // put the car back on the racing line, ghosted for a moment
    // (never over the start line: place() does no timing, so the lap just driven would not be counted)
    const T = this.T, i = Math.min(e.idx + 2, T.N - 1);
    this.place(e, i * T.ds, T.rl.alpha[i], this.practiceKmh ? 0 : 12);
    e.ghost = 3;
  }

  inDrsZone(i) {
    if (!this.drsEnabled) return false;
    for (const z of this.T.drs) {
      if (z.start <= z.end ? i >= z.start && i < z.end : i >= z.start || i < z.end) return true;
    }
    return false;
  }

  // start index of the DRS zone at i (what e.drsArmedFor holds), or -1
  drsZoneStart(i) {
    for (const z of this.T.drs) if (z.start <= z.end ? i >= z.start && i < z.end : i >= z.start || i < z.end) return z.start;
    return -1;
  }

  updateTrackPos(e) {
    const T = this.T, b = e.body;
    let pr = project(T, b.X, b.Y, e.idx);
    if (e.remote && e.net && T.pit.remoteLane) {
      const lane = T.pit.remoteLane(b, T.pit.rel(e.net.idx * T.ds));
      e.bypassU = lane?.u;
      e.exitLane = !!lane && lane.u == null;
      if (lane) pr = lane;
    } else if (e.exitLane && T.pit.projectExit) {
      // The bends between the garages and start line have their own alignment.
      pr = T.pit.projectExit(b, e.s, pr);
    } else if (T.pit.bypass && (e.isPlayer || e.friend)) {
      const lane = e.pit || e.autopilot ? null : T.pit.bypass.project(b.X, b.Y, pr, e.bypassU);
      e.bypassU = lane?.u;
      if (lane) pr = lane;
    }
    if (T.projectRunoff && !e.pit && e.bypassU == null && (!e.exitLane || pr.s >= T.pit.x0)) T.projectRunoff(pr, b);
    const cam = pr.camber || 0;
    const lim = (T.halfWidth?.[pr.i] ?? T.width / 2) + 2.5;
    const dc = Math.max(-lim, Math.min(lim, pr.d));
    e.prevIdx = e.idx;
    e.idx = pr.i; e.frac = pr.f; e.s = pr.s; e.d = pr.d;
    e.pr = pr;
    if (T.bankHeight && e.bypassU == null) bankPose(T, pr, e);
    else {
      e.h = pr.runoffH ?? pr.h + (cam ? dc * Math.sin(cam) : 0);
      e.grade = pr.grade; e.camber = cam;
      if (dc !== pr.d) T.runoffPose?.(T, e);
    }
    if (e.exitLane) {
      const lane = T.pit;
      if (pr.runoffH != null || e.s < (lane.bendEnd ?? 0) || e.s >= (lane.guideEnd ?? lane.x1 + 80) || (e.s < lane.x0 && lane.side * e.d <= lim - 2.5)) e.exitLane = false;
      else if (lane.exitPath && e.s < lane.x0) {
        // Ardennes's downhill paddock has its own road and divider.
        if (e.s < lane.lim1) Object.assign(pr, lane.bounds(e.s));
        e.camber = 0;
      }
    }
    return pr;
  }

  axleSurface(e, key, i, d, along = 0) {
    const T = this.T;
    let fraction = 0;
    if (T.contactHeight) {
      // Resolve each axle at its own station, so the front hits a tooth first.
      const station = (i + e.frac + along / T.ds + T.N) % T.N;
      i = Math.floor(station);
      fraction = station - i;
    }
    // An independent pit road has its own grass edges at this station.
    const lane = e.bypassU != null && e.pr.pavedL != null ? e.pr : null;
    const a = this.surfaceAt(i, d + .8, fraction, lane);
    const b = this.surfaceAt(i, d - .8, fraction, lane);
    const profiled = !lane && T.contactHeight && (a.kerb || b.kerb || (T.contactIncludesVerge && (a.h || b.h)));
    if (a === b && !profiled) return a;
    const o = e[key] || (e[key] = { mu: 1, drag: 0, bump: 0, kerb: 0, h: 0 });
    o.mu = (a.mu + b.mu) / 2; o.drag = (a.drag + b.drag) / 2;
    o.kerb = Math.max(a.kerb || 0, b.kerb || 0);
    o.kerbSlope = 0;
    if (profiled) {
      const l = T.contactHeight(T, i, fraction, d + 0.8), r = T.contactHeight(T, i, fraction, d - 0.8);
      if (o.kerb === 2 && T.kerbSlope) {
        if (a.kerb === 2) o.kerbSlope += T.kerbSlope(T, i, fraction, d + .8, l);
        if (b.kerb === 2) o.kerbSlope += T.kerbSlope(T, i, fraction, d - .8, r);
      }
      o.h = (l + r) / 2;
      o.roll = (l - r) / 1.6;
      // A tyre just brushing the ramp should barely disturb the car. Scale
      // vibration and lateral kick by how far up the moulding each tyre rides.
      o.bump = Math.max(a.kerb ? a.bump * Math.min(1.2, l / a.h) : a.bump,
                        b.kerb ? b.bump * Math.min(1.2, r / b.h) : b.bump);
    } else {
      o.bump = Math.max(a.bump, b.bump);
      o.h = ((a.h || 0) + (b.h || 0)) / 2;
      o.roll = 0;
    }
    return o;
  }

  surfaceAt(i, d, fraction = 0, lane = null) {
    if (lane) return d > lane.pavedL || -d > lane.pavedR ? this.surf.grass : this.surf.runoff;
    const T = this.T, w2 = T.width / 2, ad = Math.abs(d), left = d > 0;
    const S = this.surf;
    if (T.surfaceAt) return T.surfaceAt(T, S, i, d, fraction);
    if (ad <= w2) return S.track;
    const kerb = left ? T.kerbL[i] : T.kerbR[i];
    if (kerb === 1 && ad <= w2 + 1.4) return S.kerb;
    if (kerb === 2) {
      if (ad <= w2 + 1.55) return S.kerbHigh;
      if (ad <= w2 + 2.65) return S.astroturf;
    }
    if (kerb === 3) {
      if (ad <= w2 + 1.25) return S.kerb;
      if (T.antiCutHeight ? T.antiCutHeight(T, i, fraction, d) > 0 : ad <= w2 + 2.3) return S.sausage;
    }
    if (kerb === 4) {
      if (ad <= w2 + 2.1) return S.kerbExit;
      if (ad <= w2 + 3.6) return S.astroturf;
    }
    if (kerb === 5 && ad <= w2 + 1.1) return S.kerbFlat;
    if (ad <= w2 + 1.4) return S.runoff;
    if (T.pit && T.pit.zone[i] && left === (T.pit.side === 1)) {
      const P = T.pit;
      if (P.apron && ad > P.apron.concrete(P.rel((i + fraction) * T.ds))) return S.grass;
      return S.runoff;
    }
    const ro = left ? T.runoffL[i] : T.runoffR[i];
    if (ro === 3) return S.runoff;
    if (ro) return ad <= w2 + 9 ? S.runoff : S.gravel;
    return S.grass;
  }

  start() {
    if (this.state === 'grid') { this.state = 'lights'; this.lightsT = 0; this.lightsOutAt = 5 + 0.4 + Math.random() * 2.2; }
  }

  // online start: the host names the moment (on the shared clock) the light sequence begins and
  // how long it runs, so the lights go out at the same instant for everyone
  startAt(at, out) { this.lightsAt = at; this.lightsOutAt = out; }
  netLights() {
    const lt = this.time - this.lightsAt;
    if (lt < 0) return;
    this.state = 'lights'; this.lightsT = lt; this.lightsOn = Math.min(5, Math.floor(lt));
    if (lt >= this.lightsOutAt) {
      this.state = 'racing'; this.racing = true; this.lightsOn = 0;
      this.raceStart = this.lightsAt + this.lightsOutAt;
      this.events.push({ t: this.time, type: 'go', text: 'LIGHTS OUT' });
    }
  }

  // ------------------------------------------------------------------ pit lane
  // Only warn a driver who has actually turned off the circuit. A car
  // alongside on the straight can pass both signs without a pit call.
  pitEntryDistance(e) {
    if (!this.racing || e.pit || e.autopilot || e.finishedAt != null) return null;
    const T = this.T, P = T.pit, r = P.rel(e.s);
    if (r < P.e0 || r >= P.lim0) return null;
    if (e.bypassU != null) return (1 - e.bypassU) * P.bypass.len + P.lim0 - P.e1;
    const dl = e.d * P.side;
    if (P.onEntry) return P.onEntry(r, dl) ? P.lim0 - r : null;
    if (r >= P.nose0 && dl > P.wallD && dl <= P.garageD) return P.lim0 - r;
    if (dl <= (T.halfWidth?.[e.idx] ?? T.width / 2) || Math.abs(dl - P.lat(r)) > P.laneHalf) return null;
    return P.lim0 - r;
  }

  // Metres before the entry line at which a car following the pit lane path is first clear of the
  // circuit, which is where braking for the line can begin (at Vallmar, less than a fast car needs).
  entryRun() {
    if (this._entryRun != null) return this._entryRun;
    const T = this.T, P = T.pit;
    let run = P.lim0 - P.nose0;
    if (P.bypass) run = (1 - P.bypass.split) * P.bypass.len + P.lim0 - P.e1;
    else for (let r = P.e0; r < P.nose0; r += 2) {
      const i = Math.floor((((r % T.length) + T.length) % T.length) / T.ds) % T.N;
      if (P.lat(r) > (T.halfWidth?.[i] ?? T.width / 2) + 1.8) { run = P.lim0 - r; break; }
    }
    return this._entryRun = run;
  }

  // A car that dives into the lane later than that cannot be braked in time, and is braked in the lane
  // instead (no clamp). So that the dive is not the quick way in, the time it gains is measured against
  // a reference car that began braking where it should have (A metres before the line) and brakes as
  // this car can, down to the lane speed. e.entryRef / pit.ref hold that car: vr, its speed where this
  // car now is, and gain, the seconds this one is ahead of it; the lane gives them back afterwards (see
  // laneSpeed). `distance`: metres to the line (negative in the lane).
  entryRef(e, distance, v) {
    const vp = this.T.pit.speed;
    const A = Math.min(1.15 * brakingDistance(e, vp) + 2, this.entryRun());
    if (distance > A) return null;
    // First seen already x metres past that point (it came off the circuit late): the reference has been
    // braking since, this car has not. Its speed back there, from how hard it is accelerating now.
    const x = A - distance, V = Math.sqrt(Math.max(vp * vp, v * v - 2 * Math.max(0, e.body.axS) * x));
    let vr = V, t = 0;
    for (let s = 0; s < x; s += 2) { const ds = Math.min(2, x - s); t += ds / vr; vr = Math.sqrt(Math.max(vp * vp, vr * vr - 2 * REF_BRAKE * brakingAt(e, vr) * ds)); }
    return { A, vr, gain: Math.max(0, t - 2 * x / (V + v)) };
  }
  // One step on. own: this car's deceleration if it is braking flat out, which the reference cannot
  // better (the estimate is generous to some cars); cap: something else the reference would be slowing
  // for (its box).
  entryRefStep(e, g, distance, v, dt, own = e.input?.brake >= .99 ? -e.body.axS : Infinity, cap = Infinity) {
    const vp = this.T.pit.speed;
    if (distance < g.A && g.vr > vp) g.vr = Math.sqrt(Math.max(vp * vp, g.vr * g.vr - 2 * Math.min(REF_BRAKE * brakingAt(e, g.vr), Math.max(3, own)) * v * dt));
    return g.gain = Math.max(0, g.gain + dt * (v / Math.max(1, Math.min(g.vr, cap)) - 1));
  }
  // in the lane: the reference is soon down to the lane speed (and, driven by the assist, slows for its box)
  lateStep(e, dt) {
    const P = this.T.pit, p = e.pit;
    p.owed = this.entryRefStep(e, p.ref, P.lim0 - p.r, p.v, dt, p.assisted ? p.decel : undefined, p.assisted && p.stop && !p.serviced ? Math.sqrt(2 * ASSIST_DECEL * Math.max(0, p.box - p.r)) + .35 : Infinity);
    if (!overPitLimit(P, p.v)) p.ref = null;
  }

  // Steering stays live until the sign. Only start braking once the car
  // has committed to the lane and would otherwise miss the target speed.
  // With the lane limited, the limiter is what slows the car for the entry line whether the assist is
  // on or off (there is no speeding penalty to make the driver do it), from the same braking point:
  // arriving flat out and being clamped at the line was worth up to two seconds a stop.
  pitApproachInput(e, input) {
    const P = this.T.pit, distance = this.pitEntryDistance(e);
    if (distance == null) { e.entryBrake = e.entryRef = null; return input; }
    if (this.pitLimit) {
      const v = e.body.speed(), g = e.entryRef ??= overPitLimit(P, v) ? this.entryRef(e, distance, v) : null;
      if (g) this.entryRefStep(e, g, distance, v, SUBSTEP);
    }
    const stopping = !e.driveThroughDue && this.pitRule !== 'off';
    const toBox = P.boxes[e.box] - P.lim0;
    if (!this.pitAssist) {
      if (stopping && !this.pitLimit) e.entryBrake ??= boxBrake(e, input, distance + toBox);
      if (!this.pitLimit) return input;
    }
    const committed = e.bypassU != null ? e.bypassU > P.bypass.split :
      e.d * P.side > (this.T.halfWidth?.[e.idx] ?? this.T.width / 2) + 1.8;
    if (!committed) return input;
    if (this.pitAssist && e.bypassU != null && bypassBraking(e, P.bypass)) return { ...input, throttle: 0, brake: 1, ers: false };
    const boxSpeed = stopping && this.pitAssist ? Math.sqrt(2 * ASSIST_DECEL * toBox) : Infinity;
    const target = this.pitLimit ? Math.min(P.speed, boxSpeed) : boxSpeed;
    const v = e.body.speed();
    if (v <= target || distance > 1.15 * brakingDistance(e, target) + 2) return input;
    return { ...input, throttle: 0, brake: 1, ers: false , forced: true };
  }

  // Latch assist per visit. Changing a preference cannot take over in the box.
  enterPit(e, r, dl) {
    const P = this.T.pit;
    const entry = P.entryGuide && r >= P.e0 && r < P.entryEnd ? P.entryGuide.capture(r, e.body) : null;
    // A late arrival on the track side of the fork must miss the entry.
    if (entry && Math.abs(entry.off) > P.bypass.halfW) return;
    if (entry) r = entry.r;
    const driveThrough = e.driveThroughDue > 0;
    const box = P.boxes[e.box];
    const stop = !driveThrough && this.pitRule !== 'off' && e.finishedAt == null && r < box;
    if (this.isTimeTrial) {
      // Abandon the in-lap. Timing resumes on the first crossing on track.
      e.lapStart = e.lapTrace = null;
      e.curSectors = []; e.curBad = [];
      e.sectorIdx = 0;
      e.lapValid = true;
      e.pitReq = false;
    }
    const assisted = !e.isPlayer || e.autopilot || this.pitAssist;
    const v = e.body.speed();
    // over the lane speed at the line: see entryRef (a car never seen in the approach is measured from here)
    const ref = !this.pitLimit || !e.isPlayer || e.autopilot || r >= P.lim1 || !overPitLimit(P, v) ? null : e.entryRef ?? this.entryRef(e, 0, v);
    e.entryRef = null;
    if (P.projectExit) e.bypassU = null;
    if (assisted) e.input = IDLE;
    e.pit = { phase: 'in', assisted, driveThrough, r, r0: r, off: entry?.off ?? dl - P.lat(r),
      blend: r >= P.lim0 ? 24 : Math.max(12, Math.min(70, P.nose0 - 6 - r)), v, box, stop, serviced: !stop,
      stopT: 0, dur: this.isTimeTrial ? SERVICE_TIME : this.stopDuration(e, stop), t: 0, lat: dl,
      to: stop ? this.nextCompound(e) : null, jump: 0, limiter: false, ref, owed: ref ? ref.gain : 0, cap: P.speed, free: 0,
      decel: Math.min(45, Math.max(12, (v*v - P.speed*P.speed) / (2 * Math.max(1, brakingDistance(e, P.speed))))) };
    e.drsAvail = e.body.drsOpen = false;
    e.drsNote = null;
    if (entry) e.pit.entrySlope = entry.slope;
    // Braking for the speed sign is a separate action from braking for
    // the box, especially at the first garage just past the entry line.
    e.pit.entryBraking = this.pitLimit && (e.input?.rawBrake ?? e.input?.brake) > .1;
    if (!assisted && stop && e.entryBrake) Object.assign(e.pit, e.entryBrake);
    e.entryBrake = null;
    this.limitPitSpeed(e);
  }

  // No speeding penalty, and no clamp either (288 to 60 km/h in one step was a 1500 g stop): a car that is
  // over the lane speed inside the lane is braked as hard as it can brake (manualPitStep, assistedPitStep).
  limitPitSpeed(e) {
    const P = this.T.pit, p = e.pit;
    p.limiter = this.pitLimit && p.r >= P.lim0 && p.r < P.lim1;
  }

  // The lane speed for a car that owes time for a late dive into the lane (p.owed, seconds): once it has
  // no stop still to make, the limiter holds half the lane speed until the time is given back. Nothing is
  // announced and nothing is added to the race time: the dive is simply not quicker than braking for the line.
  // p.free is the speed the car would be doing without this (it also has to get up to speed after its
  // stop): only the difference counts as time given back, and the hold lets go early by what getting
  // back up to the lane speed will still cost.
  laneSpeed(e, dt) {
    const P = this.T.pit, p = e.pit, vp = P.speed;
    if ((p.stop && !p.serviced) || overPitLimit(P, p.v)) { p.free = Math.min(vp, p.v); return p.cap = vp; }
    p.free = Math.min(vp, Math.max(p.free, p.v) + 6 * dt);
    p.owed = Math.max(0, p.owed - (p.free - p.v) / vp * dt);
    // (the first 0.2 s is let go: nobody follows the lane path exactly)
    return p.cap = p.owed > .2 + (vp - p.v) * (vp - p.v) / (12 * vp) ? Math.max(vp / 2, p.cap - 8 * dt) : vp;
  }

  stopDuration(e, stop) {
    // Human stops are repeatable. Keep the crew variation for rivals.
    let dur = SERVICE_TIME;
    if (!e.isPlayer || e.autopilot) {
      dur += Math.random() * .7;
      if (Math.random() < .07) dur += 1.2 + Math.random() * 2;
    }
    if (!e.pitReq) dur += 2.5;                                     // crew was not expecting the car
    if (e.dmg > 0.15) dur += 5;                                    // a new nose goes on
    // Before a driver's pit window opens the new set is not ready: the stop still counts, but it
    // is slow. (Stopping on lap 1 into clear air while the field queues later is not a free win.)
    if (stop && e.stops === 0 && e.lap < e.plan.window[0] && !this.changingTyres(e)) { dur += 3.5; if (e.isPlayer) this.events.push({ t: this.time, type: 'warn', text: 'EARLY STOP: TYRES NOT READY, SLOW STOP' }); }
    return dur;
  }

  get inGarage() { return !!this.player?.pit?.awaitingSetup; }

  leaveGarage(downforce) {
    if (!this.inGarage || !Object.hasOwn(SETUPS, downforce)) return false;
    const e = this.player;
    e.body.p = carParams(e.vehicle, downforce, true, this.T.def.steerLock);
    e.pit.awaitingSetup = false;
    e.pit.brakeHeld = false; // pedals can be released while using the garage
    return true;
  }

  pitLat(p, r) {
    const P = this.T.pit;
    let lat = P.lat(r);
    if (p.stop) lat += boxOffset(P, p.box - r);
    // Match the incoming heading as well as the lateral position, then
    // ease back to the lane tangent over the first part of the approach.
    const distance = r - p.r0;
    if (p.entrySlope && distance > 0 && distance < 26) lat += p.entrySlope * distance * (1 - distance / 26) ** 2;
    return lat + p.off * (1 - sm01(distance / p.blend));
  }

  drive(e, dt, inp, herr) {
    const b = e.body, T = this.T;
    // tyre state the car and everything that reads body.gripMul sees: compound x warm-up
    const vNow = b.speed();
    if (b.warm < 1) b.warm = Math.min(1, b.warm + (vNow * dt) / (WARM.dist * (1 + .3 * this.wetness)));
    b.gripMul = COMPOUNDS[b.compound].mu * warmGrip(b.warm) * this.tyreFit(b.compound);
    // A slow entry can use the limiter before the stripe. A fast entry
    // still has to brake and is judged at the stripe by limitPitSpeed.
    // (the limiter clamps to its speed: it is only given a car that is already down to the lane speed)
    const limited = e.pit ? e.pit.limiter && !overPitLimit(T.pit, vNow) :
      e.isPlayer && this.pitLimit && !overPitLimit(T.pit, vNow) && this.pitEntryDistance(e) != null;
    const speedLimit = limited ? (e.pit?.owed > 0 ? e.pit.cap : T.pit.speed) : this.practiceKmh / 3.6;
    // The road's slope seen from the car: along its own x axis and (as a roll angle) across it. Both the
    // gradient and the banking turn with the car, so a car sideways on a hill is pulled along its y axis.
    const sh = Math.sin(herr), ch = Math.cos(herr), tc = e.camber ? Math.tan(e.camber) : 0;
    // Horizontal centripetal acceleration in the lane the car occupies.
    // A bank converts part of this acceleration into load on the tyres.
    const k = T.kappa[e.idx];
    const bankAccel = T.bankHeight && !e.pit && e.bypassU == null
      ? (b.vx * ch - b.vy * sh) ** 2 * k * ch / Math.max(.25, 1 - k * e.d) : null;
    const throttle = b.step(dt, inp, {
      front: e.surfF, rear: e.surfR,
      grade: e.grade * ch + tc * sh, bankAccel,
      speedLimit, limitAccel: this.practiceKmh && !limited ? 8.5 : undefined,
      pit: !!e.pit, verticalCurve: e.pit ? 0 : T.verticalCurve?.[e.idx],
      camber: tc || e.grade ? Math.atan(tc * ch - e.grade * sh) : 0, kerbDir: ch,
      // (the brake pedal backs a stopped car up, as the key list says: only for a driver, never a scripted input)
      reverse: e.isPlayer && !e.autopilot && !e.dnf && e.finishedAt == null,
      slip: e.slip, dirty: e.dirty + 1.7 * e.dmg, // (a broken wing: up to a third of the downforce gone)
      tc: e.assists.tc, abs: e.assists.abs || !!inp.forced, esc: !!e.assists.esc, // (braking the game applies for the driver in the pit lane never locks a wheel, ABS setting or not)
    });
    // Sound, HUD and remote cars see the governed pedal.
    if (speedLimit) e.input = { ...inp, throttle, ers: false };
    // tyre wear: a set lasts COMPOUNDS.life x the race distance; sliding and lock-ups cost extra
    const v = b.speed();
    if (this.mode === 'race' && this.racing) b.tyreWear = Math.min(1, b.tyreWear + ((v * dt) / T.length / (COMPOUNDS[b.compound].life * this.wearLaps)) * (0.75 + 1.5 * (b.slideF + b.slideR)) * (b.compound === 'W' ? 1 + 2.5 * (1 - this.wetness) : 1));

    return v;
  }

  boxBusy(e) {
    return this.entries.some(o => o !== e && o.box === e.box && o.pit?.phase === 'stop');
  }

  startService(e, input) {
    const p = e.pit, b = e.body;
    p.phase = 'stop';
    p.align = false;
    p.v = b.vx = b.vy = b.r = b.stopT = 0;
    if (b.gear === -1) b.gear = 1;
    p.brakeHeld = (input.rawBrake ?? input.brake) > .1;
    p.parkedAt = p.t;
    // The crew takes a small, predictable margin with the assist on.
    if (e.isPlayer && !e.autopilot) {
      p.extra = p.assisted ? ASSIST_MARGIN : boxError(this.T.pit, p);
      p.dur += p.extra;
    }
    if (this.isTimeTrial && e.isPlayer) { p.awaitingSetup = true; e.snap = true; }
  }

  serviceStep(e, dt, input) {
    const p = e.pit, b = e.body;
    if (!p.assisted && !p.jumped) {
      const release = p.brakeHeld && (input.rawBrake ?? input.brake) < .05;
      if (release || (input.rawThrottle ?? input.throttle) > .12) {
        p.jumped = true;
        p.jump = JUMP_WAIT;
        this.events.push({ t: this.time, type: 'pen', text: 'EARLY RELEASE · 1.5s HOLD' });
      }
    }
    if (p.jump > 0) {
      // One short lurch, then a stationary hold. Never restart the wheel
      // animation or repeatedly penalise a held pedal.
      const move = Math.max(0, Math.min(dt, p.jump - (JUMP_WAIT - .18))) * 2;
      b.X += move * Math.cos(b.psi); b.Y += move * Math.sin(b.psi);
      b.wheelAng += move / b.p.wheelR; b.frontWheelAng = (b.frontWheelAng || 0) + move / b.p.wheelR;
      p.r += move;
      p.jump = Math.max(0, p.jump - dt);
      return;
    }
    p.stopT += dt;
    if (p.stopT < p.dur) return;
    // A moving car in the fast lane delays release. A stationary queue
    // behind us must not deadlock the lane.
    for (const o of this.entries) {
      if (o === e || !o.pit || o.pit.phase === 'stop') continue;
      const g = o.pit.r - p.r;
      const moving = o.pit.v > 2.5 || g > 0;
      const inLane = Math.abs(o.pit.lat - this.T.pit.lat(o.pit.r)) < 3;
      const exiting = o.pit.phase === 'out' && g > -13 && g < 10 && moving;
      if ((inLane && g > -13 && g < 7 && moving) || exiting) return;
    }
    const c = p.to;
    b.compound = c; b.tyreWear = 0; b.warm = 0;
    b.gripMul = COMPOUNDS[c].mu * warmGrip(0) * this.tyreFit(c);
    e.used.add(c); e.stops++; e.stintLap = 0; e.pitReq = false; e.tyreChanged = true; e.dmg = 0;
    e.lastStop = p.t - p.parkedAt;
    p.serviced = true; p.phase = 'out'; p.greenAt = p.t; p.holdBrake = true;
    if (e.isPlayer) this.events.push({ t: this.time, type: 'go', text: `STOP ${e.lastStop.toFixed(1)}s · ${COMPOUNDS[c].name.toUpperCase()}S ON` });
  }

  manualPitStep(e, dt, input) {
    const T = this.T, P = T.pit, p = e.pit, b = e.body;
    const db = p.box - p.r;
    if (p.entryBraking && (input.rawBrake ?? input.brake) <= .1) p.entryBraking = false;
    if (p.stop && !p.serviced && !p.entryBraking && p.brakeError == null && (!this.pitLimit || p.limiter))
      Object.assign(p, boxBrake(e, input, db));
    // Keep the same tyre, steering, gearbox and pedal physics as the circuit.
    if (p.holdBrake && input.brake <= .1) p.holdBrake = false;
    input = manualBoxInput(P, e, input);
    // Holding the brake short of the mark should not back the car away.
    if (p.holdBrake || (p.align && db > BOX_LENGTH)) input = { ...input, hold: true };
    // Over the lane speed in the lane (see pitApproachInput): the brakes, at what the tyres will take.
    if (p.limiter && overPitLimit(P, p.v)) input = { ...input, throttle: 0, brake: 1, ers: false, forced: true };
    if (p.ref) this.lateStep(e, dt);
    if (p.owed > 0) this.laneSpeed(e, dt);
    e.input = input;
    this.drive(e, dt, input, b.psi - (p.psi ?? b.psi));
    const q = pitProjection(P, b, p.r);
    p.r = q.r; p.psi = q.psi;
    e.d = P.side * q.lat;
    e.h = q.h; e.grade = q.grade; e.camber = 0;
    const bypass = P.bypass && p.r < P.e1;
    const bend = P.exitPath && p.r >= P.nose1;
    const centre = P.lat(p.r);
    const half = bypass ? P.bypass.halfW : P.exitPath?.width;
    const inner = bypass || bend ? centre - half : p.r < P.nose0 ? 0 : (P.dividerAt?.(p.r) ?? P.wallD) + (P.wallHalf ?? .25);
    const outer = bypass || bend ? centre + half : P.garageAt?.(p.r) ?? P.garageD;
    q.wallL = P.side > 0 ? outer : -inner;
    q.wallR = P.side < 0 ? outer : -inner;
    if (P.exitPath?.long && p.r >= P.bendEnd) Object.assign(q, P.bounds(p.r));
    this.walls(e, q, b.psi - q.psi);
    p.lat = e.d * P.side;
    p.v = b.speed();
    this.limitPitSpeed(e);
    if (p.stop && !p.serviced && p.v < .4 && Math.abs(p.box - p.r) <= BOX_LENGTH &&
        Math.abs((P.boxAt?.(p.r) ?? P.boxD) - p.lat) <= BOX_WIDTH && Math.cos(b.psi - q.psi) > .8 && !this.boxBusy(e)) {
      this.startService(e, input);
    }
  }

  pitStep(e, dt, input = IDLE) {
    const T = this.T, P = T.pit, p = e.pit, b = e.body;
    if (p.awaitingSetup) return;
    p.t += dt;
    e.surfF = e.surfR = this.surf.track;
    e.input = p.assisted ? IDLE : input;
    if (p.phase === 'stop') this.serviceStep(e, dt, input);
    else if (p.assisted) this.assistedPitStep(e, dt);
    else this.manualPitStep(e, dt, input);

    const playerExit = e.isPlayer && !e.autopilot && e.finishedAt == null;
    if (p.r >= (playerExit ? P.lim1 : P.x1)) {
      if (p.assisted) b.setPose(b.X, b.Y, b.psi, p.v);
      e.pit = null; e.pitOutT = this.time;
      e.exitLane = playerExit;
      e.idx = Math.floor(p.r / T.ds) % T.N;
      if (e.ai) { e.ai.u = laneOf(T, P.side * p.lat, e.idx); e.ai.uTarget = e.ai.u; }
      if (p.driveThrough) { e.driveThroughDue = 0; e.pitReq = false; }
      if (e.isPlayer) {
        e.pitExit = true;
        const message = p.driveThrough ? 'DRIVE-THROUGH SERVED' : this.pitLimit ? 'LIMITER OFF' : 'PIT EXIT';
        this.events.push({ t: this.time, type: 'go', text: message, pitRelease: e.exitLane && !p.driveThrough });
      }
      if (p.finishCross != null) this.finish(e, p.finishCross);
    }
  }

  assistedPitStep(e, dt) {
    const T = this.T, P = T.pit, p = e.pit, b = e.body;
    let vmax = 110;
    if (this.pitLimit && p.r < P.lim1) {
      vmax = Math.sqrt(P.speed * P.speed + 2 * p.decel * Math.max(0, P.lim0 - p.r - .5));
      if (p.ref) this.lateStep(e, dt);
      if (p.owed > 0) vmax = Math.min(vmax, this.laneSpeed(e, dt));
    } else if (!this.pitLimit && p.serviced && p.r < P.lim1) {
      // Hand the car back at a speed the driver can carry into this
      // circuit's merge, even with the limiter disabled.
      p.exitSpeed ??= this.exitSpeed(e, P.lim1);
      vmax = Math.sqrt(p.exitSpeed ** 2 + 2 * ASSIST_DECEL * (P.lim1 - p.r));
    }
    // Stay at the approach pace on a long unbanked entry. If still above
    // it at the fork, finish slowing at the car's estimated braking rate.
    if (P.approachSpeed && p.r < P.lim0) vmax = Math.min(vmax, Math.max(P.approachSpeed, p.v - p.decel * dt));
    const posAt = (r, out) => P.lanePos(r, this.pitLat(p, r) - P.lat(r), out);
    // on curved pit entries/exits (e.g. Styria Ring bypass & inside T1 exit), cap speed to realistic cornering grip
    const onExit = P.exitLine && p.r >= P.lim1;
    if (onExit) {
      vmax = this.exitSpeed(e, p.r + p.v * dt);
    } else if (((P.bypass || P.exitPath || P.takeoverAtLimit) && p.r < P.e1) || (P.exitPath && p.r > P.nose1 - 44) || (P.exitLaneD != null && p.r > P.lim1)) {
      const a0 = this._pc0 || (this._pc0 = {}), a1 = this._pc1 || (this._pc1 = {}), a2 = this._pc2 || (this._pc2 = {});
      for (const ahead of [0, 14, 28, 44]) {
        const rr = Math.min(P.x1, p.r + ahead);
        posAt(rr - 4, a0);
        posAt(rr, a1);
        posAt(rr + 4, a2);
        const ux = a1.x - a0.x, uy = a1.y - a0.y, vx = a2.x - a1.x, vy = a2.y - a1.y;
        const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
        if (lu > 0.5 && lv > 0.5) {
          const ang = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
          const k = ang / ((lu + lv) * 0.5);
          if (k > 0.004) {
            const vTurn = Math.sqrt(28 / k);
            vmax = Math.min(vmax, Math.sqrt(vTurn * vTurn + 2 * 28 * ahead));
          }
        }
      }
    }
    if (p.stop && !p.serviced) {
      const busy = this.boxBusy(e);
      const db = p.box - p.r - (busy ? 7.5 : 0);
      vmax = Math.min(vmax, Math.sqrt(2 * ASSIST_DECEL * Math.max(0, db)) + (busy ? 0 : .35));
      if (!busy && db < .12) {
        p.r = p.box;
        this.startService(e, IDLE);
      }
    }
    for (const o of this.entries) {
      if (o === e || !o.pit) continue;
      const g = o.pit.r - p.r;
      if (g < 0 || (g === 0 && e.id < o.id) || g > 60) continue;
      // Offset from the fast lane stays comparable when a straight pit
      // road cuts across the inside of a bend in the racing surface.
      const sameLane = Math.abs((o.pit.lat - P.lat(o.pit.r)) - (p.lat - P.lat(p.r))) <= 2.6;
      const merging = p.phase === 'out' && o.pit.phase !== 'stop' && (o.pit.phase === 'out' || Math.abs(o.pit.lat - P.lat(o.pit.r)) < 3);
      if (!sameLane && !merging) continue;
      const lim = g < 8 ? o.pit.v * Math.max(0, (g - 5.5) / 2.5) : o.pit.v + Math.sqrt(2 * 7 * (g - 8));
      vmax = Math.min(vmax, lim);
    }
    if (p.phase !== 'stop') {
      const acc = this.pitLimit && p.r < P.lim1 ? 7 : onExit ? b.p.P / (b.p.mass * Math.max(p.v, 10))
        : Math.max(2, Math.min(12.5, b.p.P / (b.p.mass * Math.max(p.v, 10)) - 0.0011 * p.v * p.v));
      // (a driver who arrived over the lane speed is slowed at what the car can brake at, not at 7 g)
      // (or harder, if its box is nearer than that allows)
      let dec = 70;
      if (p.limiter && e.isPlayer && !e.autopilot && overPitLimit(P, p.v)) dec = Math.min(70, Math.max(p.decel, p.stop && !p.serviced ? p.v * p.v / (2 * Math.max(.5, p.box - p.r - .5)) : 0));
      p.v = Math.max(0, p.v + Math.max(-dec * dt, Math.min(acc * dt, vmax - p.v)));
      const S0 = posAt(p.r, this._pa || (this._pa = {}));
      const S1 = posAt(p.r + 1, this._pb || (this._pb = {}));
      const stepLen = Math.max(0.25, Math.hypot(S1.x - S0.x, S1.y - S0.y));
      p.r += (p.v * dt) / stepLen;
      this.limitPitSpeed(e);
    }
    const lat = this.pitLat(p, p.r);
    p.lat = lat;
    const A = posAt(p.r, this._pa || (this._pa = {}));
    const B = posAt(p.r + 1, this._pb || (this._pb = {}));
    const stepLen = Math.max(0.25, Math.hypot(B.x - A.x, B.y - A.y));
    p.h = A.h; p.grade = (B.h - A.h) / stepLen;
    const psi = P.followApron && p.phase === 'stop'
      ? Math.atan2(T.ty[A.i], T.tx[A.i]) : Math.atan2(B.y - A.y, B.x - A.x);
    b.kinematic(A.x, A.y, psi, p.v, dt);
  }

  // Sample the raw pedal once per displayed frame, before advancing the lights. The smoothed
  // driving input can remain positive after a release, especially on a keyboard.
  readLaunch(input) {
    const e = this.player;
    if (!e?.launchPending || e.autopilot || this.state === 'grid') return;
    const raw = input.rawThrottle ?? input.throttle;
    const down = raw > (e.launchHeld ? 0.06 : 0.14);
    const pressed = input.throttlePressed || (down && !e.launchHeld);
    const fiveReds = input.fiveReds ?? (this.state === 'lights' && this.lightsOn === 5);
    if (pressed && fiveReds && !this.practiceKmh) {
      if (!e.driveThroughDue) {
        e.driveThroughDue = Math.min(3, this.laps);
        this.events.push({ t: this.time, type: 'pen', text: 'FALSE START · DRIVE-THROUGH' });
      }
    } else if (this.racing && pressed && (input.reaction ?? 0) >= 0) {
      e.launchPending = false;
      e.reaction = Math.max(0, input.reaction ?? (this.time + this.acc - this.raceStart));
      this.events.push({ t: this.time, type: 'go', text: `REACTION ${Math.round(e.reaction * 1000)} ms` });
    }
    // A throttle held from before the lights also gets the car away (most players sit on the grid
    // with the pedal down and saw a car that never moved): it leaves HELD_LAUNCH after lights out,
    // so a press timed on the lights is still the quicker start.
    if (e.launchPending && this.racing && down && this.time + this.acc - this.raceStart >= HELD_LAUNCH) {
      e.launchPending = false;
      e.reaction = HELD_LAUNCH;
      this.events.push({ t: this.time, type: 'go', text: 'GO' });
    }
    e.launchHeld = down;
  }

  // advance simulation by frame dt with player input
  update(frameDt, playerInput) {
    if (this.inGarage) return;
    frameDt = Math.min(frameDt, 0.05);
    if (this.clock) {
      // keep this machine's race on the shared clock: nudge small differences away, and when this
      // machine stalled (a hidden tab, a long hitch) jump: the race does not wait for anyone
      const lag = this.clock() - (this.time + this.acc + frameDt);
      if (lag > 0.4 || lag < -1) this.time += lag;
      else frameDt = Math.max(0, frameDt + Math.max(-0.004, Math.min(0.03, lag * 0.25)));
    }
    this.readLaunch(playerInput);
    this.acc += frameDt;
    let steps = 0;
    // gear-shift presses are one-shot events: latch them and apply to exactly one substep
    this.shiftUp = this.shiftUp || !!playerInput.shiftUp;
    this.shiftDown = this.shiftDown || !!playerInput.shiftDown;
    while (this.acc >= SUBSTEP && steps < 20) {
      for (const e of this.entries) { const b = e.body; e.pX = b.X; e.pY = b.Y; e.pPsi = b.psi; e.pH = e.h; }
      this.substep(SUBSTEP, { ...playerInput, shiftUp: this.shiftUp, shiftDown: this.shiftDown });
      this.shiftUp = this.shiftDown = false;
      this.acc -= SUBSTEP;
      steps++;
      if (this.inGarage) { this.acc = 0; break; }
    }
    // render pose = interpolation between the last two physics states (smooth at any refresh rate)
    const al = Math.min(1, this.acc / SUBSTEP);
    for (const e of this.entries) {
      const b = e.body;
      if (e.pX === undefined || e.snap) { e.pX = b.X; e.pY = b.Y; e.pPsi = b.psi; e.pH = e.h; e.snap = false; }
      e.rX = e.pX + (b.X - e.pX) * al; e.rY = e.pY + (b.Y - e.pY) * al;
      e.rPsi = e.pPsi + (b.psi - e.pPsi) * al; e.rH = e.pH + (e.h - e.pH) * al;
    }
    this.frameUpdate(frameDt);
  }

  frameUpdate(dt) {
    const T = this.T;
    this.weatherUpdate(dt);
    // start lights
    if (this.state === 'lights' && this.lightsAt == null) {
      this.lightsT += dt;
      this.lightsOn = Math.min(5, Math.floor(this.lightsT));
      if (this.lightsT >= this.lightsOutAt) {
        this.state = 'racing'; this.racing = true; this.lightsOn = 0;
        this.raceStart = this.time;
        this.events.push({ t: this.time, type: 'go', text: 'LIGHTS OUT' });
      }
    }
    // slipstream / dirty air
    for (const e of this.entries) {
      let slip = 0, dirty = 0;
      for (const o of this.entries) {
        if (o === e || o.dsq || o.gone) continue;
        let ds = o.s - e.s;
        if (ds < -T.length / 2) ds += T.length;
        if (ds > T.length / 2) ds -= T.length;
        if (ds <= 2 || ds > 55) continue;
        const lat = Math.abs(o.d - e.d);
        if (lat > 3.2) continue;
        const w = (1 - lat / 3.2) * (1 - ds / 55);
        slip = Math.max(slip, w);
        if (ds < 25) dirty = Math.max(dirty, (1 - ds / 25) * (1 - lat / 3.2));
      }
      e.slip = slip; e.dirty = dirty;
    }
    // positions
    this.updatePositions();
    if (this.mode === 'race') this.safetyCar(dt);
  }

  // ------------------------------------------------------------------ flags and the safety car
  // Local yellows: this.hazards lists where a car is stopped or crawling on the road; the trackside
  // light panels read them through flagAt.
  // Safety car: a car breaks down and parks at the edge of the road (yellow), then the safety car
  // is called. Nobody may overtake. It waits at the end of the pit lane for the leader, comes out
  // in front of him and leads the field round while the rest catch the queue; the stopped car is
  // cleared; then it turns its lights out, comes in at the end of that lap, and the race is on
  // again when the leader reaches the line. DRS comes back a lap later. this.sc holds all of it
  // (plain values, so a flashback restores it): phase 'yellow' | 'deploy' | 'join' | 'lead' |
  // 'inlap' | 'restart', and the car's pose (X, Y, h, psi, v, vis, lights) for whoever draws it.
  flagAt(i, self = null) {
    if (this.sc && this.sc.phase !== 'yellow') return 'sc';
    const N = this.T.N, ds = this.T.ds;
    let f = this.time < this.greenUntil ? 'green' : null;
    for (let k = 0; k < this.hazards.length; k++) {
      if (self && this.hazardCars?.[k] === self) continue; // (your own stopped car is not a yellow for you)
      const a = ((this.hazards[k] - i + N) % N) * ds; // metres from here on to the hazard
      if (a < 400) return 'yellow';
      if (N * ds - a < 250) f = 'green'; // just past it: clear
    }
    return f;
  }
  // metres from car e on to the nearest stopped car ahead within `within`, or null
  hazardAhead(e, within = 400) {
    const N = this.T.N, ds = this.T.ds;
    let best = null;
    for (let k = 0; k < this.hazards.length; k++) {
      if (this.hazardCars?.[k] === e) continue;
      const a = ((this.hazards[k] - e.idx + N) % N) * ds;
      if (a < within && (best == null || a < best)) best = a;
    }
    return best;
  }
  get scOut() { return !!this.sc && this.sc.phase !== 'yellow'; }
  scPace(i) { return Math.min(60, 0.66 * this.profileFor(1.0).I.v[i]); }
  // the car (or the safety car) directly ahead on the road, however far across: { gap, v } or null
  queueAhead(e, far = 150) {
    const L = this.T.length, c = this.sc;
    let gap = far, v = 0, hit = false, who = null;
    const see = (s, ov, o) => { const d = (((s - e.s) % L) + L) % L; if (d > 0.5 && d < gap) { gap = d; v = ov; hit = true; who = o; } };
    if (c?.onTrack) see(c.s, c.v, 'sc');
    for (const o of this.entries) {
      if (o === e || o.gone || o.dsq || o.pit || o.retired) continue;
      const ov = o.body.speed();
      if (ov > 6) see(o.s, ov, o); // (a car that has stopped is driven round)
    }
    return hit ? { gap, v, who } : null;
  }
  // no moving car within m metres behind e (somewhere a car can lose it without taking another with it)
  clearBehind(e, m) {
    const L = this.T.length;
    return !this.entries.some((o) => o !== e && !o.gone && !o.pit && !o.retired && o.body.speed() > 8 && (((e.s - o.s) % L) + L) % L < m);
  }
  // Safety car assist for the driver: behind the safety car the car keeps its own place in the queue,
  // like a pit limiter. It lifts and brakes to stay a safe gap behind whatever is ahead, so a laptop
  // driver can neither run into the queue nor overtake by accident; the steering is left alone. Catching the
  // queue up is allowed at full speed. Released at the green flag. e.scHold says when it is acting.
  scInput(e, input) {
    e.scHold = false;
    const c = this.sc;
    if (!c || c.phase === 'yellow' || e.finishedAt != null || e.pit || e.dnf || e.autopilot) return input;
    const q = this.queueAhead(e);
    if (!q || q.gap > 120) return input;
    const v = e.body.speed(), keep = 12 + 0.25 * v;
    const d = q.gap - keep;
    const vt = Math.max(0, q.v + Math.sign(d) * Math.sqrt(6 * Math.abs(d)));
    if (v <= vt) return input;
    e.scHold = true;
    return { ...input, throttle: 0, brake: Math.max(input.brake || 0, Math.min(1, (v - vt) / 6)), ers: false, drs: false };
  }
  // should this car take its stop now, while the field is slow?
  scStop(e) {
    if (this.pitRule === 'off' || e.pit || e.pitReq || e.finishedAt != null || e.retired || this.laps - e.lap + 1 < 2) return false;
    if (!((this.pitRule === 'required' && e.stops === 0 && e.lap >= e.plan.window[0]) || e.body.tyreWear > 0.45)) return false;
    return !this.entries.some((o) => o !== e && o.box === e.box && (o.pitReq || o.pit)); // (no stacking)
  }
  safetyCar(dt) {
    const T = this.T, P = T.pit, L = T.length, w2 = T.width / 2;
    const say = (text, type = 'warn', more) => { if (this.player) this.events.push({ t: this.time, type, text, ...more }); };
    this.hazards.length = 0; (this.hazardCars ||= []).length = 0;
    if (this.state !== 'racing' || this.time - this.raceStart < 12) return;
    for (const e of this.entries) {
      if (e.gone || e.dsq || e.pit || (e.finishedAt != null && !e.retired)) continue;
      if (e.launchPending || (e.lap < 1 && this.time - this.raceStart < 30)) continue; // (still on the grid: not a hazard)
      if ((e.retired || e.body.speed() < 9) && Math.abs(e.d) < w2 + 6 && !(P.zone[e.idx] && e.d * P.side > w2)) { this.hazards.push(e.idx); this.hazardCars.push(e); }
    }
    const lead = this.order.find((e) => !e.pit && e.finishedAt == null && !e.retired && !e.dsq);
    // the breakdown
    const plan = this.scPlan;
    if (plan && !this.sc && lead && this.order[0].finishedAt == null && (lead.lap > plan.lap || (lead.lap === plan.lap && lead.s / L > plan.frac))) {
      const pl = this.player;
      const far = (e) => { const d = Math.abs(e.s - pl.s); return Math.min(d, L - d) > 150; };
      const c = this.entries.filter((e) => e.ai && !e.isPlayer && !e.pit && !e.pitReq && e.finishedAt == null && !P.zone[e.idx] && Math.abs(P.rel(e.s)) > 500 && (!pl || far(e)));
      if (lead.lap > plan.lap + 1 || this.laps - lead.lap < 2) this.scPlan = null; // too late in the race now
      else if (c.length) {
        // one of them loses the car: it goes off toward the nearer barrier, and whatever it hits ends its race
        const e = c[Math.floor(Math.random() * c.length)];
        e.losing = this.time; e.loseSide = Math.sign(e.d) || 1;
        this.scPlan = null;
      }
    }
    // the race's own rival crashes (see crashPlan)
    if (this.crashPlan.length && lead && this.order[0].finishedAt == null) {
      const due = this.crashPlan.find((q) => lead.lap > q.lap || (lead.lap === q.lap && lead.s / L > q.frac));
      if (due && (this.time - (this.crashTry || 0) > 3)) {
        this.crashTry = this.time;
        const pl = this.player;
        const away = (e) => { if (!pl) return true; const d = Math.abs(e.s - pl.s); return Math.min(d, L - d) > 300; };
        const c = this.entries.filter((e) => e.ai && !e.isPlayer && !e.pit && !e.pitReq && e.finishedAt == null && !e.dnf && e.losing == null && e.lap >= 1 && !P.zone[e.idx] && e.body.speed() > 40 && away(e) && this.clearBehind(e, 80));
        if (c.length) {
          const e = c[Math.floor(Math.random() * c.length)];
          e.losing = this.time; e.loseSide = Math.sign(e.d) || 1;
          this.crashPlan.splice(this.crashPlan.indexOf(due), 1);
        } else if (lead.lap > due.lap + 1 || this.laps - lead.lap < 1) this.crashPlan.splice(this.crashPlan.indexOf(due), 1); // (no good moment came)
      }
    }
    // wrecks: a car out of the race where it stopped. Beside the road it brings the safety car out
    // (or, without one, the marshals clear it under yellows in a while)
    for (const e of this.entries) {
      if (e.losing != null && !e.dnf && this.time - e.losing > 5 && e.body.speed() < 6) this.crash(e);
      if (!e.dnf || !e.retired || e.gone) continue;
      if (!e.scCalled && !this.sc && this.scOn && lead && this.laps - lead.lap >= 1 && Math.abs(e.d) < w2 + 9 && (this.scUsed < 1 || this.laps >= 10)) {
        e.scCalled = true; this.scUsed++;
        this.scWhy = e.name;
        this.sc = { phase: 'yellow', t: 0, vis: false, onTrack: false, lights: true, X: 0, Y: 0, h: 0, psi: 0, v: 0, s: 0, d: 0, r: P.x0, dist: 0, led: 0, rt: 0, off: 0, r0: 0, pitting: false, rel: {}, owe: {} };
      } else if (!this.scOut && this.time - e.wreckT > 22 && !e.isPlayer) e.gone = true;
    }
    const c = this.sc;
    if (!c) return;
    c.t += dt;
    if (c.phase === 'yellow') {
      if (c.t < 5) return;
      c.phase = 'deploy'; c.vis = true; c.t = 0;
      this.drsEnabled = false;
      for (const e of this.entries) { e.drsAvail = false; e.body.drsOpen = false; if (e.ai && (!e.isPlayer || e.autopilot) && this.scStop(e)) e.pitReq = true; }
      say('SAFETY CAR DEPLOYED · NO OVERTAKING');
    }
    if (!lead) { this.green(null); return; }
    const a = this._pa || (this._pa = {}), b = this._pb || (this._pb = {});
    const pose = (A, B) => {
      c.X = A.x; c.Y = A.y; c.h = A.h; c.psi = Math.atan2(B.y - A.y, B.x - A.x);
      if (T.bankHeight) {
        c.camber = c.phase === 'lead' || c.phase === 'inlap' ? T.bankAngle(A.i, c.d) : 0;
        c.pitch = Math.atan2(B.h - A.h, Math.hypot(B.x - A.x, B.y - A.y));
      }
    };
    const ahead = (s) => (((s - lead.s) % L) + L) % L; // metres from the leader on to s
    if (c.phase === 'deploy' || c.phase === 'join') {
      // waiting at the end of the pit lane; out as the leader comes by, to join the road ahead of him
      if (c.phase === 'deploy') {
        const tt = (P.x1 - 80 - P.rel(lead.s)) / Math.max(20, lead.body.speed());
        if (tt < 5.9 && tt > 4.9) { c.phase = 'join'; c.onTrack = true; }
      } else {
        c.v = Math.min(48, c.v + 8 * dt); c.r += c.v * dt;
        if (c.r >= P.x1) { c.phase = 'lead'; c.d = P.side * P.lat(c.r); }
      }
      c.s = ((c.r % L) + L) % L;
      pose(P.lanePos(c.r, 0, a), P.lanePos(c.r + 1, 0, b));
    } else if (c.phase === 'lead' || c.phase === 'inlap') {
      const i = Math.floor(c.s / T.ds) % T.N, gl = ahead(c.s);
      let tv = this.scPace(i);
      if (gl > 45 && gl < L / 2) tv *= Math.max(0.35, 1 - (gl - 45) / 150); // (it does not leave the leader behind)
      if (gl < 45) c.led += dt;
      c.v += Math.max(-6 * dt, Math.min(5 * dt, tv - c.v));
      c.s = (c.s + c.v * dt) % L; c.dist += c.v * dt;
      c.d += (T.rl.alpha[i] - c.d) * Math.min(1, dt * 0.7);
      pose(P.pos(c.s, c.d, a), P.pos(c.s + 1, c.d, b));
      const toEntry = (((P.e0 - c.s) % L) + L) % L;
      if (c.phase === 'lead' && c.led > 20 && toEntry > 300) {
        // the field has closed up (or has had long enough to): in at the end of this lap
        const bunched = this.entries.every((e) => { if (e.pit) return e.finishedAt != null; if (e.gone || e.dsq || e.retired || e.finishedAt != null) return true; const q = this.queueAhead(e); return q && q.gap < 40; });
        if (bunched || c.dist > 1.5 * L) { c.phase = 'inlap'; c.lights = false; this.clearWrecks(); say('SAFETY CAR IN THIS LAP', 'radio'); }
      } else if (c.phase === 'inlap' && toEntry > L - 30) {
        c.phase = 'restart'; c.onTrack = false; c.pitting = true; c.r = P.rel(c.s); c.r0 = c.r; c.off = c.d * P.side - P.lat(c.r);
      }
    }
    if (c.phase === 'restart') {
      if (c.pitting) {
        c.v = Math.max(P.speed, c.v - 9 * dt); c.r += c.v * dt;
        // Finish crossing the fork before the safety car reaches the divider.
        const blend = P.projectExit ? Math.max(2, P.nose0 - c.r0 - 4) : 60;
        const off = c.off * (1 - sm01((c.r - c.r0) / blend));
        pose(P.lanePos(c.r, off, a), P.lanePos(c.r + 1, off, b));
        if (c.r > P.nose0 + 80) { c.pitting = false; c.vis = false; }
      }
      c.rt += dt;
      const r = P.rel(lead.s);
      if ((r >= 0 && r < 300) || c.rt > 45) { this.green(lead); return; }
    }
    // the driver may not overtake (a few seconds are allowed to give a place back)
    const p = this.player;
    if (!p || p.remote || p.autopilot || p.finishedAt != null || p.pit || c.t < 3) { c.rel = {}; return; }
    const watch = (key, s, moving, what) => {
      if (!moving) { delete c.rel[key]; delete c.owe[key]; return; }
      let d = s - p.s; if (d > L / 2) d -= L; if (d < -L / 2) d += L;
      const was = c.rel[key]; c.rel[key] = d;
      if (c.owe[key] != null) {
        if (d > 0) delete c.owe[key];
        else if (this.time - c.owe[key] > 9) { delete c.owe[key]; p.penalty += 5; say('+5s PENALTY: OVERTOOK UNDER SAFETY CAR', 'pen'); }
      } else if (was != null && was > 0 && was < 60 && d < -1) { c.owe[key] = this.time; say(what); }
    };
    if (c.onTrack) watch('sc', c.s, true, 'STAY BEHIND THE SAFETY CAR: DROP BACK');
    for (const o of this.entries) if (o !== p) watch(o.id, o.s, !o.pit && !o.gone && !o.dsq && !o.retired && o.body.speed() > 8 && !(o.pitReq && P.zone[o.idx]), 'OVERTOOK UNDER SAFETY CAR: GIVE THE PLACE BACK');
  }
  clearWrecks() { for (const e of this.entries) if (e.dnf && e.retired && !e.isPlayer) e.gone = true; }
  // A car takes a hit of v m/s (into a wall, or the closing speed against another car). `nose`:
  // whether the car's own front end took it (false: hit from behind or alongside, or tail first).
  // One touch arrives here many times (several contact points, several physics steps): it is one
  // blow, at its hardest, so only the part of a new reading above the blow's peak so far counts.
  hit(e, v, nose = true, car = false) {
    e.hitFx = Math.max(e.hitFx || 0, v); // (for whoever draws the sparks and the wreckage)
    if (!this.racing || e.dnf || e.finishedAt != null || e.remote) return;
    if (e.losing != null && v > 3) { this.crash(e); return; }
    const M = this.damageModel;
    if (!M || e.ghost > 0) return;
    if (this.time - this.raceStart < (car ? M.startGrace : 4)) return;
    if (!nose && !M.tail) return;
    const fresh = this.time - (e.blowT ?? -9) > 0.6;
    e.blowT = this.time;
    const peak = fresh ? 0 : e.blowV || 0;
    if (v <= peak) return;
    e.blowV = v;
    if (v >= M.out) { this.crash(e); return; }
    const from = car ? M.carWing : M.wing;
    const f = (x) => (x < from ? 0 : M.base + M.gain * Math.min(1, (x - from) / M.span));
    const add = f(v) - f(peak);
    if (add <= 0) return;
    const was = e.dmg;
    e.dmg = Math.min(M.cap, e.dmg + add);
    if (e.dmg >= 1) { this.crash(e); return; }
    if (e.isPlayer && was < 0.15 && e.dmg >= 0.15) this.events.push({ t: this.time, type: 'warn', text: damagePart(e.vehicle).title, dmg: true });
  }
  crash(e) {
    if (e.dnf) return;
    e.retired = true; e.crashed = true; e.dnf = true; e.finishedAt = 1e9; e.finLaps = e.lap - 1; e.wreckT = this.time; e.dmg = 1;
    e.pitReq = false; e.drsAvail = false; e.body.drsOpen = false;
    e.hitFx = Math.max(e.hitFx || 0, 16);
    e.body.r += (Math.random() < 0.5 ? -1 : 1) * Math.min(3.5, 0.4 + e.body.speed() * 0.04); // a corner gone: it comes round
    this.events.push({ t: this.time, type: 'warn', text: e.isPlayer ? 'CRASHED · OUT OF THE RACE' : `YELLOW FLAG · ${e.name.toUpperCase()} HAS CRASHED`, car: e.id });
  }
  green(lead) {
    this.clearWrecks();
    this.sc = null; this.greenUntil = this.time + 10; this.drsLap = (lead?.lap ?? 0) + 1;
    if (lead && this.player) this.events.push({ t: this.time, type: 'go', text: 'GREEN FLAG' });
  }

  substep(dt, playerInput) {
    this.time += dt;
    const T = this.T, P = T.pit;
    const w2 = T.width / 2;
    if (this.lightsAt != null && !this.racing && this.state !== 'finished') this.netLights();
    for (const e of this.entries) {
      if (e.ghost > 0) e.ghost -= dt;
      const b = e.body;
      if (e.dsq || e.gone) continue;
      if (e.remote) { this.remoteStep(e, dt); continue; }
      if (e.pit) {
        const pS = e.s, pI = e.idx;
        this.pitStep(e, dt, playerInput);
        const p = e.pit;
        if (!p) this.updateTrackPos(e);
        else {
          // Both the bypasses and Ardennes's hairpin have their own stationing.
          e.s = (p.r + T.length) % T.length;
          e.idx = Math.floor(e.s / T.ds); e.frac = e.s / T.ds - e.idx;
          e.d = p.lat * P.side;
          if (p.assisted) { e.h = p.h; e.grade = p.grade; e.camber = T.bankAngle?.(e.idx, e.d) ?? 0; }
        }
        this.timing(e, pI, pS);
        continue;
      }
      if ((!this.racing && this.state !== 'finished') || (e.launchPending && !e.autopilot)) {
        e.input = { ...IDLE, brake: 1, hold: true };
        continue;
      }
      let inp;
      if (e.isPlayer) {
        inp = this.scInput(e, this.pitApproachInput(e, playerInput));
        if ((e.finishedAt != null || e.autopilot) && e.ai) inp = e.ai.control(dt);
      } else {
        inp = e.ai.control(dt);
      }
      if (e.dnf) inp = WRECK;
      // a driver stuck in the gravel, against a wall or facing the wrong way: after a few seconds
      // the driver is told how to get back (R), and a little later the car is put back for them
      if (e.isPlayer && !e.autopilot && !e.dnf && e.finishedAt == null && this.racing && !e.launchPending) {
        const herr0 = wrapPi(b.psi - Math.atan2(T.ty[e.idx], T.tx[e.idx]));
        // Stopping to read the controls is normal in practice.
        const stuck = (!this.practiceKmh || inp.throttle > .1) && (b.speed() < 4 || (Math.abs(herr0) > 1.9 && b.speed() < 25));
        e.stuckT = stuck ? (e.stuckT || 0) + dt : Math.max(0, (e.stuckT || 0) - 3 * dt);
        if (e.stuckT > 7) { e.stuckT = 0; this.recover(e); this.events.push({ t: this.time, type: 'warn', text: 'BACK ON TRACK' }); }
      }
      e.input = inp;
      // DRS state
      const inZone = this.inDrsZone(e.idx);
      if (b.p.drsCd > 0 && e.drsAvail && inZone && inp.drs && !b.drsOpen && this.drsZoneStart(e.idx) === e.drsArmedFor) b.drsOpen = true; // (only in the zone it was given for)
      if (b.drsOpen && (!inZone || inp.brake > 0.05)) b.drsOpen = false;

      // surfaces per axle
      const herr = b.psi - roadHeading(T, e);
      const sh = Math.sin(herr);
      const dF = e.d + b.p.a * sh, dR = e.d - b.p.b * sh;
      // each axle's grip is the average of its left and right wheel: dropping two wheels on the
      // grass costs grip on both axles evenly (catchable), instead of one whole axle letting go
      if (e.bypassU != null && e.pr.pavedL == null) e.surfF = e.surfR = this.surf.runoff;
      else {
        e.surfF = this.axleSurface(e, 'bF', e.idx, dF, b.p.a * Math.cos(herr));
        e.surfR = this.axleSurface(e, 'bR', e.idx, dR, -b.p.b * Math.cos(herr));
      }
      const v = this.drive(e, dt, inp, herr);

      const prevS = e.s, prevIdx = e.idx;
      const pr = this.updateTrackPos(e);
      this.walls(e, pr, herr);
      this.timing(e, prevIdx, prevS);
      // A manual approach is still ordinary tyre physics on both sides
      // of the divider. A pit request only enables guidance before the line.
      if (P && this.racing && e.finishedAt == null) {
        const r = P.rel(e.s), dl = e.d * P.side;
        const maxEnter = P.entryEnd ?? P.nose0;
        if (e.isPlayer && !e.autopilot) {
          if (this.pitEntryDistance(e) != null) {
            e.drsAvail = b.drsOpen = false;
            e.drsNote = null;
          }
          const prevR = P.rel(prevS);
          // Require a forward crossing on the pit side of the divider.
          if (prevR <= P.lim0 && r >= P.lim0 && r > prevR && r < P.lim0 + 2) {
            const divider = P.dividerAt?.(r) ?? P.wallD;
            if (dl > divider && dl <= (P.garageAt?.(r) ?? P.garageD)) { this.enterPit(e, r, dl); continue; }
            if (e.pitReq) {
              if (this.isTimeTrial) e.pitReq = false;
              this.events.push({ t: this.time, type: 'warn', text: 'PIT ENTRY MISSED' });
            }
          }
        } else if (r > P.e0 && r < maxEnter && Math.abs(wrapPi(herr)) < 0.5 && v > 4) {
          const path = P.lat(r);
          // With no pit call, a time trial driver must actually cross the pit-side edge.
          const edge = this.isTimeTrial ? (T.halfWidth?.[e.idx] ?? w2) : w2 + 1.2;
          const early = r < P.e0 + 65 && dl > path - 3.5 && (dl > edge || (e.pitReq && dl > w2 - 4.5));
          if (early || (r >= P.e0 + 65 && dl > P.wallD - 1)) {
            this.enterPit(e, r, dl);
            if (e.pit) continue;
          }
        }
      }
      // Track limits. Only excursions that gain something count: all four wheels clearly over the
      // line on a paved surface (a wide exit kept flat), or cutting the inside of a corner. Running
      // wide onto grass or gravel already costs time, so it is not penalised on top of that.
      if (e.limitCool > 0) e.limitCool -= dt;
      const pitSideApron = e.bypassU != null || (e.exitLane && e.s < P.x1)
        || (P && (P.apronZone ?? P.zone)[e.idx] && e.d * P.side > 0);
      if (this.trackLimits === 'on' && Math.abs(e.d) - 1.0 > (T.limitAt?.(e.idx, e.d) ?? T.halfWidth?.[e.idx] ?? w2) + 0.45 && this.racing && e.limitCool <= 0 && v > 15 && !pitSideApron) {
        const k = T.kappa[e.idx];
        const cut = Math.abs(k) > 1 / 400 && Math.sign(k) === Math.sign(e.d); // on the inside of the corner
        const paved = e.surfF.drag === 0 && e.surfR.drag === 0;
        if (cut || paved) {
          e.limitCool = 6;
          const wasValid = e.lapValid;
          e.lapValid = false;
          if (this.mode === 'race') {
            e.limits++;
            if (e.limits % 4 === 0) { e.penalty += 3; if (e.isPlayer) this.events.push({ t: this.time, type: 'pen', text: '+3s PENALTY: TRACK LIMITS' }); }
            else if (e.isPlayer) this.events.push({ t: this.time, type: 'warn', text: `TRACK LIMITS WARNING ${e.limits % 4}/3` });
          } else if (e.isPlayer && wasValid && e.lapStart != null) this.events.push({ t: this.time, type: 'warn', text: 'LAP INVALIDATED' }); // said once per lap; e.lapValid stays false until the line
        }
      }
    }
    this.collisions();
  }

  walls(e, pr, herr) {
    const b = e.body;
    const hw = WALL_RADIUS + Math.abs(Math.sin(herr)) * WALL_HALF_LENGTH;
    const P = this.T.pit;
    const manual = e.isPlayer && !e.autopilot;
    const r = P.rel(e.s);
    let divider = P.dividerAt ? P.dividerAt(r) : P.wall[e.idx] ? P.wallD : null;
    if (manual && !P.dividerAt) {
      const end = P.exitRail ? P.exitRail.end * this.T.ds : P.nose1;
      // Include the crash barrels at exposed ends of the divider.
      const start = P.entryWall?.start ?? P.nose0 - 2.8;
      divider = e.bypassU == null && r >= start && r <= end + 2.8 ? P.wallD : null;
    }
    if (divider != null && P.entryWall && r < P.nose0) divider = P.entryWall.offset(r);
    if (e.pit) divider = null; // walls in pit coordinates are supplied by manualPitStep
    const halfWall = P.wallHalf ?? (manual ? .28 : 0);
    // Stop a car reversing off the shared pit-exit straight from crossing into
    // the separate pit-exit lane behind the divider, where wallR steps inward.
    if (P.projectExit && !e.exitLane && !e.pit && e.bypassU == null && r < P.x0 && r > P.x0 - 4) {
      const trackWall = P.side === 1 ? this.T.wallL[pr.i] : this.T.wallR[pr.i];
      if (e.d * P.side > trackWall) {
        this.wallHit(e, -pr.tx, -pr.ty, P.x0 - r);
        pr = this.updateTrackPos(e);
      }
    }
    // A car can be behind the wall before assist takes over and after release.
    const inside = divider != null && (manual || P.dividerAt ? e.d * P.side > divider : e.exitLane && halfWall);
    for (const side of [1, -1]) {
      // A separate road can fold back behind the normal rail. Its barrier
      // supplies a world contact, including both faces at an inside corner.
      if (pr.barrier?.side === side) {
        for (let pass = 0; pass < 3; pass++) {
          const touch = pr.barrier.contact(b, WALL_RADIUS, WALL_HALF_LENGTH);
          if (!touch) break;
          this.wallHit(e, touch.nx, touch.ny, touch.pen);
          this.updateTrackPos(e);
        }
        continue;
      }
      let wall = side === 1 ? pr.wallL : pr.wallR;
      const edge = this.T.edges?.[side];
      if (!e.pit && e.bypassU == null && edge?.open?.[pr.i]) {
        const barrier = edge.divider;
        if (!barrier?.[pr.i] || !barrier[pr.i + 1]) continue;
        wall = barrier[pr.i] + pr.f * (barrier[pr.i + 1] - barrier[pr.i]);
      }
      if (manual && P.bypass && side === P.side && r >= P.e1 && r < P.lim0 && e.d * P.side > P.wallD) {
        wall = Math.max(wall, P.laneD + P.bypass.halfW);
      }
      if (divider != null) {
        if (inside) {
          if (side === -P.side) wall = -divider - halfWall;
          else if (side === P.side && r >= P.nose0 && r <= P.nose1 && (!P.bypass || r >= P.lim0)) {
            wall = Math.min(wall, P.garageAt?.(r) ?? P.garageD);
          }
        } else if (side === P.side) wall = Math.min(wall, P.trackFaceAt?.(r) ?? divider - halfWall);
      }
      const pen = side * e.d + hw - wall;
      if (pen > 0) {
        this.wallHit(e, side * pr.nx, side * pr.ny, pen);
        e.d -= side * pen;
      }
    }
  }

  // Outward unit normal and overlap in metres, for either kind of rail.
  wallHit(e, nx, ny, pen) {
    const b = e.body;
    b.X -= nx * pen; b.Y -= ny * pen;
    const c = Math.cos(b.psi), s = Math.sin(b.psi);
    let wx = b.vx * c - b.vy * s, wy = b.vx * s + b.vy * c;
    const vn = wx * nx + wy * ny;
    if (vn > 0) {
      // The barrier takes nearly all of the speed into it and gives little back; sliding along it
      // scrubs speed in proportion to how hard the car is pressed on; and because the car hits
      // with its nose or its tail, not its middle, the blow turns it (nose-in: round and along
      // the wall; tail-in: the other way), harder the harder the hit.
      const tx = -ny, ty = nx, vt = wx * tx + wy * ty;
      const jn = (1 + (vn > 6 ? 0.12 : 0.3)) * vn, jt = Math.sign(vt) * Math.min(Math.abs(vt), 0.42 * jn);
      wx -= jn * nx + jt * tx; wy -= jn * ny + jt * ty;
      const lever = (c * nx + s * ny) > 0 ? b.p.a + 0.9 : -(b.p.b + 0.7); // which end met the wall
      const tq = (lever * c) * -(jn * ny + jt * ty) - (lever * s) * -(jn * nx + jt * tx);
      b.r = b.r * 0.6 + Math.max(-5, Math.min(5, tq * (b.p.mass / b.p.Iz) * 0.45));
      e.impact = Math.max(e.impact, vn);
      this.hit(e, vn, lever > 0);
    }
    b.vx = wx * c + wy * s; b.vy = -wx * s + wy * c;
  }

  collisions() {
    const es = this.entries;
    const L = this.T.length;
    for (let i = 0; i < es.length; i++) {
      const A = es[i];
      if (A.dsq || A.gone || A.ghost > 0 || A.pit) continue;
      for (let j = i + 1; j < es.length; j++) {
        const B = es[j];
        if (B.dsq || B.gone || B.ghost > 0 || B.pit) continue;
        if (this.damageModel && !this.damageModel.tail && (A.isPlayer || B.isPlayer) && (A.losing != null || B.losing != null || A.dnf || B.dnf)) continue; // (forgiving: another car's crash is not yours)
        let ds = Math.abs(A.s - B.s);
        if (ds > L / 2) ds = L - ds;
        if (ds > 7) continue;
        const a = A.body, b = B.body;
        const ca = Math.cos(a.psi), sa = Math.sin(a.psi), cb = Math.cos(b.psi), sb = Math.sin(b.psi);
        for (const oa of CIRCLES) for (const ob of CIRCLES) {
          const ax = a.X + ca * oa, ay = a.Y + sa * oa;
          const bx = b.X + cb * ob, by = b.Y + sb * ob;
          let dx = bx - ax, dy = by - ay;
          const dist = Math.hypot(dx, dy);
          if (dist >= 2 * CAR_R || dist < 1e-4) continue;
          const nx = dx / dist, ny = dy / dist, pen = 2 * CAR_R - dist;
          a.X -= nx * pen * 0.5; a.Y -= ny * pen * 0.5;
          b.X += nx * pen * 0.5; b.Y += ny * pen * 0.5;
          // world velocities at contact
          let avx = a.vx * ca - a.vy * sa, avy = a.vx * sa + a.vy * ca;
          let bvx = b.vx * cb - b.vy * sb, bvy = b.vx * sb + b.vy * cb;
          const rax = ca * oa, ray = sa * oa, rbx = cb * ob, rby = sb * ob;
          const vax = avx - a.r * ray, vay = avy + a.r * rax;
          const vbx = bvx - b.r * rby, vby = bvy + b.r * rbx;
          const vrel = (vbx - vax) * nx + (vby - vay) * ny;
          if (vrel < 0) {
            const raxn = rax * ny - ray * nx, rbxn = rbx * ny - rby * nx;
            const ma = a.p.mass, mb = b.p.mass, ia = a.p.Iz * 1.6, ib = b.p.Iz * 1.6;
            const J = (-(1 + 0.08) * vrel) / (1 / ma + 1 / mb + (raxn * raxn) / ia + (rbxn * rbxn) / ib);
            avx -= (J * nx) / ma; avy -= (J * ny) / ma;
            bvx += (J * nx) / mb; bvy += (J * ny) / mb;
            a.r -= (raxn * J) / ia; b.r += (rbxn * J) / ib;
            // bodywork and tyres grip where they touch: a car hit off-centre is turned by it, and two
            // cars leaning on each other drag each other's speed together
            const tx = -ny, ty = nx, raxt = rax * ty - ray * tx, rbxt = rbx * ty - rby * tx;
            const vt = (vbx - vax) * tx + (vby - vay) * ty;
            const Jt = Math.max(-0.3 * J, Math.min(0.3 * J, -vt / (1 / ma + 1 / mb + (raxt * raxt) / ia + (rbxt * rbxt) / ib)));
            avx -= (Jt * tx) / ma; avy -= (Jt * ty) / ma;
            bvx += (Jt * tx) / mb; bvy += (Jt * ty) / mb;
            a.r -= (raxt * Jt) / ia; b.r += (rbxt * Jt) / ib;
            a.vx = avx * ca + avy * sa; a.vy = -avx * sa + avy * ca;
            b.vx = bvx * cb + bvy * sb; b.vy = -bvx * sb + bvy * cb;
            const imp = -vrel;
            A.impact = Math.max(A.impact, imp); B.impact = Math.max(B.impact, imp);
            // whose nose was in it: the car behind runs into the one ahead, not the other way round
            this.hit(A, imp * 0.75, oa === CIRCLES[0] && (ob !== CIRCLES[0] || vax * ca + vay * sa > vbx * cb + vby * sb), true);
            this.hit(B, imp * 0.75, ob === CIRCLES[0] && (oa !== CIRCLES[0] || vbx * cb + vby * sb > vax * ca + vay * sa), true);
            if (imp > 4) A.contact = B.contact = this.time;
          }
        }
      }
    }
  }

  timing(e, prevIdx, prevS) {
    const T = this.T, N = T.N;
    // crossed the line?
    const crossed = prevIdx > N * 0.8 && e.idx < N * 0.2;
    const back = prevIdx < N * 0.2 && e.idx > N * 0.8;
    if (back) {
      e.lap--;
      // Re-crossing the line cannot set a time, in any mode: the lap clock was started at the first
      // crossing, so coming back over it a few seconds later was a five-second fastest lap.
      e.lapStart = e.lapTrace = null;
      e.lastLapAt = null;
    }
    if (crossed) {
      e.lap++;
      // interpolate the exact crossing instant inside this substep (1 ms timing, not 4 ms)
      const before = T.length - prevS, after = e.s;
      const tCross = this.time - SUBSTEP * (after / Math.max(1e-6, before + after));
      this.tCross = tCross;
      if (e.lapStart != null && e.lap >= 2) {
        const lt = tCross - e.lapStart;
        e.lastLap = lt;
        e.lastLapValid = e.lapValid;
        // The tower uses the actual crossing, even if the car was off screen. A pit
        // out-lap stays in the race timing records but doesn't flash in the tower.
        const outLap = e.pitOutT != null && e.pitOutT >= e.lapStart;
        e.lastLapAt = e.lapValid && e.finishedAt == null && !outLap ? tCross : null;
        if (this.isTimeTrial && e.isPlayer && e.lapValid) {
          this.trialLaps.push({ lap: e.lap - 1, time: lt, downforce: e.body.p.downforce });
        }
        if (e.lapValid && (e.bestLap == null || lt < e.bestLap)) {
          e.bestLap = lt;
          e.bestTrace = e.lapTrace;
          if (this.bestLap == null || lt < this.bestLap) { this.bestLap = lt; this.bestBy = e; }
        }
        this.closeSector(e, 2);
        e.lastSectors = e.curSectors.slice(); e.lastBad = (e.curBad || []).slice();
      }
      e.lapStart = this.isTimeTrial && e.pit ? null : tCross;
      e.sectorStart = tCross;
      e.sectorIdx = 0;
      e.curSectors = []; e.curBad = [];
      e.lapValid = true;
      e.lapTrace = e.lapStart == null ? null : new Float32Array(Math.ceil(N / 10));
      if (this.mode === 'race' && this.racing && e.finishedAt == null) {
        if (e.lap > this.laps || this.leaderFinished) this.finish(e, tCross);
        else if (e.driveThroughDue && e.lap > e.driveThroughDue && !e.pit?.driveThrough) this.disqualify(e, tCross);
      }
      if (this.mode === 'race' && this.racing && T.drs.length && e.lap >= this.drsLap && !this.drsEnabled && !this.scOut) {
        this.drsEnabled = true;
        if (T.drs.length && this.player?.body.p.drsCd) this.events.push({ t: this.time, type: 'radio', text: 'DRS ENABLED' });
      }
      if (e.finishedAt == null) this.strategy(e);
    }
    // sectors
    if (e.lapStart != null) {
      if (e.sectorIdx === 0 && prevIdx < T.sectors[1] && e.idx >= T.sectors[1] && e.idx - prevIdx < 50) this.closeSector(e, 0);
      if (e.sectorIdx === 1 && prevIdx < T.sectors[2] && e.idx >= T.sectors[2] && e.idx - prevIdx < 50) this.closeSector(e, 1);
      if (e.lapTrace) {
        const k = Math.floor(e.idx / 10);
        if (k < e.lapTrace.length && !e.lapTrace[k]) e.lapTrace[k] = this.time - e.lapStart;
      }
    }
    // DRS detection
    if (e.body.p.drsCd && !e.pit) for (const z of T.drs) {
      if (prevIdx < z.detect && e.idx >= z.detect && e.idx - prevIdx < 50) {
        e.drsAvail = false;
        if (this.mode === 'trial') e.drsAvail = true;
        // (e.pos > 1 is what excludes the leader; an interval of exactly 0, nose to tail at the last checkpoint, is within a second)
        else if (this.drsEnabled && this.racing && e.interval < 1.0 && e.pos > 1) e.drsAvail = true;
        e.drsArmedFor = z.start;
        // tell the HUD why: the gap to the car ahead at the detection line
        e.drsNote = { t: this.time, ok: e.drsAvail, gap: e.pos > 1 ? e.interval : null, enabled: this.drsEnabled && this.racing };
      }
      // The end of a zone only ends that zone's DRS. Styria's second detection line is 70 m before the
      // first zone ends: clearing it here regardless wiped the second zone on every lap.
      if (prevIdx < z.end && e.idx >= z.end && e.idx - prevIdx < 50 && e.drsArmedFor === z.start) e.drsAvail = false;
    }
    this.checkpoint(e, prevIdx);
    e.dist = e.lap * T.length + e.s;
  }

  // gap checkpoints: the time each car passes a point against when the leader passed it
  checkpoint(e, prevIdx) {
    const N = this.T.N;
    const cpPrev = Math.floor(prevIdx / this.cpEvery), cpNow = Math.floor(e.idx / this.cpEvery);
    if (cpNow !== cpPrev && e.idx - prevIdx < 50 && e.idx - prevIdx > -N / 2) {
      const key = e.lap * 1000 + cpNow;
      if (!this.leaderCP.has(key)) this.leaderCP.set(key, this.time);
      e.gap = this.time - this.leaderCP.get(key);
      e.cpKey = key;
      e.cpTime = this.time;
    }
  }

  disqualify(e, time) {
    e.dsq = true;
    e.finishedAt = time;
    e.finLaps = e.lap - 1;
    e.body.vx = e.body.vy = e.body.r = 0;
    if (e.isPlayer) this.events.push({ t: time, type: 'pen', text: 'DISQUALIFIED · UNSERVED DRIVE-THROUGH' });
  }

  // a car takes the chequered flag (tCross: the moment it crossed the line)
  finish(e, tCross) {
    if (e.driveThroughDue) {
      if (e.pit?.driveThrough) e.pit.finishCross = tCross;
      else this.disqualify(e, tCross);
      return;
    }
    if (this.pitRule === 'required' && (e.stops === 0 || (e.used.size < 2 && !this.everWet))) { e.penalty += 20; e.noStop = true; }
    e.finLaps = e.lap - 1;
    e.finCross = tCross;
    e.finishedAt = tCross + e.penalty;
    this.leaderFinished = true;
    this.finishOrder.push(e);
    if (e.isPlayer) { this.events.push({ t: this.time, type: 'finish', text: 'CHEQUERED FLAG' }); }
    if (!e.ai && e.isPlayer) {
      // let the AI bring the player car home on the cool-down lap
      e.ai = new AIDriver(e, this, { skill: 0.9, aggression: 0, consistency: 1 });
    }
  }

  // ------------------------------------------------------------------ online: remote cars
  // A remote car is simulated on its owner's machine, which sends its position 30 times a second.
  // Between those samples it is carried forward on its last known speed, turn rate and
  // acceleration (so it is shown where it is now, not where it was when the sample left), and the
  // jump each new sample would cause is blended out over a tenth of a second.
  netState(e, s) {
    const n = e.net || (e.net = { ex: 0, ey: 0, ep: 0, t: null });
    if (n.t != null && s.t <= n.t) return; // late or repeated
    const first = n.t == null, b = e.body, P = this.T.pit;
    Object.assign(n, s);
    const age = Math.max(-0.05, Math.min(0.5, this.time - s.t));
    const px = s.X + (s.wx + 0.5 * s.ax * age) * age, py = s.Y + (s.wy + 0.5 * s.ay * age) * age;
    n.ex = b.X - px; n.ey = b.Y - py; n.ep = wrapPi(b.psi - (s.psi + s.r * age));
    if (first || Math.hypot(n.ex, n.ey) > 6) { n.ex = n.ey = n.ep = 0; e.snap = true; } // put back on track, pit exit…
    if (b.compound !== s.compound) { b.compound = s.compound; e.tyreChanged = true; }
    b.tyreWear = s.wear;
    if (s.ghost) e.ghost = Math.max(e.ghost, 0.3);
    if (s.pit) {
      const p = e.pit || (e.pit = { r: P.rel(e.s), lat: e.d * P.side, v: 0, t: 0, box: P.boxes[e.box] });
      p.phase = s.pit.phase; p.stop = s.pit.stop; p.serviced = s.pit.serviced; p.to = s.pit.to; p.paused = s.pit.paused; p.stopT = s.pit.stopT; p.dur = s.pit.dur;
    } else e.pit = null;
  }

  remoteStep(e, dt) {
    const n = e.net, b = e.body, T = this.T;
    e.input = n ? n.input : IDLE;
    if (!n) return; // nothing heard yet: it sits where it was placed
    const prevIdx = e.idx;
    const quiet = this.time - n.t; // a car whose owner has gone silent (hidden tab, lost connection) stops and cannot be hit
    const stale = quiet > 1.2;
    const age = Math.max(-0.05, Math.min(0.5, quiet));
    const k = Math.exp(-dt / 0.1);
    n.ex *= k; n.ey *= k; n.ep *= k;
    const psi = n.psi + n.r * age + n.ep, c = Math.cos(psi), s = Math.sin(psi);
    const wx = stale ? 0 : n.wx + n.ax * age, wy = stale ? 0 : n.wy + n.ay * age;
    b.X = n.X + (n.wx + 0.5 * n.ax * age) * age + n.ex;
    b.Y = n.Y + (n.wy + 0.5 * n.ay * age) * age + n.ey;
    b.psi = psi;
    b.vx = wx * c + wy * s; b.vy = -wx * s + wy * c; b.r = stale ? 0 : n.r;
    const f = Math.min(1, dt * 8);
    b.axS += ((stale ? 0 : n.ax * c + n.ay * s) - b.axS) * f;
    b.ayS += ((stale ? 0 : -n.ax * s + n.ay * c) - b.ayS) * f;
    b.delta += (n.delta - b.delta) * Math.min(1, dt * 30);
    b.rpm += (n.rpm - b.rpm) * Math.min(1, dt * 25);
    b.gear = n.gear; b.drsOpen = n.drs; b.lockF = n.lockF; b.spinR = n.spinR; b.slideF = n.slideF; b.slideR = n.slideR;
    b.harvest = n.harvest ? 1 : 0; b.deploying = n.deploying;
    const roll = (b.vx / b.p.wheelR) * dt;
    b.wheelAng += roll; b.frontWheelAng = (b.frontWheelAng || 0) + (n.lockF ? 0 : roll);
    if (stale) e.ghost = Math.max(e.ghost, 0.3);
    this.updateTrackPos(e);
    e.surfF = e.surfR = this.surf.track;
    if (e.pit) {
      const p = e.pit, P = T.pit;
      p.r = P.rel(e.s); p.lat = e.d * P.side; p.v = Math.abs(b.vx); p.t += dt;
      if (p.phase === 'stop' && !p.paused) p.stopT = Math.min(p.dur, p.stopT + dt);
    }
    // the lap count is the owner's, allowing for the two machines seeing the car on opposite
    // sides of the line for a moment
    const N = T.N;
    e.lap = n.lap + (n.idx > N * 0.8 && e.idx < N * 0.2 ? 1 : n.idx < N * 0.2 && e.idx > N * 0.8 ? -1 : 0);
    if (this.racing && this.T.drs.length && e.lap >= 2) this.drsEnabled = true;
    this.checkpoint(e, prevIdx);
    e.dist = e.lap * T.length + e.s;
  }

  // timing data for a remote car, from its owner (twice a second)
  netTiming(e, m) {
    e.driveThroughDue = m.dt || 0;
    e.lastLapAt = m.la ?? null;
    e.lastLap = m.ll; e.stops = m.st; e.penalty = m.pn; e.pitReq = !!m.pr; e.used = new Set(m.u || []);
    if (m.bl != null && (e.bestLap == null || m.bl < e.bestLap)) {
      e.bestLap = m.bl;
      if (this.bestLap == null || m.bl < this.bestLap) { this.bestLap = m.bl; this.bestBy = e; }
    }
    if (m.fa != null && e.finishedAt == null) {
      e.finishedAt = m.fa; e.finLaps = m.fl; e.finCross = m.fc; e.noStop = !!m.ns; e.dnf = !!m.dnf;
      e.dsq = !!m.dsq;
      if (e.dsq) return;
      this.finishOrder.push(e);
      this.finishOrder.sort((a, b) => (b.finLaps ?? 0) - (a.finLaps ?? 0) || a.finishedAt - b.finishedAt);
      if (!this.leaderFinished && !e.dnf) {
        this.leaderFinished = true;
        // one of our own cars may have crossed the line after the winner did, before the news got here
        for (const o of this.entries) if (!o.remote && o.finishedAt == null && this.racing && o.lapStart != null && o.lapStart > m.fc) this.finish(o, o.lapStart);
      }
    }
  }
  timingOf(e) {
    return { i: e.id, ll: e.lastLap, la: e.lastLapAt, bl: e.bestLap, st: e.stops, pn: e.penalty, pr: e.pitReq ? 1 : 0, u: [...e.used].join(''),
      dt: e.driveThroughDue, dsq: e.dsq, fa: e.finishedAt, fl: e.finLaps, fc: e.finCross, ns: e.noStop ? 1 : 0, dnf: e.dnf ? 1 : 0 };
  }

  // the owner of a remote car has left: the host's AI takes the car over where it is
  takeOver(e, params) {
    if (!e.remote) return;
    e.remote = false; e.net = null; e.friend = false;
    if (e.driveThroughDue) e.pitReq = true;
    // The player can leave while still driving a separate approach or
    // release lane. The AI cannot pick up its racing line across the wall.
    if (e.pit || this.T.pit.remoteLane && (e.bypassU != null || e.exitLane)) {
      e.pit = null; this.recover(e);
    }
    e.ai = new AIDriver(e, this, params);
  }

  closeSector(e, k) {
    const now = k === 2 && this.tCross ? this.tCross : this.time;
    const st = now - e.sectorStart;
    e.curSectors[k] = st;
    (e.curBad ||= [])[k] = !e.lapValid; // (a lap cut or run wide: its sectors cannot be bests)
    if (e.lapValid && (e.bestSectors[k] == null || st < e.bestSectors[k])) e.bestSectors[k] = st;
    if (e.lapValid && (this.bestSectors?.[k] == null || st < this.bestSectors[k])) {
      this.bestSectors = this.bestSectors || [null, null, null];
      this.bestSectors[k] = st;
    }
    e.sectorStart = this.time;
    e.sectorIdx = k + 1;
  }

  updatePositions() {
    const es = this.entries.slice();
    es.sort((a, b) => {
      if (a.dsq !== b.dsq) return a.dsq ? 1 : -1;
      if (!!a.dnf !== !!b.dnf) return a.dnf ? 1 : -1; // (stopped out on the circuit)
      // classified on laps completed, then on time including penalties
      if (a.finishedAt != null && b.finishedAt != null) return (b.finLaps ?? 0) - (a.finLaps ?? 0) || a.finishedAt - b.finishedAt;
      if (a.finishedAt != null) return -1;
      if (b.finishedAt != null) return 1;
      return b.dist - a.dist;
    });
    const classCounts = {};
    let prev = null;
    es.forEach((e, k) => {
      const old = e.pos;
      e.pos = k + 1;
      classCounts[e.classId] = (classCounts[e.classId] || 0) + 1;
      e.classPos = classCounts[e.classId];
      if (this.racing && old > e.pos && this.time - this.raceStart > 3) e.overtakes++;
      e.interval = prev ? Math.max(0, e.gap - prev.gap) : 0;
      if (prev && e.gap === 0) e.interval = (prev.dist - e.dist) / Math.max(10, e.body.speed());
      prev = e;
    });
    this.order = es;
    if (this.mode === 'race' && this.state === 'racing' && (this.finishOrder.length > 0 || es.every((e) => e.dsq))) {
      // the rivals still out are classified 90 s after the winner; a driver still racing is waited
      // for (up to four minutes) to take the flag, a lap down or not, instead of being given a DNF
      // (90 s is less than the gap between classes on a long lap: a healthy GT car 150 s behind the prototypes
      // on a wet Ardennes lap was given a DNF. A car that is lapping is given one lap of its own, with a margin.)
      const since = this.time - (this.finishOrder[0]?.finishedAt ?? this.time);
      const allDone = this.entries.every((e) => e.finishedAt != null || since > Math.max(e.isPlayer && !e.autopilot && !e.dsq ? 240 : 90, Math.min(360, 1.15 * (e.lastLap || 0))));
      if (allDone && this.state !== 'finished') {
        this.state = 'finished';
        for (const e of this.entries) if (e.finishedAt == null) {
          if (e.driveThroughDue) this.disqualify(e, this.time);
          else { e.finishedAt = 1e9; e.dnf = true; }
        }
      }
    }
  }
}
