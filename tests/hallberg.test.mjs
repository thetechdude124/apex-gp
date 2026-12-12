import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { STRIP } from '../src/sim/kerbs.js';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { hallbergPracticeEnabled, startHallbergRun, updateHallbergRun } from '../src/sim/hallbergPractice.js';

const track = id => buildTrack(TRACKS.find(t => t.id === id));
const original = track('hallberg');
const layouts = ['hallberg-a', 'hallberg-b', 'hallberg-c'].map(track);
const infield = layouts[2];
const extra = T => T === infield ? 50 : 0;

test('moulded Hallberg kerbs taper at both ends and have no invisible raised edges', () => {
  const T = infield, w = T.width / 2;
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }] });
  const [slim, wide, low] = T.def.antiCuts.map(k => k.profile);
  assert.ok(wide.width > low.width && low.width > slim.width);
  assert.ok(wide.height > slim.height && slim.height > low.height);
  for (const k of T.def.antiCuts) {
    const centre = STRIP + k.profile.width / 2;
    function sample(s, offset = 0) {
      const station = s / T.ds, i = Math.floor(station), f = station - i;
      const d = k.side * (w + centre + offset);
      const h = T.contactHeight(T, i, f, d);
      assert.equal(race.surfaceAt(i, d, f) === race.surf.sausage, h > 0);
      return h;
    }
    const crown = sample(k.start + 3);
    assert.ok(Math.abs(crown - k.profile.height) < 1e-6);
    assert.ok(sample(k.start + 2) < crown);
    assert.ok(sample(k.start + 0.25) < crown * 0.25);
    assert.ok(sample(k.end - 0.25) < crown * 0.25);
    assert.equal(sample(k.start + 3, k.profile.width / 2 + 0.02), 0);
    assert.equal(sample(k.start + 0.25, k.profile.width * 0.35), 0);
    assert.equal(sample(k.end + 0.25), 0);
  }
});

test('weekend starts are confined to solo Hallberg variant trials and expire Monday in New York', () => {
  const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }];
  const trial = new Race(layouts[0], { mode: 'trial', grid });
  const end = Date.parse('2026-12-14T05:00:00Z');
  assert.ok(hallbergPracticeEnabled(trial, end - 1));
  assert.ok(!hallbergPracticeEnabled(trial, end));
  assert.ok(!hallbergPracticeEnabled(trial, Date.parse('2026-12-11T04:59:59Z')));
  for (const override of [{ T: original }, { mode: 'race' }, { quali: {} }, { clock: () => 1 }]) {
    assert.ok(!hallbergPracticeEnabled({ ...trial, ...override }, end - 1));
  }
});

test('both Hallberg starts reach the finish with a sector split and no partial lap record', t => {
  t.mock.method(Math, 'random', () => 0.5);
  for (const T of layouts) {
    const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }];
    const race = new Race(T, { mode: 'trial', grid });
    const e = race.player;
    for (const sector3 of [false, true]) {
      startHallbergRun(race, sector3);
      assert.ok(Math.abs(e.s - (sector3 ? 2932 + extra(T) : 1250)) < 1);
      assert.ok(e.hallbergRun.waiting && !e.body.drsOpen && !e.drsAvail);
      assert.equal(race.leaderCP.size, 0);
      assert.equal(e.lapStart, null);
      assert.equal(e.rX, e.body.X);
      e.hallbergRun.waiting = false;
      e.ai = new AIDriver(e, race, { skill: 0.97, consistency: 1, aggression: 0.5 });
      e.autopilot = true;
      let backStraightDRS = false;
      for (let tick = 0; tick < 6000 && e.hallbergRun; tick++) {
        race.update(1 / 60, { throttle: 0, brake: 0, steer: 0 });
        updateHallbergRun(race);
        if (e.s > 1908 && e.s < 2530 && e.body.drsOpen) backStraightDRS = true;
      }
      assert.equal(backStraightDRS, !sector3);
      assert.ok(e.lastSectors[2] > 25 && e.lastSectors[2] < 40);
      assert.ok(e.lapStart > 0 && e.lap === 1 && e.lapValid);
      assert.equal(e.bestLap, null);
      assert.equal(e.lastLap, null);
      assert.ok(!race.recoveries);
    }
  }
});

