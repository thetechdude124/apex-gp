import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, trackId } from '../src/sim/tracks.js';
import { buildTrack, project } from '../src/sim/trackgen.js';
import { STRIP } from '../src/sim/kerbs.js';
import { terrainGrid, keepTree, roadLight } from '../src/render/hallbergLandscape.js';
import { markHallbergApron } from '../src/render/hallbergPits.js';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { aiParams } from '../src/sim/difficulty.js';
import { conditionsFor } from '../src/sim/conditions.js';

const circuit = buildTrack(TRACKS.find(t => t.id === 'hallberg'));

test('Hallberg keeps the roadside forest, clears the inner meadow and retains the high ridge', () => {
  for (const lat of [-1, 1]) {
    for (const angle of [0, Math.PI / 2, Math.PI]) {
      assert.ok(keepTree({ lat, dist: 120, h: -10 }, angle));
      assert.ok(!keepTree({ lat: 1, dist: 150, h: 65 }, angle));
      assert.ok(!keepTree({ lat: -1, dist: 450, h: 3 }, angle));
      assert.ok(keepTree({ lat: -1, dist: 450, h: 95 }, angle));
    }
  }
});

test('the terrain keeps the original roadside grid and the outer sample heights follow both triangles', () => {
  const axis = a => [Math.min(...a) - 900, Math.max(...a) + 900];
  const [x0, x1] = axis(circuit.x), [y0, y1] = axis(circuit.y);
  const grid = terrainGrid(x0, x1, y0, y1, 7, 900);
  const { x, y } = grid;
  for (const [values, lo, hi] of [[x, x0, x1], [y, y0, y1]]) {
    assert.equal(values[0], lo);
    assert.equal(values.at(-1), lo + 7 * Math.ceil((hi - lo) / 7));
    for (let i = 1; i < values.length; i++) {
      const step = values[i] - values[i - 1];
      assert.ok(Math.abs(step - 7) < 1e-9 || Math.abs(step - 28) < 1e-9);
      if (values[i] > lo + 680 && values[i] < hi - 680) assert.ok(Math.abs(step - 7) < 1e-9);
    }
  }
  assert.ok(x.length * y.length < 0.5 * Math.ceil((x1 - x0) / 7) * Math.ceil((y1 - y0) / 7));
  const points = new Float32Array(3 * x.length * y.length);
  points[1] = 1;
  points[4] = 3;
  points[3 * x.length + 1] = 5;
  points[3 * x.length + 4] = 11;
  const sample = grid.sampler(points);
  assert.equal(sample(x0 + 7, -y0 - 7), 2.5);
  assert.equal(sample(x0 + 21, -y0 - 21), 7.5);
  assert.equal(sample(x0 - 1, -y0), null);
});

test('the circuit picker offers one Hallberg and old comparison links select it', () => {
  assert.deepEqual(TRACKS.filter(t => /hallberg/i.test(t.name)).map(t => t.id), ['hallberg']);
  for (const id of ['hallberg-blue', 'hallberg-red']) assert.equal(trackId(id), 'hallberg');
  const T = circuit;
  assert.equal(T.name, 'Hallberg Waldring');
  assert.ok(Math.abs(T.length - 4889.745) < .1);
  assert.equal(T.width, 12.5);
  assert.equal(T.def.time, 'midday');
  assert.equal(conditionsFor(T.def).weather, 'cloudy');
  assert.deepEqual(T.sectors, [0, 1416, 2982].map(s => Math.round(s / T.ds)));
});

test('T14 and T15 form one sweeping left around the shorter pit road', () => {
  const T = circuit, P = T.pit;
  for (let s = 4300; s < 4580; s += 2) {
    const k = T.kappa[Math.round(s / T.ds)];
    assert.ok(k > 0 && k < 1 / 50);
  }
  assert.equal(T.length + P.e0, 4232);
  assert.ok(P.bypass.len < P.e1 - P.e0 && P.e1 < P.lim0 && P.lim0 < P.boxes[0]);
  assert.equal(P.x1, 242);
});

test('Hallberg keeps its overcast default and remembers night lighting through rain', () => {
  const { def } = circuit;
  assert.equal(conditionsFor(def).time, 'midday');
  assert.equal(conditionsFor(def, { trackTimes: { ardennes: 'night' } }).time, 'midday');
  const trackTimes = { hallberg: 'night' };
  for (const weather of ['dry', 'wet', 'raining', 'drying']) {
    assert.equal(conditionsFor(def, { trackTimes, weather }).time, 'night');
  }
  assert.equal(conditionsFor(def, { trackTimes, time: 'sunset' }).time, 'sunset');
});

