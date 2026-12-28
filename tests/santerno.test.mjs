import test from 'node:test';
import assert from 'node:assert/strict';
import { santerno } from '../src/sim/track_santerno.js';
import { profiles, peak } from '../src/sim/santerno_surface.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';

const T = buildTrack(santerno);
const at = s => Math.round(s / T.ds);
const idle = { throttle: 0, brake: 0, steer: 0 };
const grid = vehicle => [{ isPlayer: true, team: 'Apex', vehicle }];

test('Santerno orders both verges and sweeps the barriers without folding across the traps', () => {
  assert.equal(T.halfWidth[0], 7.5);
  assert.ok(T.halfWidth[at(3375)] < 5.02);
  assert.ok(T.camber[at(1708)] < -0.05 && T.camber[at(2740)] > 0.04);
  for (const side of [-1, 1]) {
    const { wall, gravel, paved, distance, kerb, shiftX, shiftY } = T.edges[side];
    assert.equal(wall, side > 0 ? T.wallL : T.wallR);
    const point = i => [
      T.x[i] + T.nx[i] * side * wall[i] + (shiftX?.[i] || 0),
      T.y[i] + T.ny[i] * side * wall[i] + (shiftY?.[i] || 0),
    ];
    for (let i = 0; i < T.N; i++) {
      const w = T.halfWidth[i], j = (i + 1) % T.N;
      assert.ok(w < paved[i] && paved[i] <= gravel[i] && gravel[i] <= wall[i]);
      assert.ok(Math.abs(T.rl.alpha[i]) <= w - 1);
      if (j) assert.ok(distance[j] > distance[i]);
      if (kerb[i]) {
        const width = profiles[kerb[i]].section.at(-1)[0];
        assert.ok(paved[i] >= w + width && paved[j] >= T.halfWidth[j] + width);
      }
      const [x, y] = point(i), [u, v] = point(j);
      assert.ok((u - x) * T.tx[i] + (v - y) * T.ty[i] > 0, `wall reversed at ${i * T.ds}`);
      // Even where the mesh fans out, the collision point lies on the same fence.
      if (shiftX?.[i]) assert.ok(Math.abs((u - x) * shiftY[i] - (v - y) * shiftX[i]) < 0.001);
    }
  }
});

test('Santerno wet and dry tyre compounds see the painted edges, gravel and grass at their interpolated boundaries', () => {
  for (const weather of ['dry', 'wet']) {
    const race = new Race(T, { mode: 'trial', weather, grid: grid('formA') });
    const S = weather === 'wet' ? SURF_WET : SURF;
    const surface = (m, side, x) => race.surfaceAt(at(m), side * (T.halfWidth[at(m)] + x));
    assert.equal(surface(696, 1, -0.03), S.track);
    assert.equal(surface(696, 1, 1.3), S.kerbHigh);
    assert.equal(surface(696, 1, 2), S.runoff);
    assert.equal(surface(696, 1, 5), S.grass);
    assert.equal(surface(1710, 1, 0.8), S.kerb);
    assert.equal(surface(2810, 1, 1.6), S.kerbExit);
    assert.equal(surface(3358, -1, 0.8), S.kerb);
    assert.equal(surface(3358, -1, 1.7), S.sausage);
    assert.equal(surface(3390, 1, 1.7), S.sausage);
    assert.equal(surface(4080, -1, 0.6), S.kerbFlat);
    assert.equal(race.surfaceAt(0, -T.pit.laneD), S.runoff);
    for (const [s, side] of [[691, -1], [1468, 1], [2820, 1], [4155, -1]]) {
      const i = at(s), a = T.edges[side].paved;
      const edge = (a[i] + a[i + 1]) / 2;
      assert.equal(race.surfaceAt(i, side * (edge - 0.01), 0.5), S.runoff);
      assert.equal(race.surfaceAt(i, side * (edge + 0.01), 0.5), S.gravel);
    }
  }
});

