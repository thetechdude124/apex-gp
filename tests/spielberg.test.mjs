import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { kerbVertex } from '../src/sim/spielberg_surface.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const T = buildTrack(TRACKS.find(t => t.id === 'spielberg'));
const at = metres => Math.round(metres / T.ds);
const close = (actual, expected, tol = 1e-5) =>
  assert.ok(Math.abs(actual - expected) < tol, `expected ${expected}, got ${actual}`);

test('Spielberg road, shoulder and collision strips remain ordered through the entire lap', () => {
  for (const side of [1, -1]) {
    const { paved, strip, apron, gravel, wall, distance } = T.edges[side];
    assert.equal(wall, side > 0 ? T.wallL : T.wallR);
    for (let i = 0; i < T.N; i++) {
      const w = T.halfWidth[i], j = (i + 1) % T.N;
      assert.ok(w >= 6 && w <= 6.5 && w - Math.abs(T.rl.alpha[i]) >= 1.6);
      assert.ok(w < paved[i] && paved[i] <= strip[i] && strip[i] <= apron[i]);
      assert.ok(apron[i] <= gravel[i] && gravel[i] - wall[i] < 1e-5);
      if (j) assert.ok(distance[j] > distance[i]);
      const dx = T.x[j] - T.x[i] + side * (wall[j] * T.nx[j] - wall[i] * T.nx[i]);
      const dy = T.y[j] - T.y[i] + side * (wall[j] * T.ny[j] - wall[i] * T.ny[i]);
      assert.ok(dx * T.tx[i] + dy * T.ty[i] > 0, `wall folds at ${i * T.ds} m`);
    }
  }
  assert.ok(T.camber[at(2084)] > 0.04 && T.camber[at(2610)] < -0.04);
  close(Math.max(...T.grade), 0.12, 0.002);
  close(Math.min(...T.grade), -0.093, 0.002);
  // The pit path joins the banked road without a step at either end.
  for (const s of [T.pit.e0, T.pit.e1]) {
    const a = T.pit.lanePos(s), b = T.pit.pos(s, -T.pit.lat(s));
    close(a.x, b.x, 0.001); close(a.y, b.y, 0.001); close(a.h, b.h, 0.01);
  }
  for (const [s, lat] of [[3760, 4.5], [4020, -5]]) {
    const i = at(s), p = T.pit.pos(i * T.ds, -T.wallR[i]);
    let nearest = Infinity;
    for (let k = 0; k <= 4000; k++) {
      const q = T.pit.bypass.sample(k / 4000, lat);
      nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.y - q.y));
    }
    assert.ok(T.pit.entryGap[i] && nearest < 0.05, `divider offset at ${s} m`);
  }
});

test('Spielberg 2024 limits, gravel beds and painted aprons have distinct dry and wet grip', () => {
  for (const weather of ['dry', 'wet']) {
    const race = new Race(T, { mode: 'trial', weather, grid: [{ isPlayer: true }] });
    const S = weather === 'wet' ? SURF_WET : SURF;
    for (const [s, side, width] of [[2160, 1, 1.8], [2710, -1, 1.8], [3750, 1, 1.5], [3940, 1, 1.5]]) {
      const i = at(s), w = (T.halfWidth[i] + T.halfWidth[i + 1]) / 2;
      const tyre = x => race.surfaceAt(i, side * (w + x), 0.5);
      assert.equal(tyre(-0.01), S.track);
      assert.equal(tyre(width - 0.01), S.kerbExit);
      assert.equal(tyre(width + 0.01), S.gravel);
      assert.equal(tyre(3.99), S.gravel);
      assert.equal(tyre(4.01), width === 1.5 ? S.runoff : S.gravel);
    }
    assert.equal(race.surfaceAt(at(3750), 32), S.gravel);
    assert.equal(race.surfaceAt(at(3940), 32), S.runoff);
    assert.equal(race.surfaceAt(at(540), 10), S.grass);
    assert.equal(race.surfaceAt(at(1338), T.halfWidth[at(1338)] + 1.9), S.sausage);
    for (const s of [322, 1268]) {
      const i = at(s);
      assert.equal(race.surfaceAt(i, -T.halfWidth[i] - 1.9), S.sausage);
      assert.equal(race.surfaceAt(i, -T.halfWidth[i] - 2.8), S.grass);
    }
    assert.equal(race.surfaceAt(at(322), -T.pit.exitLaneD), S.runoff);
  }
});

