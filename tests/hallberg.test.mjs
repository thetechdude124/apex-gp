import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { STRIP } from '../src/sim/kerbs.js';
import { terrainGrid, keepTree } from '../src/render/hallbergLandscape.js';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';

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

test('the circuit picker has one Hallberg with the selected route, timing and overcast weather', () => {
  assert.deepEqual(TRACKS.filter(t => /hallberg/i.test(t.name)).map(t => t.id), ['hallberg']);
  const T = circuit;
  assert.equal(T.name, 'Hallberg Waldring');
  assert.ok(Math.abs(T.length - 4911.3) < .1);
  assert.equal(T.width, 12.5);
  assert.equal(T.def.time, 'overcast');
  assert.deepEqual(T.sectors, [0, 1416, 2982].map(s => Math.round(s / T.ds)));
});

test('moulded Hallberg kerbs taper at both ends and have no invisible raised edges', () => {
  const T = circuit, w = T.width / 2;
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

test('Hallberg DRS opens at T6 exit, spans the kink and preserves the pit straight zone', () => {
  const T = circuit;
  const at = s => Math.round(s / T.ds);
  assert.deepEqual(T.drs, [
    { detect: at(T.length - 404), start: at(T.length - 224), end: at(434) },
    { detect: at(1660), start: at(1908), end: at(2580) },
  ]);
  assert.ok(T.kappa[at(1870)] < -1 / 40 && Math.abs(T.kappa[at(1908)]) < 1 / 1000);
  assert.ok(T.kappa[at(2192)] < -1 / 300 && T.kappa[at(2800)] > 1 / 30);
});

test('Hallberg time trials use DRS and mix fast, medium and slow turns in the last sector', t => {
  t.mock.method(Math, 'random', () => 0.5);
  const T = circuit;
  const apexes = [3252, 3504, 3692, 4108];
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
      if (e.s > 2590 && e.s < 2850) assert.ok(!e.body.drsOpen);
      speeds[Math.round(e.s / 2)] = e.body.speed() * 3.6;
    }
    assert.ok(e.lastLapValid && e.lastSectors.length === 3 && !race.recoveries, T.id + ' ' + weather);
    assert.ok(Math.abs(opened - 1908) < 4);
    if (weather === 'dry') {
      const [fast1, fast2, medium, slow] = apexes.map(s => speeds[Math.round(s / 2)]);
      assert.ok(fast1 > 250 && fast2 > 250);
      assert.ok(medium > 140 && medium < 220 && slow < 120);
    }
  }
});

test('Hallberg kerbs keep the asphalt clear, with flat fast apexes and three raised anti-cuts', () => {
  const T = circuit, w = T.width / 2;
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
  const race = new Race(circuit, { mode: 'race', laps: 5, pits: 'required', weather,
    grid: [{ isPlayer: true, team: 'Apex', vehicle }] });
  race.start();
  while (!race.racing) race.update(1 / 60, idle);
  race.player.lap = 2;
  race.player.pitReq = true;
  return race;
}

test('all ten Hallberg pit boxes and drive-throughs release the player at 80 km/h at the green line', t => {
  t.mock.method(Math, 'random', () => .5);
  const T = circuit, P = T.pit;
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

test('Hallberg AI completes the pit entry and follows the marked merge in the dry and wet', t => {
  t.mock.method(Math, 'random', () => .5);
  const T = circuit;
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
