import test from 'node:test';
import assert from 'node:assert/strict';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { monza } from '../src/sim/track_monza.js';
import { mockDocument } from './canvas-mock.mjs';
import { registerThree } from './three-loader.mjs';

const T = buildTrack(monza), P = T.pit;
const at = s => Math.round(((T.length + s) % T.length) / T.ds) % T.N;
const idle = { steer: 0, throttle: 0, brake: 0 };
function raceAt(vehicle, weather) {
  const race = new Race(T, { laps: 5, pits: 'required', weather, grid: [{ isPlayer: true, vehicle }] });
  race.racing = true;
  race.state = 'racing';
  Object.assign(race.player, { launchPending: false, lap: 2, pitReq: true });
  return race;
}

test('Monza reserves a continuous paved route between the two ends of the pit wall', () => {
  assert.equal(P.side, -1);
  assert.equal(P.boxes.length, 10);
  assert.ok(P.lim1 < P.nose1 && P.nose1 < P.mergeStart && P.mergeStart < P.x1);
  const edge = T.edges[P.side];
  for (let i = 0; i < T.N; i++) {
    const r = P.rel(i * T.ds);
    if (r < P.e0 || r > P.x1) continue;
    assert.ok(edge.paved[i] >= P.outerLine(r, T.halfWidth[i]) + .6, 'paint at ' + r);
    assert.ok(edge.paved[i] >= P.lat(r) + 1.5, 'wheel at ' + r);
    if (P.wall[i]) {
      assert.ok(T.halfWidth[i] < P.wallD - P.wallHalf);
      assert.ok(P.wallD + P.wallHalf < P.lat(r) - P.laneHalf);
    }
  }
  for (const box of P.boxes) assert.ok(edge.paved[at(box)] >= P.garageD);
  assert.ok(P.lat(P.x1) < T.halfWidth[at(P.x1)] - 1);
});

// Drive the two tapers through the tyres, using only the targets that
// the player can follow. Assist must start and finish at the two gates.
test('Monza entry, service and merge work in a dry single seater and a wet GT', () => {
  for (const [vehicle, weather, box] of [['formA', 'dry', 0], ['falke', 'wet', 9]]) {
    const race = raceAt(vehicle, weather), e = race.player, b = e.body;
    const start = P.e0 - 125, speed = weather === 'wet' ? 52 : 72;
    e.box = box;
    race.place(e, start, P.entryTarget(start), speed);
    function drive(x, y) {
      const dx = x - b.X, dy = y - b.Y;
      const k = 2 * (dy * Math.cos(b.psi) - dx * Math.sin(b.psi)) / (dx * dx + dy * dy);
      const steer = Math.atan(k * (b.p.L + b.speed() ** 2 * .00045)) / b.p.steerMax;
      race.update(1 / 60, { steer, throttle: 1, brake: 0 });
      assert.ok(!e.impact && !e.surfF.drag && !e.surfR.drag && !e.limits, vehicle + ' at ' + e.s);
    }
    const look = () => Math.max(12, b.speed() * .4);
    for (let i = 0; !e.pit && i < 1500; i++) {
      const r = P.rel(e.s) + look();
      const target = P.pos(r, P.entryTarget(r));
      drive(target.x, target.y);
    }
    assert.ok(e.pit?.assisted && e.pit.stop && Math.abs(e.pit.r - P.lim0) < .4);
    assert.ok(b.speed() <= P.speed + .1);
    for (let i = 0; e.pit && i < 2400; i++) race.update(1 / 60, idle);
    assert.equal(e.stops, 1);
    assert.equal(e.lap, 3);
    assert.ok(!e.pit && e.exitLane && Math.abs(e.s - P.lim1) < .4);
    assert.ok(Math.abs(e.d + P.laneD) < .01);
    assert.ok(Math.abs(b.speed() - P.speed) < .1);
    while (e.exitLane && race.time < 60) {
      const line = race.drivingLine(), i = at(e.s + look());
      drive(line.x[i], line.y[i]);
    }
    assert.ok(e.s >= P.guideEnd && Math.abs(e.d) + 1 < T.halfWidth[e.idx]);
    assert.equal(race.drivingLine(), T.rl);
  }
});

test('a rival called in before Alboreto reaches its box and rejoins before Rettifilo', t => {
  t.mock.method(Math, 'random', () => .5);
  const race = raceAt('formA', 'dry'), e = race.player;
  e.autopilot = true;
  e.ai = new AIDriver(e, race, { skill: .96, aggression: .5, consistency: 1 });
  race.place(e, -1200, T.rl.alpha[at(-1200)], 74);
  for (let i = 0; i < 60 * 65 && (e.lap < 3 || e.s < P.guideEnd); i++) {
    race.update(1 / 60, idle);
    if (P.wall[e.idx]) assert.ok(-e.d > P.wallD + P.wallHalf + 1, 'wrong side at ' + e.s);
  }
  assert.equal(e.stops, 1);
  assert.equal(e.impact, 0);
  assert.ok(!e.pit && e.s >= P.guideEnd && Math.abs(e.d) < T.halfWidth[e.idx]);
});

test('Monza pit gantries span the stripes and clear the fast lane and inspection views', async t => {
  registerThree();
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const { Group, Raycaster, Vector3 } = await import('three');
  const { buildPitLane } = await import('../src/render/pitlane.js');
  const root = new Group(), ray = new Raycaster(), meshes = [];
  buildPitLane(root, T);
  root.updateMatrixWorld();
  root.traverseVisible(obj => { if (obj.isMesh) meshes.push(obj); });
  ray.far = 8;
  for (const gate of [P.lim0, P.lim1]) {
    const p = P.lanePos(gate + .25);
    ray.ray.origin.set(p.x, p.h + 1, -p.y);
    ray.ray.direction.set(0, -1, 0);
    const stripe = ray.intersectObjects(meshes, false)[0];
    assert.ok(stripe && Math.abs(stripe.distance - 1) < .02);
    const color = stripe.object.geometry.attributes.color;
    assert.equal(color.getY(stripe.face.a) > color.getX(stripe.face.a), gate === P.lim1);
    for (const y of [1, 5.45]) {
      const a = P.lanePos(gate - 4);
      ray.ray.origin.set(a.x, a.h + y, -a.y);
      ray.ray.direction.set(T.tx[a.i], 0, -T.ty[a.i]);
      assert.equal(ray.intersectObjects(meshes, false).length > 0, y > 5);
    }
  }
  const world = ([s, d, h]) => {
    const p = P.pos(s, d);
    return new Vector3(p.x, p.h + h, -p.y);
  };
  for (const view of T.def.pitViews) {
    const eye = world(view.eye), direction = world(view.target).sub(eye);
    ray.far = direction.length() - .1;
    ray.set(eye, direction.normalize());
    assert.equal(ray.intersectObjects(meshes, false).length, 0, view.label);
  }
});