test('Hallberg floodlights cover the main straight and fade to dark between spectator areas', () => {
  const light = s => roadLight(circuit, s);
  assert.equal(light(0), light(circuit.length));
  for (let s = -280; s <= 520; s += 5) assert.ok(light(s) > 3, s);
  for (const s of [576, 1436, 2392, 2680, 2800, 4110]) {
    assert.ok(light(s) > 1 && light(s) < 3, s);
  }
  assert.ok(light(2170) > light(2230) && light(2170) < light(2800));
  for (const s of [800, 1150, 1750, 3040, 3610, 4400, circuit.length - 370]) assert.equal(light(s), 0);
});

test('moulded Hallberg kerbs taper at both ends and have no invisible raised edges', () => {
  const T = circuit, w = T.width / 2;
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle: 'formA' }] });
  const [raised, wide] = T.def.antiCuts.map(k => k.profile);
  assert.ok(wide.width > raised.width);
  assert.ok(raised.height > wide.height && wide.height > .1);
  assert.ok(raised.width >= 1 && raised.height >= .18);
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

test('Hallberg DRS opens at T6 exit, spans the kink and preserves the pit straight zone', () => {
  const T = circuit;
  const at = s => Math.round(s / T.ds);
  assert.deepEqual(T.drs, [
    { detect: at(T.length - 404), start: at(T.length - 224), end: at(434) },
    { detect: at(1660), start: at(1908), end: at(2580) },
  ]);
  assert.ok(T.kappa[at(1870)] < -1 / 40 && Math.abs(T.kappa[at(1908)]) < 1 / 1000);
  assert.ok(T.kappa[at(2192)] < -1 / 300 && T.kappa[at(2800)] > 1 / 30);
  assert.equal(T.def.drsMetres[0].endBoardSide, 1);
  assert.equal(T.def.drsMetres[1].endBoardSide, undefined);
});

test('Hallberg Nightmare rivals gain speed in T1 and T6 without raising flying-lap peaks', t => {
  t.mock.method(Math, 'random', () => .5);
  const baseline = { ...circuit, def: { ...circuit.def, aiCornerPace: undefined } };
  function drive(T, vehicle, diff = 120, weather = 'dry') {
    const grid = [{ vehicle, short: 'MAR', compound: 'M', ...aiParams(diff, 5) }];
    const race = new Race(T, { mode: 'trial', grid, weather });
    const [e] = race.entries;
    const laps = [];
    let t1 = Infinity, t6 = Infinity, peak = 0;
    for (let step = 0; step < 30 * 300 && laps.length < 2; step++) {
      const lap = e.lap;
      race.update(1 / 30, { steer: 0, throttle: 0, brake: 0 });
      if (lap && e.lap !== lap) {
        assert.ok(e.lastLapValid && !race.recoveries && !e.impact, vehicle);
        laps.push({ time: e.lastLap, t1, t6, peak });
        t1 = t6 = Infinity;
        peak = 0;
      }
      if (!e.lap) continue;
      const speed = e.body.speed();
      if (e.s > 525 && e.s < 625) t1 = Math.min(t1, speed);
      if (e.s > 1840 && e.s < 1908) t6 = Math.min(t6, speed);
      peak = Math.max(peak, speed);
    }
    assert.equal(laps.length, 2);
    return laps;
  }
  for (const vehicle of ['formA', 'formB', 'proto1', 'proto2', 'falke']) {
    const before = drive(baseline, vehicle), after = drive(circuit, vehicle);
    for (const [i, lap] of after.entries()) {
      assert.ok(lap.t1 > before[i].t1 && lap.t6 > before[i].t6, vehicle);
      assert.ok(lap.time < before[i].time, vehicle);
      assert.ok(lap.peak <= before[i].peak + .03, vehicle + ' peak speed in m/s');
    }
  }
  for (const [diff, weather] of [[50, 'dry'], [110, 'dry'], [120, 'wet']]) {
    assert.deepEqual(drive(circuit, 'proto1', diff, weather), drive(baseline, 'proto1', diff, weather));
  }
});

