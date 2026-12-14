import test from 'node:test';
import assert from 'node:assert/strict';
import { Net, PROTO } from '../src/net/session.js';
import { aiParams } from '../src/sim/difficulty.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { VEHICLES, rivalVehicle } from '../src/sim/vehicles.js';

const idle = { throttle: 0, brake: 0, steer: 0 };
const track = id => buildTrack(TRACKS.find(t => t.id === id));
const straight = track('vallmar');

function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

function field(diff, mixed = false) {
  return Array.from({ length: 20 }, (_, k) => ({
    team: 'Team ' + (k >> 1), name: 'Driver ' + k,
    ...aiParams(diff, 1 + (k >> 1), k % 2),
    compound: ['S', 'M', 'M', 'H'][Math.floor(Math.random() * 4)],
  })).sort((a, b) => b.level - a.level)
    .map((g, i) => ({ ...g, vehicle: rivalVehicle(i, 'formA', mixed) }));
}

function start(T, grid, weather = 'dry') {
  const race = new Race(T, { mode: 'race', laps: 3, grid, weather });
  race.start();
  while (!race.racing) race.update(1 / 30, idle);
  return race;
}

test('difficulty is the centre of a field with distinct pace, lines and reactions', () => {
  const draw = seeded(1729);
  const drivers = Array.from({ length: 200 }, (_, k) => aiParams(50, 1 + (k % 10), k % 2, draw));
  const levels = drivers.map(g => g.level);
  assert.ok(Math.abs(levels.reduce((a, b) => a + b) / levels.length - 50) < 1);
  assert.ok(Math.min(...levels) < 45 && Math.max(...levels) > 55);
  assert.ok(levels.every(l => l >= 42 && l <= 58));
  for (const key of ['skill', 'brake', 'aggression', 'lineBias', 'startDelay']) {
    assert.ok(new Set(drivers.map(g => g[key].toFixed(2))).size > 6, key);
  }
  for (const diff of [0, 110]) {
    const ends = [aiParams(diff, 1, 0, () => 1), aiParams(diff, 10, 1, () => 0)];
    assert.ok(ends[0].level <= 110 && ends[1].level >= 0 && ends[0].skill > ends[1].skill);
  }
});

test('a mixed grid waits for individual reactions and launches straight from both columns', t => {
  t.mock.method(Math, 'random', seeded(84));
  const race = start(straight, field(50, true));
  const launches = [];
  for (let tick = 0; tick < 120; tick++) {
    race.update(1 / 30, idle);
    for (const e of race.entries) {
      if (!e.input.hold) launches[e.id] ??= race.time - race.raceStart;
      if (e.dist - e.gridS > 25) continue;
      assert.ok(Math.abs(e.d - e.gridD) < 0.15, e.name);
      assert.ok(Math.abs(e.input.steer) < 0.05, e.name);
    }
  }
  assert.ok(new Set(launches).size > 3);
  for (const e of race.entries) {
    assert.ok(Math.abs(launches[e.id] - e.ai.startDelay) < 0.04);
    assert.ok(e.dist - e.gridS > 25 && !e.impact);
  }
});

test('a full field clears the first braking zone without a pileup', t => {
  for (const [id, weather, diff, mixed, exit] of [
    ['ardennes', 'wet', 50, true, 350],
    ['dunes', 'dry', 110, false, 640],
    ['valles', 'dry', 110, true, 850],
  ]) {
    t.mock.method(Math, 'random', seeded(23));
    const T = track(id), race = start(T, field(diff, mixed), weather);
    for (let tick = 0; tick < 30 * 32 && race.entries.some(e => e.dist < T.length + exit); tick++) {
      race.update(1 / 30, idle);
      for (const e of race.entries) {
        if (e.dist - e.gridS > 100) assert.ok(e.body.speed() > 4, id + ' ' + e.name);
      }
    }
    assert.ok(!race.recoveries, id);
    assert.ok(race.entries.every(e => e.dist >= T.length + exit && !e.contact && !e.dnf), id);
  }
});

