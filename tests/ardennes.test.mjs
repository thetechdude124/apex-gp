import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { SURF } from '../src/sim/physics.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const T = buildTrack(TRACKS.find(t => t.id === 'ardennes'));
const at = s => Math.round(s / T.ds);
const idle = { steer: 0, throttle: 0, brake: 0 };
const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'formA' }];

test('Ardennes service hands the car back on the La Source line, before the merge', () => {
  const P = T.pit;
  const r = new Race(T, { mode: 'race', laps: 5, pits: 'on', grid });
  r.start();
  while (!r.racing) r.update(1 / 60, idle);
  const e = r.player;
  r.place(e, T.length + P.e0 + 8, -5.4, 55);
  e.lap = 2;
  e.pitReq = true;
  r.update(1 / 60, { ...idle, throttle: 0.5 });
  assert.equal(e.pit, null, 'no takeover at the turn-off');
  r.place(e, P.lim0 - .1, P.side * P.laneD, P.speed - 1);
  r.update(1 / 60, idle);
  assert.ok(e.pit?.stop);
  for (let tick = 0; e.pit && tick < 4000; tick++) r.update(1 / 60, idle);
  assert.equal(e.pit, null);
  assert.equal(e.stops, 1);
  assert.ok(Math.abs(e.s - P.lim1) < .5 && Math.abs(e.d + P.lat(P.lim1)) < .1);
  assert.ok(-e.d > T.halfWidth[e.idx]);
  assert.equal(e.dmg, 0);
});

test('Ardennes single-class sessions accept inputs on the first step past their green line', () => {
  for (const vehicle of Object.keys(VEHICLES)) {
    const r = new Race(T, { mode: 'trial', grid: [{ ...grid[0], vehicle }] });
    const e = r.player, long = vehicle !== 'formA' && vehicle !== 'formB';
    const P = r.T.pit;
    assert.equal(P.exitPath.long, long);
    assert.equal(P.lim1, long ? 900 : 352);
    const start = P.lim1 - 1;
    r.place(e, start, -P.lat(start), P.speed);
    e.driveThroughDue = 2;
    r.enterPit(e, start, P.lat(start));
    const p = e.pit;
    for (let i = 0; e.pit && i < 100; i++) {
      assert.ok(p.r < P.lim1);
      r.substep(1 / 240, idle);
    }
    assert.equal(e.pit, null);
    assert.equal(e.driveThroughDue, 0);
    assert.ok(e.exitLane);
    assert.ok(p.r >= P.lim1 && p.r < P.lim1 + .15);
    assert.ok(Math.abs(e.body.speed() - P.speed) < .1);
    r.substep(1 / 240, { ...idle, throttle: 1, steer: .25 });
    assert.ok(e.body.thrS > 0 && e.body.delta > 0);
    r.substep(1 / 240, { ...idle, brake: 1, steer: -.25 });
    assert.ok(e.body.brkS > 0);
  }
});

test('Ardennes AI stays on its assigned lane through the merge, including the uphill exit', () => {
  const P = T.pit;
  for (const vehicle of ['formA', 'formB', 'falke', 'proto1', 'proto2']) {
    const r = new Race(T, { mode: 'trial', grid: [{ ...grid[0], vehicle }] });
    const e = r.player, lane = r.T.pit;
    e.autopilot = true;
    r.place(e, P.nose1, -P.laneD, P.speed);
    r.enterPit(e, P.nose1, P.laneD);
    for (let i = 0; e.pit && i < 5000; i++) {
      r.pitStep(e, 1 / 60);
      if (!e.pit) break;
      const q = lane.lanePos(e.pit.r);
      assert.ok(Math.hypot(e.body.X - q.x, e.body.Y - q.y) < .01);
      if (e.pit.r < lane.lim1) assert.ok(e.body.speed() <= P.speed + .01);
    }
    assert.equal(e.pit, null);
    r.updateTrackPos(e);
    assert.ok(Math.abs(e.s - lane.x1) < 2 && Math.abs(e.d) < T.halfWidth[e.idx]);
  }
});

