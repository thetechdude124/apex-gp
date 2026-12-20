import test from 'node:test';
import assert from 'node:assert/strict';
import { CameraLook, apexYaw } from '../src/cameraLook.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';

const T = buildTrack(TRACKS.find(t => t.id === 'vallmar'));
const deg = Math.PI / 180;

// A car following the line, with no steering or physics inputs to the camera.
function onLine(metres, vx = 35) {
  const i = Math.round(metres / T.ds), r = T.rl;
  const psi = Math.atan2(r.y[i + 1] - r.y[i - 1], r.x[i + 1] - r.x[i - 1]);
  return { idx: i, frac: 0, d: r.alpha[i], body: { X: r.x[i], Y: r.y[i], psi, vx } };
}

test('preview looks further at speed, follows each side of the chicane and relaxes on exit', () => {
  assert.equal(apexYaw(T, onLine(400, 80)), 0);
  assert.equal(apexYaw(T, onLine(640, 14)), 0);
  assert.ok(apexYaw(T, onLine(640, 80)) < -2 * deg);
  assert.ok(apexYaw(T, onLine(2470, 80)) > 5 * deg);
  assert.ok(apexYaw(T, onLine(2580)) < -5 * deg);
  assert.ok(Math.abs(apexYaw(T, onLine(2690))) < .1 * deg);
  const hairpin = apexYaw(T, onLine(1860, 16));
  assert.ok(hairpin >= -22 * deg && hairpin < -15 * deg);
});

test('camera ignores the racing line in pits, off track, at rest and when spun around', () => {
  const car = onLine(740);
  assert.ok(apexYaw(T, car) < 0);
  for (const change of [{ pit: {} }, { bypassU: 0 }, { exitLane: true }, { d: T.width }]) {
    assert.equal(apexYaw(T, { ...car, ...change }), 0);
  }
  for (const speed of [0, -12]) assert.equal(apexYaw(T, onLine(740, speed)), 0);
  car.body.psi += Math.PI;
  assert.equal(apexYaw(T, car), 0);
});

test('strength scales yaw, a held glance overrides it and release follows the current corner', () => {
  const look = new CameraLook();
  function drive(car, side, strength, fps = 60) {
    let yaw;
    for (let i = 0; i < fps; i++) yaw = look.update(1 / fps, T, car, side, strength);
    return yaw;
  }
  const right = onLine(740), left = onLine(2470);
  const full = drive(right, 0, 100);
  look.reset();
  assert.ok(Math.abs(drive(right, 0, 35, 30) - full * .35) < 1e-8);
  assert.equal(look.update(1 / 60, T, right, 0, 0), 0);
  const first = look.update(1 / 60, T, right, 1, 100);
  assert.ok(first > 0 && first < 40 * deg);
  assert.ok(drive(right, 1, 100) > 79 * deg);
  assert.ok(drive(left, -1, 100) < -79 * deg);
  assert.ok(Math.abs(drive(left, 0, 100) - apexYaw(T, left)) < .01 * deg);
  assert.ok(drive(right, 1, 0) > 79 * deg);
  assert.ok(Math.abs(drive(right, 0, 0)) < .01 * deg);
});
