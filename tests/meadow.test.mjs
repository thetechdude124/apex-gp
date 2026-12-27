import test from 'node:test';
import assert from 'node:assert/strict';
import { InputFilter } from '../src/inputfilter.js';
import { AIDriver } from '../src/sim/ai.js';
import { buildGrid, makeField } from '../src/sim/grid.js';
import { practiceAids, practiceSettings, PRACTICE_RIVALS } from '../src/sim/practice.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const T = buildTrack(TRACKS.find(t => t.id === 'meadow'));
const session = (vehicle, opts) => new Race(T, {
  mode: 'trial', grid: [{ vehicle, isPlayer: true, assists: { tc: true, abs: true, esc: true } }], ...opts,
});

const slowTurns = T.def.turns.filter(t => t.brakeAt != null);

test('Meadow Loop has six signed turns, two braking zones and paved recovery space', () => {
  assert.ok(T.length < 3000 && T.width >= 22);
  assert.equal(T.drs.length, 0);
  assert.ok(T.grade.every(g => g === 0));
  assert.ok(T.rl.alpha.every(d => Math.abs(d) <= T.width / 2 - 7));
  assert.equal(T.def.turns.length, 6);
  assert.deepEqual(slowTurns.map(t => !!t.left), [false, true]);
  const r = session('formA');
  for (const { start, end, left, brakeAt } of T.def.turns) {
    const mid = Math.round((start + end) / (2 * T.ds));
    const k = T.kappa[mid];
    assert.equal(k > 0, !!left);
    assert.equal(Math.abs(k) > 1 / 80, brakeAt != null);
    // Entry and exit are the midpoints of the road's smoothed transitions.
    for (const s of [start, end]) {
      const ratio = T.kappa[Math.round(s / T.ds)] / k;
      assert.ok(ratio > .35 && ratio < .65, 'signs and kerbs follow the road');
    }
    if (brakeAt != null) {
      assert.ok(start - brakeAt >= 90);
      assert.ok(Math.abs(T.kappa[Math.round(brakeAt / T.ds)]) < .0001);
    }
    for (let i = Math.ceil(start / T.ds); i <= Math.floor(end / T.ds); i++) {
      assert.ok(Math.min(T.wallL[i], T.wallR[i]) >= T.width / 2 + 16);
      for (const side of [-1, 1]) {
        assert.equal(r.surfaceAt(i, side * (T.width / 2 + .5)), r.surf.kerbFlat);
        assert.equal(r.surfaceAt(i, side * (T.width / 2 + 15)), r.surf.runoff);
      }
    }
  }
});

// Make a steering decision every 150 ms, aiming just over half a second ahead.
// React to each brake sign after 13 m (about a quarter of a second at the cap).
function drive(race, brake = true) {
  const e = race.player, b = e.body, filter = new InputFilter();
  const raw = { thr: 1, brk: 0, steer: 0 };
  let top = 0, gear = 0, deviation = 0;
  for (let frame = 0; frame < 80 * 60 && e.lap < 2 && deviation <= T.width / 2; frame++) {
    if (frame % 9 === 0) {
      const v = b.speed();
      const p = T.pit.pos(e.s + Math.max(14, v * .65), 0);
      const side = (p.y - b.Y) * Math.cos(b.psi) - (p.x - b.X) * Math.sin(b.psi);
      raw.steer = Math.abs(side) > 2 ? Math.sign(side) : 0;
      const turn = brake && slowTurns.find(t => e.s > t.brakeAt + 13 && e.s < t.end - 10);
      raw.brk = turn && e.s < turn.start + 3 && v > turn.targetKmh / 3.6 + 1 ? 1 : 0;
      raw.thr = !turn || v < turn.targetKmh / 3.6 - 2 ? 1 : 0;
    }
    const input = filter.update(1 / 60, raw, b, true, practiceAids.steerSensitivity);
    race.update(1 / 60, { ...input, ers: true });
    top = Math.max(top, b.speed() * 3.6);
    gear = Math.max(gear, b.gear);
    deviation = Math.max(deviation, Math.abs(e.d));
  }
  return { top, gear, deviation };
}

test('the practice car waits for input, including after a reset', () => {
  const r = session('formA', { practice: true });
  const start = r.player.s;
  for (let i = 0; i < 600; i++) r.update(1 / 60, { throttle: 0, brake: 0, steer: 0 });
  assert.ok(!r.recoveries && Math.abs(start - r.player.s) < .01);
  r.recover(r.player);
  assert.equal(r.player.body.speed(), 0);
});

test('every car can follow the brake signs and lap in third or fourth at the cap', () => {
  for (const vehicle of Object.keys(VEHICLES)) {
    const r = session(vehicle, { practice: true });
    const { top, gear, deviation } = drive(r);
    assert.ok(Math.abs(top - 180) < .01 && [3, 4].includes(gear), vehicle);
    assert.ok(r.player.bestLap && !r.recoveries && !r.player.impact, vehicle);
    assert.ok(deviation < T.width / 2 - 2, vehicle + ' stays inside the edges');
  }
});