test('Hallberg preserves the pit straight and extends the approach to T8 by 100 m on A/B and 150 m on C', () => {
  assert.ok(Math.abs(original.length - 4248) < 1);
  const tangent = Math.round(2400 / original.ds);
  for (const T of layouts) {
    assert.ok(T.length > original.length * 1.1 && T.length < original.length * 1.2);
    assert.deepEqual(T.sectors, [0, 1416, 2932 + extra(T)].map(s => Math.round(s / T.ds)));
    for (let s = -440; s <= (T === infield ? 2910 : 3400); s += 10) {
      const shift = s < 2400 ? 0 : 100 + extra(T);
      const p = original.pit.pos(s, 0), q = T.pit.pos(s + shift, 0);
      assert.ok(Math.hypot(q.x - p.x - shift * original.tx[tangent],
        q.y - p.y - shift * original.ty[tangent]) < (T === infield ? .16 : .1), T.id + ' at ' + s);
      if (T === infield && s > 2100) continue;
      const ref = layouts[0].pit.pos(s + shift, 0);
      assert.ok(Math.abs(ref.h - q.h) < 0.01);
    }
  }
});

test('Hallberg DRS opens at T6 exit, spans the kink and preserves the pit straight zone', () => {
  for (const T of layouts) {
    const at = s => Math.round(s / T.ds);
    assert.deepEqual(T.drs, [
      { detect: at(T.length - 404), start: at(T.length - 224), end: at(434) },
      { detect: at(1660), start: at(1908), end: at(2530 + extra(T)) },
    ]);
    assert.ok(T.kappa[at(1870)] < -1 / 40 && Math.abs(T.kappa[at(1908)]) < 1 / 1000);
    assert.ok(T.kappa[at(2192)] < -1 / 300 && T.kappa[at(2750 + extra(T))] > 1 / 30);
  }
});

test('Hallberg time trials use DRS and mix fast, medium and slow turns on three distinct routes', t => {
  t.mock.method(Math, 'random', () => 0.5);
  // Dry F1 apex speeds at T9–10, a medium bend and the main slow corner on each route.
  const apexes = [[3136, 3452, 4208, 3712], [3136, 3452, 3676, 3936], [3252, 3504, 3692, 4108]];
  for (const [i, T] of layouts.entries()) {
    for (const weather of ['dry', 'wet']) {
      const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }];
      const race = new Race(T, { mode: 'trial', grid, weather });
      const e = race.player;
      e.ai = new AIDriver(e, race, { skill: 0.97, consistency: 1, aggression: 0.5 });
      e.autopilot = true;
      const speeds = [];
      let opened;
      for (let tick = 0; tick < 9000 && !e.lastLap; tick++) {
        race.update(1 / 60, { steer: 0, throttle: 0, brake: 0 });
        if (e.lap !== 1) continue;
        if (e.body.drsOpen) opened ??= e.s;
        if (e.s > 2540 + extra(T) && e.s < 2800 + extra(T)) assert.ok(!e.body.drsOpen);
        speeds[Math.round(e.s / 2)] = e.body.speed() * 3.6;
      }
      assert.ok(e.lastLapValid && e.lastSectors.length === 3 && !race.recoveries, T.id + ' ' + weather);
      assert.ok(Math.abs(opened - 1908) < 4);
      if (weather === 'dry') {
        const [fast1, fast2, medium, slow] = apexes[i].map(s => speeds[Math.round(s / 2)]);
        assert.ok(fast1 > 250 && fast2 > 250);
        assert.ok(medium > 140 && medium < 220 && slow < 120);
      }
    }
  }
});

test('Infield holds the corner angles, radii and original infield route and stays overcast', () => {
  const T = infield;
  const base = layouts[0].def;
  const before = buildTrack({
    ...T.def, poly: [...base.poly.slice(0, 10), ...T.def.poly.slice(10)], elevMetres: base.elevMetres,
  });
  assert.ok(Math.abs(T.length - 4911.3) < .1);
  assert.equal(T.width, 12.5);
  assert.equal(T.def.time, 'overcast');
  for (const [i, [x, y, radius]] of T.def.poly.entries()) {
    const [x0, y0, r0] = before.def.poly[i];
    const [x1, y1] = before.def.poly[(i + 1) % before.def.poly.length];
    const [xx, yy] = T.def.poly[(i + 1) % T.def.poly.length];
    assert.equal(radius, r0);
    assert.ok(Math.abs(Math.atan2(yy - y, xx - x) - Math.atan2(y1 - y0, x1 - x0)) < 1e-7);
  }
  // The resampled centreline can move by a fraction of one 2 m sample.
  for (let s = -1470; s <= 2200; s += 5) {
    const p = T.pit.pos(s, 0), q = before.pit.pos(s, 0);
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < .12, 'centreline at ' + s);
  }
});

