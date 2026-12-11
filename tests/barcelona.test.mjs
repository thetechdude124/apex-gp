import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack, project } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';

const T = buildTrack(TRACKS.find(t => t.id === 'montmelo'));
const at = s => Math.round(s / T.ds);
const idle = { steer: 0, throttle: 0, brake: 0 };
const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }];

test('Barcelona pit service and merge', () => {
  const P = T.pit;
  const r = new Race(T, { mode: 'race', laps: 5, pits: 'on', grid });
  r.start();
  while (!r.racing) r.update(1 / 60, idle);
  const e = r.player;
  r.place(e, T.length + P.e0 + 8, -5.8, 55);
  e.lap = 2;
  e.pitReq = true;
  r.update(1 / 60, { ...idle, throttle: 0.5 });
  assert.ok(e.pit?.stop);
  for (let tick = 0; e.pit && tick < 4000; tick++) r.update(1 / 60, idle);
  assert.equal(e.pit, null);
  assert.equal(e.stops, 1);
  assert.ok(Math.abs(e.s - P.x1) < 6 && Math.abs(e.d) < 7);
  assert.equal(e.dmg, 0);
});

test('Barcelona racing line completes a timed lap in the dry and in the wet', t => {
  // Exercise the reference line without random driver mistakes.
  t.mock.method(Math, 'random', () => 0.5);
  for (const weather of ['dry', 'wet']) {
    const r = new Race(T, { mode: 'race', laps: 1, weather, pits: 'off', grid });
    const e = r.player;
    e.ai = new AIDriver(e, r, { skill: 0.97, consistency: 1, aggression: 0.5 });
    e.autopilot = true;
    r.start();
    for (let tick = 0; !e.finishedAt && tick < 10800; tick++) {
      r.update(1 / 60, idle);
      assert.ok(e.lapValid);
    }
    assert.ok(e.finishedAt > 0 && e.lap === 2);
    assert.equal(e.dmg, 0);
  }
});

test('Barcelona uses the surveyed start, DRS and right-hand pit wall', () => {
  assert.equal(T.length, 4657);
  assert.deepEqual(T.sectors, [0, 746, 1629]);
  assert.equal(T.drs.length, 2);
  assert.equal(T.pit.side, -1);
  assert.equal(T.pit.wallD, 10.2);
  const hit = T.pavement().contact(T.x[0], -T.y[0]);
  assert.ok(Math.abs(hit.s - 3970) < .01);
  assert.ok(Math.abs(T.h[0] - hit.y) < .001);
  const i = at(4657 - 3970 + 37);
  assert.equal(T.surfaceAt(T, SURF, i, -7, 0), SURF.kerb);
  assert.ok(T.contactHeight(T, i, 0, -7) > 0);
});
