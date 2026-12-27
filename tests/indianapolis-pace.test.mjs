import test from 'node:test';
import assert from 'node:assert/strict';
import { aiParams } from '../src/sim/difficulty.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const T = buildTrack(TRACKS.find(t => t.id === 'indianapolis'));
const idle = { steer: 0, throttle: 0, brake: 0 };

test('Indianapolis rivals recognise all four banked lefts and race from both grid columns', t => {
  t.mock.method(Math, 'random', () => .5);
  const grid = ['falke', 'formA', 'formA', 'proto1'].map(vehicle => ({ vehicle, ...aiParams(100) }));
  const race = new Race(T, { grid, laps: 3 });
  const [gt, outside, inside] = race.entries;
  assert.equal(gt.ai.startInside, 1);
  assert.ok(gt.ai.startTurn > T.length + 450 && gt.ai.startEnd < T.length + 950);
  assert.equal(outside.ai.u, -1);
  assert.equal(inside.ai.u, 1);
  // Check the traffic planner from both long straights and both short chutes.
  for (const s of [350, 1006, 2362, 3018]) {
    const bend = gt.ai.nextCorner(Math.round(s / T.ds), 350);
    assert.equal(bend?.side, 1, 'turn after ' + s);
  }
  race.start();
  while (race.time < 40 && gt.dist < T.length + 960) race.update(1 / 30, idle);
  assert.ok(gt.dist >= T.length + 960);
  assert.ok(inside.dist > gt.dist && outside.dist > gt.dist);
  assert.ok(!race.recoveries && race.entries.every(e => !e.impact && !e.contact && !e.limits));
});

test('Indianapolis flying laps stay clear of the outer wall and the pit road in every car', t => {
  t.mock.method(Math, 'random', () => .5);
  for (const vehicle of Object.keys(VEHICLES)) for (const weather of ['dry', 'wet']) {
    const grid = [{ vehicle, compound: 'M', ...aiParams(120, 5) }];
    const race = new Race(T, { mode: 'trial', weather, grid, trackLimits: 'on' });
    const [e] = race.entries, label = vehicle + ' ' + weather;
    let slowest = Infinity;
    while (race.time < 120 && e.lap < 2) {
      race.update(1 / 30, idle);
      if (e.lap) slowest = Math.min(slowest, e.body.speed());
    }
    assert.ok(e.lastLapValid && !e.impact && !e.stops && !race.recoveries, label);
    assert.equal(e.lastSectors.length, 3, label);
    assert.ok(slowest > (e.classId === 'gtc' ? 50 : 65), label + ' minimum speed in m/s');
  }
});

test('Indianapolis rivals use the flat apron, stop and rejoin at speed beyond Turn 2', t => {
  t.mock.method(Math, 'random', () => .5);
  const P = T.pit;
  for (const [vehicle, weather] of [['formA', 'dry'], ['falke', 'wet']]) {
    const grid = [{ vehicle, compound: 'S', ...aiParams(100, 5) }];
    const race = new Race(T, { grid, laps: 3, pits: 'required', weather });
    const [e] = race.entries;
    let approach = false, service = false, merge = false;
    race.start();
    while (race.time < 280 && !e.finishedAt) {
      race.update(1 / 30, idle);
      const p = e.pit;
      if (p && p.r > P.e1 && p.r < P.nose0) {
        approach = true;
        assert.ok(p.v <= 60.01 && Math.abs(e.h) < .01, vehicle);
      }
      if (p?.phase === 'stop') {
        service = true;
        assert.ok(!p.v && p.lat === P.boxD && p.r === P.boxes[e.box], vehicle);
      }
      if (p && p.r > P.nose1 && p.r < P.x0) assert.ok(e.d > T.halfWidth[e.idx] + 3, vehicle);
      if (service && !p && !merge) {
        merge = true;
        assert.ok(e.s >= P.x1 && e.s < P.x1 + 4, vehicle);
        assert.ok(Math.abs(e.d) < T.halfWidth[e.idx] && e.body.speed() > 55, vehicle);
      }
    }
    assert.ok(approach && service && merge && e.stops === 1 && e.finishedAt, vehicle);
    assert.ok(e.lastLapValid && !e.impact && !e.limits && !race.recoveries, vehicle);
  }
});