test('Santerno front and rear axles independently climb the 3D kerbs on both sides', () => {
  const race = new Race(T, { mode: 'trial', grid: grid('formA') });
  const e = race.player;
  for (const [s, side] of [[696, 1], [758, -1]]) {
    const i = at(s), edge = T.edges[side], pitch = profiles[edge.kerb[i]].pitch;
    const m = Math.ceil(edge.distance[i] / pitch) * pitch;
    const d = f => side * (T.halfWidth[i] * (1 - f) + T.halfWidth[i + 1] * f + 1.59);
    for (const [phase, h] of [[0, 0.086], [peak, 0.132], [1, 0.086]]) {
      const f = (m + phase * pitch - edge.distance[i]) / (edge.distance[i + 1] - edge.distance[i]);
      assert.ok(f >= 0 && f < 1);
      assert.ok(Math.abs(T.contactHeight(T, i, f, d(f)) - h) < 1e-7);
    }
    e.frac = 0.5;
    const tyre = race.axleSurface(e, 'bF', i, d(0.5) - side * 0.8);
    assert.ok(tyre.roll * side > 0 && tyre.h >= 0.043 && tyre.h <= 0.066);
  }
  e.frac = 0;
  const i = at(3344), d = -T.halfWidth[i] - 0.6;
  assert.equal(race.axleSurface(e, 'bR', i, d, -1.6).kerb, 0);
  assert.ok(race.axleSurface(e, 'bF', i, d, 1.6).h > 0);
  for (const [s, side, x, min] of [[316, 1, 1.51, .061], [1785, -1, 1.97, .058]]) {
    const j = at(s);
    assert.ok(T.contactHeight(T, j, 0, side * (T.halfWidth[j] + x)) > min);
  }
});

test('Piratella and both upper chicane humps push a climbing wheel back towards the circuit', t => {
  t.mock.method(Math, 'random', () => .5); // remove the random vibration force
  for (const weather of ['dry', 'wet']) for (const [s, side] of [[2330, 1], [3358, -1], [3390, 1]]) {
    const race = new Race(T, { mode: 'trial', weather, grid: grid('formA') });
    const e = race.player, i = at(s), w = T.halfWidth[i];
    assert.ok(Math.abs(T.contactHeight(T, i, 0, side * (w + 1.64)) - .24) < 1e-7);
    race.place(e, i * T.ds, side * (w + 1.42 - .8), 42);
    race.substep(SUBSTEP, idle);
    assert.equal(e.surfF.kerb, 2);
    assert.ok(e.body.vy * side < -.01, 'lateral reaction at ' + s);
    assert.equal(race.axleSurface(e, 'bF', i, side * (w - .4)).kerbSlope, 0);
  }
});

test('Santerno pit service crosses the timing line and returns control under the exit lights', () => {
  const race = new Race(T, { mode: 'race', laps: 5, pits: 'on', grid: grid('formA') });
  const e = race.player, P = T.pit;
  assert.equal(P.side, -1);
  race.start();
  for (let k = 0; k < 900 && !race.racing; k++) race.update(1 / 60, idle);
  race.place(e, T.length + P.e0 + 8, -5, 55);
  e.lap = 2;
  e.pitReq = true;
  race.update(1 / 60, { ...idle, throttle: 0.5 });
  assert.equal(e.pit, null, 'no takeover at the turn-off');
  race.place(e, P.lim0 - 1, P.side * P.laneD, P.speed - 1);
  for (let k = 0; !e.pit && k < 8; k++) race.update(1 / 60, idle);
  assert.ok(e.pit?.stop);
  for (let k = 0; k < 4000 && e.pit; k++) race.update(1 / 60, idle);
  assert.equal(e.stops, 1);
  assert.equal(e.pit, null);
  assert.equal(e.lap, 3);
  assert.ok(e.exitLane && Math.abs(e.s - P.lim1) < .4 && Math.abs(e.d + P.laneD) < .01);
  assert.ok(P.nose1 - P.lim1 > 120 && P.nose1 < P.x0);
  assert.ok(Math.abs(e.body.speed() - P.speed) < .2);
  race.substep(SUBSTEP, { ...idle, throttle: 1, steer: .2 });
  assert.ok(e.body.thrS > 0 && e.body.delta > 0);
  race.substep(SUBSTEP, { ...idle, brake: 1 });
  assert.ok(e.body.brkS > 0);
});