test('Ardennes drivers can steer from the limiter to either merge in the dry and wet', () => {
  for (const weather of ['dry', 'wet']) for (const [vehicle, rival] of [['formA', 'formB'], ['formA', 'proto1'], ['formA', 'proto2'], ['falke', 'formA']]) {
    const r = new Race(T, { mode: 'trial', weather, trackLimits: 'on',
      grid: [{ ...grid[0], vehicle }], eventField: [{ vehicle: rival }] });
    const lane = r.T.pit;
    const e = r.player, b = e.body, start = lane.lim1 - 12;
    const flying = r.humanProfile();
    r.place(e, start, -lane.lat(start), T.pit.speed);
    r.enterPit(e, start, lane.lat(start));
    for (let i = 0; e.pit && i < 60; i++) r.update(1 / 60, idle);
    assert.equal(e.pit, null);
    assert.ok(e.exitLane);
    const line = r.drivingLine();
    assert.notEqual(line, T.rl);
    assert.equal(r.humanProfile()[at(lane.lim1)], lane.speed);
    for (let j = at(lane.lim1); j <= at(lane.x1); j++) {
      const p = lane.lanePos(T.ds * j);
      assert.ok(Math.hypot(line.x[j] - p.x, line.y[j] - p.y) < 1e-5);
    }
    // Supply steering and pedals only. Follow a point 14 m ahead at 100 km/h.
    for (let i = 0; e.s < lane.guideEnd && i < 1800; i++) {
      const target = at(e.s + 14), dx = line.x[target] - b.X, dy = line.y[target] - b.Y, v = b.speed();
      const curvature = 2 * (dy * Math.cos(b.psi) - dx * Math.sin(b.psi)) / (dx * dx + dy * dy);
      const steer = Math.atan(curvature * (b.p.L + v * v * .00045)) / b.p.steerMax;
      r.update(1 / 60, { steer, throttle: v < 28 ? .6 : 0, brake: v > 29 ? .15 : 0 });
      assert.equal(e.impact, 0);
      assert.ok(!e.surfF.drag && !e.surfR.drag && e.lapValid);
      if (e.s < lane.x0) {
        assert.ok(e.exitLane && -e.d < e.pr.wallR - 2);
        assert.ok(Math.abs(e.d + lane.lat(e.s)) < 2, 'stayed on the uphill road at ' + e.s);
      }
    }
    assert.ok(e.s >= lane.guideEnd && !e.exitLane && Math.abs(e.d) < T.halfWidth[e.idx]);
    assert.equal(r.drivingLine(), T.rl);
    assert.equal(r.humanProfile(), flying);
  }
});

test('Ardennes racing and passing lines clear the measured edges and use class-specific speeds', () => {
  for (const line of [T.rl, T.lineL, T.lineR]) {
    for (let i = 0; i < T.N; i++) {
      assert.ok(Math.abs(line.alpha[i]) <= T.halfWidth[i] - 1.69);
      for (const d of [-.95, .95]) assert.equal(T.surfaceAt(T, SURF, i, line.alpha[i] + d, 0), SURF.track);
    }
  }
  // Right of centre on the descent, left at Eau Rouge, right on the
  // climb and left again over Raidillon, independent of the pit route.
  for (const [s, side] of [[800, -1], [940, 1], [1040, -1], [1160, 1]]) {
    assert.ok(side * T.rl.alpha[at(s)] > 2);
  }
  const race = new Race(T, { mode: 'race', grid: ['falke', 'formA'].map(vehicle =>
    ({ vehicle, skill: .99, team: vehicle })) });
  const [gt, formA] = race.entries;
  assert.ok(formA.ai.vAt(0, at(1040)) > gt.ai.vAt(0, at(1040)) + 15);
  assert.ok(race.exitSpeed(formA, 1020) > race.exitSpeed(gt, 1020) + 5);
  assert.ok(race.exitSpeed(gt, 1020) < gt.body.p.gears.at(-1));
});