test('sector three has one outside countdown for each braking approach, clear of pit entry', () => {
  const T = circuit;
  const zones = T.def.brakingBoards.filter(b => b.at > T.def.sectorMetres[1]);
  assert.deepEqual(zones.map(b => b.turn), [9, 11, 12, 13, 14]);
  const t12 = zones.find(b => b.turn === 12);
  assert.deepEqual(t12, { turn: 12, at: 3824, side: 1, max: 100 }, 'T12 has only the standard left-side countdown');
  const markers = [];
  let previous = T.def.sectorMetres[1];
  for (const { at, max, side } of zones) {
    assert.ok(at - max > previous);
    assert.equal(side, -Math.sign(T.kappa[Math.round((at + 12) / T.ds)]));
    for (let n = max; n >= 50; n -= 50) {
      const i = Math.round((at - n) / T.ds);
      assert.ok(!T.pit.zone[i] || side !== T.pit.side);
      markers.push(at - n);
    }
    previous = at;
  }
  // At each onset of braking the driver should have just passed a marker.
  for (const vehicle of ['formA', 'falke']) {
    const grid = [{ isPlayer: true, team: 'Apex', vehicle }];
    const race = new Race(T, { mode: 'trial', grid, weather: 'dry' });
    const v = race.profileFor(1).I.v;
    for (let i = T.sectors[2]; i < T.N - 1; i++) {
      if (v[i - 1] > v[i] + 1e-6 || v[i + 1] >= v[i] - .02) continue;
      const s = i * T.ds;
      assert.ok(markers.some(m => m <= s && s - m <= 65), vehicle + ' braking at ' + Math.round(s));
    }
  }
});

test('Hallberg time trials use DRS and mix fast, medium and slow turns in the last sector', t => {
  t.mock.method(Math, 'random', () => 0.5);
  const T = circuit;
  const apexes = [3252, 3504, 3692, 4108];
  for (const weather of ['dry', 'wet']) {
    const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'formA' }];
    const race = new Race(T, { mode: 'trial', grid, weather });
    const e = race.player;
    e.ai = new AIDriver(e, race, { skill: 0.97, consistency: 1, aggression: 0.5 });
    e.autopilot = true;
    const speeds = [];
    let opened, crossedWithDrs = false;
    for (let tick = 0; tick < 9000 && !e.lastLap; tick++) {
      race.update(1 / 60, { steer: 0, throttle: 0, brake: 0 });
      if (e.lap !== 1) continue;
      if (e.s < 4) crossedWithDrs = e.body.drsOpen;
      if (e.s > 434 && e.body.drsOpen) opened ??= e.s;
      if (e.s > 2590 && e.s < 2850) assert.ok(!e.body.drsOpen);
      speeds[Math.round(e.s / 2)] = e.body.speed() * 3.6;
    }
    assert.ok(e.lastLapValid && e.lastSectors.length === 3 && !race.recoveries, T.id + ' ' + weather);
    assert.ok(crossedWithDrs, 'the run-up now includes the pit-straight detection point');
    assert.ok(Math.abs(opened - 1908) < 4);
    if (weather === 'dry') {
      const [fast1, fast2, medium, slow] = apexes.map(s => speeds[Math.round(s / 2)]);
      assert.ok(fast1 > 250 && fast2 > 250);
      assert.ok(medium > 140 && medium < 220 && slow < 120);
    }
  }
});

test('Hallberg kerbs keep the asphalt clear, with flat fast apexes and two raised anti-cuts', () => {
  const T = circuit, w = T.width / 2;
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle: 'formA' }] });
  const S = race.surf;
  for (let i = 0; i < T.N; i++) {
    for (const side of [1, -1]) assert.equal(race.surfaceAt(i, side * w), S.track);
  }
  for (const [s, side] of [[1750, 1], [4108, -1]]) {
    const i = Math.round(s / T.ds);
    assert.equal(race.surfaceAt(i, side * (w + .6)), S.kerb);
    assert.equal(race.surfaceAt(i, side * (w + 1.8)), S.sausage);
  }
  for (const [s, side] of [[2190, -1], [3252, -1], [3504, 1], [4376, 1]]) {
    assert.equal(race.surfaceAt(Math.round(s / T.ds), side * (w + .6)), S.kerbFlat);
  }
  assert.equal(race.surfaceAt(Math.round(2800 / T.ds), w + .6), S.kerbHigh);
  assert.equal(race.surfaceAt(Math.round(2910 / T.ds), -w - 1), S.kerbExit);
});

const idle = { steer: 0, throttle: 0, brake: 0 };

