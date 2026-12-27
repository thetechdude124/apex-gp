// What the circuit, the car and the recording have to agree on between files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { Recorder } from '../src/replay.js';

const T = buildTrack(TRACKS.find(t => t.id === 'vallmar'));
const idle = { throttle: 0, brake: 0, steer: 0 };
function started(grid = [{ isPlayer: true, team: 'Test' }]) {
  const r = new Race(T, { mode: 'race', laps: 5, pits: 'off', grid });
  r.startAt(0, 5); r.time = 5;
  r.substep(SUBSTEP, idle);
  r.player.launchPending = false;
  return r;
}
// the middle of a straight well clear of the pits and the line
const straight = () => { const k = T.rl.kappa; for (let i = 400; i < T.N - 400; i++) { let ok = true; for (let q = -40; q <= 40 && ok; q++) ok = Math.abs(k[i + q]) < 1e-3; if (ok) return i; } throw new Error('no straight'); };

test('the brake pedal backs a stopped car up on the circuit, and only for a driver', () => {
  const r = started([{ isPlayer: true, team: 'Test' }, { team: 'Other', skill: .9, aggression: .5, consistency: .98 }]), e = r.player, o = r.entries.find((x) => !x.isPlayer);
  const i = straight();
  r.place(e, i * T.ds, 2, 0);
  r.place(o, (i + 20) * T.ds, -2, 0);
  o.dnf = o.crashed = true; // (a wreck sits on its brakes)
  const s0 = e.s, x0 = o.body.X, y0 = o.body.Y;
  for (let k = 0; k < 4 / SUBSTEP; k++) r.substep(SUBSTEP, { ...idle, brake: 1 });
  assert.equal(e.body.gear, -1);
  assert.ok(e.body.vx < -1 && e.s < s0 - 2, `backed up ${(s0 - e.s).toFixed(1)} m at ${e.body.vx.toFixed(1)} m/s`);
  assert.ok(Math.hypot(o.body.X - x0, o.body.Y - y0) < .5 && o.body.gear !== -1, 'the wreck stays where it is');
  for (let k = 0; k < 3 / SUBSTEP; k++) r.substep(SUBSTEP, { ...idle, throttle: 1 });
  assert.ok(e.body.gear >= 1 && e.body.vx > 1, 'throttle selects first again');
});

test('the slope and the banking turn with the car', () => {
  const r = started(), e = r.player, b = e.body;
  let env;
  b.step = (dt, inp, en) => { env = en; return inp.throttle; };
  const see = (herr, grade, camber) => { e.grade = grade; e.camber = camber; r.drive(e, SUBSTEP, idle, herr); return env; };
  const near = (a, x) => assert.ok(Math.abs(a - x) < 1e-9, `${a} is not ${x}`);
  let v = see(0, .15, .05); near(v.grade, .15); near(v.camber, .05); near(v.kerbDir, 1);
  v = see(Math.PI / 2, .15, 0); near(v.grade, 0); near(v.camber, Math.atan(-.15)); // sideways on a hill: all of it across the car
  v = see(Math.PI / 2, 0, .05); near(v.grade, Math.tan(.05)); near(v.camber, 0);  // sideways on a banked road: all of it along the car
  v = see(Math.PI, .15, .05); near(v.grade, -.15); near(v.camber, -.05); near(v.kerbDir, -1); // backwards: both the other way
  v = see(.3, 0, 0); assert.equal(v.grade, 0); assert.equal(v.camber, 0);
  assert.equal(v.reverse, true);
  e.autopilot = true; assert.equal(see(0, 0, 0).reverse, false);
});

test('a replay plays back the weather and the tyre slip of the moment', () => {
  const body = { X: 0, Y: 0, psi: 0, vx: 50, delta: 0, rpm: 9000, drsOpen: true, compound: 'H', gear: 8, p: { wheelR: .33 }, wheelAng: 0, lockF: false, spinR: false, slideF: 0, slideR: 0 };
  const e = { body, idx: 0, d: 0, dmg: 0, input: { throttle: 1, brake: 0 }, pit: null };
  const race = { entries: [e], time: 0, T: { ds: 4 }, wetness: 0, rain: 0 }, rec = new Recorder(1);
  for (let i = 0; i < 90; i++) {
    race.time = i / 30; race.wetness = i / 90; race.rain = i < 45 ? 0 : 1;
    race.dayPhase = 5 + i / 45; race.clouds = i / 90;
    body.lockF = i >= 30 && i < 60; body.spinR = i >= 60; body.slideF = i >= 30 && i < 60 ? 1 : 0; body.slideR = i >= 60 ? .66 : 0; body.gear = i < 60 ? 8 : -1;
    rec.sample(race, 1 / 30);
  }
  race.wetness = race.rain = 1;
  rec.apply(race, 15.5 / 30, 1 / 60);
  assert.ok(Math.abs(race.wetness - 15.5 / 90) < 1e-6 && race.rain === 0);
  assert.deepEqual([body.lockF, body.spinR, body.slideF, body.slideR, body.gear, body.drsOpen, e.replayCompound], [false, false, 0, 0, 8, true, 'H']);
  rec.apply(race, 40 / 30, 1 / 60);
  assert.deepEqual([body.lockF, body.spinR, body.slideF, body.slideR, body.gear], [true, false, 1, 0, 8]);
  rec.apply(race, 70 / 30, 1 / 60);
  assert.ok(race.rain === 1 && Math.abs(race.wetness - 70 / 90) < 1e-6);
  assert.ok(Math.abs(race.clouds - 70 / 90) < 1e-6 && Math.abs(race.dayPhase - (5 + 70 / 45)) < 1e-6);
  assert.deepEqual([body.lockF, body.spinR, body.slideF, body.gear], [false, true, 0, -1]);
  assert.ok(Math.abs(body.slideR - 2 / 3) < 1e-9);
});
