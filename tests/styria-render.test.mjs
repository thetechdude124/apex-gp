import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { cutTerrain } from '../src/render/styria/landscape.js';

registerThree();
const THREE = await import('three');
const { buildPitLane } = await import('../src/render/pitlane.js');
const { buildPerimeter } = await import('../src/render/styria/perimeter.js');
const { buildStyriaVenue } = await import('../src/render/styria/venue.js');
const { ribbon, ribbonWall, profileStrip } = await import('../src/render/ribbons.js');
const T = buildTrack(TRACKS.find(t => t.id === 'styria'));

test('Styria keeps the outer barriers and grandstands around the open meadow', t => {
  
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new THREE.Group();
  buildPerimeter(root, T);
  const ray = new THREE.Raycaster();
  ray.far = 4;
  for (const s of [2370, 2450, 2552, 2584, 2740, 2900, 3020]) {
    const i = Math.round(s / T.ds);
    for (const side of [1, -1]) {
      const p = T.pit.pos(i * T.ds, side * (T.edges[side].wall[i] - 2));
      ray.ray.direction.set(side * T.nx[i], 0, -side * T.ny[i]);
      for (const h of [.7, 2.5]) {
        ray.ray.origin.set(p.x, p.h + h, -p.y);
        const hit = ray.intersectObjects(root.children).length > 0;
        assert.equal(hit, side < 0 || s < 2398 || s >= 2996, `barrier at ${s}, side ${side}, height ${h}`);
      }
    }
  }
  buildStyriaVenue(root, T, () => ({ h: 0 }));
  assert.equal(root.getObjectByName('Mitte'), undefined);
  for (const name of ['Start-Ziel', 'T4 West', 'T4 Ost', 'T9', 'T10']) assert.ok(root.getObjectByName(name));
});

test('the Turn 10 barrier and fence run continuously into the pit wall', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new THREE.Group();
  buildPerimeter(root, T);
  buildPitLane(root, T);
  root.updateMatrixWorld();
  const meshes = root.children.filter(m => m.isMesh);
  const ray = new THREE.Raycaster();
  ray.far = 7;
  for (let s = 3993; s < 4064; s += 2) {
    const p = T.pit.pos(s, -7);
    ray.ray.direction.set(-T.nx[p.i], 0, T.ny[p.i]);
    for (const h of [0.6, 2.5]) {
      ray.ray.origin.set(p.x, p.h + h, -p.y);
      assert.ok(ray.intersectObjects(meshes, false).length, `missing barrier at ${s} m, height ${h}`);
    }
  }
});

function checkCompact(build) {
  const full = build(false), compact = build(true);
  assert.ok(compact.index.count > 0);
  assert.ok(compact.attributes.position.count < full.attributes.position.count);
  assert.equal(new Set(compact.index.array).size, compact.attributes.position.count);
  const expected = full.toNonIndexed(), actual = compact.toNonIndexed();
  for (const name of Object.keys(expected.attributes)) {
    assert.deepEqual(actual.attributes[name].array, expected.attributes[name].array, name);
  }
}

test('compact Styria strips preserve every triangle, normal and UV across gaps and the lap seam', () => {
  const mask = i => i < 10 || i === 104 || (i > 312 && i < 360) || i > T.N - 8;
  for (const side of [1, -1]) {
    const d = i => side * T.edges[side].wall[i];
    checkCompact(compact => ribbonWall(T, d, 0.13, 1.1, side * 8, 1, mask, compact));
    checkCompact(compact => profileStrip(T, { d, side, mask, compact, uLen: 4,
      profile: [[0.05, 0, 0], [0, 0.075, 0.25], [0.06, 0.16, 0.5]] }));
  }
  checkCompact(compact => ribbon(T, {
    d0: i => -T.halfWidth[i], d1: i => -T.halfWidth[i] - T.pit.island[i],
    cols: 3, mask: i => T.pit.island[i] > 0, compact, color: (i, t, d) => [i, t, d],
  }));
});

test('grouped fence rails have no faces between the rails or across a missing segment', () => {
  const profiles = [[[0, 1, 0], [0, 1.1, 1]], [[0, 4, 0], [0, 4.1, 1]]];
  const g = profileStrip(T, { profiles, compact: true, side: 1, d: i => T.wallL[i],
    mask: i => i === 1 || i === 9, uLen: 3 });
  assert.equal(g.attributes.position.count, 16);
  assert.equal(g.index.count, 24);
  for (let i = 0; i < g.index.count; i += 3) {
    const face = g.index.array.subarray(i, i + 3);
    assert.ok(face.every(v => Math.floor(v / 8) === Math.floor(face[0] / 8)));
    assert.ok(face.every(v => Math.floor(v % 4 / 2) === Math.floor(face[0] % 4 / 2)));
  }
});

test('every omitted terrain cell lies entirely between the Styria walls', () => {
  const spacing = 7, x0 = Math.min(...T.x) - 900, y0 = Math.min(...T.y) - 900;
  const stride = Math.ceil((Math.max(...T.x) + 900 - x0) / spacing) + 1;
  const rows = Math.ceil((Math.max(...T.y) + 900 - y0) / spacing) + 1;
  const positions = new Float32Array(stride * rows * 3);
  positions[0] = x0; positions[2] = -y0;
  const buried = cutTerrain(T, positions, stride, spacing);
  const walls = [];
  for (const side of [1, -1]) {
    const point = i => {
      const d = side * T.edges[side].wall[i];
      return { x: T.x[i] + d * T.nx[i], y: T.y[i] + d * T.ny[i] };
    };
    for (let i = 0; i < T.N; i++) walls.push({ a: point(i), b: point((i + 1) % T.N) });
  }
  assert.ok(buried.some(Boolean));
  // Ray parity checks the centre. A circle enclosing the cell must also
  // clear every wall segment, including the long spans at the hairpins.
  for (let k = 0; k < buried.length; k++) {
    if (!buried[k]) continue;
    const x = x0 + (k % stride + 0.5) * spacing, y = y0 + (Math.floor(k / stride) + 0.5) * spacing;
    let inside = false;
    for (const { a, b } of walls) {
      const dx = b.x - a.x, dy = b.y - a.y;
      if ((a.y > y) !== (b.y > y) && x < a.x + dx * (y - a.y) / dy) inside = !inside;
      const f = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
      assert.ok((x - a.x - f * dx) ** 2 + (y - a.y - f * dy) ** 2 > spacing ** 2 / 2);
    }
    assert.ok(inside, `uncovered terrain at ${x}, ${y}`);
  }
});
