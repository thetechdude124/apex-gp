import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../vendor/three/build/three.module.js';
import { FlyCamera, supportsBirdsEye } from '../src/birdseye.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';

const track = { x: [0, 300], y: [0, 1200], h: [0, 87], tx: [1, 0], ty: [0, 1] };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);

test('only local time trials and races can open the inspection camera', () => {
  for (const mode of ['trial', 'race']) {
    const session = { mode, player: { finishedAt: null } };
    assert.ok(supportsBirdsEye(session, {}));
    assert.ok(!supportsBirdsEye(session, { net: {} }));
    assert.ok(!supportsBirdsEye({ ...session, player: { finishedAt: 100 } }, {}));
  }
  assert.ok(!supportsBirdsEye({ mode: 'trial', quali: { done: false }, player: {} }, {}));
  assert.ok(!supportsBirdsEye({ mode: 'practice', player: {} }, {}));
  assert.ok(!supportsBirdsEye(null, {}));
});

test('every circuit supports overhead entry and jumps in both single-player modes', () => {
  for (const def of TRACKS) {
    const t = buildTrack(def);
    for (const mode of ['trial', 'race']) {
      const opts = { mode, grid: [{ isPlayer: true, vehicle: 'f1', team: 'Test' }] };
      const race = new Race(t, opts);
      assert.ok(supportsBirdsEye(race, opts), def.id);
      const camera = new PerspectiveCamera();
      const flight = new FlyCamera(camera, race.T, race.player.idx);
      const height = camera.position.y - t.h[race.player.idx];
      assert.ok(height > 0 && flight.overhead, def.id);
      for (const i of [0, Math.floor(t.N / 2), t.N - 1]) {
        flight.jump(i);
        near(camera.position.x, t.x[i]);
        near(camera.position.z, -t.y[i]);
        near(camera.position.y, t.h[i] + height);
        near(camera.getWorldDirection(new Vector3()).y, -1);
      }
    }
  }
});

test('flight follows heading, keeps level when looking down and can move freely in height', () => {
  const camera = new PerspectiveCamera();
  const flight = new FlyCamera(camera, track, 0);
  const start = camera.position.clone();
  flight.look(0, 0.4);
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
