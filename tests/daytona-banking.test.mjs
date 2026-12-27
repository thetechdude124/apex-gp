import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { CarBody, CAR, G, SURF, computeProfile } from '../src/sim/physics.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { carTilt, ghostTilt, roadHeading } from '../src/sim/banking.js';
import { Recorder } from '../src/replay.js';

registerThree();
const { ribbon } = await import('../src/render/ribbons.js');
const { Mirror } = await import('../src/render/mirror.js');
const { Group, Vector3 } = await import('three');
const T = buildTrack(TRACKS.find(d => d.id === 'daytona'));
const angle = 31 * Math.PI / 180;
const grid = [{ isPlayer: true, team: 'Test', vehicle: 'proto1' }];
const idle = { steer: 0, brake: 0, throttle: 0 };
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('Daytona cars, ghosts and replay agree with the banked mesh on both ends of the oval', () => {
  const race = new Race(T, { mode: 'trial', grid }), e = race.player;
  const strip = ribbon(T, { d0: () => -4, d1: () => 4 });
  const recorder = new Recorder(1);
  for (const s of [2750, 4650]) {
    const i = Math.round(s / T.ds);
    for (const d of [-4, 4]) {
      race.place(e, i * T.ds, d);
      near(e.h, strip.attributes.position.getY(i * 2 + (d > 0 ? 1 : 0)), .001);
      near(e.camber, -angle, .001);
      const ghost = ghostTilt(T, e.body.X, e.body.Y, e.body.psi);
      const car = carTilt(e.grade, e.camber, e.body.psi - roadHeading(T, e));
      near(ghost.camber, car.camber);
      near(ghost.grade, car.grade, .001);
      race.time += 1 / 30;
      recorder.sample(race, 1 / 30);
    }
  }
  race.place(e, 900, 0);
  recorder.apply(race, recorder.start, 1 / 60);
  near(e.camber, -angle, .001);
  strip.dispose();
});

test('chassis and rear camera stay parallel to the pavement during a spin', () => {
  const car = new Group(), mirror = new Mirror(null);
  mirror.renderView = () => {};
  const normal = new Vector3(-.04, 1, -Math.tan(angle)).normalize();
  for (const yaw of [0, .44, Math.PI / 2, Math.PI]) {
    const pose = carTilt(.04, -angle, yaw);
    car.rotation.set(pose.camber, yaw, Math.atan(pose.grade), 'YZX');
    mirror.update(null, car, yaw, pose.grade, null, true, false, true);
    near(normal.dot(mirror.cam.up), 1);
    near(normal.dot(mirror.cam.position), .98);
  }
});

test('the car bridges the banking and apron when a tyre crosses the yellow lines', () => {
  const race = new Race(T, { mode: 'trial', grid }), e = race.player;
  const i = Math.round(2750 / T.ds), d = T.halfWidth[i];
  race.place(e, i * T.ds, d);
  for (const offset of [-.8, .8]) {
    const tyre = e.h + offset * Math.tan(e.camber);
    near(tyre, T.h[i] + T.bankHeight(i, d + offset), .001);
  }
});

test('the bank supports a car at its neutral speed and a stopped car holds its lane', () => {
  const body = new CarBody({ ...CAR, ClA: 0 }), accel = G * Math.tan(angle);
  body.setPose(0, 0, 0, Math.sqrt(300 * accel));
  body.step(SUBSTEP, idle, { front: SURF.track, rear: SURF.track, camber: -angle, bankAccel: accel });
  near(body.vy / SUBSTEP, accel);
  near(body.rideLoad, 1 / Math.cos(angle));
  const race = new Race(T, { mode: 'trial', grid }), e = race.player;
  race.place(e, 2750, -2);
  const d = e.d;
  for (let i = 0; i < 2 / SUBSTEP; i++) race.substep(SUBSTEP, { ...idle, brake: 1, hold: true });
  near(e.d, d, .001);
  near(e.body.speed(), 0);
});

test('the planner matches the steady cornering limit on a constant 31 degree bank', () => {
  const N = 60, radius = 300, mu = .7;
  const kappa = new Float64Array(N).fill(1 / radius);
  const track = { N, kappa, bankHeight: (i, d) => -d * Math.tan(angle), bankAngle: () => -angle, grade: new Float64Array(N) };
  const line = { alpha: new Float64Array(N), kappa, ds: new Float64Array(N).fill(2) };
  const profile = computeProfile(track, line, { ...CAR, roll: 0, ClA: 0, CdA: 0, mu }, 1);
  const expected = Math.sqrt(radius * G * (mu + Math.tan(angle)) / (1 - mu * Math.tan(angle)));
  for (const speed of profile.v) near(speed, expected);
});
