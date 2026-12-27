import test from 'node:test';
import assert from 'node:assert/strict';
import { InputFilter } from '../src/inputfilter.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const T = buildTrack(TRACKS.find(t => t.id === 'meadow'));
const session = (vehicle, opts) => new Race(T, {
  mode: 'trial', grid: [{ vehicle, isPlayer: true, assists: { tc: true, abs: true, esc: true } }], ...opts,
});

test('Meadow Loop repeats four broad right turns with clear, paved recovery space', () => {
  assert.ok(T.length < 2500 && T.width >= 22);
  assert.equal(T.drs.length, 0);
  assert.ok(T.grade.every(g => g === 0));
  assert.ok(T.rl.alpha.every(d => Math.abs(d) <= T.width / 2 - 7));
  const r = session('formA');
  const entries = [];
  for (let i = 0; i < T.N; i++) {
    const k = T.kappa[i];
    assert.ok(k >= -1 / 190 && k < 1e-6);
    if (k > -1 / 390) continue;
    if (T.kappa[i - 1] > -1 / 390) entries.push(i * T.ds);
    assert.ok(Math.min(T.wallL[i], T.wallR[i]) >= T.width / 2 + 16);
    for (const side of [-1, 1]) {
      assert.equal(r.surfaceAt(i, side * (T.width / 2 + .5)), r.surf.kerbFlat);
      assert.equal(r.surfaceAt(i, side * (T.width / 2 + 15)), r.surf.runoff);
    }
  }
  assert.equal(entries.length, 4);
  entries.forEach((s, i) => assert.ok(Math.abs(s - T.def.turns[i]) < 3, 'entry signs match the road'));
});

// Hold the accelerator and make at most one keyboard decision per quarter
// second, aiming for the middle of the road with room for small mistakes.
function drive(race, lookAhead) {
  const e = race.player, b = e.body, filter = new InputFilter();
  let steer = 0, top = 0, deviation = 0;
  for (let frame = 0; frame < 80 * 60 && e.lap < 2; frame++) {
    if (frame % 15 === 0) {
      const p = T.pit.pos(e.s + lookAhead, 0);
      const side = (p.y - b.Y) * Math.cos(b.psi) - (p.x - b.X) * Math.sin(b.psi);
      steer = Math.abs(side) > 5 ? Math.sign(side) : 0;
    }
    const input = filter.update(1 / 60, { thr: 1, brk: 0, steer }, b);
    race.update(1 / 60, { ...input, ers: b.speed() < 70 });
    top = Math.max(top, b.speed() * 3.6);
    deviation = Math.max(deviation, Math.abs(e.d));
  }
  assert.ok(e.bestLap && !race.recoveries && !e.impact, e.vehicle);
  assert.ok(deviation < T.width / 2 - 3, e.vehicle + ' stayed well inside the edges');
  return top;
}

test('the practice car waits for input, including after a reset', () => {
  const r = session('formA', { practice: true });
  const start = r.player.s;
  for (let i = 0; i < 600; i++) r.update(1 / 60, { throttle: 0, brake: 0, steer: 0 });
  assert.ok(!r.recoveries && Math.abs(start - r.player.s) < .01);
  r.recover(r.player);
  assert.equal(r.player.body.speed(), 0);
});

test('solo practice starts stationary and every car can lap without braking', () => {
  for (const vehicle of Object.keys(VEHICLES)) {
    const race = session(vehicle, { practice: true });
    assert.equal(race.player.body.speed(), 0);
    assert.ok(Math.abs(drive(race, 45) - 150) < .01, vehicle);
  }
});

test('regular time trials retain a rolling start and full speed', () => {
  const race = session('formA');
  assert.ok(race.player.body.speed() > 0);
  assert.ok(drive(race, 65) > 300);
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