test('Infield kerbs keep the asphalt clear, with flat fast apexes and three raised anti-cuts', () => {
  const T = infield, w = T.width / 2;
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }] });
  const S = race.surf;
  for (let i = 0; i < T.N; i++) {
    for (const side of [1, -1]) assert.equal(race.surfaceAt(i, side * w), S.track);
  }
  for (const [s, side] of [[1750, 1], [4108, -1], [4376, 1]]) {
    const i = Math.round(s / T.ds);
    assert.equal(race.surfaceAt(i, side * (w + .6)), S.kerb);
    assert.equal(race.surfaceAt(i, side * (w + 1.8)), S.sausage);
  }
  for (const [s, side] of [[2190, -1], [3252, -1], [3504, 1]]) {
    assert.equal(race.surfaceAt(Math.round(s / T.ds), side * (w + .6)), S.kerbFlat);
  }
  assert.equal(race.surfaceAt(Math.round(2800 / T.ds), w + .6), S.kerbHigh);
  assert.equal(race.surfaceAt(Math.round(2910 / T.ds), -w - 1), S.kerbExit);
});

const idle = { steer: 0, throttle: 0, brake: 0 };

function pitRace(vehicle = 'f1', weather = 'dry') {
  const race = new Race(infield, { mode: 'race', laps: 5, pits: 'required', weather,
    grid: [{ isPlayer: true, team: 'Apex', vehicle }] });
  race.start();
  while (!race.racing) race.update(1 / 60, idle);
  race.player.lap = 2;
  race.player.pitReq = true;
  return race;
}

test('all ten Infield pit boxes and drive-throughs release the player at 80 km/h at the green line', t => {
  t.mock.method(Math, 'random', () => .5);
  const T = infield, P = T.pit;
  assert.ok(P.nose1 + 5 < P.lim1 && P.lim1 === P.x0 && P.x0 < P.x1);
  for (let r = P.e0; r <= P.x1; r++) {
    const i = Math.round((r + T.length) / T.ds) % T.N;
    assert.ok(P.lat(r) + 3.1 < T.wallL[i], 'outer wall at ' + r);
    if (P.wall[i]) assert.ok(P.lat(r) - P.wallD > 4, 'divider at ' + r);
  }
  for (let k = -1; k < P.boxes.length; k++) {
    const race = pitRace(), e = race.player;
    if (k < 0) e.driveThroughDue = 4;
    else e.box = k;
    race.place(e, T.length + P.e0 + 8, 5.3, 55);
    race.update(1 / 60, { ...idle, throttle: .5 });
    assert.ok(e.pit);
    let onMarks = false;
    // Observe the exact release step, before engine braking on the next one.
    for (let tick = 0; e.pit && tick < 60 / SUBSTEP; tick++) {
      assert.ok(e.pit.r < P.lim1);
      if (e.pit.r >= P.lim0) assert.ok(e.pit.v <= P.speed);
      if (e.pit.phase === 'stop' && !onMarks) {
        const p = P.pos(P.boxes[k], P.boxD);
        assert.ok(Math.hypot(e.body.X - p.x, e.body.Y - p.y, e.h - p.h) < .01);
        assert.ok(Math.abs(e.body.psi - Math.atan2(T.ty[p.i], T.tx[p.i])) < .001);
        onMarks = true;
      }
      race.update(SUBSTEP, idle);
    }
    assert.equal(onMarks, k >= 0);
    assert.equal(e.stops, k >= 0 ? 1 : 0);
    assert.equal(e.driveThroughDue, 0);
    assert.ok(!e.pit && e.pitExit && e.s >= P.lim1 && e.s < P.lim1 + P.speed * SUBSTEP + .001);
    assert.ok(Math.abs(e.body.speed() - P.speed) < .01 && Math.abs(e.d - P.laneD) < .01);
    race.update(1 / 60, { steer: -.3, throttle: .75, brake: 0 });
    assert.equal(e.input.steer, -.3);
    assert.ok(e.body.speed() > P.speed && e.d < P.laneD && e.dmg === 0);
  }
});

test('Infield AI completes the pit entry and follows the marked merge in the dry and wet', t => {
  t.mock.method(Math, 'random', () => .5);
  const T = infield;
  for (const vehicle of ['f1', 'f2', 'hybrid', 'porsche']) for (const weather of ['dry', 'wet']) {
    const race = pitRace(vehicle, weather), e = race.player;
    race.place(e, T.length - 1050, 0, 40);
    e.ai = new AIDriver(e, race, { skill: .98, consistency: 1, aggression: .5 });
    e.autopilot = true;
    for (let k = 0; k < 5000 && !e.pitExit; k++) race.update(1 / 60, idle);
    assert.ok(e.pitExit && e.stops === 1 && !e.dmg && !race.recoveries);
    assert.ok(Math.abs(e.s - T.pit.x1) < 2 && Math.abs(e.d) < T.width / 2 - 1);
  }
});