test('Ardennes FA and every GT AI complete clean dry and wet laps at high difficulty', t => {
  t.mock.method(Math, 'random', () => .5);
  const cars = Object.keys(VEHICLES).filter(v => v === 'formA' || VEHICLES[v].classId === 'gtc');
  for (const vehicle of cars) for (const weather of ['dry', 'wet']) {
    const r = new Race(T, { mode: 'race', laps: 2, weather, trackLimits: 'on', pits: 'off',
      grid: [{ team: 'Test', vehicle, skill: 1.012, aggression: .55, consistency: 1 }] });
    const e = r.entries[0], label = vehicle + ' ' + weather;
    r.start();
    for (let tick = 0; !e.finishedAt && tick < 22500; tick++) {
      r.update(1 / 60, idle);
      assert.ok(!e.pit && !e.impact && !e.surfF.drag && !e.surfR.drag, label);
    }
    assert.ok(e.finishedAt && e.lap === 3 && e.bestLap > 0, label);
    assert.equal(e.limits, 0, label);
    assert.ok(!r.recoveries && !e.dmg, label);
  }
});

test('Ardennes AI can race through La Source, box at the Bus Stop and rejoin on the active exit', t => {
  t.mock.method(Math, 'random', () => .5);
  for (const cars of [['formA'], ['falke', 'formA'], ['formA', 'falke']]) {
    const r = new Race(T, { mode: 'race', laps: 3, pits: 'optional', trackLimits: 'on',
      grid: cars.map(vehicle => ({ vehicle, team: vehicle, skill: .99, aggression: .55, consistency: 1 })) });
    const e = r.entries[0], P = r.T.pit;
    r.start();
    let entered = false, merged = false;
    for (let tick = 0; tick < 16000; tick++) {
      if (e.lap === 1 && e.s > 5000 && !entered) e.pitReq = true;
      r.update(1 / 60, idle);
      if (e.pit) {
        if (!entered) assert.ok(Math.abs(e.pit.r - P.e0) < 10);
        entered = true;
        if (e.pit.r > P.lim1) {
          const q = P.lanePos(e.pit.r);
          assert.ok(Math.hypot(q.x - e.body.X, q.y - e.body.Y) < .01);
          assert.ok(e.body.speed() <= e.body.p.gears.at(-1));
        }
      } else if (entered && !merged) {
        assert.ok(Math.abs(e.s - P.x1) < 2 && Math.abs(e.d) < T.halfWidth[e.idx]);
        merged = true;
      }
      assert.ok(!e.impact && !e.surfF.drag && !e.surfR.drag);
      if (merged && e.s > P.guideEnd + 100) break;
    }
    assert.ok(merged && e.s > P.guideEnd + 100 && e.stops === 1);
    assert.ok(!r.recoveries && !e.limits && !e.dmg);
  }
});

test('Ardennes racing line completes a timed lap in the dry and in the wet', t => {
  // Exercise the reference line without random driver mistakes.
  t.mock.method(Math, 'random', () => 0.5);
  for (const weather of ['dry', 'wet']) {
    const r = new Race(T, { mode: 'race', laps: 1, weather, pits: 'off', grid });
    const e = r.player;
    e.ai = new AIDriver(e, r, { skill: 0.97, consistency: 1, aggression: 0.5 });
    e.autopilot = true;
    r.start();
    for (let tick = 0; !e.finishedAt && tick < 10800; tick++) {
      r.update(1 / 60, idle);
      assert.ok(e.lapValid);
    }
    assert.ok(e.finishedAt > 0 && e.lap === 2);
    assert.equal(e.dmg, 0);
  }
});