test('Santerno keeps the marked pit route on asphalt and separates cars on either face of the divider', () => {
  const P = T.pit, edge = T.edges[P.side];
  for (let i = 0; i < T.N; i++) {
    const r = P.rel(i * T.ds);
    if (r < P.e0 || r > P.x1) continue;
    assert.ok(edge.paved[i] >= P.lat(r) + 1.8, 'pit path at ' + r);
    assert.ok(edge.paved[i] >= P.outerLine(r, T.halfWidth[i]) + .6, 'paint at ' + r);
    if (r < P.lim0 - 35 || r > P.lim1 + 35) {
      assert.ok(Math.abs(edge.paved[i + 1] - edge.paved[i]) < .5, 'abrupt taper at ' + r);
    }
  }
  const race = new Race(T, { mode: 'trial', grid: grid('formA') });
  for (const dir of [-1, 1]) {
    const e = race.player;
    race.place(e, 320, P.side * (P.wallD + dir * .5), 25);
    e.exitLane = dir > 0;
    race.walls(e, e.pr, 0);
    assert.equal(P.side * e.d, P.wallD + dir * (1 + P.wallHalf));
  }
});

test('Santerno guides a manually driven car past the wall and back onto the racing line', () => {
  const P = T.pit, s = P.lim1 - .6;
  for (const [vehicle, weather] of [['formA', 'dry'], ['falke', 'wet'], ['proto1', 'dry'], ['proto2', 'dry']]) {
    const race = new Race(T, { mode: 'trial', weather, grid: grid(vehicle) });
    const e = race.player, b = e.body;
    race.place(e, s, P.side * P.laneD, P.speed);
    e.driveThroughDue = 3;
    race.enterPit(e, s, P.laneD);
    for (let k = 0; k < 20 && e.pit; k++) race.substep(SUBSTEP, idle);
    assert.ok(e.exitLane && !e.pit && Math.abs(e.s - P.lim1) < .15);
    assert.equal(e.driveThroughDue, 0);
    const line = race.drivingLine();
    // Steer towards a point ahead on the displayed guide using normal player inputs.
    for (let k = 0; k < 1200 && e.s < P.guideEnd; k++) {
      const v = b.speed(), i = at(e.s + Math.max(12, v * .39));
      const dx = line.x[i] - b.X, dy = line.y[i] - b.Y;
      const curvature = 2 * (dy * Math.cos(b.psi) - dx * Math.sin(b.psi)) / (dx * dx + dy * dy);
      const steer = Math.atan(curvature * (b.p.L + v * v * .00045)) / b.p.steerMax;
      race.update(1 / 60, { steer, throttle: v < 42 ? .67 : 0, brake: 0 });
      assert.ok(!e.impact && !e.surfF.drag && !e.surfR.drag && e.lapValid, vehicle + ' at ' + e.s);
      if (e.s < P.nose1) assert.ok(P.side * e.d > P.wallD + P.wallHalf + 1);
    }
    assert.ok(e.s >= P.guideEnd && !e.exitLane && Math.abs(e.d) < T.halfWidth[e.idx]);
    assert.equal(race.drivingLine(), T.rl);
  }
});

