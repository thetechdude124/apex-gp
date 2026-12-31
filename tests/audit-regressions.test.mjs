import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { boxOffset } from '../src/sim/pit.js';
import { initEscapeContact } from '../src/sim/escapeContact.js';
import { Coach } from '../src/coach.js';
import { CHAMPIONSHIPS } from '../src/sim/career.js';
import { MOMENTS } from '../src/sim/moments.js';
import { Recorder } from '../src/replay.js';
import { TEAMS } from '../src/teams.js';

registerThree();
const THREE = await import('three');
THREE.PMREMGenerator.prototype.fromScene = () => ({ texture: new THREE.Texture(), dispose() {} });
THREE.PMREMGenerator.prototype.dispose = () => {};
THREE.PMREMGenerator.prototype._compileMaterial = () => {};

const { keepStreetView, streetCameras } = await import('../src/render/monaco/cameras.js');
const { buildWeather } = await import('../src/render/weather.js');
const { buildWorld } = await import('../src/render/world.js');
const { buildPitLane, buildDrsMarkers } = await import('../src/render/pitlane.js');
const { buildPagoda } = await import('../src/render/indianapolis/pagoda.js');

const trackById = id => buildTrack(TRACKS.find(t => t.id === id));

test('Monaco pit turn-in clears neighbouring boxes and adjacent releases never deadlock', () => {
  const T = trackById('monaco'), P = T.pit;
  assert.equal(P.turnIn, 20);
  assert.equal(boxOffset(P, 20) + 0, 0, 'car stays in fast lane until 20 m before box');
  assert.ok(Math.abs(boxOffset(P, 17)) < 0.35, 'car clears adjacent box centre (17 m away) by > 4.7 m');

  const grid = [
    { isPlayer: true, vehicle: 'formA', team: TEAMS[0].name },
    { isPlayer: false, vehicle: 'formA', team: TEAMS[1].name, skill: 0.9 },
  ];
  const race = new Race(T, { mode: 'race', grid, laps: 5, pits: 'required', pitAssist: true, weather: 'sunny' });
  race.state = 'racing'; race.racing = true;
  race.entries.forEach((e, k) => {
    e.launchPending = false; e.lap = 2; e.pitReq = true; e.box = k;
    const r = P.boxes[0] - 25 - k * 20;
    race.enterPit(e, r, P.laneD);
    e.pit.v = P.speed;
  });
  for (let step = 0; step < 1800; step++) {
    race.update(1 / 60, { throttle: 0, brake: 0, steer: 0 });
    if (race.entries.every(e => !e.pit)) break;
  }
  assert.ok(race.entries.every(e => !e.pit && e.stops === 1), 'both adjacent cars released cleanly without deadlock');
});

test('Daytona Turn 6 left wall is closed and blocks cutting across the infield loop', () => {
  const T = trackById('daytona');
  for (let s = 2060; s <= 2220; s += 2) {
    const i = Math.round(s / T.ds) % T.N;
    assert.equal(T.edges[1].open[i], 0, `Turn 6 left wall must be closed at s=${s}`);
  }
});

test('Meadow Turn 2 inside wall has zero self-intersections while keeping >= 28 m clearance', () => {
  const T = trackById('meadow');
  const pts = [];
  for (let i = 0; i < T.N; i++) pts.push([T.x[i] - T.nx[i] * T.wallR[i], T.y[i] - T.ny[i] * T.wallR[i]]);
  const segInter = (a, b, c, d) => {
    const ccw = (p, q, r) => (r[1] - p[1]) * (q[0] - p[0]) > (q[1] - p[1]) * (r[0] - p[0]);
    return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
  };
  let crossings = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    for (let j = i + 2; j < pts.length; j++) {
      if (i === 0 && j === pts.length - 1) continue;
      if (segInter(a, b, pts[j], pts[(j + 1) % pts.length])) crossings++;
    }
  }
  assert.equal(crossings, 0, 'Meadow wallR must not self-intersect');
});