// Invert the interpolated normal at a mesh point. In a hairpin the
// midpoint of the rendered diagonal isn't the midpoint in road coordinates.
function checkContact(i, point) {
  let lo = 0, hi = 1;
  for (let n = 0; n < 32; n++) {
    const f = (lo + hi) / 2, blend = arr => (1 - f) * arr[i] + f * arr[i + 1];
    const dx = point.x - blend(T.x), dy = point.y - blend(T.y);
    if (dx * blend(T.tx) + dy * blend(T.ty) > 0) lo = f;
    else hi = f;
  }
  const f = (lo + hi) / 2, blend = arr => (1 - f) * arr[i] + f * arr[i + 1];
  const nx = blend(T.nx), ny = blend(T.ny);
  const d = ((point.x - blend(T.x)) * nx + (point.y - blend(T.y)) * ny) / (nx * nx + ny * ny);
  close(T.pit.pos((i + f) * T.ds, d).h + T.contactHeight(T, i, f, d), point.h);
}

test('Spielberg tyres follow both triangle diagonals, the yellow crown and recessed gravel', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }] });
  for (const [s, side] of [[1268, -1], [2590, 1]]) {
    const i = at(s), rows = T.edges[side].rows[i];
    close(Math.max(...rows.map(r => r.heights[3])), 0.098);
    close(Math.min(...rows.map(r => r.heights[3])), 0.071);
    const vertex = (row, col) =>
      kerbVertex(T, i, side, col === 2 ? 0.62 : 1.23, row.f, row.heights[col]);
    for (const row of rows) checkContact(i, vertex(row, 3));
    const a = vertex(rows[1], side > 0 ? 3 : 2), b = vertex(rows[2], side > 0 ? 2 : 3);
    checkContact(i, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, h: (a.h + b.h) / 2 });
    race.player.frac = 0.5;
    const axle = race.axleSurface(race.player, 'bF', i, side * (T.halfWidth[i] + 0.4));
    assert.ok(axle.kerb && axle.roll * side > 0 && axle.h > 0.03);
  }
  const exit = at(374), gravel = at(3750);
  close(T.contactHeight(T, exit, 0, T.halfWidth[exit] + 1.9), 0.13);
  assert.ok(T.contactHeight(T, gravel, 0, T.halfWidth[gravel] + 2.75) < -0.03);
});

test('every Spielberg class completes two timed laps in both dry and wet conditions', () => {
  const random = Math.random;
  let seed = 433;
  Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  try {
    for (const vehicle of Object.keys(VEHICLES)) for (const weather of ['dry', 'wet']) {
      const race = new Race(T, { mode: 'race', laps: 2, damage: 'off', pits: 'off', weather,
        grid: [{ name: 'Test', isPlayer: true, team: 'Apex', vehicle }] });
      const p = race.player, label = `${vehicle} ${weather}`;
      p.ai = new AIDriver(p, race, { skill: 0.99, aggression: 0.6, consistency: 1 });
      p.autopilot = true;
      race.start();
      let clearance = Infinity;
      for (let tick = 0; tick < 18000 && p.finishedAt == null; tick++) {
        race.update(1 / 60, { throttle: 0, brake: 0, steer: 0 });
        const wall = p.d > 0 ? T.wallL : T.wallR;
        clearance = Math.min(clearance, wall[p.idx] - Math.abs(p.d));
      }
      assert.ok(p.finishedAt != null && !p.dnf && p.lap === 3 && p.bestLap > 0, label);
      assert.ok(p.lastSectors.length === 3 && p.lastSectors.every(t => t > 0), label);
      assert.ok(clearance > 1.5, label);
    }
  } finally {
    Math.random = random;
  }
});
