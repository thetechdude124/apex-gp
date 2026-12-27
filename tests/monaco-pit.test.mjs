import test from 'node:test';
import assert from 'node:assert/strict';
import { AIDriver } from '../src/sim/ai.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { monaco } from '../src/sim/track_monaco.js';
import { TEAMS } from '../src/teams.js';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { FlyCamera } from '../src/birdseye.js';

const T = buildTrack(monaco), P = T.pit;
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.h - q.h);

test('both sides of the Rascasse fork and Sainte Dévote merge join the street without a step', () => {
  for (const [r, sign] of [[P.e0, 1], [P.entryEnd, -1], [P.x0, -1], [P.x1, 1]]) {
    const i = Math.round((r < 0 ? T.length + r : r) / T.ds);
    const point = P.pos(r, -T.edges[-1].paved[i]);
    assert.ok(dist(point, P.lanePos(r, sign * P.laneHalf)) < .001, r);
  }
  for (const r of [P.entryEnd, P.lim0, P.lim1, P.x0]) {
    for (const side of [-3, 0, 3]) {
      assert.ok(dist(P.lanePos(r - .01, side), P.lanePos(r + .01, side)) < .035, r);
    }
  }
  assert.equal(P.boxes.length, 10);
  assert.equal(P.boxSide, 1);
  assert.equal(P.side, -1);
  for (const r of P.boxes) {
    assert.ok(P.boxD < P.laneD - 4 && P.boxD > P.dividerAt(r) + 3.5);
    assert.ok(r > P.lim0 + 28 && r < P.lim1 - 28);
  }
  const line = P.exitLine();
  for (let i = Math.ceil(P.lim1/T.ds); i*T.ds < P.x1; i++) {
    const { x, y, h } = P.lanePos(i*T.ds);
    assert.ok(Math.hypot(line.x[i]-x, line.y[i]-y, line.h[i]-h) < .001);
  }
});

function session(vehicle, weather) {
  const grid = [{ isPlayer: true, team: TEAMS[0].name, vehicle }];
  const race = new Race(T, { mode: 'race', grid, weather, laps: 5, pits: 'optional', trackLimits: 'on' });
  const e = race.player;
  race.state = 'racing'; race.racing = true;
  e.launchPending = false; e.lap = 2; e.pitReq = true;
  return { race, e, b: e.body };
}

test('the two edges of the oblique entry stay on the pit side of the divider', () => {
  const { race, e, b } = session('formA', 'dry');
  for (const side of [-1.6, 1.6]) {
    race.place(e, P.e0, -P.edgeD, 10);
    for (let r = P.e0; r < P.lim0; r += .5) {
      const a = P.lanePos(r, side), next = P.lanePos(r+.2, side);
      b.setPose(a.x, a.y, Math.atan2(next.y-a.y, next.x-a.x), 10);
      const road = race.updateTrackPos(e);
      race.walls(e, road, 0);
      assert.ok(Math.hypot(b.X-a.x,b.Y-a.y) < .001, 'unexpected wall at ' + r);
      if (r > P.entryEnd) {
        assert.ok(e.bypassU != null && race.pitEntryDistance(e) > 0);
        assert.ok(Math.abs(P.rel(e.s)-r) < .01, 'timing jump at ' + r);
      }
    }
  }
});

test('remote cars keep the elevation of their road on each side of the divider', () => {
  const { race, e, b } = session('formA', 'dry');
  e.remote = true;
  for (const r of [-369, -341, -295, -252, 75, 152, 201, 229, 250]) {
    e.net = { idx: Math.floor((r < 0 ? T.length+r : r) / T.ds) };
    for (const lane of [true, false]) {
      const p = lane ? P.lanePos(r, 1.4) : P.pos(r, -3);
      e.idx = e.net.idx;
      b.setPose(p.x, p.y, 0, 20);
      race.updateTrackPos(e);
      assert.equal(e.bypassU != null || e.exitLane, lane);
      assert.ok(Math.abs(e.h-p.h) < .015, 'height at ' + r);
    }
  }
});

test('a disconnected car rejoins on the racing side of the divider under AI control', () => {
  for (const r of [-330, 175]) {
    const { race, e, b } = session('formA', 'dry');
    const p = P.lanePos(r);
    e.remote = true;
    e.net = { idx: Math.floor((r < 0 ? T.length+r : r) / T.ds) };
    e.idx = e.net.idx;
    b.setPose(p.x, p.y, 0, 20);
    race.updateTrackPos(e);
    assert.ok(e.bypassU != null || e.exitLane);
    race.takeOver(e, { skill: .92 });
    assert.ok(!e.remote && e.ai && e.ghost && e.bypassU == null && !e.exitLane);
    assert.ok(Math.abs(e.d) < T.halfWidth[e.idx]);
  }
});

