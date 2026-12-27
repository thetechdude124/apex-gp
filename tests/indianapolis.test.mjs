import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, project } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';

registerThree();
const THREE = await import('three');
const { camberY } = await import('../src/render/ribbons.js');
const { buildPagoda } = await import('../src/render/indianapolis/pagoda.js');
const { buildGarages } = await import('../src/render/indianapolis/garages.js');
const T = buildTrack(TRACKS.find(t => t.id === 'indianapolis'));
const P = T.pit;
const near = (got, expected, eps = 1e-6) => assert.ok(Math.abs(got - expected) < eps, got + ' vs ' + expected);
const at = s => Math.round(s / T.ds) % T.N;

test('two straightaways and two short chutes meet four banked lefts at the Speedway', () => {
  near(T.length, 4023.36);
  assert.equal(T.drs.length, 0);
  assert.equal(T.kerbL.some(Boolean) || T.kerbR.some(Boolean), false);
  for (let i = 0; i < T.N; i++) {
    const j = (i + 1) % T.N;
    near(Math.hypot(T.x[j] - T.x[i], T.y[j] - T.y[i]), T.ds, .00001);
    assert.ok(T.wallR[i] >= T.halfWidth[i] + 1);
    near(T.h[i] + camberY(T, i, T.wallL[i]), 0);
  }
  for (const [k, dir] of [[-1, 0], [0, -1], [1, 0], [0, 1]].entries()) {
    const i = at(k * T.length / 4);
    near(T.tx[i], dir[0]); near(T.ty[i], dir[1]);
    near(T.camber[i], 0); near(T.halfWidth[i], 7.62);
  }
  for (const s of [704, 1308, 2716, 3319]) {
    const i = at(s);
    near(1 / T.kappa[i], 402.336 * 2 / Math.PI, .001);
    near(T.camber[i] * 180 / Math.PI, -9.2);
    near(T.halfWidth[i], 9.144);
    assert.ok(camberY(T, i, -9) - camberY(T, i, 9) > 2.85);
  }
});

test('pit lane follows flat paving through T4, T1 and T2 and the player merges on the backstretch', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, vehicle: 'formA' }] });
  assert.ok(!race.drsEnabled);
  const { player: e } = race;
  for (let r = P.e0; r <= P.x1; r += 3) {
    const p = P.lanePos(r);
    const proj = project(T, p.x, p.y, p.i);
    near(P.rel(proj.s), r, .08);
    near(proj.d, P.lat(r), .001);
    if (r > P.e1 && r < P.x0) near(p.h, 0);
    for (const delta of [-1, 0, 1]) {
      const d = proj.d + delta;
      const surf = race.surfaceAt(proj.i, d);
      assert.ok(surf === race.surf.track || surf === race.surf.runoff);
      if (P.wall[proj.i]) assert.ok(d > P.wallD + P.wallHalf);
    }
  }
  race.place(e, P.lim0 - .1, P.laneD, P.speed);
  const input = { steer: 0, brake: 0, throttle: 0 };
  race.update(1 / 60, input);
  assert.ok(e.pit?.assisted);
  for (let k = 0; k < 900 && !race.inGarage; k++) race.update(.05, input);
  assert.ok(race.inGarage);
  near(e.pit.r, P.boxes[e.box]); near(e.pit.lat, P.boxD);
  assert.ok(race.leaveGarage('balanced'));
  for (let k = 0; k < 1100 && e.pit; k++) race.update(.05, input);
  assert.ok(e.exitLane && !e.pit);
  near(e.s, P.lim1, 1);
  const guide = race.drivingLine();
  for (let i = at(350); i <= at(1510); i++) near(guide.alpha[i], P.laneD);
  for (const s of [704, 1308]) near(T.bankAngle(at(s), guide.alpha[at(s)]), 0);
  near(T.bankAngle(at(2716), guide.alpha[at(2716)]), T.camber[at(2716)]);
  assert.ok(guide.alpha[at(1710)] < T.width / 2);
  assert.equal(P.apronZone[at(704)], 0);
});

test('the safety car rolls with the banking and returns to level below Turn 4', () => {
  const race = new Race(T, { mode: 'race', laps: 6, grid: [{ isPlayer: true, vehicle: 'formA' }] });
  race.startAt(0, 6);
  race.time = 41;
  race.netLights();
  race.order = race.entries.slice();
  const car = race.sc = { phase: 'lead', s: 704, d: 6, v: 40, t: 0, led: 0, dist: 0 };
  race.safetyCar(1 / 60);
  const i = at(car.s);
  near(car.camber, T.camber[i]);
  near(car.h, T.h[i] + camberY(T, i, car.d));
  Object.assign(car, { phase: 'restart', pitting: true, r: -704, r0: P.e0, off: 0, rt: 0 });
  race.safetyCar(1 / 60);
  near(car.camber, 0);
  near(car.h, 0);
});

test('track limits distinguish a manual pit approach from a shortcut on the apron', () => {
  const race = new Race(T, { mode: 'trial', trackLimits: 'on', grid: [{ isPlayer: true, vehicle: 'formA' }] });
  const e = race.player;
  const input = { steer: 0, brake: 0, throttle: 0 };
  for (const r of [-704, P.lim0 - 35]) {
    race.place(e, r, P.laneD, 24);
    race.update(1 / 30, input);
    assert.ok(race.pitEntryDistance(e) > 30);
    assert.ok(e.lapValid);
  }
  for (const [s, d] of [[704, P.laneD], [-704, 11.5]]) {
    race.place(e, s, d, 40);
    e.lapValid = true;
    e.limitCool = 0;
    race.update(1 / 30, input);
    assert.equal(e.lapValid, false);
  }
});

test('scoring pylon follows the race order and all team stalls stay clear at car height', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const root = new THREE.Group();
  const race = new Race(T, { mode: 'race', grid: [{ isPlayer: true, number: 7 }, { number: 44 }] });
  buildPagoda(root, T, false, race);
  buildGarages(root, T, false);
  const face = root.children.find(mesh => mesh.material?.name === 'Scoring pylon');
  const map = face.material.map, initial = map.version;
  race.time += 1;
  face.onBeforeRender();
  assert.equal(map.version, initial);
  race.order = race.entries.slice().reverse();
  race.time += 1;
  face.onBeforeRender();
  assert.equal(map.version, initial + 1);
  const garages = root.getObjectByName('Gasoline Alley');
  const stalls = P.boxes.map(r => P.pos(r, P.boxD));
  assert.equal(stalls.length, 10);
  garages.traverse(mesh => {
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      assert.ok(Number.isFinite(x + y + z));
      if (y < .08 || y > 1.5 || Math.abs(z - P.boxD) >= 1.25) continue;
      assert.ok(stalls.every(p => Math.abs(p.x - x) > 3));
    }
  });
});