test('Ardennes metre survey keeps wall faces clear of kerbs and returns the block and gravel heights', () => {
  const road = T.ardennes;
  for (let s = 0; s < T.length; s++) {
    const w = road.t.halfWidth[s];
    for (const side of [1, -1]) {
      const edge = side > 0 ? road.left : road.right;
      const kw = edge.kerb[s], i = ((s + T.length - 560) % T.length) / T.ds;
      const surface = d => T.surfaceAt(T, SURF, Math.floor(i), side * d, i % 1);
      assert.ok(edge.bar[s] >= w + kw, 'wall at ' + s);
      assert.equal(surface(w - .001), SURF.track);
      if (kw > 0) {
        assert.ok(surface(w + kw / 2).kerb);
        const h = T.contactHeight(T, Math.floor(i), i % 1, side * (w + kw * .81));
        assert.ok(h > 0 && h < .09);
      }
      assert.ok(Math.abs(road.at(s, -side * (w + kw), 'lift')) < .00001);
    }
  }
  assert.ok(road.at(4300, 26, 'lift') < -.02);
});

test('Ardennes pit exit uses the separated path inside La Source and rejoins through an open divider', () => {
  const P = T.pit;
  let last = P.lanePos(P.nose1);
  for (let r = P.nose1 + 1; r <= P.x0; r++) {
    const q = P.lanePos(r);
    const step = Math.hypot(q.x - last.x, q.y - last.y, q.h - last.h);
    assert.ok(step > .35 && step < .45);
    last = q;
  }
  assert.ok(P.entryGap[P.x0 / T.ds]);
  for (let r = P.x0; r <= P.x1; r += T.ds) assert.ok(P.lat(r) + 1 < T.wallR[r / T.ds]);
  assert.ok(P.lat(P.x1) < T.halfWidth[P.x1 / T.ds]);
});

test('The whole Ardennes grid uses one physical opening, including qualifying and online drivers', () => {
  for (const [vehicle, others, long] of [
    ['formA', ['formB'], false], ['formB', ['formA', 'formB'], false], ['formA', ['formB', 'falke'], true],
    ['proto1', ['formA'], true], ['proto2', ['formA'], true], ['formB', ['marlow'], true], ['formA', ['proto2'], true],
  ]) {
    const teammates = others.map((vehicle, i) => ({ vehicle, team: 'Rival' + i, remote: true }));
    const entrants = [{ ...grid[0], vehicle }, ...teammates];
    for (const opts of [{ grid: entrants }, { grid: entrants.slice(0, 1), eventField: teammates }]) {
      const race = new Race(T, { ...opts, mode: 'trial' });
      const track = race.T, P = track.pit;
      assert.equal(P.exitPath.long, long);
      assert.equal(P.lim1, long ? 900 : 352);
      assert.equal(P.x0, long ? 1280 : 352);
      assert.equal(track.edges[-1].wall, track.wallR);
      // The perimeter switches to the outer rail at the foot of the
      // climb. There is no longer a wall opening across the top.
      for (const m of [352, 900, 1280]) {
        const i = at(m), open = m === 900 || (m === 352 && !long);
        assert.equal(!!P.entryGap[i], open);
        assert.equal(!!P.entryGap[i - 1], open);
        assert.equal(track.ardennes.right.bar[m + 560], track.wallR[i]);
        const jump = track.wallR[i] - track.wallR[i - 1];
        assert.ok(open ? jump > 7 : Math.abs(jump) < .1);
      }
      if (long) {
        const e = race.player;
        race.place(e, 351, -P.lat(351), P.speed);
        race.enterPit(e, 351, P.lat(351));
        for (let i = 0; i < 5000 && e.pit; i++) race.substep(1 / 120, idle);
        assert.ok(e.exitLane && Math.abs(e.s - P.lim1) < .4);
        assert.equal(e.dmg, 0);
      }
    }
  }
  assert.equal(T.pit.exitPath.long, false, 'the cached circuit stays untouched');
});

test('Ardennes walls follow the downhill white edge up to the end of the paddock', () => {
  for (const track of [T, T.forGrid(['gtc'])]) {
    for (let s = 1020; s < track.ardennes.exit.enduranceGate; s++) {
      const edge = track.ardennes.t.halfWidth[s] + track.ardennes.right.kerb[s];
      const face = track.ardennes.right.bar[s];
      assert.ok(face > edge + .5 && face < edge + .6);
      const m = (s - 560) / track.ds;
      assert.equal(track.surfaceAt(track, SURF, Math.floor(m), .1 - face, m % 1), SURF.runoff);
    }
  }
});