// Only steer the approach and the exit. Between the two signs the assist
// must visit the exact stall at which the crew and yellow tyre marks sit.
test('manual approach, assisted service and player-driven pit exit stay on the separate roadway', () => {
  const { race, e, b } = session('formA','dry');
  race.place(e, P.e0-8, P.entryTarget(P.e0-8), 11);
  let entered = false, stopped = false, released = false;
  for (let i = 0; i < 65*60 && P.rel(e.s) < P.x1; i++) {
    const r = P.rel(e.s), v = b.speed();
    const look = r + (r < P.lim0 ? 4.5 : 8);
    const aim = look < P.e0 ? P.pos(look,P.entryTarget(look)) : P.lanePos(look);
    const dx = aim.x - b.X, dy = aim.y - b.Y;
    const curve = 2*(dy*Math.cos(b.psi) - dx*Math.sin(b.psi))/(dx*dx + dy*dy);
    const steer = Math.atan(curve*(b.p.L + v*v*.00045))/b.p.steerMax;
    const target = r < -326 ? 10 : r < 70 ? 15 : 18;
    race.update(1/60, { steer, throttle: v < target ? .4 : 0, brake: v > target+1 ? .2 : 0 });
    const s = P.rel(e.s);
    assert.ok(s >= r-.01 && s < r+.75, 'continuous timing at ' + r);
    if (e.pit && !entered) {
      assert.ok(Math.abs(s-P.lim0) < .5 && e.pit.limiter);
      entered = true;
    }
    if (e.pit?.phase === 'stop') {
      const p = P.pos(P.boxes[e.box], -P.boxD);
      assert.ok(Math.hypot(b.X-p.x,b.Y-p.y) < .01);
      stopped = true;
    }
    if (e.exitLane && !released) {
      assert.ok(Math.abs(s-P.lim1) < .5);
      released = true;
    }
    if (s > P.lim1+1 && s < P.x0) {
      assert.ok(e.exitLane && Math.abs(e.h - P.lanePos(s).h) < .03);
      assert.ok(Math.abs(e.d + P.lat(s)) < 1.5, 'exit lane at ' + s);
    }
  }
  assert.ok(entered && stopped && released && e.stops === 1 && e.s >= P.x1);
  assert.ok(!e.impact && !e.limits && !e.penalty && !race.recoveries);
});

test('wet GT and dry formula opponents can peel off after Rascasse and rejoin the climb', t => {
  t.mock.method(Math, 'random', () => .5);
  for (const [vehicle,weather] of [['formA','dry'],['falke','wet']]) {
    const { race,e,b } = session(vehicle,weather);
    e.autopilot = true;
    e.ai = new AIDriver(e,race,{ skill: .97, consistency: 1 });
    const r = -T.def.trialRollBack;
    race.place(e,r,P.entryTarget(r),24);
    for (let k = 0; k < 80*30 && P.rel(e.s) < 480; k++) {
      race.update(1/30,{ steer: 0, brake: 0, throttle: 0 });
      if (e.pit?.limiter) assert.ok(b.speed() <= P.speed + .001);
    }
    assert.ok(e.stops === 1 && e.s >= 480 && !e.pit && !e.impact && !race.recoveries, vehicle);
  }
});

test('the garage, barriers and timing gantries leave a paved and unobstructed fast lane', async () => {
  registerThree();
  const original = globalThis.document;
  globalThis.document = mockDocument();
  try {
    const { buildMonacoPits } = await import('../src/render/monaco/pits.js');
    const { Group, PerspectiveCamera, Vector3, Raycaster } = await import('three');
    const root = new Group();
    buildMonacoPits(root,T,true,false,TEAMS);
    for (const obj of root.children) {
      for (const attr of Object.values(obj.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
    }
    assert.deepEqual(T.def.pitViews.map(v => v.id), ['entry', 'boxes', 'exit']);
    for (const view of T.def.pitViews) {
      const eye = new PerspectiveCamera();
      new FlyCamera(eye, T, 0, 'pit-' + view.id);
      const [r, d, h] = view.target, p = P.pos(r, d);
      const to = new Vector3(p.x, p.h+h, -p.y).sub(eye.position);
      const ray = new Raycaster(eye.position, eye.getWorldDirection(new Vector3()), 0, to.length() - .15);
      assert.ok(ray.ray.direction.dot(to.normalize()) > .9999);
      assert.equal(ray.intersectObjects(root.children).length, 0, view.id + ' view obstructed');
    }
    for (const r of [P.entryEnd+2,-350,-305,-285,-270,P.lim0,...P.boxes,P.lim1,102,116,124,142,185,210,240,P.x0-2]) {
      for (const side of [-1.2,1.2]) {
        const p = P.lanePos(r,side);
        const origin = new Vector3(p.x,p.h+2.25,-p.y);
        const ray = new Raycaster(origin,new Vector3(0,-1,0),0,2.5);
        const [first] = ray.intersectObjects(root.children);
        assert.ok(first && Math.abs(first.point.y-p.h) < .03, 'clearance at ' + r);
      }
    }
  } finally {
    if (original == null) delete globalThis.document;
    else globalThis.document = original;
  }
});
