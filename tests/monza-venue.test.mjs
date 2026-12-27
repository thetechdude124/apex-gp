import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { monza } from '../src/sim/track_monza.js';
import { buildTrack } from '../src/sim/trackgen.js';

registerThree();
const THREE = await import('three');
const { buildMonzaVenue } = await import('../src/render/monza/venue.js');
const { buildPitBuilding } = await import('../src/render/pitbuilding.js');
const { getVenue } = await import('../src/render/grandstand.js');
const T = buildTrack(monza), P = T.pit;

test('Monza grandstands and buildings clear both barriers, including the chicane escape roads', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new THREE.Group();
  const clear = buildMonzaVenue(root, T, () => ({ h: 0 }));
  root.updateMatrixWorld();
  for (const name of ['Tribuna Centrale', 'Roggia', 'Ascari A', 'Parabolica A', 'Paddock']) {
    const p = root.getObjectByName(name).position;
    assert.ok(clear.some(({ x, y, r }) => Math.hypot(x - p.x, y + p.z) < r), 'tree clearance at ' + name);
  }
  const v = new THREE.Vector3();
  for (const g of root.children) {
    if (!g.isGroup) continue; // The boards and banking are separate meshes.
    if (g.name.startsWith('Ponte ')) {
      const p = P.pos(Number(g.name.slice(6)), 0);
      const ray = new THREE.Raycaster(new THREE.Vector3(p.x, p.h, -p.y), new THREE.Vector3(0, 1, 0));
      const gap = ray.intersectObject(g)[0]?.distance;
      assert.ok(gap > 5 && gap < 10, 'clearance at ' + g.name);
      continue;
    }
    // Compare the oriented footprint with each vertex of the two walls.
    const inv = g.matrixWorld.clone().invert(), bounds = new THREE.Box3();
    g.traverse(o => {
      if (!o.geometry) return;
      o.geometry.computeBoundingBox();
      bounds.union(o.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)));
    });
    for (const side of [-1, 1]) {
      const e = T.edges[side];
      for (let i = 0; i < T.N; i++) {
        const x = T.x[i] + (e.shiftX?.[i] ?? 0) + side * e.wall[i] * T.nx[i];
        const y = T.y[i] + (e.shiftY?.[i] ?? 0) + side * e.wall[i] * T.ny[i];
        v.set(x, T.h[i], -y).applyMatrix4(inv);
        assert.ok(v.x < bounds.min.x || v.x > bounds.max.x || v.z < bounds.min.z || v.z > bounds.max.z,
          g.name + ' obstructs the barrier at ' + i * T.ds);
      }
    }
  }
});

test('the podium spans the main straight and fast lane without obstructing either', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new THREE.Group();
  const building = buildPitBuilding(root, T, [], getVenue(root), s => P.pos(s, 0).i);
  root.updateMatrixWorld();
  for (const d of [0, 4, P.laneD - P.laneHalf, P.laneD, P.laneD + P.laneHalf]) {
    const p = P.pos(-193.5, -d);
    const ray = new THREE.Raycaster(new THREE.Vector3(p.x, p.h, -p.y), new THREE.Vector3(0, 1, 0));
    const gap = ray.intersectObject(building)[0]?.distance;
    assert.ok(gap > 5 && gap < 8, 'podium clearance at ' + d + ' m');
  }
});
