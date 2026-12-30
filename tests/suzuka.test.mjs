import test from 'node:test';
import assert from 'node:assert/strict';
import { AIDriver } from '../src/sim/ai.js';
import { aiParams } from '../src/sim/difficulty.js';
import { Race } from '../src/sim/race.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { buildTrack, project } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';

const T = buildTrack(TRACKS.find(t => t.id === 'suzuka'));
const P = T.pit;
const at = s => Math.round(((s + T.length) % T.length) / T.ds) % T.N;

test('Kitsune Crossing links the 18 GP turns with the split lines on the two approaches', () => {
  assert.ok(Math.abs(T.length - 5807) < .1);
  const corners = [416, 554, 816, 934, 1078, 1300, 1455, 1994, 2156, 2472, 2612, 2894, 3515, 3675, 4681, 5103, 5155, 5239];
  assert.deepEqual(corners.map(s => Math.sign(T.kappa[at(s)])),
    [-1, -1, 1, -1, 1, -1, 1, -1, -1, -1, 1, -1, 1, 1, 1, -1, 1, -1]);
  assert.deepEqual(T.sectors, [0, at(1890), at(4410)]);
  assert.equal(T.drs.length, 1);
  const [zone] = T.drs;
  assert.ok(zone.detect > at(4681) && zone.start > at(5239) && zone.end < at(370));
  assert.ok(T.h[at(3515)] - T.h[at(554)] > 38);
  assert.ok(T.grade[0] < -.026 && T.grade[0] > -.03);
  assert.ok(T.halfWidth[at(1890)] < 5.3 && T.halfWidth[0] === 7);
  const race = new Race(T, { grid: [{ vehicle: 'formA', isPlayer: true }] });
  assert.ok(race.poleSide() > 0 && P.side < 0);
});

test('the same horizontal position projects to the right deck from both approaches', () => {
  const p = P.pos(2250, 0), q = P.pos(4629, 0);
  assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1);
  assert.ok(q.h - p.h > 6 && q.h - p.h < 7);
  for (const s of [2250, 4629]) {
    const point = project(T, p.x, p.y, at(s - 8));
    assert.ok(Math.abs(point.s - s) < 1 && Math.abs(point.d) < 1);
    assert.ok(T.wallL[point.i] >= 10 && T.wallR[point.i] >= 10);
  }
});

test('cars can cross the bridge at the same instant without contact', () => {
  const grid = [{ vehicle: 'formA', isPlayer: true }, { vehicle: 'falke', ...aiParams(90, 5) }];
  const race = new Race(T, { grid });
  const [a, b] = race.entries;
  race.place(a, 2250, 0, 42);
  race.place(b, 4629, 0, 79);
  a.ghost = b.ghost = 0;
  const poses = () => race.entries.map(({ body }) => [body.X, body.Y, body.vx, body.vy]);
  const before = poses();
  race.collisions();
  assert.deepEqual(poses(), before);
});

test('the physical verges follow the castings, paved strips and gravel traps in both conditions', () => {
  for (const side of [-1, 1]) {
    const { wall, paved, gravel, kerb } = T.edges[side];
    for (let i = 0; i < T.N; i++) {
      assert.ok(T.halfWidth[i] <= paved[i] && paved[i] <= gravel[i] && gravel[i] <= wall[i]);
      if (kerb[i]) {
        const width = T.kerbProfiles[kerb[i]].section.at(-1)[0];
        assert.ok(paved[i] >= T.halfWidth[i] + width - .001);
      }
    }
  }
  for (const S of [SURF, SURF_WET]) {
    const sample = (s, d) => T.surfaceAt(T, S, at(s), Math.sign(d) * T.halfWidth[at(s)] + d, 0);
    assert.equal(sample(816, .5), S.kerb);
    assert.equal(sample(1994, -.8), S.kerbHigh);
    assert.equal(sample(2185, .6), S.kerbExit);
    assert.equal(sample(5103, -1.4), S.sausage);
    assert.equal(sample(5155, 1.4), S.sausage);
    assert.equal(sample(4100, 2), S.grass);
    for (const [s, side] of [[550, 1], [2050, 1], [2610, -1], [3670, -1], [4800, -1]]) {
      const d = T.edges[side].paved[at(s)] - T.halfWidth[at(s)];
      assert.equal(sample(s, side * (d - .1)), S.runoff);
      assert.equal(sample(s, side * (d + .1)), S.gravel);
    }
  }
});

test('the fast lane clears both ends of the pit wall and every service bay', () => {
  assert.equal(P.boxes.length, 10);
  for (let s = P.e0; s < P.x1; s++) {
    const i = at(s);
    if (P.wall[i]) assert.ok(P.lat(s) - P.laneHalf > P.wallD);
    assert.ok(T.wallR[i] > P.lat(s) + P.laneHalf);
    if (P.boxes.some(r => Math.abs(r - s) < 14)) assert.ok(T.wallR[i] > P.garageD + 12);
  }
  assert.ok(P.lim1 < P.nose1 && P.x1 <= 320 && P.guideEnd > P.x1);
});

