import test from 'node:test';
import assert from 'node:assert/strict';
import { InputFilter } from '../src/inputfilter.js';
import { Net, PROTO } from '../src/net/session.js';
import { aiParams, driverRisk, launchParams } from '../src/sim/difficulty.js';
import { laneLat } from '../src/sim/ai.js';
import { makeField } from '../src/sim/grid.js';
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
  // A missing or unreadable difficulty falls back to the middle of the slider.
  for (const diff of [undefined, 'fast', NaN]) {
    const g = aiParams(diff, 5, 0, () => 0.5);
    assert.ok(Object.values(g).every(Number.isFinite) && Math.abs(g.level - 50) < 1, String(diff));
  }
});

test('one launch in a hundred bogs down, with a spread of ordinary and poor getaways', () => {
  const draws = Array.from({ length: 1000 }, (_, i) => launchParams(i / 1000));
  assert.equal(draws.filter(l => l.delay >= 0.8).length, 10);
  assert.ok(draws.some(l => l.delay > 0 && l.delay < 0.3));
  assert.ok(launchParams(0.005).traction < launchParams(0.05).traction);
  assert.ok(launchParams(0.05).traction < launchParams(0.5).traction);
  assert.ok(launchParams(0.5).traction < launchParams(0.95).traction);
});

test('the same driver can nail a restart or bog down and recover', t => {
  let bite;
  t.mock.method(Math, 'random', () => bite);
  const grid = [{ vehicle: 'formA', ...aiParams(50, 5, 0, () => 0.5) }];
  function getaway(draw) {
    bite = draw;
    const race = start(straight, grid);
    const [car] = race.entries;
    for (let i = 0; i < 90; i++) race.update(1 / 30, idle);
    const metres = car.dist - car.gridS;
    for (let i = 0; i < 150; i++) race.update(1 / 30, idle);
    assert.ok(car.body.speed() > 60 && !race.recoveries && !car.impact);
    return metres;
  }
  const good = getaway(0.95), poor = getaway(0.05), bogged = getaway(0.005);
  assert.ok(good > poor + 5 && poor > bogged + 15);
});

test('the pack keeps up with a timed keyboard launch and fans out before Turn 1', t => {
  for (const size of [20, 40]) {
    t.mock.method(Math, 'random', seeded(42));
    const grid = makeField({ vehicle: 'formA', diff: 50, team: 0, opps: size - 1 });
    // Keep the player in clear air so traffic cannot slow the reference launch.
    grid.unshift({ isPlayer: true, vehicle: 'formA', assists: { tc: true, abs: true, esc: true } });
    const race = start(straight, grid), keys = new InputFilter(), player = race.player;
    const rivals = race.entries.filter(e => e.ai);
    const travel = e => e.dist - e.gridS;
    for (let i = 0; i < 6 * 30; i++) {
      const thr = i >= 6 ? 1 : 0; // react in 200 ms
      const input = keys.update(1 / 30, { thr, brk: 0, steer: 0 }, player.body);
      race.update(1 / 30, { ...input, rawThrottle: thr, ers: true });
      if (i === 89 || i === 179) {
        const distances = rivals.map(travel).sort((a, b) => a - b);
        assert.ok(distances[Math.floor(distances.length / 2)] >= travel(player) * 0.97);
      }
    }
    assert.ok(!player.impact && !race.recoveries);
    assert.ok(rivals.every(e => !e.impact && e.input.launchTraction == null));
    assert.ok(rivals.some(e => e.pos !== e.startPos));
    for (const side of [-1, 1]) {
      const paths = rivals.filter(e => Math.sign(e.gridD) === side).map(e => e.d);
      assert.ok(Math.max(...paths) - Math.min(...paths) > 2, 'rivals split out of both columns');
    }
  }
});

test('a mixed grid waits for individual reactions and launches straight from both columns', t => {
  t.mock.method(Math, 'random', seeded(84));
  const grid = field(50, true);
  t.mock.method(Math, 'random', () => 0.5); // isolate reaction times from clutch mistakes
  const race = start(straight, grid);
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
    assert.ok(Math.abs(launches[e.id] - grid[e.id].startDelay) < 0.04);
    assert.ok(e.dist - e.gridS > 25 && !e.impact);
  }
});

test('a bogged car can get moving while the two cars behind pass it safely', t => {
  t.mock.method(Math, 'random', seeded(84));
  const race = start(straight, field(50, true));
  const slow = race.entries[2], chasers = [race.entries[4], race.entries[6]];
  for (let tick = 0; tick < 120; tick++) {
    race.update(1 / 30, idle);
    for (const e of chasers) {
      if (Math.abs(slow.dist - e.dist) < 3.5) assert.ok(Math.abs(e.d - slow.d) > 2.3);
    }
  }
  assert.ok(slow.ai.startDelay > 0.8 && slow.body.speed() > 15);
  assert.ok(chasers.every(e => e.dist > slow.dist + 6));
  assert.ok(race.entries.every(e => !e.impact) && !race.recoveries);
});

