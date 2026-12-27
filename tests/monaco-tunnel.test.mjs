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
const { streetlights } = await import('../src/render/monaco/streetlights.js');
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

test('the Larvotto overpass spans the skew crossing, clear of both fences, lamps and trackside cameras', () => {
  const shot = streetCameras(T);
  for (let s = 1380; s <= 1408; s += 2) {
    const i = Math.round(s / T.ds);
    for (const d of [-T.wallR[i] - .6, 0, T.wallL[i] + .6]) {
      const roof = distance(s, d, 0, 0, 9);
      assert.ok(roof > 5.1, 'insufficient headroom at ' + [s, d]);
      if (s === 1394) assert.ok(roof < 7.4, 'missing span over ' + d);
      if (s === 1380 || s === 1408) assert.equal(roof, Infinity);
    }
    const { p } = shot({ idx: i });
    const car = new THREE.Vector3(T.rl.x[i], T.h[i] + .65, -T.rl.y[i]);
    ray.set(p, car.clone().sub(p).normalize());
    ray.far = p.distanceTo(car);
    assert.equal(ray.intersectObjects(root.children).length, 0, 'blocked camera at ' + s);
  }
  // Check actual lamp posts and cantilevers against the deck, including
  // the portion of the span beyond the track-edge fencing.
  const lights = new THREE.Group();
  streetlights(lights, T, true);
  const deck = new THREE.Box3(new THREE.Vector3(795.8, 23.45, -1243.3), new THREE.Vector3(807.1, 26.4, -1217.3));
  const tri = new THREE.Triangle();
  for (const { geometry } of lights.children) {
    const { position } = geometry.attributes, ids = geometry.index;
    for (let j = 0; j < ids.count; j += 3) {
      tri.setFromAttributeAndIndices(position, ids.getX(j), ids.getX(j + 1), ids.getX(j + 2));
      assert.ok(!deck.intersectsTriangle(tri), 'streetlight intersects the deck');
    }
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