// Follow the painted entry by steering a player car. After the green line
// use the actual exit guide and its braking profile through Turn 1.
function follow(race, car, wet) {
  const r = P.rel(car.s), b = car.body, v = b.speed(), s = r + Math.max(9, v * .4);
  const line = r < P.lim1 ? null : race.drivingLine();
  const p = !line ? P.pos(s, P.entryTarget(s)) : { x: line.x[at(s)], y: line.y[at(s)] };
  const dx = p.x - b.X, dy = p.y - b.Y;
  const target = r < -465 ? (wet ? 24 : 33) : r < P.lim1 ? 200 : race.humanProfile(wet ? .8 : 1)[at(r + 5)] * .95;
  const turn = 2 * (dy * Math.cos(b.psi) - dx * Math.sin(b.psi)) / (dx * dx + dy * dy);
  return { throttle: !car.pit && v < target ? 1 : 0, brake: r > 0 && v > target + 1 ? 1 : 0,
    steer: Math.atan(turn * (b.p.L + v * v * .00045)) / b.p.steerMax };
}

test('dry and wet pit stops clear the fork, stop in the assigned bay and merge through Turn 1', t => {
  t.mock.method(Math, 'random', () => .5);
  const idle = { throttle: 0, brake: 0, steer: 0 };
  for (const ai of [false, true]) for (const weather of ['dry', 'wet']) for (const vehicle of ['formA', 'falke']) {
    const race = new Race(T, { laps: 5, pits: 'required', weather, trackLimits: 'on', grid: [{ vehicle, isPlayer: true }] });
    race.racing = true;
    race.state = 'racing';
    const car = race.player, s = ai ? -1100 : -643;
    Object.assign(car, { lap: 2, launchPending: false, pitReq: true, box: vehicle === 'formA' ? 0 : 9 });
    if (ai) {
      car.autopilot = true;
      car.ai = new AIDriver(car, race, { skill: .96, aggression: .5, consistency: 1 });
    }
    race.place(car, s, ai ? T.rl.alpha[at(s)] : P.entryTarget(s), ai ? 67 : 18);
    let stopped = false, release;
    for (let i = 0; i < 60 * 72 && (car.lap < 3 || car.s < 520); i++) {
      const inLane = !!car.pit;
      race.update(1 / 60, ai ? idle : follow(race, car, weather === 'wet'));
      if (inLane && !car.pit) release = car.s;
      if (car.pit && car.pit.v < .1 && Math.abs(car.pit.r - P.boxes[car.box]) < 1) stopped = true;
      assert.ok(!car.impact && !car.limits && !car.surfF.drag && !car.surfR.drag, vehicle + ' ' + weather + ' at ' + car.s);
    }
    assert.ok(stopped && car.stops === 1);
    assert.ok(Math.abs(release - (ai ? P.x1 : P.lim1)) < 1.5, 'released at ' + release);
    assert.ok(car.lap === 3 && car.s >= 520 && !car.exitLane);
  }
});

test('timed dry and wet laps clear both decks of the crossing in every class', t => {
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

test('with assist disabled a manual drive-through stays in the fast lane with either speed rule', t => {
  t.mock.method(Math, 'random', () => .5);
  for (const pitLimit of [true, false]) {
    const race = new Race(T, { laps: 4, pitLimit, pitAssist: false, grid: [{ vehicle: 'formA', isPlayer: true }] });
    race.racing = true;
    race.state = 'racing';
    const car = race.player;
    Object.assign(car, { lap: 2, launchPending: false, pitReq: true, driveThroughDue: 3 });
    race.place(car, P.lim0 - 12, -P.laneD, 16);
    let speed = 0;
    for (let i = 0; i < 60 * 28 && car.driveThroughDue; i++) {
      const s = P.rel(car.s);
      const input = follow(race, car, false);
      input.throttle = car.body.speed() < 30 ? 1 : 0;
      race.update(1 / 60, input);
      if (s > P.lim0 + 1 && s < P.lim1 - 1) {
        assert.ok(car.pit && !car.pit.assisted && Math.abs(car.d + P.laneD) < .4, [pitLimit, s, car.d, car.pit?.assisted].join(' '));
        speed = Math.max(speed, car.body.speed());
      }
    }
    assert.ok(pitLimit ? Math.abs(speed - P.speed) < .1 : speed > 29);
    assert.equal(car.driveThroughDue, 0);
    assert.equal(car.stops, 0);
    assert.ok(car.exitLane && !car.impact && Math.abs(car.s - P.lim1) < 1);
  }
});