test('a full field clears the first braking zone without a pileup', t => {
  for (const [id, weather, diff, mixed, exit] of [
    ['ardennes', 'wet', 50, true, 350],
    ['dunes', 'dry', 110, false, 640],
    ['valles', 'dry', 110, true, 850],
    ['monza', 'dry', 110, true, 850],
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

// Start with a matched-speed tow. Only the initial poses are staged.
function rolling(T, cars, s, speed) {
  const grid = cars.map(({ vehicle, short, diff }) => ({ vehicle, short, ...aiParams(diff, 5, 0, () => 0.5) }));
  const r = new Race(T, { mode: 'race', laps: 5, grid });
  r.time = 60; r.raceStart = 0; r.racing = true; r.state = 'racing';
  for (const e of r.entries) {
    const { lead = 0, u = 0, lap = 2 } = cars[e.id];
    const i = Math.floor((s + lead) / T.ds);
    const yaw = Math.atan2(laneLat(T, u, i + 1) - laneLat(T, u, i - 1), 2 * T.ds);
    e.lap = lap;
    r.place(e, T.ds * i, laneLat(T, u, i), speed, yaw);
    e.ai.startEnd = 0; e.ai.u = e.ai.uTarget = u;
  }
  return r;
}

test('only a minority gamble, and the same names keep their style across field draws', t => {
  const draw = diff => {
    t.mock.method(Math, 'random', seeded(diff));
    const grid = makeField({ vehicle: 'formA', diff, team: 0, opps: 39, mixed: true });
    return new Map(grid.map(g => [g.short, driverRisk(g.short, g.risk)]));
  };
  const risks = draw(110);
  assert.deepEqual(risks, draw(50));
  const bold = [...risks.values()].filter(risk => risk > 0.8);
  assert.ok(bold.length >= 2 && bold.length < risks.size / 4);
});

test('a bold expert pulls out sooner and brakes later into Turn 1, leaving room alongside', t => {
  function approach(short, diff) {
    t.mock.method(Math, 'random', seeded(613));
    const r = rolling(straight, [
      { vehicle: 'formA', short: 'LEM', diff: diff - 7, lead: 14 },
      { vehicle: 'formA', short, diff },
    ], 360, 65);
    const [a, b] = r.entries;
    let pullOut, brake, gap = Infinity;
    for (let i = 0; i < 30 * 8; i++) {
      r.update(1 / 30, idle);
      if (a.d - b.d > 2.5) pullOut ??= b.s;
      if (b.input.brake > 0.1) brake ??= b.s;
      gap = Math.min(gap, a.dist - b.dist);
      if (Math.abs(a.dist - b.dist) < 5) assert.ok(a.d - b.d > 2.5);
    }
    assert.ok(!a.impact && !b.impact && !r.recoveries && !a.limits && !b.limits);
    return { pullOut, brake, gap };
  }
  const bold = approach('ARA', 120), normal = approach('MAR', 120), patient = approach('VAR', 120);
  const medium = approach('ARA', 50);
  assert.ok(bold.pullOut + 20 < normal.pullOut && normal.pullOut < patient.pullOut);
  assert.ok(bold.brake > normal.brake + 4 && normal.brake > patient.brake);
  assert.ok(bold.gap < 0 && patient.gap > 0);
  assert.ok(medium.brake < bold.brake - 30 && medium.gap > 5);
});

test('both prototypes clear a GT3 through the Ardennes bends, including when lapping', t => {
  const T = track('ardennes');
  for (const diff of [50, 120]) for (const vehicle of ['proto1', 'proto2']) for (const lap of [2, 3]) {
    t.mock.method(Math, 'random', seeded(3143));
    const r = rolling(T, [
      { vehicle: 'falke', short: 'LEM', diff, lead: 14 },
      { vehicle, short: 'MAR', diff, lap },
    ], 2890, 23);
    const [gt, proto] = r.entries;
    let overlap = false;
    for (let i = 0; i < 30 * 15; i++) {
      r.update(1 / 30, idle);
      assert.notEqual(gt.ai.mode, 'defend');
      if (Math.abs(gt.s - proto.s) < 5) {
        overlap = true;
        assert.ok(Math.abs(gt.d - proto.d) > 2.4);
      }
    }
    assert.ok(overlap && proto.s > gt.s + 7, [diff, vehicle, lap].join(' '));
    assert.ok(!gt.impact && !proto.impact && !gt.limits && !proto.limits && !r.recoveries);
  }
});

test('a Hypercar waits behind two GT3s occupying both lines', t => {
  t.mock.method(Math, 'random', seeded(23));
  const r = rolling(straight, [
    { vehicle: 'falke', short: 'LEM', diff: 110, lead: 14, u: 1 },
    { vehicle: 'falke', short: 'SJO', diff: 110, lead: 14, u: -1 },
    { vehicle: 'proto1', short: 'ARA', diff: 110 },
  ], 240, 55);
  const [a, b, c] = r.entries;
  for (let i = 0; i < 30 * 4; i++) {
    r.update(1 / 30, idle);
    assert.ok(c.dist + 6 < Math.min(a.dist, b.dist));
    assert.ok(!c.ai.dive && c.ai.mode !== 'attack' && !c.impact);
  }
});

test('a yellow flag cancels a clear-air braking gamble before turn-in', t => {
  t.mock.method(Math, 'random', () => 0.95);
  const r = rolling(straight, [{ vehicle: 'formA', short: 'ARA', diff: 120 }], 660, 82);
  const [e] = r.entries;
  e.ai.think(0.1);
  assert.ok(e.ai.late > 0);
  r.hazards.push(e.idx + 50);
  e.ai.think(0.1);
  assert.equal(e.ai.late, 0);
  assert.equal(e.ai.dive, 0);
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

// What main.js passes for one-shot qualifying: a flying start from a straight stretch near 280 m before the line.
const QUALI = { mode: 'trial', qualifying: true, rollBack: 280, rollV: 55 };

test('a wet qualifying lap reaches the line from its flying start without a trip to the wall', t => {
  t.mock.method(Math, 'random', () => 0.5);
  for (const id of ['aerodrome', 'hallberg']) {
    const grid = [{ vehicle: 'falke', ...aiParams(110) }];
    const T = track(id), race = new Race(T, { ...QUALI, weather: 'wet', grid });
    const e = race.entries[0];
    assert.ok(T.length - e.gridS >= 150, id);
    for (let i = 0; i < 40 * 30 && !e.lap; i++) race.update(1 / 30, idle);
    assert.ok(e.lap === 1 && !e.impact && !race.recoveries, id);
  }
});

test('rivals see a car in the pit exit lane on a circuit with no width table', t => {
  t.mock.method(Math, 'random', seeded(3));
  assert.equal(straight.halfWidth, undefined);
  const race = start(straight, field(50).slice(0, 4)), P = straight.pit;
  for (let i = 0; i < 60; i++) race.update(1 / 30, idle);
  // Vallmar's exit lane runs 10 m past the limiter line before it opens onto the road.
  const o = race.entries[0], s = (P.lim1 + P.x0) / 2;
  assert.ok(P.lim1 < P.x0);
  o.exitLane = true; o.s = s; o.idx = Math.floor(s / straight.ds); o.d = P.side * (straight.width / 2 + 4);
  for (const e of race.entries.slice(1)) assert.doesNotThrow(() => e.ai.think(0.1));
});

test('the final ten difficulty points improve clean lap pace for every vehicle', t => {
  t.mock.method(Math, 'random', () => 0.5);
  function lap(vehicle, diff) {
    const grid = [{ vehicle, compound: 'S', ...aiParams(diff) }];
    const race = new Race(straight, { ...QUALI, grid });
    const e = race.entries[0];
    for (let tick = 0; tick < 30 * 150 && !e.lastLap; tick++) {
      race.update(1 / 30, idle);
      // Check the 850 m across the timing line directly. Lap time also
      // depends on each engine and the braking distance into Turn 1.
      if (diff === 110 && e.lap === 1 && (e.s > straight.length - 350 || e.s < 500)) {
        // (from a flying start the hybrid prototype runs into its rev limiter here: easing off there is not a lift)
        assert.ok(e.input.throttle === 1 || e.body.speed() > 0.98 * e.body.p.gears.at(-1), vehicle + ' lifted on the main straight at ' + Math.round(e.s));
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

test('Nightmare sits above the slider: only its rivals get the extra clear-air pace', () => {
  for (let i = 0; i < 200; i++) {
    assert.ok(aiParams(110).level <= 110, 'Expert never draws a Nightmare level');
    assert.ok(aiParams(120).level > 110, 'every Nightmare rival is past 110');
  }
  const T = track('vallmar');
  const pace = (diff) => new Race(T, { mode: 'trial', grid: [{ vehicle: 'formA', short: 'MAR', ...aiParams(diff, 5, 0, () => .5) }] }).entries[0].ai.expert;
  assert.equal(pace(100), 0);
  assert.equal(pace(110), 0);
  assert.equal(pace(120), 1);
});
