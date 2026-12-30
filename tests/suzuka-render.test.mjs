import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { buildTrack, project } from '../src/sim/trackgen.js';
import { suzuka } from '../src/sim/track_suzuka.js';

registerThree();
const { Group, Mesh, MeshStandardMaterial, Texture, Raycaster, Vector3 } = await import('three');
const { ribbon } = await import('../src/render/ribbons.js');
const { buildCrossingVenue, buildCrossingRoad, kitsune } = await import('../src/render/suzuka/venue.js');
const { nearestFn } = await import('../src/render/scenery.js');
const T = buildTrack(suzuka);

test('the crossover has two road surfaces and a clear bore through the full width of the lower road', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new Group(), venue = new Group();
  const road = ribbon(T, { d0: i => -T.halfWidth[i], d1: i => T.halfWidth[i], cols: 14 });
  const track = new Mesh(road, new MeshStandardMaterial());
  buildCrossingRoad(root, T, { map: new Texture(), normal: new Texture() }, track, kitsune);
  buildCrossingVenue(venue, T, () => ({ h: 0 }), false);
  root.add(venue);
  root.updateMatrixWorld(true);
  const ray = new Raycaster(), center = T.pit.pos(2250, 0);
  ray.ray.direction.set(0, -1, 0);
  ray.ray.origin.set(center.x, center.h + 10, -center.y);
  const levels = ray.intersectObject(root).filter(h => h.object.material === track.material);
  assert.ok(levels.some(hit => Math.abs(hit.point.y - center.h) < .03));
  assert.ok(levels.some(hit => hit.point.y - center.h > 6));
  ray.ray.direction.set(0, 1, 0);
  for (const s of [2235, 2241, 2246, 2250, 2254, 2259, 2265]) {
    for (const d of [-5, 0, 5]) {
      const p = T.pit.pos(s, d);
      ray.ray.origin.set(p.x, p.h + .1, -p.y);
      const [hit] = ray.intersectObject(root);
      assert.ok(!hit || hit.distance > 4.75, 'obstruction at ' + [s, d, hit?.distance]);
      if (s === 2250) assert.ok(hit && hit.distance < 6);
    }
  }
  // Check spectator structures around the other turns too. A prop at
  // one bend can be just inside the driving surface of its neighbour.
  const nearest = nearestFn(T), v = new Vector3();
  let draws = 0, triangles = 0;
  venue.traverse(obj => {
    if (!obj.isMesh) return;
    const n = obj.geometry.index?.count ?? obj.geometry.attributes.position?.count ?? 0;
    if (!n) return;
    const positions = obj.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      v.fromBufferAttribute(positions, i).applyMatrix4(obj.matrixWorld);
      const near = nearest(v.x, -v.z, 1);
      if (near.dist > 9) continue;
      const p = project(T, v.x, -v.z, near.i);
      if (Math.abs(p.d) < T.halfWidth[p.i] + .5) {
        assert.ok(v.y - p.h > 4.75 || v.y - p.h < -.24, 'obstruction at ' + [p.s, p.d, v.y]);
      }
    }
    draws++;
    triangles += n / 3 * (obj.count ?? 1);
  });
  // Count mesh submissions before frustum or multi-draw culling. This
  // budget covers the circuit-specific scenery, including all 21 stands.
  assert.ok(draws <= 135, draws + ' static meshes');
  assert.ok(triangles <= 90000, triangles + ' triangles');
});
