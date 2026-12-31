import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack, project } from '../src/sim/trackgen.js';

registerThree();
const THREE = await import('three');
const { FLYBY, planFlyby, flybyCamera } = await import('../src/render/gridFlyby.js');
const { PitStopView, pitRoadCameras } = await import('../src/render/pitCameras.js');

test('planFlyby and flybyCamera stay inside walls and pit dividers across narrow and banked circuits', () => {
  for (const id of ['monaco', 'indianapolis', 'daytona', 'monza', 'meadow']) {
    const T = buildTrack(TRACKS.find(t => t.id === id));
    const gridS = (T.length - 16) % T.length;
    const i = Math.round(gridS / T.ds) % T.N;
    const d0 = -1.8;
    const car = new THREE.Vector3(T.x[i] + T.nx[i] * d0, T.h[i], -(T.y[i] + T.ny[i] * d0));
    const yaw = Math.atan2(T.ty[i], T.tx[i]);
    const rival = new THREE.Vector3(car.x + T.tx[i] * 8, car.y, car.z - T.ty[i] * 8);
    const shot = planFlyby(T, { idx: i }, car, yaw, [rival], new THREE.Vector3(0.4, 0.7, 0.5).normalize());
    assert.ok(shot && Number.isFinite(shot.cost), id);
    const cam = new THREE.PerspectiveCamera();
    for (let t = 0; t <= FLYBY; t += 0.5) {
      flybyCamera(T, { idx: i }, car, yaw, shot, t, cam);
      assert.ok(cam.position.toArray().every(Number.isFinite), `${id} t=${t}`);
      const p = project(T, cam.position.x, -cam.position.z, i);
      assert.ok(p.d <= p.wallL - 1.25 && p.d >= 1.25 - p.wallR, `${id} wall margin at t=${t}: d=${p.d}`);
    }
  }
});

test('PitStopView sweeps smoothly from chase distance and cuts immediately from onboard or trackside', () => {
  const view = new PitStopView();
  const car = new THREE.Vector3(10, 0, -20);
  const out = new THREE.Vector3();

  // Chase camera (8 m behind): sweeps gradually toward front three-quarter on the lane side (+1)
  view.begin(car, 0, 1, new THREE.Vector3(2, 2, -20));
  assert.equal(view.k, 0);
  view.place(car, 0, 0.016, out);
  assert.ok(out.x < car.x, 'starts behind car while sweeping');
  for (let i = 0; i < 200; i++) view.place(car, 0, 0.05, out);
  assert.ok(Math.abs((out.x - car.x) - 6.6) < 0.05, 'settles ahead of car');
  assert.ok(Math.abs((out.z - car.z) - (-5)) < 0.05, 'settles on +1 lane side');
  assert.ok(Math.abs((out.y - car.y) - 2.3) < 0.05);

  // Onboard camera (< 4 m): cuts immediately to final framing on -1 lane side
  view.begin(car, 0, -1, new THREE.Vector3(10, 1, -20));
  assert.equal(view.k, 1);
  view.place(car, 0, 0.016, out);
  assert.ok(Math.abs((out.x - car.x) - 6.6) < 0.01);
  assert.ok(Math.abs((out.z - car.z) - 5) < 0.01, 'mirrors side for -1 lane');

  // Far trackside camera (> 14 m): cuts immediately
  view.begin(car, 0, 1, new THREE.Vector3(60, 10, -20));
  assert.equal(view.k, 1);
});

test('pitRoadCameras works for circuits with dividerAt (Daytona) and wallD fallback (Indianapolis, Meadow)', () => {
  for (const id of ['daytona', 'indianapolis', 'meadow']) {
    const T = buildTrack(TRACKS.find(t => t.id === id));
    const P = T.pit;
    const camFn = pitRoadCameras(T);
    const midR = (P.nose0 + P.nose1) / 2;
    const midIdx = Math.round(((midR + T.length) % T.length) / T.ds) % T.N;

    // Outside pit wall range -> null
    assert.equal(camFn({ idx: Math.round(((P.nose1 + 60) % T.length) / T.ds), d: P.side * P.laneD }), null, `${id} outside range`);

    // On racing surface beside pit wall -> null
    assert.equal(camFn({ idx: midIdx, d: 0 }), null, `${id} on track`);

    // Assisted pit car -> active shot with finite position
    const pitShot = camFn({ idx: midIdx, d: P.side * P.laneD, pit: { r: midR } });
    assert.ok(pitShot && pitShot.p.toArray().every(Number.isFinite), `${id} assisted pit`);

    // Replay car in pits -> active shot
    const replayShot = camFn({ idx: midIdx, d: 0, replayPit: true });
    assert.ok(replayShot, `${id} replay pit`);

    // Manual driver past divider -> active shot
    const divider = P.dividerAt ? P.dividerAt(midR) : P.wallD;
    const manualShot = camFn({ idx: midIdx, d: P.side * (divider + 2) });
    assert.ok(manualShot, `${id} manual driver in pit lane`);
  }
});