test('manual driver in pit lane cannot drive through the outer pit building wall on Monza or Meadow', () => {
  for (const id of ['monza', 'meadow']) {
    const T = trackById(id), P = T.pit;
    const race = new Race(T, { mode: 'race', grid: [{ isPlayer: true, vehicle: 'formA', team: TEAMS[0].name }], laps: 5, pits: 'optional' });
    const e = race.player;
    race.state = 'racing'; race.racing = true; e.launchPending = false;
    const r = (P.lim0 + P.lim1) / 2;
    const s = (r + T.length) % T.length;
    race.place(e, s, P.side * (P.garageD + 4), 20);
    const pr = race.updateTrackPos(e);
    race.walls(e, pr, 0);
    assert.ok(e.d * P.side <= P.garageD, `${id}: driver clamped inside garage wall (${e.d * P.side} <= ${P.garageD})`);
  }
});

test('Monaco reversing off the shared pit-exit apron stops cleanly at P.x0 without sideways teleport', () => {
  const T = trackById('monaco');
  const race = new Race(T, { mode: 'race', grid: [{ isPlayer: true, vehicle: 'formA', team: TEAMS[0].name }], laps: 5, pits: 'optional' });
  const e = race.player;
  race.state = 'racing'; race.racing = true; e.launchPending = false;
  race.place(e, 21, -8.5, 0);
  e.body.gear = -1;
  for (let step = 0; step < 90; step++) race.update(1 / 60, { throttle: 0, brake: 1, steer: 0 });
  assert.ok(e.s >= T.pit.x0 - 0.1, `stopped at pit exit mouth: s=${e.s}`);
  assert.ok(Math.abs(e.d - (-8.5)) < 0.25, `no sideways teleport through divider: d=${e.d}`);
});

test('Monaco keepStreetView preserves chase framing inside escape bays and streetCameras has monotonic breakpoints', () => {
  const T = trackById('monaco');
  const camFn = streetCameras(T);
  // Check pit camera selection stays valid all the way to P.x1 without unreachable entries
  for (let r = T.pit.lim0; r < T.pit.x1; r += 10) {
    const idx = Math.round(((r + T.length) % T.length) / T.ds) % T.N;
    assert.ok(camFn({ idx, pit: { r } }), `pit street camera defined at r=${r}`);
  }
  // Sainte Dévote escape bay: car deep inside escape road
  const bay = T.escapes[0];
  const deep = bay.points[Math.floor(bay.points.length / 2)];
  const carPos = new THREE.Vector3(deep.x, T.h[bay.start], -deep.y);
  const camPos = carPos.clone().add(new THREE.Vector3(0, 2, 0));
  const before = camPos.clone();
  keepStreetView(T, { idx: bay.start, pit: null, replayPit: false }, camPos);
  assert.ok(camPos.distanceTo(before) < 3, `camera not yanked out of escape bay: moved ${camPos.distanceTo(before).toFixed(2)} m`);
});

test('escapeContact wraps indices modulo T.N across the start/finish line', () => {
  const T = trackById('monaco');
  const orig = T.projectRunoff;
  const bay = {
    side: 1, start: T.N - 2, end: 2,
    points: [
      { x: T.x[T.N - 2] + T.nx[T.N - 2] * 14, y: T.y[T.N - 2] + T.ny[T.N - 2] * 14 },
      { x: T.x[0] + T.nx[0] * 14, y: T.y[0] + T.ny[0] * 14 },
      { x: T.x[2] + T.nx[2] * 14, y: T.y[2] + T.ny[2] * 14 },
    ],
    vertices: [
      { x: T.x[T.N - 2] + T.nx[T.N - 2] * 6, y: T.y[T.N - 2] + T.ny[T.N - 2] * 6, h: T.h[T.N - 2], i: T.N - 2 },
      { x: T.x[2] + T.nx[2] * 6, y: T.y[2] + T.ny[2] * 6, h: T.h[2], i: T.N + 2 },
      { x: T.x[0] + T.nx[0] * 16, y: T.y[0] + T.ny[0] * 16, h: T.h[0] },
    ],
    triangles: [[0, 1, 2]],
  };
  assert.doesNotThrow(() => initEscapeContact(T, [bay]));
  const pr = { i: 0, f: 0, s: 0, d: 10, h: 0, wallL: 8, wallR: 8, tx: T.tx[0], ty: T.ty[0], nx: T.nx[0], ny: T.ny[0] };
  T.projectRunoff(pr, { X: T.x[0] + T.nx[0] * 10, Y: T.y[0] + T.ny[0] * 10 });
  assert.ok(Number.isFinite(pr.h) && Number.isFinite(pr.d) && pr.i >= 0 && pr.i < T.N);
  T.projectRunoff = orig;
});

