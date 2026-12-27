import test from 'node:test';
import assert from 'node:assert/strict';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { monaco } from '../src/sim/track_monaco.js';
import { profiles } from '../src/sim/monaco/surface.js';
import { registerThree } from './three-loader.mjs';

registerThree();
const THREE = await import('three');
const { casts, shoulders } = await import('../src/render/monaco/road.js');
const T = buildTrack(monaco);
const at = s => Math.round(s / T.ds);

test('Monaco street widths, kerb clearances and the banked descent to Portier', () => {
  assert.equal(T.halfWidth[0], 5);
  assert.ok(T.halfWidth[at(490)] < 4.4);
  assert.ok(T.camber[at(1254)] < -.02);
  assert.ok(T.camber[at(1336)] > .015);
  for (const side of [-1, 1]) {
    const { wall, paved, kerb } = T.edges[side];
    assert.equal(wall, side > 0 ? T.wallL : T.wallR);
    for (let i = 0; i < T.N; i++) {
      if (Math.abs(T.pit.rel(i * T.ds)) < 400) assert.equal(T.camber[i], 0);
      const j = (i + 1) % T.N;
      assert.ok(paved[i] >= T.halfWidth[i] && paved[i] <= wall[i]);
      const a = side * paved[i], b = side * paved[j];
      const x = T.x[j] - T.x[i] + b * T.nx[j] - a * T.nx[i];
      const y = T.y[j] - T.y[i] + b * T.ny[j] - a * T.ny[i];
      assert.ok(x * T.tx[i] + y * T.ty[i] > 0, 'folded shoulder at ' + i * T.ds);
      if (!kerb[i]) continue;
      const width = profiles[kerb[i]].section.at(-1)[0];
      for (const k of [i, j]) assert.ok(paved[k] >= T.halfWidth[k] + width, 'kerb into wall at ' + k * T.ds);
    }
  }
});

test('Each axle feels the island and chicane ramps, with dry and wet kerb grip', () => {
  for (const [weather, S] of [['dry', SURF], ['wet', SURF_WET]]) {
    const race = new Race(T, { mode: 'trial', weather, grid: [{ isPlayer: true, vehicle: 'formA' }] });
    for (const [s, side, d, expected] of [
      [194, -1, .53, S.kerbHigh], [754, 1, .6, S.kerb], [1252, 1, .7, S.kerbHigh],
      [2110, -1, 1.42, S.sausage], [2400, -1, .5, S.kerbExit], [2720, 1, 1.42, S.sausage],
    ]) {
      const i = at(s), f = .34, edge = T.halfWidth[i] * (1 - f) + T.halfWidth[i + 1] * f;
      assert.equal(race.surfaceAt(i, side * (edge - .01), f), S.track);
      assert.equal(race.surfaceAt(i, side * (edge + d), f), expected);
      const car = race.player;
      car.frac = f;
      const axle = race.axleSurface(car, 'bF', i, side * (edge + d - .8));
      assert.ok(axle.roll * side > 0 && axle.h > 0);
      if (expected === S.sausage) assert.ok(axle.h > .06 && axle.kerbSlope * side > 0);
    }
    // The left turn is bounded by a rail. The raised island is on the right.
    assert.equal(race.surfaceAt(at(2090), T.halfWidth[at(2090)] + .27), S.runoff);
    const i = at(1236), e = race.player;
    e.frac = 0;
    assert.ok(race.axleSurface(e, 'bF', i, T.halfWidth[i] - .2, 1.6).h > 0);
    assert.equal(race.axleSurface(e, 'bR', i, T.halfWidth[i] - .2, -1.6).h, 0);
  }
});

test('Monaco geometry agrees with per-wheel contact across the rib faces and shoulders', () => {
  const root = new THREE.Group();
  const kerb = new THREE.MeshBasicMaterial(), sausage = new THREE.MeshBasicMaterial();
  const road = new THREE.MeshBasicMaterial();
  for (const side of [1, -1]) {
    casts(root, T, side, { kerb, sausage });
    shoulders(root, T, side, road);
  }
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  for (const [side, start, end, type] of monaco.kerbZones) {
    const i = at((start + end) / 2), edge = T.edges[side];
    const p = profiles[type], width = p.section.at(-1)[0], rows = edge.teeth[i];
    for (const f of [.16, .52, .81]) {
      const mix = a => a[i] * (1 - f) + a[i + 1] * f;
      for (const x of [.22, .71 * width, width + .06]) {
        const d = side * (mix(T.halfWidth) + x);
        const h = mix(T.h) + d * Math.sin(mix(T.camber)) + T.contactHeight(T, i, f, d);
        const a = T.pit.pos((i + f) * T.ds, d);
        ray.ray.origin.set(a.x, h + 1, -a.y);
        const [hit] = ray.intersectObjects(root.children);
        assert.equal(hit?.object.material, x > width ? road : x > p.pad ? sausage : kerb, 'station ' + i * T.ds);
        assert.ok(Math.abs(hit.point.y - h) < .004, 'kerb height at ' + i * T.ds);
      }
    }
    assert.ok(rows.length > 2);
    for (const { f, heights } of rows) {
      for (const [k, [x]] of p.section.entries()) {
        const d = side * (T.halfWidth[i] * (1 - f) + T.halfWidth[i + 1] * f + x);
        assert.ok(Math.abs(T.contactHeight(T, i, f, d) - heights[k]) < 1e-8);
      }
    }
  }
});

test('Monaco junction paving reaches the barrier with matching UVs, heights and no inverted faces', () => {
  const root = new THREE.Group(), mat = new THREE.MeshBasicMaterial();
  for (const side of [1, -1]) shoulders(root, T, side, mat);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  for (const bay of T.escapes) {
    const { turn, side, start, end, vertices, triangles, points } = bay;
    const label = 'Turn ' + turn;
    assert.equal(triangles.length, vertices.length - 2, label);
    const edge = T.edges[side];
    assert.equal(edge.escape[start - 1], 0);
    assert.equal(edge.escape[end], 0);
    for (let i = start; i < end; i++) assert.equal(edge.escape[i], turn);
    for (const [p, i] of [[points[0], start], [points.at(-1), end]]) {
      const d = side * edge.paved[i];
      assert.ok(Math.abs(p.x - T.x[i] - d * T.nx[i]) < 1e-6, label);
      assert.ok(Math.abs(p.y - T.y[i] - d * T.ny[i]) < 1e-6, label);
    }
    for (const face of triangles) {
      const [a, b, c] = face.map(i => vertices[i]);
      const mean = k => (a[k] + b[k] + c[k]) / 3;
      const x = mean('x'), y = mean('y'), h = mean('h');
      ray.ray.origin.set(x, h + 1, -y);
      const hits = ray.intersectObjects(root.children);
      assert.equal(hits.length, 1, label + ' missing or overlapping paving ' + face);
      const hit = hits[0];
      assert.ok(hit.face.normal.y > .99, label + ' steep or inverted grade ' + face);
      assert.ok(Math.abs(hit.point.y - h) < .001, label);
      assert.ok(Math.hypot(hit.uv.x * 7 - x, hit.uv.y * 7 - y) < .001, label);
    }
  }
});
