import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { buildTrack, SpatialHash } from '../src/sim/trackgen.js';
import { monaco } from '../src/sim/track_monaco.js';
import { blocks } from '../src/render/monaco/blocks.js';

registerThree();
const THREE = await import('three');
const { buildCity } = await import('../src/render/monaco/city.js');
const { relief, buildHills } = await import('../src/render/monaco/landscape.js');
const T = buildTrack(monaco, { lines: false });
const ground = relief(T);

test('Monaco retains the street lap, descent, harbour and one DRS zone across the line', () => {
  assert.ok(Math.abs(T.length - 3337) < .1);
  assert.ok(Math.max(...T.h) - Math.min(...T.h) > 40);
  assert.equal(T.drs.length, 1);
  const [{ start, end, detect }] = T.drs;
  assert.ok(detect < start && start > end);
  const turns = [194, 478, 760, 892, 1118, 1256, 1338, 1422, 1778, 2088, 2108, 2368, 2524, 2566, 2696, 2720, 2854, 2916, 3004];
  const hands = turns.map(s => T.kappa[Math.round(s/T.ds)] > 0 ? 'L' : 'R');
  assert.equal(hands.join(''), 'RLLRRLRRRLRLLRRLLRR');
  assert.ok(Math.abs(T.kappa[Math.round(1256/T.ds)]) > .07);
});

test('The terrain triangles clear both sides of the hairpin and the entire street and pit routes', () => {
  const root = new THREE.Group();
  globalThis.document = mockDocument();
  try { buildHills(root, ground); } finally { delete globalThis.document; }
  // Test the actual interpolated ground. Checking just the sampled vertices
  // misses triangles bridging consecutive roads at different heights.
  const geo = root.children[0].geometry, pos = geo.attributes.position, idx = geo.index;
  const cells = new SpatialHash(10);
  const point = j => new THREE.Vector3().fromBufferAttribute(pos, idx.getX(j));
  for (let i = 0; i < idx.count; i += 3) {
    const a = point(i), b = point(i+1), c = point(i+2);
    if (Math.max(a.y, b.y, c.y) <= 1.71) continue;
    cells.add(a.x, -a.z, new THREE.Triangle(a, b, c));
  }
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0,-1,0));
  const hit = new THREE.Vector3();
  const check = ({ x, y, h }, where) => {
    ray.origin.set(x, 100, -y);
    cells.query(x, y, 11, ({ a, b, c }) => {
      if (ray.intersectTriangle(a, b, c, false, hit)) assert.ok(hit.y < h-.02, where);
    });
  };
  for (let i = 0; i < T.N; i++) for (const f of [-1, -.5, 0, .5, 1]) {
    const d = f*T.halfWidth[i], p = T.pit.pos(i*T.ds, d);
    p.h += d * Math.tan(T.camber[i]);
    check(p, 'Road at ' + i*T.ds);
  }
  for (let s = T.pit.e0; s <= T.pit.x1; s++) {
    for (const d of [-3, 0, 3]) check(T.pit.lanePos(s, d), 'Pit at ' + s);
  }
});

test('Port apartments retain their footprints, occupied windows and track clearance', () => {
  const root = new THREE.Group();
  globalThis.document = mockDocument();
  try { buildCity(root, ground, true); } finally { delete globalThis.document; }
  assert.ok(blocks.length > 750);
  for (const id of [94399524, 94399535, 161880705, 94399922]) assert.ok(blocks.some(row => row[0] === id));
  assert.ok(root.children.filter(m => m.material.emissiveMap).length >= 4);
  const v = new THREE.Vector3();
  for (const mesh of root.children) {
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      assert.ok(Number.isFinite(v.x + v.y + v.z));
      T.hash.query(v.x, -v.z, 7, j => {
        if (v.y < T.h[j] - 1 || v.y > T.h[j] + 5) return;
        assert.ok(Math.hypot(T.x[j] - v.x, T.y[j] + v.z) > T.halfWidth[j] + .5, 'Facade at ' + j*T.ds);
      });
    }
  }
});
