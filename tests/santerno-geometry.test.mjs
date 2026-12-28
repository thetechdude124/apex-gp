import test from 'node:test';
import assert from 'node:assert/strict';
import { mockDocument } from './canvas-mock.mjs';
import { registerThree } from './three-loader.mjs';
import { Race } from '../src/sim/race.js';
import { santerno } from '../src/sim/track_santerno.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { trapCols } from '../src/sim/santerno_surface.js';

registerThree();
const { profileStrip } = await import('../src/render/ribbons.js');
const { buildSanternoShoulders, castings } = await import('../src/render/santerno/road.js');
const { perimeter } = await import('../src/render/santerno/perimeter.js');
const { Batch } = await import('../src/render/batch.js');
const { Group, MeshStandardMaterial, Raycaster, Vector3 } = await import('three');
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

test('neither fence nor its rails double back across one another at Variante Alta', () => {
  const cross = ([x, y], [u, v], [s, t]) => (u - x) * (t - y) - (v - y) * (s - x);
  for (const side of [1, -1]) for (const offset of [-.14, 0, .57]) {
    const { wall, shiftX, shiftY } = T.edges[side];
    const points = [];
    for (let i = Math.floor(3310 / T.ds); i * T.ds <= 3460; i++) {
      const d = side * (wall[i] + offset);
      points.push([T.x[i] + shiftX[i] + d * T.nx[i], T.y[i] + shiftY[i] + d * T.ny[i]]);
    }
    for (let i = 1; i < points.length; i++) for (let j = i + 2; j < points.length; j++) {
      const a = points[i - 1], b = points[i], c = points[j - 1], d = points[j];
      assert.ok(cross(a, b, c) * cross(a, b, d) >= 0 || cross(c, d, a) * cross(c, d, b) >= 0,
        'crossing at fence segments ' + i + ' and ' + j);
    }
  }
});

test('a nose-first impact at Variante Alta stops at the visible panel on either side', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new Group();
  perimeter(root, T);
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, vehicle: 'formA' }] });
  const e = race.player, b = e.body;
  for (const [s, side] of [[3358, -1], [3374, 1], [3390, 1], [3390, -1], [3406, -1], [3440, 1]]) {
    const i = Math.round(s / T.ds), edge = T.edges[side];
    const panel = j => edge.fan[j]?.at(-1) ?? T.pit.pos(j * T.ds, side * edge.wall[j]);
    const a = panel(i), c = panel(i + 1);
    const outward = new Vector3(a.y - c.y, 0, a.x - c.x).normalize().multiplyScalar(side);
    const start = new Vector3((a.x + c.x) / 2, T.h[i] + .65, -(a.y + c.y) / 2).addScaledVector(outward, -3);
    const hit = new Raycaster(start, outward).intersectObjects(root.children)[0];
    assert.ok(hit && Math.abs(hit.distance - 3) < .08, 'missing panel at ' + s);
    e.idx = i;
    b.setPose(start.x, -start.z, Math.atan2(-outward.z, outward.x), 20);
    const pr = race.updateTrackPos(e);
    race.walls(e, pr, b.psi - Math.atan2(pr.ty, pr.tx));
    // A 2.2 m half-length plus a 1 m rounded end, allowing for the sign face.
    assert.ok(Math.abs(Math.hypot(b.X - hit.point.x, b.Y + hit.point.z) - 3.2) < .08, 'impact at ' + s);
    assert.ok(b.vx < 0);
  }
});

test('Santerno shoulders use every vertex and match the grass and gravel used for wheel contact', () => {
  const root = new Group(), mats = {
    run: new MeshStandardMaterial(), verge: new MeshStandardMaterial(), gravel: new MeshStandardMaterial(),
  };
  for (const side of [1, -1]) buildSanternoShoulders(root, T, side, mats);
  const grass = new Set(), gravel = new Set(), stride = 3 * (trapCols + 1);
  for (const { geometry, material } of root.children) {
    const { position } = geometry.attributes;
    assert.equal(new Set(geometry.index.array).size, position.count);
    const rows = material === mats.gravel ? gravel : material === mats.verge ? grass : null;
    if (!rows) continue;
    for (let j = 0; j < position.array.length; j += stride) {
      rows.add(position.array.subarray(j, j + stride).join(','));
    }
  }
  for (const [side, rows] of [[-1, gravel], [1, grass]]) {
    T.edges[side].fan.forEach((row, i) => {
      const expected = new Float32Array(row.flatMap(p => [p.x, p.h - 0.002, -p.y]));
      assert.ok(rows.has(expected.join(',')), `missing fan row ${i} on side ${side}`);
    });
  }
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