test('the pit shortcut keeps both verges open across the infield and the left verge open to the gate', () => {
  const T = circuit, P = T.pit, bp = P.bypass;
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, vehicle: 'formA' }] });
  const e = race.player;
  for (const side of [-1, 1]) {
    const end = side < 0 ? bp.len - 100 : bp.len - 1;
    for (let s = 60; s < end; s += 5) {
      const u = s / bp.len;
      race.place(e, P.e0 + u * (P.e1 - P.e0), 0, 20);
      for (const distance of [0, 4, 6, 8, 12, 6, 3, 0]) {
        const p = bp.sample(u, side * distance);
        e.body.setPose(p.x, p.y, Math.atan2(p.ty, p.tx), 20);
        const pr = race.updateTrackPos(e);
        race.walls(e, pr, 0);
        assert.ok(Math.hypot(e.body.X - p.x, e.body.Y - p.y) < .001, 'wall at ' + s + ' m, side ' + side);
        if (distance === 0 || distance === 6) {
          assert.equal(race.axleSurface(e, 'bF', e.idx, e.d), distance ? race.surf.grass : race.surf.runoff);
        }
      }
      assert.ok(e.bypassU != null && race.pitEntryDistance(e) > 0);
    }
  }
});

test('the T15 fence joins the pit wall and stops cars on both sides of the straight', () => {
  const T = circuit, P = T.pit, bp = P.bypass;
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, vehicle: 'formA' }] });
  const e = race.player, join = Math.round((T.length + P.nose0) / T.ds);
  assert.equal(T.wallL[join], P.wallD - P.wallHalf);
  assert.ok(P.wall[join] && P.nose0 <= P.e1);
  for (let i = Math.round((T.length - 366) / T.ds); i * T.ds < T.length + P.lim0; i++) {
    assert.ok(P.wall[i] || !P.entryGap[i] || !P.entryGap[i + 1], 'missing barrier at ' + i);
    const face = P.wall[i] ? P.wallD - P.wallHalf : T.wallL[i];
    for (const side of [-1, 1]) {
      const edge = side < 0 ? face : face + 2 * P.wallHalf;
      race.place(e, i * T.ds, edge + side * .5, 20);
      race.walls(e, e.pr, 0);
      const road = project(T, e.body.X, e.body.Y, i);
      assert.ok(Math.abs(side * (road.d - edge) - 1) < .04, 'impact at ' + i + ', side ' + side);
    }
  }
  // Follow the independent road into the narrowest part of the grass
  // strip, where the car still uses pit coordinates at impact.
  for (let s = bp.len - 100; s < bp.len; s += 2) {
    const u = s / bp.len;
    const p = bp.sample(u, -bp.halfW);
    race.place(e, P.e0 + u * (P.e1 - P.e0), 0, 20);
    const edge = project(T, p.x, p.y, e.idx);
    const back = P.wall[edge.i] ? P.wallD + P.wallHalf : edge.wallL + 2 * P.wallHalf;
    assert.ok(edge.d > back + .35, 'wall clear of pit asphalt at ' + s);
    e.body.setPose(p.x, p.y, Math.atan2(p.ty, p.tx), 20);
    const pr = race.updateTrackPos(e);
    assert.ok(e.bypassU != null);
    race.walls(e, pr, 0);
    const road = project(T, e.body.X, e.body.Y, e.idx);
    assert.ok(Math.abs(road.d - Math.max(edge.d, back + 1)) < .04, 'pit face at ' + s);
  }
});

test('players can steer through the open Hallberg shortcut, visit the garage and merge cleanly', t => {
  t.mock.method(Math, 'random', () => .5);
  const T = circuit;
  for (const [weather, vehicle] of [['dry', 'formA'], ['wet', 'falke']]) {
    const race = new Race(T, { mode: 'trial', weather, grid: [{ isPlayer: true, vehicle }] });
    const e = race.player, b = e.body, P = T.pit;
    race.place(e, P.e0 - 18, P.edgeD, 24);
    let shortcut = false, garage = false, released = false;
    for (let i = 0; i < 80 * 60; i++) {
      if (race.inGarage) {
        garage = true;
        race.leaveGarage('balanced');
      }
      if (e.pit) {
        race.update(1 / 60, idle);
        continue;
      }
      const r = P.rel(e.s);
      if (e.pitExit && !released) {
        assert.ok(Math.abs(r - P.lim1) < .5);
        released = true;
      }
      if (released && r >= P.x1) break;
      // Follow the painted road using steering and throttle on both sides of pit assist.
      if (e.bypassU != null) shortcut = true;
      const s = e.bypassU == null ? r : P.e0 + e.bypassU * (P.e1 - P.e0);
      const p = P.lanePos(s + (r < P.e1 ? 11 : 10));
      const dx = p.x - b.X, dy = p.y - b.Y, v = b.speed();
      const k = 2 * (dy * Math.cos(b.psi) - dx * Math.sin(b.psi)) / (dx * dx + dy * dy);
      const steer = Math.atan(k * (b.p.L + v * v * .00045)) / b.p.steerMax;
      race.update(1 / 60, { steer, throttle: v < (released ? 35 : 24) ? .6 : 0, brake: 0 });
      if (e.pit) assert.ok(e.pit.limiter && Math.abs(e.pit.r - P.lim0) < .5);
      assert.ok(!e.impact && !e.dmg && !race.recoveries);
    }
    assert.ok(shortcut && garage && released && e.stops === 1, T.id + ' ' + weather);
    assert.ok(Math.abs(e.s - P.x1) < 1 && Math.abs(e.d) < T.width / 2 - 1);
  }
});

