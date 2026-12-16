import test from 'node:test';
import assert from 'node:assert/strict';
import { CarBody, CAR, SURF } from '../src/sim/physics.js';
import { carParams } from '../src/sim/vehicles.js';

const dt = 1 / 120;
const env = (o = {}) => ({ front: SURF.track, rear: SURF.track, grade: 0, tc: true, abs: true, esc: true, ...o });
const human = carParams('formA', 'balanced', true);
const copy = (b) => { const c = new CarBody(b.p); for (const k of Object.keys(b)) c[k] = b[k]; return c; };

test('a zero-length step leaves no NaN in the car', () => {
  const b = new CarBody(human);
  b.diff = 50;
  b.setPose(0, 0, 0, 60);
  const inp = { throttle: 1, brake: 0, steer: 0.2 };
  b.step(0, inp, env());
  for (let i = 0; i < 20; i++) b.step(dt, inp, env());
  for (const k of ['X', 'Y', 'psi', 'vx', 'vy', 'r', 'settleS', 'rLP', 'axS', 'ayS']) assert.ok(Number.isFinite(b[k]), k);
});

test('with ABS, adding throttle to a brake pedal that already wins never speeds the car up', () => {
  for (const tc of [true, false]) for (const v of [40, 55, 70]) for (const steer of [0.3, 0.6, 1]) {
    const b = new CarBody(human);
    b.setPose(0, 0, 0, v);
    for (let i = 0; i < 90; i++) b.step(dt, { throttle: 0.5, brake: 0, steer }, env({ tc }));
    const both = copy(b), only = copy(b), v0 = b.vx;
    for (let i = 0; i < 12; i++) {
      both.step(dt, { throttle: 1, brake: 1, steer }, env({ tc }));
      only.step(dt, { throttle: 0, brake: 1, steer }, env({ tc }));
    }
    // The rear brakes outweigh the engine here, so the axle is braking at its ABS limit either way.
    assert.ok(both.vx < v0 - 1, `tc ${tc} v ${v} steer ${steer}: ${both.vx - v0}`);
    assert.ok(Math.abs(both.vx - only.vx) < 0.4, `tc ${tc} v ${v} steer ${steer}: ${both.vx - only.vx}`);
  }
});

test('reverse: the brake pedal backs the car up where the race allows it, to a limited speed, and throttle selects first', () => {
  const b = new CarBody(CAR);
  b.setPose(0, 0, 0, 0);
  const held = { throttle: 0, brake: 1, steer: 0 };
  for (let t = 0; t < 2; t += dt) b.step(dt, held, env({ reverse: true }));
  assert.equal(b.gear, -1);
  assert.ok(b.vx < -3 && b.X < -3, 'backs up: ' + b.vx);
  for (let t = 0; t < 20; t += dt) b.step(dt, held, env({ reverse: true }));
  assert.ok(b.vx > -CAR.gears[0] * 0.6 - 0.5, 'reverse has a rev limit: ' + b.vx);
  b.step(dt, { throttle: 1, brake: 0, steer: 0 }, env({ reverse: true }));
  assert.equal(b.gear, 1);
  for (let t = 0; t < 4; t += dt) b.step(dt, { throttle: 1, brake: 0, steer: 0 }, env({ reverse: true }));
  assert.ok(b.vx > 10);

  // A wreck, or any scripted car holding the brake, stays where it stopped.
  const w = new CarBody(CAR);
  w.setPose(0, 0, 0, 0);
  for (let t = 0; t < 5; t += dt) w.step(dt, held, env());
  assert.ok(Math.abs(w.vx) < 1e-6 && Math.abs(w.X) < 1e-3);
  // The same on a hill: it is held as firmly in R as it was in first.
  for (const grade of [0.12, -0.12]) {
    const [first, later] = [1, 10].map(seconds => {
      const h = new CarBody(CAR);
      h.setPose(0, 0, 0, 0);
      for (let t = 0; t < seconds; t += dt) h.step(dt, held, env({ grade }));
      return h;
    });
    assert.equal(later.gear, -1);
    assert.ok(Math.abs(later.vx) < 0.1 && Math.abs(later.vx - first.vx) < 1e-3, `grade ${grade}: ${first.vx} ${later.vx}`);
  }
  // Reverse still gives a brake pedal to a car rolling forwards.
  const r = new CarBody(CAR);
  r.setPose(0, 0, 0, 12);
  r.gear = -1;
  for (let t = 0; t < 0.5; t += dt) r.step(dt, held, env());
  assert.ok(r.vx < 6, 'brakes in reverse while rolling forwards: ' + r.vx);
});

test('a raised kerb pushes a spun car back toward the road, not over the kerb', () => {
  const kerb = { ...SURF.track, kerb: 2, kerbSlope: 0.3 }; // on the left of the road, pushing right
  const push = (psi, kerbDir) => {
    const b = new CarBody(CAR);
    b.setPose(0, 0, psi, 20);
    b.step(dt, { throttle: 0, brake: 0, steer: 0 }, env({ front: kerb, rear: kerb, kerbDir }));
    return -Math.sin(psi) * b.vx + Math.cos(psi) * b.vy; // world velocity to the road's left
  };
  const forward = push(0, 1), backward = push(Math.PI, -1);
  assert.ok(forward < -0.01 && backward < -0.01, `${forward} ${backward}`);
  assert.ok(Math.abs(forward - backward) < 1e-6);
  assert.equal(push(0), forward); // without the heading the push is as before
});
