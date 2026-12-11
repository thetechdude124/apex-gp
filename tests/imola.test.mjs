import test from 'node:test';
import assert from 'node:assert/strict';
import { imola } from '../src/sim/track_imola.js';
import { profiles, peak } from '../src/sim/imola_surface.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';

const T = buildTrack(imola);
const at = s => Math.round(s / T.ds);
const idle = { throttle: 0, brake: 0, steer: 0 };
const grid = vehicle => [{ isPlayer: true, team: 'Apex', vehicle }];

test('Imola orders both verges and sweeps the barriers without folding across the traps', () => {
  assert.equal(T.halfWidth[0], 7.5);
  assert.ok(T.halfWidth[at(3375)] < 5.02);
  assert.ok(T.camber[at(1708)] < -0.05 && T.camber[at(2740)] > 0.04);
  for (const side of [-1, 1]) {
    const { wall, gravel, paved, distance, kerb, shiftX, shiftY } = T.edges[side];
    assert.equal(wall, side > 0 ? T.wallL : T.wallR);
    const point = i => [
      T.x[i] + T.nx[i] * side * wall[i] + (shiftX?.[i] || 0),
      T.y[i] + T.ny[i] * side * wall[i] + (shiftY?.[i] || 0),
    ];
    for (let i = 0; i < T.N; i++) {
      const w = T.halfWidth[i], j = (i + 1) % T.N;
      assert.ok(w < paved[i] && paved[i] <= gravel[i] && gravel[i] <= wall[i]);
      assert.ok(Math.abs(T.rl.alpha[i]) <= w - 1);
      if (j) assert.ok(distance[j] > distance[i]);
      if (kerb[i]) {
        const width = profiles[kerb[i]].section.at(-1)[0];
        assert.ok(paved[i] >= w + width && paved[j] >= T.halfWidth[j] + width);
      }
      const [x, y] = point(i), [u, v] = point(j);
      assert.ok((u - x) * T.tx[i] + (v - y) * T.ty[i] > 0, `wall reversed at ${i * T.ds}`);
      // Even where the mesh fans out, the collision point lies on the same fence.
      if (shiftX?.[i]) assert.ok(Math.abs((u - x) * shiftY[i] - (v - y) * shiftX[i]) < 0.001);
    }
  }
});

test('Imola wet and dry tyre compounds see the painted edges, gravel and grass at their interpolated boundaries', () => {
  for (const weather of ['dry', 'wet']) {
    const race = new Race(T, { mode: 'trial', weather, grid: grid('f1') });
    const S = weather === 'wet' ? SURF_WET : SURF;
    const surface = (m, side, x) => race.surfaceAt(at(m), side * (T.halfWidth[at(m)] + x));
    assert.equal(surface(696, 1, -0.03), S.track);
    assert.equal(surface(696, 1, 1.3), S.kerbHigh);
    assert.equal(surface(696, 1, 2), S.runoff);
    assert.equal(surface(696, 1, 5), S.grass);
    assert.equal(surface(1710, 1, 0.8), S.kerb);
    assert.equal(surface(2810, 1, 1.6), S.kerbExit);
    assert.equal(surface(3358, -1, 0.8), S.kerb);
    assert.equal(surface(3358, -1, 1.7), S.sausage);
    assert.equal(surface(3390, 1, 1.7), S.sausage);
    assert.equal(surface(4080, -1, 0.6), S.kerbFlat);
    assert.equal(race.surfaceAt(0, -T.pit.laneD), S.runoff);
    for (const [s, side] of [[691, -1], [1468, 1], [2820, 1], [4155, -1]]) {
      const i = at(s), a = T.edges[side].paved;
      const edge = (a[i] + a[i + 1]) / 2;
      assert.equal(race.surfaceAt(i, side * (edge - 0.01), 0.5), S.runoff);
      assert.equal(race.surfaceAt(i, side * (edge + 0.01), 0.5), S.gravel);
    }
  }
});

