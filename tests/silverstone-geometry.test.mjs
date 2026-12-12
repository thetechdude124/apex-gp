import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';

register('./three-loader.mjs', import.meta.url);
const { profileStrip, ribbon } = await import('../src/render/ribbons.js');
const { Batch } = await import('../src/render/batch.js');
const THREE = await import('three');
const T = buildTrack(TRACKS.find(t => t.id === 'silverstone'));

// Expanding both index buffers lets us compare every rendered triangle,
// including its winding, smoothed normals and texture seams.
function checkCompact(build) {
  const full = build(false), compact = build(true);
  const count = compact.attributes.position.count;
  assert.ok(compact.index.count > 0);
  assert.ok(count < full.attributes.position.count);
  assert.equal(new Set(compact.index.array).size, count);
  assert.equal(compact.index.count, full.index.count);
  const before = full.toNonIndexed().attributes, after = compact.toNonIndexed().attributes;
  for (const key of Object.keys(before)) assert.deepEqual(after[key].array, before[key].array, key);
}

test('Silverstone gravel fans keep both taper rows and the original surface normals', () => {
  for (const side of [1, -1]) {
    const { paved, gravel } = T.edges[side];
    checkCompact(compact => ribbon(T, {
      compact, cols: 6, uScale: side,
      d0: i => side * paved[i], d1: i => side * gravel[i],
      mask: i => gravel[i] - paved[i] > 0.001,
      y: (i, t) => -0.01 - 0.02 * Math.sin(t * Math.PI),
    }));
  }
});

test('untextured Silverstone cables preserve the fence geometry across both pit openings', () => {
  const side = T.pit.side, mask = i => !T.pit.entryGap[i];
  const spans = T.pit.entryGap.reduce((n, gap) => n + (gap ? 0 : 1), 0);
  for (const y of [4.64, 3.88, 2.48]) {
    const x = y > 4 ? -0.21 : 0.44;
    const profile = [[x, y - 0.014, 0], [x, y + 0.014, 1]];
    const options = { side, d: i => side * T.edges[side].wall[i], mask, profile };
    const full = profileStrip(T, { ...options, uLen: 4 }).toNonIndexed();
    const bare = profileStrip(T, { ...options, compact: true, uv: false });
    assert.equal(bare.attributes.uv, undefined);
    assert.equal(bare.index.count, spans * 6);
    const actual = bare.toNonIndexed();
    for (const name of ['position', 'normal']) {
      assert.deepEqual(actual.attributes[name].array, full.attributes[name].array);
    }
  }
});

test('mixed venue batches retain texture coordinates on the textured parts only', () => {
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true });
  steel.userData.noUV = true;
  const sign = new THREE.MeshStandardMaterial({ vertexColors: true, map: new THREE.Texture() });
  const batch = new Batch();
  for (const mat of [steel, sign]) batch.box(mat, 1, 2, 3, 0, 0, 0);
  const [plain, textured] = batch.flush(new THREE.Group());
  assert.equal(plain.geometry.attributes.uv, undefined);
  assert.equal(textured.geometry.attributes.uv.count, textured.geometry.attributes.position.count);
  assert.deepEqual(plain.geometry.attributes.position.array, textured.geometry.attributes.position.array);
});
