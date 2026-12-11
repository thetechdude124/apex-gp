import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack, project } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';

const T = buildTrack(TRACKS.find(t => t.id === 'spa'));
const at = s => Math.round(s / T.ds);
const idle = { steer: 0, throttle: 0, brake: 0 };
const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }];

test('Spa pit service and merge', () => {
  const P = T.pit;
  const r = new Race(T, { mode: 'race', laps: 5, pits: 'on', grid });
  r.start();
  while (!r.racing) r.update(1 / 60, idle);
  const e = r.player;
  r.place(e, T.length + P.e0 + 8, -5.4, 55);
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

test('Spa racing line completes a timed lap in the dry and in the wet', t => {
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

test('Spa metre survey keeps wall faces clear of kerbs and returns the block and gravel heights', () => {
  const road = T.spa;
  for (let s = 0; s < T.length; s++) {
    const w = road.t.halfWidth[s];
    for (const side of [1, -1]) {
      const edge = side > 0 ? road.left : road.right;
      const kw = edge.kerb[s], i = ((s + T.length - 560) % T.length) / T.ds;
      const surface = d => T.surfaceAt(T, SURF, Math.floor(i), side * d, i % 1);
      assert.ok(edge.bar[s] >= w + kw, 'wall at ' + s);
      assert.equal(surface(w - .001), SURF.track);
      if (kw > 0) {
        assert.ok(surface(w + kw / 2).kerb);
        const h = T.contactHeight(T, Math.floor(i), i % 1, side * (w + kw * .81));
        assert.ok(h > 0 && h < .09);
      }
      assert.ok(Math.abs(road.at(s, -side * (w + kw), 'lift')) < .00001);
    }
  }
  assert.ok(road.at(4300, 26, 'lift') < -.02);
});

test('Spa pit exit uses the separated path inside La Source and rejoins through an open divider', () => {
  const P = T.pit;
  let last = P.lanePos(P.nose1);
  for (let r = P.nose1 + 1; r <= P.x0; r++) {
    const q = P.lanePos(r);
    const step = Math.hypot(q.x - last.x, q.y - last.y, q.h - last.h);
    assert.ok(step > .35 && step < .45);
    last = q;
  }
  assert.ok(P.entryGap[P.x0 / T.ds]);
  for (let r = P.x0; r <= P.x1; r += T.ds) assert.ok(P.lat(r) + 1 < T.wallR[r / T.ds]);
  assert.ok(P.lat(P.x1) < T.halfWidth[P.x1 / T.ds]);
});
