import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { buildTrack, SpatialHash } from '../src/sim/trackgen.js';
import { monaco } from '../src/sim/track_monaco.js';

registerThree();
const THREE = await import('three');
const { buildStands } = await import('../src/render/monaco/stands.js');

test('Monaco grandstands, retaining wall and Rascasse leave the street and both pit branches clear', () => {
  const T = buildTrack(monaco, { lines: false }), P = T.pit;
  const root = new THREE.Group();
  globalThis.document = mockDocument();
  try { buildStands(root, T, true); } finally { delete globalThis.document; }

  // Include the entire structure, from the pile footings to the flags. In
  // particular check the backs of K and V against the separate pit splines.
  const vertices = new SpatialHash(8);
  root.updateMatrixWorld();
  const p = new THREE.Vector3();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      assert.ok(Number.isFinite(p.x + p.y + p.z));
      vertices.add(p.x, -p.z, new THREE.Vector3(p.x, -p.z, 0));
    }
  });
  const ray = new THREE.Raycaster();
  ray.ray.direction.set(0, -1, 0);
  // Check a tier on each side of the harbour, the dock and restaurant.
  for (const [x, y, h] of [[136, 696, 6], [219, 374, 8], [264, 534, 6], [254, 284, 9]]) {
    ray.ray.origin.set(x, 60, -y);
    const hit = ray.intersectObjects(root.children)[0];
    assert.ok(hit && hit.point.y > h, 'missing viewing terrace at ' + [x, y]);
  }
  function check(a, b, c, d, name) {
    const t1 = new THREE.Triangle(a, b, c), t2 = d && new THREE.Triangle(a, c, d);
    const reach = Math.max(a.distanceTo(b), a.distanceTo(c), d ? a.distanceTo(d) : 0);
    vertices.query(a.x, a.y, reach, v => {
      if (t1.containsPoint(v) || t2?.containsPoint(v)) assert.fail(name + ' obstructed at ' + [v.x, v.y]);
    });
  }
  const road = (i, d) => new THREE.Vector3(T.x[i] + T.nx[i] * d, T.y[i] + T.ny[i] * d, 0);
  for (let i = 0; i < T.N; i++) {
    const j = (i + 1) % T.N;
    check(road(i, T.wallL[i]), road(i, -T.wallR[i]), road(j, -T.wallR[j]), road(j, T.wallL[j]), 'track ' + i * T.ds);
  }
  for (const bay of T.escapes) {
    const v = bay.vertices.map(({ x, y }) => new THREE.Vector3(x, y, 0));
    for (const [a, b, c] of bay.triangles) check(v[a], v[b], v[c], null, 'escape at T' + bay.turn);
  }
  const lane = (r, d) => {
    const q = P.lanePos(r, d);
    return new THREE.Vector3(q.x, q.y, 0);
  };
  for (let r = P.e0; r < P.x1; r += 2) {
    const s = Math.min(P.x1, r + 2);
    check(lane(r, -P.leftWidth(r)), lane(r, P.laneHalf), lane(s, P.laneHalf), lane(s, -P.leftWidth(s)), 'pit ' + r);
  }
});