test('Santerno keeps automatic pit exits on the lane through the merge', () => {
  const P = T.pit, race = new Race(T, { mode: 'trial', grid: grid('formA') });
  const e = race.player, s = P.lim1 - 1;
  race.place(e, s, P.side * P.laneD, P.speed);
  e.autopilot = true;
  race.enterPit(e, s, P.laneD);
  for (let k = 0; k < 4000 && e.pit; k++) race.pitStep(e, SUBSTEP);
  race.updateTrackPos(e);
  assert.ok(!e.pit && !e.exitLane && Math.abs(e.s - P.x1) < .4);
  assert.ok(Math.abs(e.d) < T.halfWidth[e.idx] - 1);
});

test('Santerno completes timed laps in the dry and under wet downhill braking', t => {
  for (const [vehicle, weather] of [['formA', 'dry'], ['falke', 'wet']]) {
    let seed = 597;
    t.mock.method(Math, 'random', () => (seed = seed * 16807 % 2147483647) / 2147483647);
    const race = new Race(T, { mode: 'trial', grid: grid(vehicle), weather });
    const e = race.player;
    e.autopilot = true;
    e.ai = new AIDriver(e, race, { skill: 0.99, aggression: 0.5, consistency: 1 });
    race.start();
    for (let k = 0; k < 60 * 150 && e.lap < 2; k++) {
      race.update(1 / 60, idle);
      assert.ok(Math.abs(e.d) < T.halfWidth[e.idx], `${vehicle} ran wide at ${e.s}`);
    }
    assert.equal(e.impact, 0);
    assert.equal(e.lap, 2);
    assert.ok(e.lastLapValid && e.bestLap > 60 && e.bestLap < 145);
    assert.equal(e.lastSectors.length, 3);
    t.mock.restoreAll();
  }
});

test('Tamburello and Turn 5 support the car on the gravel where centreline offsets cross', () => {
  const race = new Race(T, { mode: 'trial', grid: grid('formA') });
  const e = race.player, fan = T.edges[-1].fan;
  for (const s of [724, 756, 796, 1396, 1420, 1444, 1468]) {
    const i = at(s);
    const a = fan[i], b = fan[i + 1];
    for (const [p, q, r] of [[a[1], a[2], b[1]], [b[3], b[2], a[3]]]) {
      e.idx = i;
      e.body.X = (p.x + q.x + r.x) / 3;
      e.body.Y = (p.y + q.y + r.y) / 3;
      race.updateTrackPos(e);
      assert.equal(race.surfaceAt(e.idx, e.d, e.frac), SURF.gravel);
      assert.ok(Math.abs(e.h - (p.h + q.h + r.h) / 3) < 1e-6, `gravel bed at ${s}`);
      assert.ok(Number.isFinite(e.grade + e.camber));
    }
  }
});

test('missing T14 crosses the grass and gravel smoothly before rejoining beyond T15', t => {
  t.mock.method(Math, 'random', () => .5);
  for (const weather of ['dry', 'wet']) {
    const race = new Race(T, { mode: 'trial', weather, grid: grid('formA') });
    const e = race.player, S = race.surf;
    race.start();
    race.place(e, 3342, 0, 44);
    const surfaces = new Set();
    for (let k = 0; k < 3 / SUBSTEP && e.s < 3470; k++) {
      const { s, h } = e;
      race.substep(SUBSTEP, { ...idle, throttle: .35 });
      assert.ok(Math.abs(e.s - s) < 1 && Math.abs(e.h - h) < .025, 'jump at ' + s);
      if (e.body.X > 45 && e.body.X < 62) assert.equal(race.surfaceAt(e.idx, e.d, e.frac), S.grass);
      surfaces.add(race.surfaceAt(e.idx, e.d, e.frac));
    }
    assert.ok(surfaces.has(S.gravel) && surfaces.has(S.runoff));
    assert.ok(e.s >= 3470 && Math.abs(e.d) < T.halfWidth[e.idx]);
    assert.equal(e.impact, 0);
    assert.equal(e.lapValid, false);
    assert.equal(race.surfaceAt(at(3390), -15), S.runoff);
    assert.equal(race.surfaceAt(at(3410), -15), S.gravel);
  }
});