test('the racing line and boards give the same braking points and corner speeds', () => {
  for (const vehicle of ['formA', 'falke']) {
    const profile = session(vehicle, { practice: true }).humanProfile();
    for (const { brakeAt, start, targetKmh } of slowTurns) {
      const at = s => profile[Math.ceil(s / T.ds)] * 3.6;
      assert.ok(at(brakeAt - 15) > 180 && at(brakeAt + 15) < 170);
      assert.ok(Math.abs(at(start) - targetKmh) < .01);
    }
  }
});

test('holding full throttle even in the fastest car runs wide at both brake signs', () => {
  for (const turn of slowTurns) {
    const r = session('formA', { practice: true });
    r.place(r.player, turn.brakeAt, 0, 50);
    const { deviation } = drive(r, false);
    assert.ok(deviation > T.width / 2 && r.player.s < turn.end);
  }
});

test('practice accelerates faster than the pit limiter and softens steering without losing lock', () => {
  const r = session('formA', { practice: true }), b = r.player.body;
  for (let i = 0; i < 4 * 60; i++) r.update(1 / 60, { throttle: 1, brake: 0, steer: 0 });
  assert.ok(b.speed() * 3.6 > 110);
  for (const analog of [false, true]) {
    const raw = { steer: 1, thr: 0, brk: 0, analog };
    const normal = new InputFilter(), practice = new InputFilter();
    const steer = () => practice.update(1 / 60, raw, b, true, practiceAids.steerSensitivity).steer;
    assert.ok(steer() < normal.update(1 / 60, raw, b).steer);
    for (let i = 0; i < 90; i++) { steer(); normal.update(1 / 60, raw, b); }
    assert.ok(Math.abs(steer() - normal.update(1 / 60, raw, b).steer) < 1e-6);
  }
});

test('a beginner can race five capped rivals from lights out to the flag', t => {
  t.mock.method(Math, 'random', () => .5);
  const saved = { vehicle: 'formA', team: 0, mixed: true, grid: 'quali', brakeAssist: true, pits: 'required' };
  const s = practiceSettings(saved, PRACTICE_RIVALS);
  assert.equal(practiceSettings(saved).mode, 'trial');
  assert.ok(saved.brakeAssist && !s.brakeAssist && !s.mixed);
  s.field = makeField(s);
  const grid = buildGrid(s, { vehicle: s.vehicle, isPlayer: true });
  const r = new Race(T, { ...s, grid });
  assert.equal(r.entries.length, 6);
  assert.equal(r.laps, 3);
  assert.equal(r.pitRule, 'off');
  assert.equal(r.player.pos, 3);
  r.start();
  const go = { throttle: 1, brake: 0, steer: 0 };
  while (r.lightsOn < 5 && r.time < 6) r.update(1 / 30, { ...go, throttle: 0 });
  r.update(1 / 30, go);
  assert.equal(r.player.driveThroughDue, 0);
  assert.equal(r.player.body.speed(), 0);
  while (r.player.launchPending && r.time < 10) r.update(1 / 30, go);
  assert.ok(!r.player.launchPending && r.racing);
  r.player.autopilot = true;
  r.player.ai = new AIDriver(r.player, r, { skill: .95, consistency: 1 });
  let top = 0;
  for (let i = 0; i < 250 * 30 && r.finishOrder.length < grid.length; i++) {
    r.update(1 / 30, go);
    for (const e of r.entries) top = Math.max(top, e.body.speed() * 3.6);
  }
  assert.ok(top > 165 && top <= 180.01);
  assert.equal(r.finishOrder.length, 6);
  assert.ok(r.entries.every(e => !e.dnf && !e.dsq && e.stops === 0));
});

test('regular time trials retain a rolling start and full speed', () => {
  const r = session('formA');
  assert.ok(r.player.body.speed() > 0);
  for (let i = 0; i < 5 * 60; i++) r.update(1 / 60, { throttle: 1, brake: 0, steer: 0, ers: true });
  assert.ok(r.player.body.speed() * 3.6 > 250);
});

test('a busy pit lane clears even when the first garage releases its car first', () => {
  const P = T.pit;
  const grid = P.boxes.map((_, i) => ({ vehicle: 'formA', team: 'Team ' + i }));
  const r = new Race(T, { mode: 'race', grid, laps: 3, pits: 'required' });
  for (const e of r.entries) {
    r.enterPit(e, P.lim0, P.laneD);
    e.pit.r = e.pit.box;
    e.pit.lat = P.boxD;
    r.startService(e, {});
    e.pit.dur = e.box ? 5 : 2;
  }
  for (let i = 0; i < 30 * 60; i++) {
    for (const e of r.entries) if (e.pit) r.pitStep(e, 1 / 60);
  }
  assert.ok(r.entries.every(e => !e.pit && e.stops === 1));
});
