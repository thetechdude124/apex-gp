// An unscored rolling start. It isn't in the Race Moments catalogue and the
// only way in is from the local driving lesson. The race clock, tyres, physics,
// overtakes and finish times all come from Race.
import { Race } from './race.js';
import { momentSettings } from './moments.js';
import { lineFromOffsets } from './trackgen.js';
import { computeProfile } from './physics.js';
import { pursuitSteer } from './ai.js';

export const FIRST_RACE = {
  name: 'First race', track: 'styria', vehicle: 'formA', time: 'midday', weather: 'dry',
  left: 2, start: 7, target: 1, cars: 8, pace: 8, spacing: 18, speed: 56,
  player: { compound: 'S', wear: 0 }, rivals: { compound: 'M', wear: .35 },
};

export function firstDriveSettings({ driver, car, team, quality }) {
  return {
    ...momentSettings({ driver, car, team, quality }, FIRST_RACE),
    limits: 'off', damage: 'off', mirror: false, line: true, rotation: 35,
    steerSpeed: 1, tc: true, abs: true, steerAssist: true, manual: false,
  };
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const unit = x => clamp(x, 0, 1);
// Start opening gaps on straights and corner exits across both laps. The leader fights back to the final straight.
const PASSES = [60, 1360, 3060, 4800, 7330];

export class FirstDrive extends Race {
  constructor(T, opts, practice = false) {
    super(T, opts);
    this.lesson = practice ? 'go' : null;
    this.waiting = true;
    this.idle = this.wheel = 0;
    this.pace = 1;
    this.finishDist = (this.laps + 1) * T.length;

    // A pair of smooth, parallel lines leaves a car's width for the pass.
    // The driver can move across their lane. Even a held wrong key can't
    // turn a missed apex into a spin or a trip down the pit lane.
    const lane = side => lineFromOffsets(T, T.rl.alpha.map(d => d * .46 + side * 2.1));
    this.line = practice ? T.rl : lane(1);
    this.rivalLine = lane(-1);
    const profile = path => computeProfile(T, path, this.player.body.p, .81, .97, .54).v;
    this.speedPlan = profile(this.line);
    const other = profile(this.rivalLine);
    // Comparing gaps in seconds lets the field bunch up under brakes and
    // stretch back out on exit without changing order at each hairpin.
    this.reference = new Float64Array(T.N + 1);
    for (let i = 0; i < T.N; i++) {
      if (!practice) this.speedPlan[i] = Math.min(this.speedPlan[i], other[i]);
      this.reference[i + 1] = this.reference[i] + T.ds / this.speedPlan[i];
    }
    for (const e of this.entries) {
      if (practice && !e.isPlayer) { e.gone = true; continue; }
      const path = e.isPlayer ? this.line : this.rivalLine;
      this.place(e, e.gridS, path.alpha[e.idx], practice ? 0 : FIRST_RACE.speed);
    }
    super.update(0, {});
  }

  // Wait at each decision instead of failing the lesson if the driver needs
  // time to read. A step only completes after the car really responds.
  practice(gas, brake, steer) {
    const p = this.player, v = p.body.vx;
    switch (this.lesson) {
      case 'go':
        if (v >= 17) this.lesson = 'stop';
        else return gas;
        break;
      case 'stop':
        if (v < .5) this.lesson = 'reverse';
        return brake;
      case 'reverse':
        if (v < -3) this.lesson = 'line';
        else return brake;
        break;
      case 'line':
        if (p.s >= 189) this.lesson = 'lift';
        else return gas;
        break;
      case 'lift':
        if (p.s >= 217) this.lesson = 'brake';
        else return !gas && !brake;
        break;
      case 'brake':
        if (v < 35) this.lesson = 'turn';
        else return brake;
        break;
      case 'turn':
        if (!brake && steer < -.15) this.lesson = 'corner';
        else return false;
        break;
      case 'corner':
        if (p.s >= 336) this.lesson = 'exit';
        else return true;
        break;
      case 'exit':
        if (p.s > 385) this.lesson = 'done';
        else return gas;
        break;
    }
    return false;
  }

  update(dt, input) {
    if (dt <= 0 || this.player.finishedAt != null) return super.update(dt, input);
    const brake = input.rawBrake > .12, gas = input.rawThrottle > .12 && !brake;
    if (this.lesson) {
      this.waiting = (brake && input.rawThrottle > .12) || !this.practice(gas, brake, input.rawSteer);
    } else {
      // A missed braking point is fine. Letting go for a moment costs time.
      // A driver who stops or holds the brake gets a frozen field and a cue,
      // never a free lap, a reverse launch or a 2-minute wait for the others.
      this.idle = gas ? 0 : this.idle + dt;
      this.waiting = this.idle > 1.6 || (this.idle > 0 &&
        (this.waiting || this.player.body.vx < 6 || this.finishDist - this.player.dist < 75));
    }
    if (this.waiting) return;
    this.wheel += clamp((input.rawSteer ?? 0) - this.wheel, -dt * 2.4, dt * 2.4);
    this.pace += (clamp(this.player.body.speed() / this.speedPlan[this.player.idx], .55, .96) - this.pace) * dt * 2;
    super.update(dt, input);
  }

  referenceTime(e) {
    const t = this.reference;
    return e.lap * t[this.T.N] + t[e.idx] + (t[e.idx + 1] - t[e.idx]) * e.frac;
  }

  rivalSpeed(e, target) {
    const p = this.player, remaining = this.finishDist - p.dist;
    const rank = p.startPos - e.startPos;
    const progress = 2 * this.T.length - remaining;
    const passed = PASSES.reduce((n, start) => n + unit((progress - start) / 155), 0);
    // Each time a space opens, one more rival eases off and the next
    // takes its place. Only adjust the pedals, never a car's position.
    const slot = rank - passed - (rank > 0 ? unit(passed - rank + 1) : 0);
    const gap = this.referenceTime(e) - this.referenceTime(p);
    // Give the queue room to brake for the uphill hairpin.
    const space = slot > 0 ? .7 * unit(1 - Math.abs(p.s - 1180) / 440) : 0;
    const pace = this.pace + clamp((.44 * slot + space - gap) * .62, -.24, .13);
    // From here the leader has a fixed pace. The player must accelerate
    // out of the last turn to beat them across the line.
    if (e.startPos === 1 && remaining < 315) return target * .82;
    const ahead = this.entries[e.id - (rank === -1 ? 2 : 1)];
    if (ahead && ahead.dist - e.dist < 24) {
      target = Math.min(target * pace, ahead.body.speed() + (ahead.dist - e.dist - 9) * .9);
      return Math.max(8, target);
    }
    return target * Math.min(1, pace);
  }

  driverInput(e, dt, input) {
    const b = e.body, v = b.speed(), T = this.T;
    if (this.lesson === 'stop' || this.lesson === 'reverse') return { throttle: 0, brake: 1, steer: 0 };
    if (this.lesson === 'go' || (this.lesson === 'line' && b.vx < 5)) return { throttle: 1, brake: 0, steer: 0 };

    const path = e.isPlayer ? this.line : this.rivalLine;
    const j = e.idx + e.frac + (5 + v * .32) / T.ds;
    const a = Math.floor(j) % T.N, c = (a + 1) % T.N, f = j % 1;
    const bias = e.isPlayer
      ? this.wheel * (!this.lesson ? 1.35 : this.lesson === 'corner' ? .6 : 0)
      : (e.id % 2 ? 1.8 : .45) * unit((Math.abs(e.dist - this.player.dist) - 15) / 30);
    const lat = clamp(path.alpha[a] * (1 - f) + path.alpha[c] * f + bias, -4.7, 4.7);
    const steer = pursuitSteer(T, b, v, a, c, f, lat);
    const limit = this.speedPlan[(e.idx + Math.round((v * .21 + 3) / T.ds)) % T.N];
    const target = e.isPlayer ? limit * .95 : this.rivalSpeed(e, limit);
    const error = target - v;
    let throttle = unit(.32 + error * .36), brake = unit((-error - .8) * .22);
    if (this.lesson === 'lift') throttle = 0;
    if (this.lesson === 'brake') { throttle = 0; brake = Math.max(.55, brake); }
    if (e.isPlayer && !this.lesson && e.finishedAt == null) {
      throttle = Math.min(throttle, input.rawThrottle > .12 ? .6 + .4 * input.rawThrottle : 0);
      if (input.rawBrake > .12) { throttle = 0; brake = Math.max(brake, input.rawBrake * .26); }
    }
    return { steer, throttle, brake, drs: true, ers: throttle > .9 && v < 68 };
  }
}