test('a missed player launch leaves room for the cars behind to get by', t => {
  t.mock.method(Math, 'random', seeded(5));
  const grid = field(110).slice(0, 10);
  grid[0] = { isPlayer: true };
  const race = start(straight, grid);
  for (let i = 0; i < 8 * 30; i++) race.update(1 / 30, idle);
  assert.equal(race.player.body.speed(), 0);
  assert.ok(!race.recoveries && !race.player.impact);
  for (const e of race.entries.slice(1)) assert.ok(e.dist > race.player.dist + 60, e.name);
});

test('a faster car can leave its column to pass once the other side clears', t => {
  t.mock.method(Math, 'random', () => 0.5);
  const grid = ['falke', 'formA', 'formA'].map(vehicle => ({ vehicle, ...aiParams(110) }));
  const race = start(straight, grid);
  const [gt, , chaser] = race.entries;
  for (let i = 0; i < 10 * 30; i++) race.update(1 / 30, idle);
  assert.ok(chaser.dist > gt.dist + 10);
  assert.ok(race.entries.every(e => !e.impact));
});

test('the host uses the profile assigned to each seat when friends disconnect', t => {
  const host = new Net();
  t.after(() => host.reset());
  host.role = 'host';
  host.nextId = 1;
  host.players = [{ id: 0 }];
  const links = [{ send() {} }, { send() {} }];
  for (const link of links) {
    host._accept(link);
    link.onmsg({ t: 'hello', v: PROTO });
  }
  const grid = [
    { o: 2, remote: true, takeover: aiParams(50, 8, 1, () => 0.2) },
    { o: 0, isPlayer: true },
    { o: 1, remote: true, takeover: aiParams(50, 2, 0, () => 0.8) },
  ];
  host.startRace({ grid });
  host.attach(new Race(straight, { grid }));
  for (const link of links) link.onclose();
  for (const i of [0, 2]) {
    const e = host.race.entries[i];
    assert.equal(e.remote, false);
    assert.equal(e.ai.skill, grid[i].takeover.skill);
    assert.equal(e.ai.lineBias, grid[i].takeover.lineBias);
  }
  assert.equal(host.race.player.ai, null);
});

test('the qualifying run-up can start in a wet corner without a trip to the wall', t => {
  t.mock.method(Math, 'random', () => 0.5);
  const grid = [{ vehicle: 'falke', ...aiParams(110) }];
  const race = new Race(track('aerodrome'), { mode: 'trial', weather: 'wet', rollBack: 280, rollV: 55, grid });
  const e = race.entries[0];
  for (let i = 0; i < 15 * 30 && !e.lap; i++) race.update(1 / 30, idle);
  assert.ok(e.lap === 1 && !e.impact && !race.recoveries);
});

test('the final ten difficulty points improve clean lap pace for every vehicle', t => {
  t.mock.method(Math, 'random', () => 0.5);
  function lap(vehicle, diff) {
    const grid = [{ vehicle, compound: 'S', ...aiParams(diff) }];
    const race = new Race(straight, { mode: 'trial', rollBack: 280, rollV: 55, grid });
    const e = race.entries[0];
    for (let tick = 0; tick < 30 * 150 && !e.lastLap; tick++) {
      race.update(1 / 30, idle);
      // Check the 850 m across the timing line directly. Lap time also
      // depends on each engine and the braking distance into Turn 1.
      if (diff === 110 && e.lap === 1 && (e.s > straight.length - 350 || e.s < 500)) {
        assert.equal(e.input.throttle, 1, vehicle + ' lifted on the main straight at ' + Math.round(e.s));
      }
    }
    assert.ok(e.lastLapValid && !race.recoveries && !e.impact, vehicle);
    return e.lastLap;
  }
  for (const vehicle of Object.keys(VEHICLES)) {
    const medium = lap(vehicle, 50), hard = lap(vehicle, 100), fastest = lap(vehicle, 110);
    assert.ok(fastest < hard && hard < medium - 2, [vehicle, fastest, hard, medium].join(' '));
  }
});
