import test from 'node:test';
import assert from 'node:assert/strict';
import { FlyCamera } from '../src/birdseye.js';
import { aiParams } from '../src/sim/difficulty.js';
import { Race } from '../src/sim/race.js';
import { buildTrack, project } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';

registerThree();
const { Group, PerspectiveCamera, Vector3 } = await import('three');
const { buildBrakingBoards } = await import('../src/render/brakingBoards.js');
const T = buildTrack(TRACKS.find(t => t.id === 'monza'));
const at = s => Math.round(s / T.ds);

test('Monza runs clockwise through the 11 GP turns, with two independent DRS zones', () => {
  assert.ok(Math.abs(T.length - 5793) < .1);
  const apex = [622, 660, 1160, 1834, 1872, 2240, 2566, 3643, 3733, 3832, 4870];
  assert.deepEqual(apex.map(s => Math.sign(T.kappa[at(s)])), [-1, 1, -1, 1, -1, -1, -1, 1, -1, 1, -1]);
  assert.ok(Math.abs(T.kappa[at(660)]) > 1 / 25);
  assert.ok(T.h[at(2220)] > T.h[at(3370)] + 9);
  assert.ok(T.h[at(3610)] > T.h[at(3370)] + 2);
  assert.deepEqual(T.sectors, [0, at(1665), at(3520)]);
  assert.equal(T.drs.length, 2);
  const [serraglio, straight] = T.drs;
  assert.ok(serraglio.detect < at(2566) && serraglio.start > at(2566) && serraglio.end < at(3643));
  assert.ok(straight.detect < at(4870) && straight.start > at(5200) && straight.end < at(622));
});

test('braking boards count down on the approach side, clear of paint and pit traffic', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new Group();
  buildBrakingBoards(root, T, { steel: {}, paint: {} }, false);
  const expected = new Map();
  for (const { at, side, max } of T.def.brakingBoards) {
    for (let n = 50; n <= max; n += 50) expected.set(at - n, side);
  }
  assert.equal(expected.size, 22);
  for (const mesh of root.children.filter(o => o.material.map)) {
    const { position, normal } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i += 4) {
      const x = (position.getX(i) + position.getX(i + 2)) / 2;
      const y = -(position.getZ(i) + position.getZ(i + 2)) / 2;
      const s = [...expected.keys()].find(m => {
        const p = T.pit.pos(m, 0);
        return Math.hypot(x - p.x, y - p.y) < 12;
      });
      assert.ok(s != null);
      const p = project(T, x, y, at(s)), side = expected.get(s);
      assert.ok(Math.abs(p.s - s) < .1 && side * p.d > T.halfWidth[at(s)] + 1.5);
      assert.ok(!T.pit.zone[at(s)] || T.pit.side !== side);
      assert.ok(normal.getX(i) * p.tx - normal.getZ(i) * p.ty < -.9);
      expected.delete(s);
    }
  }
  assert.equal(expected.size, 0);
});

test('the three pit views look at the entry, garages and exit', () => {
  for (const view of T.def.pitViews) {
    const camera = new PerspectiveCamera();
    new FlyCamera(camera, T, 0, 'pit-' + view.id);
    const [s, d, h] = view.target, p = T.pit.pos(s, d);
    const dir = new Vector3(p.x, p.h + h, -p.y).sub(camera.position).normalize();
    assert.ok(camera.getWorldDirection(new Vector3()).dot(dir) > .9999);
  }
});

test('timed dry and wet laps clear both chicanes in every class', t => {
  t.mock.method(Math, 'random', () => .5);
  for (const weather of ['dry', 'wet']) {
    for (const vehicle of ['formA', 'formB', 'proto1', 'proto2', 'falke']) {
      const grid = [{ vehicle, compound: 'M', ...aiParams(110, 5) }];
      const race = new Race(T, { mode: 'trial', weather, trackLimits: 'on', grid });
      const [car] = race.entries;
      const label = vehicle + ' ' + weather;
      for (let i = 0; i < 30 * 200 && car.lap < 2; i++) {
        race.update(1 / 30, { throttle: 0, brake: 0, steer: 0 });
        assert.ok(Math.abs(car.d) < T.halfWidth[car.idx], label + ' at ' + car.s);
      }
      assert.equal(car.lap, 2, label);
      assert.ok(car.lastLapValid && !car.impact && !race.recoveries, label);
      assert.equal(car.lastSectors.length, 3);
      assert.ok(Math.abs(car.lastSectors.reduce((a, b) => a + b) - car.lastLap) < .01);
    }
  }
});