test('The Eau Rouge exit crosses the inside of the kink with an open grass island and an outer guardrail', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ ...grid[0], vehicle: 'proto2' }] });
  const track = race.T, P = track.pit, exit = P.exitPath;
  const a = P.lanePos(900), b = P.lanePos(1000);
  const dx = b.x - a.x, dy = b.y - a.y;
  for (let r = 900; r <= 1000; r++) {
    const p = P.lanePos(r);
    assert.ok(Math.abs(dx * (p.y - a.y) - dy * (p.x - a.x)) / Math.hypot(dx, dy) < .6);
  }
  for (let s = exit.enduranceGate; s < exit.merge; s += .5) {
    const r = s - 560, i = Math.floor(r / track.ds), f = r / track.ds - i;
    const surface = d => track.surfaceAt(track, SURF, i, -d, f);
    const centre = P.lat(r), inner = exit.divider(s), outer = exit.outer(s);
    assert.ok(track.armcoR[i]);
    assert.ok(outer - inner >= 6.69);
    for (const d of [centre - 2.8, centre, centre + 2.8]) assert.equal(surface(d), SURF.runoff);
    if (s >= 1496 && s <= 1790) {
      assert.equal(surface(outer + .8), SURF.grass);
      assert.ok(track.wallR[i] > outer + .8);
    }
    if (s >= 1510 && s < 1740) assert.equal(surface((exit.grassStart(s) + inner) / 2), SURF.grass);
  }
  assert.ok(exit.divider(1590) - exit.grassStart(1590) > 20);
  // No invisible collision on the old concrete wall or the new grass edge.
  const e = race.player;
  race.place(e, 1030, -16, 20);
  e.exitLane = true;
  const pr = race.updateTrackPos(e);
  assert.ok(pr.wallL > 0 && pr.wallR > P.lat(1030) + 4);
  race.walls(e, pr, 0);
  assert.ok(Math.abs(e.d + 16) < .05);
});

test('Ardennes reserves the paved lane, including both exits and the narrowed entry', () => {
  for (const track of [T, T.forGrid(['gtc'])]) {
    const P = track.pit;
    assert.ok(P.nose0 + 560 <= 270 && P.lat(P.nose0) > P.wallD + 3);
    assert.ok(P.wall[at(T.length + P.nose0)]);
    for (const d of [P.boxD, 30, 42]) {
      const apron = P.pos(0, -d);
      assert.ok(P.clearance(apron.x, apron.y));
    }
    for (const r of [P.nose1, P.lim1]) assert.ok(P.entryGap[at(r) - 1] && P.entryGap[at(r)]);
    let previous = P.lanePos(P.e0);
    for (let r = P.e0 + 1; r <= P.x1; r++) {
      const q = P.lanePos(r);
      assert.ok(Math.hypot(previous.x - q.x, previous.y - q.y) < 2 && Math.abs(q.h - previous.h) < .2);
      previous = q;
      for (const edge of [-1.2, 1.2]) {
        const p = P.lanePos(r, edge);
        assert.ok(P.clearance(p.x, p.y));
        if (r >= P.nose1 && r < P.bendEnd) continue;
        assert.ok([SURF.track, SURF.runoff, SURF.kerbHigh].includes(track.surfaceAt(track, SURF, p.i, -P.lat(r) - edge, (r + track.length) % track.ds / track.ds)));
      }
      if (r >= P.e1 && r < P.nose0 + 40) {
        const shoulder = track.ardennes.right.bar[r + 560] - P.lat(r);
        assert.ok(shoulder >= 4 && shoulder < 4.5);
      }
      if (r >= P.bendEnd && r < P.lim1) {
        const bounds = P.bounds(r);
        assert.ok(P.lat(r) > -bounds.wallL + 3 && P.lat(r) < bounds.wallR - 3);
      }
    }
  }
});
