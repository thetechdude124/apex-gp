import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { cutTerrain } from '../src/render/spielberg/landscape.js';

register('./three-loader.mjs', import.meta.url);
const { ribbon, ribbonWall, profileStrip } = await import('../src/render/ribbons.js');
const T = buildTrack(TRACKS.find(t => t.id === 'spielberg'));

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

test('compact Spielberg strips preserve every triangle, normal and UV across gaps and the lap seam', () => {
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

test('every omitted terrain cell lies entirely between the Spielberg walls', () => {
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
