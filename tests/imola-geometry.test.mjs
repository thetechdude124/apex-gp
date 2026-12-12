import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { imola } from '../src/sim/track_imola.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { trapCols } from '../src/sim/imola_surface.js';

register('./three-loader.mjs', import.meta.url);
const { profileStrip } = await import('../src/render/ribbons.js');
const { buildImolaShoulders } = await import('../src/render/imola/road.js');
const { Batch } = await import('../src/render/batch.js');
const { Group, MeshStandardMaterial } = await import('three');
const T = buildTrack(imola);

test('Imola shoulders use every vertex and match the gravel fans used for wheel contact', () => {
  const root = new Group(), mats = {
    run: new MeshStandardMaterial(), verge: new MeshStandardMaterial(), gravel: new MeshStandardMaterial(),
  };
  for (const side of [1, -1]) buildImolaShoulders(root, T, side, mats);
  const rows = new Set(), stride = 3 * (trapCols + 1);
  for (const { geometry, material } of root.children) {
    const { position } = geometry.attributes;
    assert.equal(new Set(geometry.index.array).size, position.count);
    if (material !== mats.gravel) continue;
    for (let j = 0; j < position.array.length; j += stride) {
      rows.add(position.array.subarray(j, j + stride).join(','));
    }
  }
  // The simulation specifies the exact shape of the fans at Tamburello and Villeneuve.
  T.edges[-1].fan.forEach((row, i) => {
    const expected = new Float32Array(row.flatMap(p => [p.x, p.h - 0.002, -p.y]));
    assert.ok(rows.has(expected.join(',')), `missing gravel fan row ${i}`);
  });
});

test('untextured Imola walls keep every triangle and normal across gaps and the timing line', () => {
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

test('untextured Imola fence posts keep their geometry and vertex colours', () => {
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
