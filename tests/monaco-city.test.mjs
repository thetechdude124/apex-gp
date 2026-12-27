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
const { relief, buildHills, buildTrees } = await import('../src/render/monaco/landscape.js');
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
    let surface = 1.7;
    cells.query(x, y, 11, ({ a, b, c }) => {
      if (ray.intersectTriangle(a, b, c, false, hit)) surface = Math.max(surface, hit.y);
    });
    assert.ok(surface < h-.02, where);
    assert.ok(Math.abs(surface-ground.surface(x, y)) < .001, 'Planting elevation at ' + where);
  };
  for (let i = 0; i < T.N; i++) for (const f of [-1, -.5, 0, .5, 1]) {
    const d = f*T.halfWidth[i], p = T.pit.pos(i*T.ds, d);
    p.h += d * Math.tan(T.camber[i]);
    check(p, 'Road at ' + i*T.ds);
  }
  for (let s = T.pit.e0; s <= T.pit.x1; s++) {
    for (const d of [-3, 0, 3]) check(T.pit.lanePos(s, d), 'Pit at ' + s);
  }
  for (const side of [-1, 1]) for (let i = 0; i < T.N; i++) {
    const d = T.edges[side].paved[i], p = T.pit.pos(i*T.ds, side*d);
    p.h += side * Math.min(d, T.halfWidth[i]+2.5) * Math.sin(T.camber[i]);
    check(p, 'Shoulder at ' + i*T.ds);
  }
  for (const { turn, points, vertices, triangles } of T.escapes) {
    for (const p of points) check(p, 'Escape perimeter at T' + turn);
    for (const face of triangles) {
      const [a,b,c] = face.map(i => vertices[i]);
      check({ x: (a.x+b.x+c.x)/3, y: (a.y+b.y+c.y)/3, h: (a.h+b.h+c.h)/3 }, 'Escape apron at T' + turn);
    }
  }
});

test('The A1 stand, Larvotto bridge and escape aprons have no trees growing through them', () => {
  const root = new THREE.Group();
  globalThis.document = mockDocument();
  try { buildTrees(root, ground); } finally { delete globalThis.document; }
  const matrix = new THREE.Matrix4(), pos = new THREE.Vector3();
  const escapeFaces = T.escapes.flatMap(({ vertices, triangles }) =>
    triangles.map(face => new THREE.Triangle(...face.map(i => {
      const p = vertices[i];
      return new THREE.Vector3(p.x, 0, -p.y);
    }))));
  for (const mesh of root.children) for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    pos.setFromMatrixPosition(matrix);
    const x = pos.x, y = -pos.z;
    assert.ok(x < 85 || x > 106 || y < 743 || y > 790, 'A1 at ' + [x,y]);
    assert.ok(x < 789 || x > 812 || y < 1158 || y > 1303, 'Larvotto at ' + [x,y]);
    assert.ok(x < 40 || x > 161 || Math.abs(y - 808 - .51 * (x - 100)) > 7, 'Viaduct at ' + [x,y]);
    pos.y = 0;
    assert.ok(!escapeFaces.some(t => t.containsPoint(pos)), 'Tree in escape at ' + [x,y]);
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
  // The only roadway above an escape apron is the Larvotto viaduct
  // beside the chapel. Keep piers, shops and balconies off the paving.
  const probe = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0, 5);
  for (const bay of T.escapes) {
    for (const p of bay.points) {
      probe.ray.origin.set(p.x, p.h, -p.y);
      assert.equal(probe.intersectObject(root, true).length, 0,
        'Blocked T' + bay.turn + ' at ' + [p.x, p.y]);
    }
  }
  const under = new THREE.Raycaster(new THREE.Vector3(100, 5, -808), new THREE.Vector3(0, 1, 0));
  const [arch] = under.intersectObject(root, true);
  assert.ok(arch && arch.distance > 9 && arch.distance < 14);
  // The upper carriageway at Mirabeau needs support even though the
  // terrain has been cut away to clear the road directly below it.
  const west = new THREE.Raycaster(new THREE.Vector3(746, 26, -1205), new THREE.Vector3(-1,0,0), 0, 4);
  assert.ok(west.intersectObject(root, true).length > 0);
  // The quay-side street, gardens and spa step down separately, instead
  // of one diagonal ground triangle spanning the height of the cliff.
  for (const [x,y,h] of [[610,861,15], [610,875,25], [610,883,30], [550,848,33]]) {
    const down = new THREE.Raycaster(new THREE.Vector3(x, 48, -y), new THREE.Vector3(0,-1,0));
    const [hit] = down.intersectObject(root, true);
    assert.ok(hit && Math.abs(hit.point.y-h) < 1, 'Terrace at ' + [x,y]);
  }
});
