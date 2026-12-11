import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack, project } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';

const T = buildTrack(TRACKS.find(t => t.id === 'silverstone'));
const at = s => Math.round(s / T.ds);
const idle = { steer: 0, throttle: 0, brake: 0 };
const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }];

test('Silverstone GP scale, corner sequence, relief and 2025 DRS layout', () => {
  assert.ok(Math.abs(T.length - 5891) < 0.1);
  const turns = [290, 510, 776, 924, 1122, 1860, 2070, 2424, 2963,
    3490, 3595, 3779, 3921, 4050, 4950, 5403, 5471, 5649];
  assert.equal(turns.map(s => T.kappa[at(s)] > 0 ? 'L' : 'R').join(''), 'RLRLLLRRRLRLRLRLRR');
  assert.deepEqual(T.sectors, [0, at(1760), at(4100)]);
  assert.deepEqual(T.drs, [
    { detect: at(751), start: at(1152), end: at(1760) },
    { detect: at(3595), start: at(4050), end: at(4825) },
  ]);
  const span = Math.max(...T.h) - Math.min(...T.h);
  assert.ok(span > 11 && span < 12);
  assert.ok(T.h[at(3300)] > 12 && T.h[at(5750)] < 1 && T.grade[at(5120)] < -0.03);
  assert.ok(T.camber[at(770)] > 0.02 && T.camber[at(920)] < -0.02);
  assert.ok(T.verticalCurve[at(296)] < 0 && T.verticalCurve[at(5282)] > 0);
  assert.equal(T.halfWidth[at(4400)], 6);
  assert.ok(T.halfWidth[at(770)] > 8.4);
});

test('Silverstone shoulders enclose the casts and neither side folds through hairpins', () => {
  for (const side of [1, -1]) {
    const { wall, paved, gravel, distance, turf, kerb } = T.edges[side];
    for (let i = 0; i < T.N; i++) {
      const j = (i + 1) % T.N;
      assert.ok(T.halfWidth[i] <= paved[i] && paved[i] <= gravel[i] && gravel[i] <= wall[i]);
      assert.ok(side * T.rl.alpha[i] <= T.halfWidth[i] - 1);
      if (kerb[i]) {
        const span = Math.max(turf[i], [0, 1.5, 1.5, 2.45, 2, 1.3][kerb[i]]);
        for (const k of [i, j]) assert.ok(paved[k] >= T.halfWidth[k] + span - 1e-5);
        assert.ok(distance[j] > distance[i]);
      }
      const dx = T.x[j] - T.x[i] + side * (wall[j] * T.nx[j] - wall[i] * T.nx[i]);
      const dy = T.y[j] - T.y[i] + side * (wall[j] * T.ny[j] - wall[i] * T.ny[i]);
      assert.ok(dx * T.tx[i] + dy * T.ty[i] > 0, 'barrier reverses at ' + i * T.ds);
    }
  }
});

test('Silverstone wheel contacts distinguish ribs, gaps in the red blocks and runoff boundaries', () => {
  for (const [weather, S] of [['dry', SURF], ['wet', SURF_WET]]) {
    const r = new Race(T, { mode: 'trial', weather, grid });
    assert.equal(r.surfaceAt(at(294), -7.8), S.runoff); // no Abbey apex kerb
    assert.equal(r.surfaceAt(at(770), -9.5), S.kerbHigh);
    assert.equal(r.surfaceAt(at(2953), -9.24), S.sausage);
    assert.equal(r.surfaceAt(at(2959), -9.24), S.runoff);
    assert.equal(r.surfaceAt(at(2964), -9.24), S.sausage);
    assert.equal(r.surfaceAt(at(3110), 9.1), S.kerbExit);
    assert.equal(r.surfaceAt(at(3110), 10.4), S.astroturf);
    assert.equal(r.surfaceAt(at(3110), 23), S.runoff);
    assert.equal(r.surfaceAt(at(3110), 42), S.gravel);
    assert.equal(r.surfaceAt(at(3110), -12), S.grass);
    assert.equal(r.surfaceAt(at(5644), -8), S.kerb); // Club has no anti-cut block
    assert.equal(r.surfaceAt(0, -T.pit.laneD), S.runoff);
    const i = at(3030), { paved } = T.edges[1], edge = (paved[i] + paved[i + 1]) / 2;
    assert.equal(r.surfaceAt(i, edge - 0.01, 0.5), S.runoff);
    assert.equal(r.surfaceAt(i, edge + 0.01, 0.5), S.gravel);
    const heights = [];
    for (let n = 0; n < 80; n++) {
      const e = r.player;
      e.frac = n / 80;
      const axle = r.axleSurface(e, 'bF', at(770), -8.9);
      assert.ok(axle.roll < 0 && axle.kerb === 1);
      heights.push(axle.h);
    }
    assert.ok(Math.max(...heights) - Math.min(...heights) > 0.01);
    // At the diagonal midpoint, the contact patch must be halfway
    // between opposing mesh vertices. The cast is mirrored on the left.
    for (const [s, side] of [[770, -1], [920, 1]]) {
      const j = at(s), [a, b] = T.edges[side].teeth[j];
      const f = (a.f + b.f) / 2, width = T.halfWidth[j] * (1 - f) + T.halfWidth[j + 1] * f;
      const expected = side > 0 ? (b.scale * 0.031 + a.scale * 0.06) / 2
        : (a.scale * 0.031 + b.scale * 0.06) / 2;
      assert.ok(Math.abs(T.contactHeight(T, j, f, side * (width + 0.605)) - expected) < 1e-8);
    }
    assert.ok(T.contactHeight(T, at(2953), 0, -9.24) > 0.12);
    assert.equal(T.contactHeight(T, at(2959), 0, -9.24), 0);
  }
});

test('Vale entry shares the approach, clears the barriers, services the car and exits before Abbey', () => {
  const P = T.pit, bp = P.bypass;
  for (let q = 0; q <= bp.M; q++) {
    const p = bp.sample(q / bp.M);
    if (bp.len * q / bp.M < 80) {
      const road = project(T, p.x, p.y, p.i);
      assert.ok(Math.abs(road.h - p.h) < 0.005);
    }
    for (let i = at(5170); i < T.N; i++) {
      if (P.entryGap[i]) continue;
      const j = (i + 1) % T.N;
      const x = T.x[i] - T.nx[i] * T.wallR[i], y = T.y[i] - T.ny[i] * T.wallR[i];
      const dx = T.x[j] - T.nx[j] * T.wallR[j] - x, dy = T.y[j] - T.ny[j] * T.wallR[j] - y;
      const t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy)));
      assert.ok(Math.hypot(x + t * dx - p.x, y + t * dy - p.y) > 3.8);
    }
  }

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
  assert.ok(e.s > 250 && e.s < 260 && Math.abs(e.d) < 7);
  assert.equal(e.dmg, 0);
});

test('Silverstone racing line completes a timed lap in the dry and in the wet', t => {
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
