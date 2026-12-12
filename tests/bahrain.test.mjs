import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { buildTrack } from '../src/sim/trackgen.js';
import { bahrain } from '../src/sim/track_bahrain.js';

register('./three-loader.mjs', import.meta.url);
const { profileStrip, ribbon, ribbonWall } = await import('../src/render/ribbons.js');
const T = buildTrack(bahrain);

// Compare the attributes of every submitted triangle, including the normals
// on either side of each break and the texture phase across skipped rows.
function checkCompact(build, stride) {
  const full = build(false), compact = build(true);
  assert.equal(full.attributes.position.count, (T.N + 1) * stride);
  assert.ok(compact.attributes.position.count < full.attributes.position.count);
  assert.equal(new Set(compact.index.array).size, compact.attributes.position.count);
  assert.equal(compact.index.count, full.index.count);
  const expected = full.toNonIndexed(), actual = compact.toNonIndexed();
  for (const key of Object.keys(expected.attributes)) {
    assert.deepEqual(actual.attributes[key].array, expected.attributes[key].array, key);
  }
}

test('Bahrain gravel keeps both ends of each trap and its rake coordinates', () => {
  for (const side of [1, -1]) {
    const { paved, gravel } = T.edges[side];
    checkCompact(compact => ribbon(T, {
      d0: i => side * paved[i], d1: i => side * gravel[i], cols: 7, uScale: side,
      mask: i => gravel[i] > paved[i] + 0.002, compact,
    }), 8);
  }
});

test('Bahrain barrier profiles and panels keep their winding and lap seam', () => {
  for (const side of [1, -1]) {
    const d = i => side * T.edges[side].wall[i];
    const mask = i => i * T.ds < 320 || (i * T.ds >= 1110 && i * T.ds < 1270) || i * T.ds >= 4820;
    const profile = [[0, 0, 0], [0.15, 1.09, 0.97], [0.52, 1.09, 1]];
    checkCompact(compact => profileStrip(T, { side, d, profile, mask, uLen: side * 8, compact }), 4);
    checkCompact(compact => ribbonWall(T, d, 0.1, 1.09, side * 8, 1, mask, compact), 2);
  }
});
