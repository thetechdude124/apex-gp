import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { SURF } from '../src/sim/physics.js';

const T = buildTrack(TRACKS.find(t => t.id === 'montmelo'));
const at = s => Math.round(s / T.ds);
const idle = { steer: 0, throttle: 0, brake: 0 };
const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }];

// Only the pedals and steering are supplied, including through New Holland.
function follow(r) {
  const e = r.player, b = e.body, P = T.pit;
  const target = P.lanePos(P.rel(e.s) + 12);
  const x = target.x - b.X, y = target.y - b.Y, v = b.speed();
  const k = 2 * (y * Math.cos(b.psi) - x * Math.sin(b.psi)) / (x*x + y*y);
  const steer = Math.atan(k * (b.p.L + v*v*.00045)) / b.p.steerMax;
  r.update(1/60, { steer, throttle: v < 25 ? .55 : 0, brake: v > 26 ? .15 : 0 });
  assert.equal(e.impact, 0);
  assert.ok(!e.surfF.drag && !e.surfR.drag && e.lapValid, 'off lane at ' + P.rel(e.s));
}

test('Barcelona keeps both access roads drivable and assists only between the white lines', () => {
  const P = T.pit;
  const r = new Race(T, { mode: 'race', laps: 5, pits: 'on', grid });
  r.start();
  while (!r.racing) r.update(1 / 60, idle);
  const e = r.player;
  r.place(e, T.length + P.e0, -P.edgeD, 24);
  e.lap = 2;
  e.pitReq = true;
  for (let tick = 0; !e.pit && tick < 1400; tick++) {
    assert.ok(P.rel(e.s) < P.lim0);
    follow(r);
    assert.ok(Math.abs(e.d + P.lat(P.rel(e.s))) < 1.5, 'entry at ' + P.rel(e.s));
  }
  assert.ok(e.pit?.stop);
  assert.ok(e.pit.r0 >= P.lim0 && e.pit.r0 < P.lim0 + .15);
  for (let tick = 0; e.pit && tick < 4000; tick++) {
    assert.ok(e.body.speed() <= P.speed + .001 && e.pit.r < P.lim1);
    r.update(1 / 60, idle);
  }
  assert.equal(e.pit, null);
  assert.equal(e.stops, 1);
  assert.ok(e.exitLane && Math.abs(e.s - P.lim1) < .5 && Math.abs(e.d + P.laneD) < .1);
  assert.equal(r.humanProfile()[at(P.lim1)], P.speed);
  r.substep(1/240, { ...idle, throttle: 1, steer: .2 });
  assert.ok(e.body.thrS > 0 && e.body.delta > 0);
  for (let tick = 0; e.s < P.guideEnd && tick < 1100; tick++) {
    assert.ok(Math.abs(e.d + P.lat(e.s)) < 1.5);
    follow(r);
  }
  assert.ok(e.s >= P.guideEnd && !e.exitLane && Math.abs(e.d) < 6);
  assert.equal(r.drivingLine(), T.rl);
  assert.equal(e.dmg, 0);
});

test('a pit call on the main straight cannot pull a car through the divider', () => {
  const r = new Race(T, { mode: 'trial', grid }), e = r.player, P = T.pit;
  r.place(e, P.lim0 - 1, -5.5, 50);
  r.requestPit(e);
  r.update(.05, idle);
  assert.ok(!e.pit && P.rel(e.s) > P.lim0);
  for (const at of [P.nose0 + 20, P.lim1 + 10]) {
    const d = P.dividerAt(at);
    for (const side of [-1,1]) {
      r.place(e, at, -(d + side*.4), 10);
      r.update(1/60, idle);
      assert.ok((-e.d - d)*side > 1);
    }
  }
});

test('the manual entry ignores main-straight DRS and accepts a slow, unrequested drive-through', () => {
  const r = new Race(T, { mode: 'race', laps: 5, grid }), e = r.player, P = T.pit;
  r.start();
  while (!r.racing) r.update(1/60, idle);
  r.update(1/60, { ...idle, throttle: 1 });
  e.lap = 2;
  e.driveThroughDue = 3;
  r.drsEnabled = e.drsAvail = true;
  r.place(e, P.lim0 - .15, -P.laneD, 2);
  r.update(1/60, { ...idle, drs: true });
  assert.ok(!e.pit && !e.pitReq && !e.drsAvail && !e.body.drsOpen);
  for (let tick = 0; !e.pit && tick < 15; tick++) r.update(1/60, idle);
  assert.ok(e.pit?.driveThrough && !e.pit.stop);
  for (let tick = 0; e.pit && tick < 1500; tick++) r.update(1/60, idle);
  assert.ok(e.exitLane && Math.abs(e.s - P.lim1) < .5);
  assert.equal(e.driveThroughDue, 0);
  assert.equal(e.stops, 0);
});

test('Barcelona AI still follows the separated entry and rejoins at the end of the exit', t => {
  t.mock.method(Math, 'random', () => .5);
  const r = new Race(T, { mode: 'race', grid, laps: 5, pits: 'optional' }), e = r.player, P = T.pit;
  e.autopilot = true;
  e.ai = new AIDriver(e, r, { skill: .97, consistency: 1 });
  r.start();
  while (!r.racing) r.update(1/60, idle);
  r.place(e, T.length + P.e0 - 260, T.rl.alpha[at(T.length + P.e0 - 260)], 35);
  e.lap = 2;
  r.requestPit(e);
  for (let tick=0; !e.pitExit && tick<4200; tick++) {
    r.update(1/60, idle);
    if (e.pit && e.pit.r >= P.nose0 && e.pit.r <= P.nose1) assert.ok(-e.d > P.dividerAt(e.pit.r) + 1);
  }
  assert.ok(e.pitExit && !e.pit && e.stops === 1 && !e.impact);
  assert.ok(Math.abs(e.s - P.x1) < 2 && Math.abs(e.d) < 6);
});

test('Barcelona racing line completes a timed lap in the dry and in the wet', t => {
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

test('Barcelona uses the surveyed start, DRS and right-hand pit wall', () => {
  assert.equal(T.length, 4657);
  assert.deepEqual(T.sectors, [0, 746, 1629]);
  assert.equal(T.drs.length, 2);
  assert.equal(T.pit.side, -1);
  assert.equal(T.pit.wallD, 10.2);
  const hit = T.pavement().contact(T.x[0], -T.y[0]);
  assert.ok(Math.abs(hit.s - 3970) < .01);
  assert.ok(Math.abs(T.h[0] - hit.y) < .001);
  const i = at(4657 - 3970 + 37);
  assert.equal(T.surfaceAt(T, SURF, i, -7, 0), SURF.kerb);
  assert.ok(T.contactHeight(T, i, 0, -7) > 0);
});

test('both sides of the timing booths stop a car, leaving the fast lane clear', () => {
  const r = new Race(T, { mode: 'trial', grid }), e = r.player, P = T.pit;
  for (const station of P.boxes) {
    const trackFace = P.trackFaceAt(station), pitFace = P.dividerAt(station) + P.wallHalf;
    assert.ok(pitFace - trackFace >= 2);
    for (const [start, expected] of [[trackFace - .4, trackFace - 1], [pitFace + .4, pitFace + 1], [P.laneD, P.laneD]]) {
      r.place(e, station, -start, 7);
      r.update(1 / 60, idle);
      assert.ok(Math.abs(-e.d - expected) < .01, 'wall position at ' + station);
    }
  }
});
