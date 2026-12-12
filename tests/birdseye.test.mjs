import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../vendor/three/build/three.module.js';
import { FlyCamera } from '../src/birdseye.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { hallbergVariants } from '../src/sim/track_hallberg.js';
import { STRIP } from '../src/sim/kerbs.js';

const track = { x: [0, 300], y: [0, 1200], h: [0, 87], tx: [1, 0], ty: [0, 1] };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);

test('the full-circuit view fits Hallberg in both landscape and portrait', () => {
  const T = buildTrack(hallbergVariants[2]);
  for (const aspect of [16 / 9, 9 / 16]) {
    const camera = new PerspectiveCamera(60, aspect, 0.1, 30000);
    const flight = new FlyCamera(camera, T, 0, 'overview');
    assert.ok(flight.overhead);
    camera.updateMatrixWorld();
    for (let i = 0; i < T.N; i++) {
      const p = new Vector3(T.x[i], T.h[i], -T.y[i]).project(camera);
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) < 0.86 && Math.abs(p.z) < 1);
    }
  }
});

test('kerb links point at the crown of each Hallberg profile', () => {
  const T = buildTrack(hallbergVariants[2]);
  for (const { turn, start, end, side, profile } of T.def.antiCuts) {
    const camera = new PerspectiveCamera();
    const flight = new FlyCamera(camera, T, 0, 't' + turn);
    const p = T.pit.pos((start + end) / 2, side * (T.width / 2 + STRIP + profile.width / 2));
    const direction = new Vector3(p.x, p.h + profile.height, -p.y).sub(camera.position).normalize();
    near(camera.getWorldDirection(new Vector3()).dot(direction), 1);
    flight.overview();
    assert.ok(flight.overhead);
  }
});

test('flight follows heading, keeps level when looking down and can move freely in height', () => {
  const camera = new PerspectiveCamera();
  const flight = new FlyCamera(camera, track, 0);
  const start = camera.position.clone();
  flight.look(0, -0.4);
  const pitch = flight.pitch;
  flight.toggleOverhead();
  near(camera.getWorldDirection(new Vector3()).y, -1);
  flight.move(0.5, new Set(['KeyW']));
  near(camera.position.x - start.x, flight.speed / 2);
  near(camera.position.y, start.y);
  flight.look(Math.PI / 2, 0);
  flight.move(1, new Set(['KeyW']));
  near(camera.position.z - start.z, flight.speed);
  flight.move(2, new Set(['KeyQ']));
  assert.ok(camera.position.y < 0);
  flight.move(2, new Set(['KeyE']));
  near(camera.position.y, start.y);
  flight.toggleOverhead();
  near(flight.pitch, pitch);
});

test('speed is frame-rate independent and diagonal travel is normalized', () => {
  const camera = new PerspectiveCamera();
  const flight = new FlyCamera(camera, track, 0);
  const start = camera.position.clone();
  const keys = new Set(['KeyS', 'KeyA', 'KeyE', 'ShiftRight']);
  flight.move(1, keys);
  const end = camera.position.clone();
  near(start.distanceTo(end), flight.speed * 5);
  flight.jump(0);
  for (let i = 0; i < 120; i++) flight.move(1 / 120, keys);
  near(camera.position.distanceTo(end), 0);
  flight.changeSpeed(0);
  assert.ok(flight.speed > 0);
  flight.changeSpeed(Infinity);
  assert.ok(Number.isFinite(flight.speed));
});

test('map jumps use local road elevation and keep an overhead view above the chosen point', () => {
  const camera = new PerspectiveCamera();
  const flight = new FlyCamera(camera, track, 0);
  const height = camera.position.y;
  flight.jump(1, true);
  near(camera.position.x, track.x[1]);
  near(camera.position.z, -track.y[1]);
  near(camera.position.y, height + track.h[1]);
  near(camera.getWorldDirection(new Vector3()).y, -1);
  flight.move(1, new Set(['KeyD']));
  near(camera.position.x, track.x[1] + flight.speed);
});

test('view links restore position and direction and malformed poses fall back to the start', () => {
  const flight = new FlyCamera(new PerspectiveCamera(), track, 1);
  flight.move(1.35, new Set(['KeyW', 'KeyD']));
  flight.look(2.1234567, 0.25);
  const restored = new FlyCamera(new PerspectiveCamera(), track, 0, flight.pose());
  near(restored.camera.position.distanceTo(flight.camera.position), 0);
  near(restored.camera.quaternion.angleTo(flight.camera.quaternion), 0);
  const start = new FlyCamera(new PerspectiveCamera(), track, 0);
  for (const pose of ['0,1,2', '1,,3,4,5', '1,2,3,4,NaN', '1,2,3,Infinity,5']) {
    assert.equal(new FlyCamera(new PerspectiveCamera(), track, 0, pose).pose(), start.pose());
  }
});

test('leaving flight restores the driving camera while preserving window resizes', () => {
  const camera = new PerspectiveCamera(73, 1.6, 0.3, 30000);
  camera.position.set(37, 9, -202);
  camera.rotation.set(0.1, 1.2, -0.07);
  camera.up.set(0, 0.99, 0.1).normalize();
  const original = camera.clone();
  const flight = new FlyCamera(camera, track, 1);
  flight.move(5, new Set(['KeyA']));
  camera.aspect = 2;
  flight.restore();
  original.aspect = 2;
  original.updateProjectionMatrix();
  assert.deepEqual(camera.position, original.position);
  assert.ok(camera.quaternion.equals(original.quaternion));
  assert.equal(camera.rotation.order, original.rotation.order);
  assert.deepEqual(camera.up, original.up);
  assert.deepEqual(camera.projectionMatrix, original.projectionMatrix);
});
