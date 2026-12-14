import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { santerno } from '../src/sim/track_santerno.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { trapCols } from '../src/sim/santerno_surface.js';

register('./three-loader.mjs', import.meta.url);
const { profileStrip } = await import('../src/render/ribbons.js');
const { buildSanternoShoulders, castings } = await import('../src/render/santerno/road.js');
const { Batch } = await import('../src/render/batch.js');
const { Group, MeshStandardMaterial } = await import('three');
const T = buildTrack(santerno);

test('raised Santerno kerbs put the rendered ridge at the tyre contact height', () => {
  const root = new Group(), mats = { kerb: new MeshStandardMaterial(), sausage: new MeshStandardMaterial() };
  for (const side of [1, -1]) castings(root, T, side, mats);
  for (const [s, offset] of [[316, 1.51], [696, 1.59], [1785, -1.97], [2330, 1.64], [3358, -1.64], [3390, 1.64]]) {
    const i = Math.round(s / T.ds), d = Math.sign(offset) * T.halfWidth[i] + offset;
    const x = T.x[i] + d * T.nx[i], z = -T.y[i] - d * T.ny[i];
    const y = T.h[i] + d * Math.sin(T.camber[i]) + T.contactHeight(T, i, 0, d);
    const found = root.children.some(({ geometry }) => {
      const p = geometry.attributes.position;
      for (let k = 0; k < p.count; k++) {
        if (Math.abs(p.getX(k) - x) < .0001 && Math.abs(p.getZ(k) - z) < .0001 &&
            Math.abs(p.getY(k) - y) < .0001) return true;
      }
      return false;
    });
    assert.ok(found, 'missing ridge at ' + s);
  }
});

test('the inside fence and its rails do not double back across one another at upper chicane', () => {
  const cross = ([x, y], [u, v], [s, t]) => (u - x) * (t - y) - (v - y) * (s - x);
  for (const offset of [-.14, 0, .57]) {
    const points = [];
    for (let i = Math.floor(3310 / T.ds); i * T.ds <= 3460; i++) {
      const d = T.wallL[i] + offset;
      points.push([T.x[i] + d * T.nx[i], T.y[i] + d * T.ny[i]]);
    }
    for (let i = 1; i < points.length; i++) for (let j = i + 2; j < points.length; j++) {
      const a = points[i - 1], b = points[i], c = points[j - 1], d = points[j];
      assert.ok(cross(a, b, c) * cross(a, b, d) >= 0 || cross(c, d, a) * cross(c, d, b) >= 0,
        'crossing at fence segments ' + i + ' and ' + j);
    }
  }
});

test('Santerno shoulders use every vertex and match the gravel fans used for wheel contact', () => {
  const root = new Group(), mats = {
    run: new MeshStandardMaterial(), verge: new MeshStandardMaterial(), gravel: new MeshStandardMaterial(),
  };
  for (const side of [1, -1]) buildSanternoShoulders(root, T, side, mats);
  const rows = new Set(), stride = 3 * (trapCols + 1);
  for (const { geometry, material } of root.children) {
    const { position } = geometry.attributes;
    assert.equal(new Set(geometry.index.array).size, position.count);
    if (material !== mats.gravel) continue;
    for (let j = 0; j < position.array.length; j += stride) {
      rows.add(position.array.subarray(j, j + stride).join(','));
    }
  }
  // The simulation specifies the exact shape of the fans at Tamburello and Turn 5.
  T.edges[-1].fan.forEach((row, i) => {
    const expected = new Float32Array(row.flatMap(p => [p.x, p.h - 0.002, -p.y]));
    assert.ok(rows.has(expected.join(',')), `missing gravel fan row ${i}`);
  });
});

test('untextured Santerno walls keep every triangle and normal across gaps and the timing line', () => {
  const mask = i => T.pit.wall[i] && T.pit.wall[(i + 1) % T.N];
  for (const side of [-1, 1]) {
    const options = { side, mask, d: i => side * T.edges[side].wall[i],
      profile: [[0, 0, 0], [0, 1, 1], [0.5, 1, 1]], uLen: side * 8 };
    const full = profileStrip(T, options);
    const solid = profileStrip(T, { ...options, compact: true, uv: false });
    assert.equal(solid.attributes.uv, undefined);
    assert.equal(solid.attributes.position.count, new Set(full.index.array).size);
    const before = full.toNonIndexed(), after = solid.toNonIndexed();
    for (const key of ['position', 'normal']) {
      assert.deepEqual(after.attributes[key].array, before.attributes[key].array);
    }
  }
});

test('untextured Santerno fence posts keep their geometry and vertex colours', () => {
  const post = options => {
    const batch = new Batch(options);
    batch.beam(new MeshStandardMaterial({ vertexColors: true }), [0, 0, 0], [0, 3.59, 0], 0.105);
    return batch.flush(new Group())[0].geometry;
  };
  const full = post(), solid = post({ uv: false });
  assert.ok(full.attributes.uv);
  assert.equal(solid.attributes.uv, undefined);
  for (const key of ['position', 'normal', 'color']) assert.deepEqual(solid.attributes[key].array, full.attributes[key].array);
  assert.deepEqual(solid.index.array, full.index.array);
});