test('Imola front and rear axles independently climb the 3D kerbs on both sides', () => {
  const race = new Race(T, { mode: 'trial', grid: grid('f1') });
  const e = race.player;
  for (const [s, side] of [[696, 1], [758, -1]]) {
    const i = at(s), edge = T.edges[side], pitch = profiles[2].pitch;
    const m = Math.ceil(edge.distance[i] / pitch) * pitch;
    const d = f => side * (T.halfWidth[i] * (1 - f) + T.halfWidth[i + 1] * f + 1.51);
    for (const [phase, h] of [[0, 0.062], [peak, 0.095], [1, 0.062]]) {
      const f = (m + phase * pitch - edge.distance[i]) / (edge.distance[i + 1] - edge.distance[i]);
      assert.ok(f >= 0 && f < 1);
      assert.ok(Math.abs(T.contactHeight(T, i, f, d(f)) - h) < 1e-7);
    }
    e.frac = 0.5;
    const tyre = race.axleSurface(e, 'bF', i, d(0.5) - side * 0.8);
    assert.ok(tyre.roll * side > 0 && tyre.h >= 0.031 && tyre.h <= 0.048);
  }
  e.frac = 0;
  const i = at(3344), d = -T.halfWidth[i] - 0.6;
  assert.equal(race.axleSurface(e, 'bR', i, d, -1.6).kerb, 0);
  assert.ok(race.axleSurface(e, 'bF', i, d, 1.6).h > 0);
  const j = at(3358);
  assert.ok(Math.abs(T.contactHeight(T, j, 0, -T.halfWidth[j] - 1.64) - 0.148) < 1e-7);
});

test('Imola pit service crosses the line and rejoins on the right before Tamburello', () => {
  const race = new Race(T, { mode: 'race', laps: 5, pits: 'on', grid: grid('f1') });
  const e = race.player, P = T.pit;
  assert.equal(P.side, -1);
  race.start();
  for (let k = 0; k < 900 && !race.racing; k++) race.update(1 / 60, idle);
  race.place(e, T.length + P.e0 + 8, -5, 55);
  e.lap = 2;
  e.pitReq = true;
  race.update(1 / 60, { ...idle, throttle: 0.5 });
  assert.ok(e.pit?.stop);
  for (let k = 0; k < 4000 && e.pit; k++) race.update(1 / 60, idle);
  assert.equal(e.stops, 1);
  assert.equal(e.pit, null);
  assert.equal(e.lap, 3);
  assert.ok(Math.abs(e.s - P.x1) < 2 && e.d < 0 && -e.d < T.halfWidth[e.idx]);
});

test('Imola completes timed laps in the dry and under wet downhill braking', t => {
  for (const [vehicle, weather] of [['f1', 'dry'], ['porsche', 'wet']]) {
    let seed = 597;
    t.mock.method(Math, 'random', () => (seed = seed * 16807 % 2147483647) / 2147483647);
    const race = new Race(T, { mode: 'trial', grid: grid(vehicle), weather });
    const e = race.player;
    e.autopilot = true;
    e.ai = new AIDriver(e, race, { skill: 0.99, aggression: 0.5, consistency: 1 });
    race.start();
    for (let k = 0; k < 60 * 150 && e.lap < 2; k++) {
      race.update(1 / 60, idle);
      assert.ok(Math.abs(e.d) < T.halfWidth[e.idx], `${vehicle} ran wide at ${e.s}`);
    }
    assert.equal(e.impact, 0);
    assert.equal(e.lap, 2);
    assert.ok(e.lastLapValid && e.bestLap > 60 && e.bestLap < 145);
    assert.equal(e.lastSectors.length, 3);
    t.mock.restoreAll();
  }
});

test('Tamburello and Villeneuve support the car on the gravel where centreline offsets cross', () => {
  const race = new Race(T, { mode: 'trial', grid: grid('f1') });
  const e = race.player, fan = T.edges[-1].fan;
  for (const s of [724, 756, 796, 1396, 1420, 1444, 1468]) {
    const i = at(s);
    const a = fan[i], b = fan[i + 1];
    for (const [p, q, r] of [[a[1], a[2], b[1]], [b[3], b[2], a[3]]]) {
      e.idx = i;
      e.body.X = (p.x + q.x + r.x) / 3;
      e.body.Y = (p.y + q.y + r.y) / 3;
      race.updateTrackPos(e);
      assert.equal(race.surfaceAt(e.idx, e.d, e.frac), SURF.gravel);
      assert.ok(Math.abs(e.h - (p.h + q.h + r.h) / 3) < 1e-6, `gravel bed at ${s}`);
      assert.ok(Number.isFinite(e.grade + e.camber));
    }
  }
});
