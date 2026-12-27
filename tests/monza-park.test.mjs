import test from 'node:test';
import assert from 'node:assert/strict';
import { mockDocument } from './canvas-mock.mjs';
import { registerThree } from './three-loader.mjs';
import { monza } from '../src/sim/track_monza.js';
import { buildTrack } from '../src/sim/trackgen.js';

registerThree();
const { Group, Raycaster } = await import('three');
const { buildMonzaPark, monzaLandscape } = await import('../src/render/monza/landscape.js');
const { buildMonzaPerimeter } = await import('../src/render/monza/perimeter.js');
const { nearestFn } = await import('../src/render/scenery.js');
const T = buildTrack(monza);

test('the north banking crosses Serraglio above both fences and leaves the raceway clear', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new Group(), ray = new Raycaster(), clear = [];
  const nearest = nearestFn(T);
  const ground = (x, y) => {
    const { i, dist } = nearest(x, y);
    return { h: T.h[i] ?? 0, i, dist, lat: (x - T.x[i]) * T.nx[i] + (y - T.y[i]) * T.ny[i] };
  };
  buildMonzaPark(root, T, ground, clear);
  ray.ray.direction.set(0, 1, 0);
  for (let d = -11; d <= 11; d++) {
    const p = T.pit.pos(3370, d);
    ray.ray.origin.set(p.x, p.h, -p.y);
    const first = ray.intersectObjects(root.children)[0];
    assert.ok(first && first.distance > 5.2 && first.distance < 7, 'bridge clearance at offset ' + d);
  }
  const trees = { oak: [], beech: [] };
  monzaLandscape.treeBelts(T, trees, ground, (x, y) => !root.userData.woodland(x, y));
  for (const row of Object.values(trees)) {
    assert.ok(row.length > 0);
    for (const [x, , z] of row) {
      const { i, dist, lat } = ground(x, -z);
      assert.ok(dist > T.edges[lat > 0 ? 1 : -1].wall[i] + 5, 'trunk inside a barrier');
      assert.ok(clear.every(p => Math.hypot(x - p.x, z + p.y) >= p.r), 'tree on the old oval');
    }
  }
});

test('barriers and catch fences follow the chicanes, Lesmos and Parabolica gravel', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new Group(), ray = new Raycaster();
  buildMonzaPerimeter(root, T);
  ray.far = 2.4;
  for (const [s, side] of [[635, 1], [738, -1], [1880, -1], [2230, 1], [2586, 1],
    [3044, -1], [3660, -1], [3860, -1], [4860, 1], [5540, 1]]) {
    const e = T.edges[side], i = Math.round(s / T.ds);
    const d = side * (e.wall[i] - 1.5);
    const x = T.x[i] + e.shiftX[i] + d * T.nx[i], y = T.y[i] + e.shiftY[i] + d * T.ny[i];
    ray.ray.direction.set(side * T.nx[i], 0, -side * T.ny[i]);
    for (const h of [.61, 2.5]) {
      ray.ray.origin.set(x, T.h[i] + h, -y);
      assert.ok(ray.intersectObjects(root.children).length > 0, 'missing barrier at ' + s + ' m, height ' + h);
    }
  }
});