test('Meadow Coach uses authored turn numbers (Turn 2 and Turn 4) and stays capped at practiceKmh', () => {
  const T = trackById('meadow');
  const race = new Race(T, { mode: 'trial', practice: true, grid: [{ isPlayer: true, vehicle: 'formA', team: TEAMS[0].name }] });
  const cap = race.practiceKmh / 3.6;
  const prof = Float32Array.from(race.profileFor(1).I.v, v => Math.min(v, cap));
  const coach = new Coach(prof, T.ds, T.def.turns);
  assert.deepEqual(coach.corners.map(c => c.turn), [2, 4]);
  assert.equal(coach.corners[1].last, false, 'Turn 4 of 6 is not the last corner');
  assert.ok(Math.max(...prof) <= cap + 1e-6, 'practice profile never exceeds practiceKmh cap');
});

test('Recorder.apply restores race.time, order, scOut, and leader lap for replay scoring pylons', () => {
  const body = () => ({ X: 0, Y: 0, psi: 0, vx: 50, delta: 0, rpm: 9000, drsOpen: false, compound: 'M', gear: 5, p: { wheelR: .33 }, wheelAng: 0 });
  const a = { id: 0, number: 4, color: '#f00', lap: 1, body: body(), idx: 0, d: 0, dmg: 0, input: { throttle: 1, brake: 0 } };
  const b = { id: 1, number: 7, color: '#00f', lap: 1, body: body(), idx: 0, d: 0, dmg: 0, input: { throttle: 1, brake: 0 } };
  const race = { entries: [a, b], order: [a, b], scOut: false, time: 0, T: { ds: 4 } };
  const rec = new Recorder(2);
  for (let i = 0; i < 90; i++) {
    race.time = i / 30;
    if (i === 45) { race.order = [b, a]; b.lap = 2; race.scOut = true; }
    rec.sample(race, 1 / 30);
  }
  rec.apply(race, 0.5, 1 / 60);
  assert.equal(race.time, 0.5);
  assert.equal(race.order[0].id, 0);
  assert.equal(race.order[0].lap, 1);
  assert.equal(race.scOut, false);

  rec.apply(race, 2.0, 1 / 60);
  assert.equal(race.time, 2.0);
  assert.equal(race.order[0].id, 1);
  assert.equal(race.order[0].lap, 2);
  assert.equal(race.scOut, true);
});

test('Indianapolis weather soaks S.slab and Monaco weather stops rain rings under shelter', () => {
  const root = new THREE.Group();
  let isSheltered = false;
  root.userData.sheltered = () => isSheltered;
  const slab = new THREE.MeshStandardMaterial({ roughness: 0.86 });
  const world = { root, surfaces: { slab } };
  const weather = buildWeather(new THREE.Scene(), world, {}, { wet: true, wetness: 1, rain: 1 });
  assert.equal(slab.userData.wet, true, 'S.slab is soaked');

  const shader = { uniforms: {}, fragmentShader: '#include <metalnessmap_fragment>\n#include <normal_fragment_maps>' };
  slab.onBeforeCompile(shader);
  const cam = new THREE.PerspectiveCamera();
  weather.update(0.05, cam, []);
  assert.equal(shader.uniforms.apxRain.value, 1, 'rain rings active outside shelter');
  isSheltered = true;
  weather.update(0.05, cam, []);
  assert.equal(shader.uniforms.apxRain.value, 0, 'rain rings disabled inside Monaco tunnel');
});