function pitRace(vehicle = 'formA', weather = 'dry') {
  const race = new Race(circuit, { mode: 'race', laps: 5, pits: 'required', weather,
    grid: [{ isPlayer: true, team: 'Apex', vehicle }] });
  race.start();
  while (!race.racing) race.update(1 / 60, idle);
  race.player.lap = 2;
  race.player.pitReq = true;
  return race;
}

test('Hallberg pit paint stays within the tapers and tyres leave the apron on the visible grass edge', () => {
  const race = pitRace(), T = circuit, P = T.pit;
  const { edge, verge, inside, outside, asphalt, concrete, bays } = P.apron;
  for (const r of [P.e0, P.x1]) {
    assert.equal(inside(r), edge);
    assert.equal(outside(r), edge);
    assert.equal(asphalt(r), verge);
    assert.equal(concrete(r), verge);
  }
  for (const r of [P.lim0, P.lim1]) {
    assert.equal(outside(r), P.laneD + P.laneHalf);
    assert.equal(inside(r), P.laneD - P.laneHalf);
  }
  for (const { r, d } of bays) {
    for (const s of [r - 4.5, r + 4.5]) assert.ok(concrete(s) > d + 4);
  }
  for (let r = P.e1; r <= P.x1; r++) {
    assert.ok(edge <= inside(r) && inside(r) <= outside(r) && outside(r) <= asphalt(r) + 1e-6);
    assert.ok(asphalt(r) <= concrete(r));
    const fi = ((T.length + r) % T.length) / T.ds, i = Math.floor(fi);
    assert.equal(race.surfaceAt(i, concrete(r) - .1, fi - i), race.surf.runoff);
    if (concrete(r) + .1 < T.wallL[i]) assert.equal(race.surfaceAt(i, concrete(r) + .1, fi - i), race.surf.grass);
  }
  let exit = 0;
  markHallbergApron(P, (a, b, d, width) => {
    if (width !== .58) return;
    assert.ok(a > P.nose1, 'hatching starts beyond the wall');
    exit++;
    for (const r of [a, (a + b) / 2, b]) {
      assert.ok(d(r) - width / 2 > edge + .11);
      assert.ok(d(r) + width / 2 < inside(r) - .11);
    }
  }, () => {});
  assert.ok(exit > 2);
});

test('all ten Hallberg pit boxes and drive-throughs release the player at 60 km/h at the green line', t => {
  t.mock.method(Math, 'random', () => .5);
  const T = circuit, P = T.pit;
  assert.ok(P.nose1 + 5 < P.lim1 && P.lim1 === P.x0 && P.x0 < P.x1);
  for (let r = P.e1; r <= P.x1; r++) {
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
    assert.equal(e.pit, null, 'no takeover at the turn-off');
    race.place(e, P.lim0 - .1, P.side * P.laneD, P.speed - 1);
    race.update(1 / 60, idle);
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

test('Hallberg AI completes the pit entry and follows the marked merge in the dry and wet', t => {
  t.mock.method(Math, 'random', () => .5);
  const T = circuit;
  for (const vehicle of ['formA', 'formB', 'proto1', 'proto2', 'falke']) for (const weather of ['dry', 'wet']) {
    const race = pitRace(vehicle, weather), e = race.player;
    race.place(e, T.length - 1050, 0, 40);
    e.ai = new AIDriver(e, race, { skill: .98, consistency: 1, aggression: .5 });
    e.autopilot = true;
    for (let k = 0; k < 5000 && !e.pitExit; k++) race.update(1 / 60, idle);
    assert.ok(e.pitExit && e.stops === 1 && !e.dmg && !race.recoveries);
    assert.ok(Math.abs(e.s - T.pit.x1) < 2 && Math.abs(e.d) < T.width / 2 - 1);
  }
});
