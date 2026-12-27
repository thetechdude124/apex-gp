import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { monaco } from '../src/sim/track_monaco.js';
import { buildTrack, project } from '../src/sim/trackgen.js';

registerThree();
const THREE = await import('three');
const { buildTunnel, tunnel } = await import('../src/render/monaco/tunnel.js');
const { streetCameras, keepStreetView } = await import('../src/render/monaco/cameras.js');
const { buildWeather } = await import('../src/render/weather.js');
const T = buildTrack(monaco);
const root = new THREE.Group();
globalThis.document = mockDocument();
try {
  buildTunnel(root, T, true);
} finally {
  delete globalThis.document;
}

// Probe the actual rendered meshes, including the supports under the hotel.
const ray = new THREE.Raycaster();
function distance(s, side, h, direction, far) {
  const i = Math.round(s / T.ds);
  ray.ray.origin.set(T.x[i] + side * T.nx[i], T.h[i] + h, -T.y[i] - side * T.ny[i]);
  if (direction) ray.ray.direction.set(T.nx[i] * direction, 0, -T.ny[i] * direction);
  else ray.ray.direction.set(0, 1, 0);
  ray.far = far;
  return ray.intersectObjects(root.children)[0]?.distance ?? Infinity;
}

test('Portier balconies, tunnel supports and portals leave the whole road clear', () => {
  for (let s = 1190; s < 1910; s += 6) {
    const i = Math.round(s / T.ds);
    const obstruction = distance(s, -T.wallR[i], 1.1, 1, T.wallR[i] + T.wallL[i]);
    assert.equal(obstruction, Infinity, 'obstruction at ' + s);
  }
});

test('hotel, apartments and auditorium rise above the waterfront at the surveyed locations', () => {
  ray.ray.direction.set(0, -1, 0);
  ray.far = 80;
  for (const [x, y, minimum] of [[782, 1100, 35], [778, 1195, 40], [819, 1198, 22],
    [777, 912, 15], [705, 890, 35]]) {
    ray.ray.origin.set(x, 80, -y);
    const hit = ray.intersectObjects(root.children)[0];
    assert.ok(hit && hit.point.y >= minimum, 'missing roof at ' + [x, y]);
  }
});

test('Louis II ceiling follows the grade and daylight enters on the sea side only', () => {
  for (let s = tunnel.entry + tunnel.spacing / 2; s < tunnel.exit; s += tunnel.spacing) {
    const roof = distance(s, 0, 0, 0, 8);
    assert.ok(roof > 4.7 && roof < 5.5, 'headroom at ' + s);
    const open = s > tunnel.openFrom && s < tunnel.openTo;
    assert.equal(distance(s, 0, 2.8, 1, 9) === Infinity, open, 'sea opening at ' + s);
    assert.ok(distance(s, 0, 2.8, -1, 9) < 7, 'landward wall at ' + s);
  }
  for (const s of [tunnel.entry - 6, tunnel.exit + 6]) assert.equal(distance(s, 0, 0, 0, 7), Infinity);
});

test('rain streaks stop under the roof and resume outside both portals', () => {
  const world = { root: new THREE.Group() }, camera = new THREE.PerspectiveCamera();
  world.root.userData.sheltered = root.userData.sheltered;
  const weather = buildWeather(null, world, T, { wet: true });
  const rain = world.root.children.find(o => o.isLineSegments);
  for (const [s, height, outside] of [[1500, 2, true], [1510, 2, false], [1630, 2, false],
    [1630, 56, true], [1875, 2, false], [1883, 2, true]]) {
    const i = Math.round(s / T.ds);
    camera.position.set(T.x[i], T.h[i] + height, -T.y[i]);
    weather.update(.016, camera);
    assert.equal(rain.visible, outside, 'falling rain at ' + [s, height]);
  }
});

test('street cameras see the racing line through bends and move to the harbour side for pit stops', () => {
  const shot = streetCameras(T), P = T.pit;
  for (let idx = 0; idx < T.N; idx++) {
    const { i, p } = shot({ idx });
    const car = new THREE.Vector3(T.rl.x[idx], T.h[idx] + .65, -T.rl.y[idx]);
    for (let step = 1; step <= 10; step++) {
      const f = step / 10, test = car.clone().lerp(p, f);
      const road = project(T, test.x, -test.z, Math.round(idx + (i - idx) * f));
      assert.ok(road.d < road.wallL && road.d > -road.wallR, 'hidden by fencing at ' + idx * T.ds);
      if (road.s > tunnel.entry && road.s < tunnel.exit) assert.ok(test.y < road.h + 4.7);
    }
  }
  for (const r of P.boxes) {
    const idx = Math.round((T.length + r) / T.ds) % T.N;
    const { p } = shot({ idx, replayPit: true });
    const road = project(T, p.x, -p.z, idx);
    assert.ok(road.d < -P.boxD && road.d > -P.garageD);
  }
});

test('chase camera stays on the road side of the hotel fence', () => {
  const idx = Math.round(1250 / T.ds), d = -T.wallR[idx] - 2;
  const p = new THREE.Vector3(T.x[idx] + d * T.nx[idx], T.h[idx] + 2, -T.y[idx] - d * T.ny[idx]);
  keepStreetView(T, { idx }, p);
  const road = project(T, p.x, -p.z, idx);
  assert.ok(road.d + road.wallR > .7 && road.d + road.wallR < .9);
});