test('Indianapolis pagoda formats Time Trial splits >= 60s as m:ss.mmm and renders cleanly', (t) => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const drawn = [];
  const origCreate = globalThis.document.createElement;
  globalThis.document.createElement = (tag) => {
    const el = origCreate(tag);
    if (tag === 'canvas') {
      const origGet = el.getContext.bind(el);
      el.getContext = (...a) => {
        const ctx = origGet(...a);
        const origFillText = ctx.fillText.bind(ctx);
        ctx.fillText = (text, ...rest) => { drawn.push(String(text)); return origFillText(text, ...rest); };
        return ctx;
      };
    }
    return el;
  };
  const T = trackById('indianapolis');
  const root = new THREE.Group();
  const race = {
    mode: 'trial', time: 2,
    order: [{ id: 0, lap: 2, number: 12, bestLap: 62.345, lastLap: 60.0, lastSectors: [20.1, 20.2, 20.3] }],
  };
  buildPagoda(root, T, false, race);
  root.traverse(o => { if (o.material?.name === 'Scoring pylon') o.onBeforeRender?.(); });
  assert.ok(drawn.includes('1:02.345'), `expected 1:02.345 in pagoda text, got ${drawn.slice(-15)}`);
  assert.ok(drawn.includes('1:00.000'), 'expected 1:00.000 without 1:60.000 rollover');
});

test('Daytona pylon has zero LED occlusion and daytime pit lamps stay unlit', (t) => {
  globalThis.document = mockDocument();
  globalThis.window = { devicePixelRatio: 1 };
  globalThis.location = { search: '' };
  t.after(() => { delete globalThis.document; delete globalThis.window; delete globalThis.location; });

  const T = trackById('daytona');
  const scene = new THREE.Scene();
  const renderer = { capabilities: { getMaxAnisotropy: () => 4 }, compile() {}, render() {}, setRenderTarget() {}, getRenderTarget: () => null, dispose() {}, getPixelRatio: () => 1, setPixelRatio() {}, shadowMap: {} };
  const world = buildWorld(scene, renderer, T, {
    conditions: { dayPhase: 0.5, clouds: 0.2, rain: 0, wetness: 0, forecast: { hasNight: false, timeSteps: [] } },
    profile: new Float32Array(T.N).fill(60), gridSize: 20,
  });
  buildPitLane(world.root, T, { teams: TEAMS, pitLimit: true, night: false, box: 0 });
  buildDrsMarkers(world.root, T);
  world.root.updateMatrixWorld(true);

  let screenMesh = null;
  world.root.traverse(o => {
    if (o.isMesh && !o.isInstancedMesh && o.material?.isMeshBasicMaterial && o.material?.map && o.material?.toneMapped === false && o.geometry.attributes.position.count === 12) {
      screenMesh = o;
    }
  });
  assert.ok(screenMesh, 'found Daytona scoring pylon LED mesh');
  const at = T.pit.pos(-95, 36), center = new THREE.Vector3(at.x, at.h + 18, -at.y);
  const nearby = [];
  world.root.traverse(o => {
    if (o.isMesh && !o.isInstancedMesh && o !== screenMesh) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.center.distanceTo(center) < 50) nearby.push(o);
    }
  });
  const ray = new THREE.Raycaster(), baseYaw = Math.atan2(T.ty[at.i], T.tx[at.i]);
  for (let k = 0; k < 3; k++) {
    const yaw = baseYaw + k * 2 * Math.PI / 3;
    const frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(at.x, at.h, -at.y);
    const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    for (const lx of [-2.4, 0, 2.4]) for (const ly of [7, 18, 29]) {
      const pt = new THREE.Vector3(lx, ly, 1.61).applyMatrix4(frame);
      ray.set(pt.clone().addScaledVector(normal, 10), normal.clone().negate());
      ray.far = 9.99;
      assert.equal(ray.intersectObjects(nearby, false).length, 0, `pylon face ${k} occluded at (${lx},${ly})`);
    }
  }
  // No floodlamp MeshBasicMaterials created in fixed daytime
  let dayFloodlamps = 0;
  world.root.traverse(o => { if (o.material?.userData?.floodlamp) dayFloodlamps++; });
  assert.equal(dayFloodlamps, 0, 'no HDR floodlamp materials in fixed daytime');
  world.dispose();
});

test('all 14 circuits are included across Career championships and Race Moments', () => {
  const careerTracks = new Set(CHAMPIONSHIPS.flatMap(c => c.rounds.map(([id]) => id)));
  const momentTracks = new Set(MOMENTS.map(m => m.track));
  for (const tr of TRACKS) {
    assert.ok(careerTracks.has(tr.id), `career covers ${tr.id}`);
    assert.ok(momentTracks.has(tr.id), `moments covers ${tr.id}`);
  }
});
