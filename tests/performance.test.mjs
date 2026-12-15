import test from 'node:test';
import assert from 'node:assert/strict';
import { InputFilter } from '../src/inputfilter.js';
import { CarBody, COMPOUNDS, DIFF_DEFAULT, SURF, axleLimits, brakingDecel, steerCommand, warmGrip } from '../src/sim/physics.js';
import { SUBSTEP } from '../src/sim/race.js';
import { VEHICLES, carParams } from '../src/sim/vehicles.js';

// Standing start, warm mediums, level road, no tow. Targets are approximate
// race trims, including the game's balanced GT field.
//                    0–100 s   0–200 s   sustained km/h   200–0 m
const targets = {
  formA:      [2.6, 4.9, 322,  70],
  formB:      [2.9, 6.6, 285,  87],
  proto1:    [2.5, 4.7, 311,  69],
  proto2:    [3.1, 6.8, 304,  89],
  falke: [3.3, 9.1, 277, 101],
  marlow: [3.5, 9.1, 281, 102],
  volante: [3.4, 9.0, 279, 100],
  ashford:   [3.5, 9.2, 281, 102],
  mercedes:  [3.6, 8.8, 283, 101],
};
const road = { front: SURF.track, rear: SURF.track, abs: true, tc: true, esc: true };

function player(id, setup = 'balanced') {
  const b = new CarBody(carParams(id, setup, true));
  b.diff = DIFF_DEFAULT;
  return b;
}

test('keyboard launches avoid wheelspin through second gear with an open differential and cold wets', () => {
  for (const id of Object.keys(VEHICLES)) for (const tc of [true, false]) for (const wet of [false, true]) {
    const b = player(id), filter = new InputFilter();
    b.diff = 100;
    if (wet) b.gripMul = COMPOUNDS.W.mu * warmGrip(0);
    const env = { ...road, tc, esc: false };
    const label = `${id} tc=${tc} wet=${wet}`;
    for (let i = 0; i < 12 * 60 && b.gear < 3; i++) {
      // Include a brief steering correction and a lift/reapplication.
      const steer = i >= 60 && i < 64 ? 1 : 0;
      const thr = i >= 90 && i < 102 ? 0 : 1;
      const cmd = filter.update(1 / 60, { thr, brk: 0, steer }, b);
      for (let j = 0; j < 4; j++) {
        b.step(SUBSTEP, { ...cmd, ers: true }, env);
        assert.ok(!b.spinR && !b.slideR, label);
      }
    }
    assert.equal(b.gear, 3, label);
  }
});

test('a driver with analogue pedals and traction control off can still overpower the tyres', () => {
  const b = player('formA');
  const cmd = new InputFilter().update(1 / 60, { thr: 1, brk: 0, steer: 0, analog: true }, b);
  b.step(SUBSTEP, cmd, { ...road, tc: false });
  assert.ok(b.spinR);
});

function run(id, setup, drs = false, boost = false) {
  const b = player(id, setup);
  const input = { throttle: 1, steer: 0, brake: 0 };
  let t100, t200, t300, peak = 0;
  for (let i = 1; i <= 75 / SUBSTEP; i++) {
    // Default ERS assist below 70 m/s, or hold the overtake button.
    input.ers = boost || (b.vx < 70 && b.ers > b.p.ersCap * .15);
    b.drsOpen = drs && b.vx > 45;
    b.step(SUBSTEP, input, road);
    const speed = b.vx * 3.6;
    if (speed >= 100) t100 ??= i * SUBSTEP;
    if (speed >= 200) t200 ??= i * SUBSTEP;
    if (speed >= 300) t300 ??= i * SUBSTEP;
    peak = Math.max(peak, speed);
  }
  assert.equal(b.gear, b.p.gears.length);
  return { t100, t200, t300, peak, top: b.vx * 3.6 };
}

function brake(id, from, to = 0, compound = 'M') {
  const b = player(id);
  b.gripMul = COMPOUNDS[compound].mu;
  b.setPose(0, 0, 0, from / 3.6);
  const estimate = (b.vx ** 2 - (to / 3.6) ** 2) / (2 * brakingDecel(b.p, b.gripMul, b.vx, to / 3.6));
  const pedal = { throttle: 0, brake: 1, steer: 0, hold: true };
  for (let i = 0; i < 8 / SUBSTEP; i++) {
    b.step(SUBSTEP, pedal, road);
    if (b.vx <= Math.max(.1, to / 3.6)) {
      near(estimate, b.X, b.X * .1, id + ' ' + compound + ' predicted braking distance');
      return b.X;
    }
  }
  assert.fail(id + ' failed to slow to ' + to + ' km/h');
}

function near(actual, target, tolerance, label) {
  assert.ok(Math.abs(actual - target) <= tolerance, label + ' expected ' + target + ' ± ' + tolerance + ', got ' + actual);
}

for (const id of Object.keys(VEHICLES)) {
  test(id + ' acceleration, sustained speed and braking', () => {
    const [t100, t200, top, distance] = targets[id];
    const dry = run(id);
    near(dry.t100, t100, .15, '0–100 s');
    near(dry.t200, t200, .3, '0–200 s');
    near(dry.top, top, 4, 'km/h with DRS closed');
    const stop = brake(id, 200);
    near(stop, distance, 4, '200–0 m');
    assert.ok(brake(id, 200, 0, 'W') > stop * 1.15);
    if (id === 'formA') {
      near(dry.t300, 10.5, .7, '0–300 s');
      near(brake(id, 300, 100), 100, 6, '300–100 m');
    }
  });
}

test('DRS and temporary electric boost retain their straight-line advantage', () => {
  near(run('formB', 'low', true).top, 335, 3, 'low-downforce FB with DRS');
  const formA = run('formA', 'balanced', true, true);
  near(formA.top, 354, 4, 'FA with DRS after deployment');
  near(formA.peak, 363, 3, 'FA with DRS and boost');
  const proto1 = run('proto1', 'balanced', false, true);
  near(proto1.peak, 345, 3, 'P1 with boost');
  near(proto1.top, 311, 4, 'P1 after deployment');
});

test('straight-line tuning leaves the steering command and load estimate independent of wheel power', () => {
  for (const id of Object.keys(VEHICLES)) {
    const b = player(id);
    b.vx = 75;
    b.thrS = .8;
    b.brkS = .1;
    const limits = axleLimits(b), steer = steerCommand(b, .8);
    b.p.P *= .5;
    b.p.driveGrip *= .5;
    b.p.brakeGrip *= .5;
    b.p.aeroGripX *= .5;
    assert.deepEqual(axleLimits(b), limits, id);
    assert.equal(steerCommand(b, .8), steer, id);
  }
});
