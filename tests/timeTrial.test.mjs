import test from 'node:test';
import assert from 'node:assert/strict';
import { AIDriver } from '../src/sim/ai.js';
import { Race } from '../src/sim/race.js';
import { takeSnapshot, restoreSnapshot } from '../src/sim/snapshot.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { carParams } from '../src/sim/vehicles.js';

const circuits = TRACKS.map(def => buildTrack(def));
const idle = { throttle: 0, brake: 0, steer: 0 };
const grid = [{ isPlayer: true, vehicle: 'formA', compound: 'S', setup: { downforce: 'balanced', diff: 35 } }];

function advance(race, done) {
  for (let i = 0; !done() && i < 60 * 55; i++) race.update(1 / 60, idle);
  assert.ok(done(), `${race.T.id} timed out at ${race.player.s} m`);
}

test('rolling approaches lead into a flying start on every circuit', t => {
  t.mock.method(Math, 'random', () => 0.5);
  // Approximate distance from the first apex of the final sequence to the line.
  const apex = { vallmar: 740, styria: 652, valles: 704, santerno: 764, ardennes: 368, dunes: 640, aerodrome: 486, monza: 923, suzuka: 704, daytona: 1910, monaco: 644 };
  for (const track of circuits) for (const weather of ['dry', 'wet']) {
    const race = new Race(track, { mode: 'trial', grid, weather });
    const { player: e, T } = race;
    if (T.id === 'hallberg') {
      assert.ok(Math.abs(e.s - 4172) < .01, 'Hallberg starts on the approach to T14');
    } else if (T.id === 'meadow') {
      assert.ok(T.length - e.s >= 240, 'leave room to get up to speed');
      assert.ok(T.kappa.subarray(e.idx).every(k => Math.abs(k) < 1 / 1000), 'a straight run to the line');
    } else if (T.id === 'indianapolis') {
      assert.ok(Math.abs(T.length - e.s - 1650) < .01, 'Indianapolis starts on the backstretch before T3');
    } else {
      const run = T.length - e.s - apex[T.id];
      assert.ok(run >= 95 && run <= (T.id === 'aerodrome' ? 300 : 125), T.id);
    }
    assert.ok(T.pit.rel(e.s) < T.pit.e0, T.id);
    assert.ok(Math.abs(T.kappa[e.idx]) < 1 / 500 && Math.abs(e.d - T.rl.alpha[e.idx]) < 0.3, T.id);
    assert.ok(e.body.speed() > 30 && !e.launchPending && e.lapStart == null);
    e.autopilot = true;
    e.ai = new AIDriver(e, race, { skill: .97, consistency: 1 });
    advance(race, () => e.lap === 1);
    assert.ok(!e.impact && !race.recoveries && !e.pit && e.lapStart > 0 && e.lastLap == null, T.id);
    assert.deepEqual(race.trialLaps, []);
    if (T.id === 'ardennes') assert.ok(e.body.drsOpen, 'Ardennes starts after DRS detection');
    if (T.id === 'monza') assert.ok(e.body.drsOpen, 'Monza carries DRS across the timing line');
  }
});

function pit(race, request) {
  const { T, player: e } = race, P = T.pit;
  race.place(e, P.lim0 - 1, P.side * P.laneD, P.speed - 1);
  if (request) assert.ok(race.requestPit(e));
  for (let k = 0; !e.pit && k < 8; k++) race.update(1 / 60, idle);
  assert.ok(e.pit?.stop && e.lapStart == null, T.id);
  advance(race, () => race.inGarage);
  const box = P.lanePos(P.boxes[e.box], P.boxD - P.laneD);
  assert.ok(Math.hypot(e.body.X - box.x, e.body.Y - box.y) < .01, T.id);
  assert.equal(e.body.speed(), 0);
  assert.equal(e.pit.phase, 'stop');
}

test('driving into any pit lane holds the box until release, regardless of Grand Prix rules', () => {
  for (const T of circuits) {
    const race = new Race(T, { mode: 'trial', pits: 'off', grid });
    const e = race.player;
    assert.equal(race.pitRule, 'optional');
    assert.equal(race.leaveGarage('high'), false);
    assert.ok(race.requestPit(e) && e.pitReq);
    assert.ok(race.requestPit(e) && !e.pitReq);
    pit(race, false);
    assert.equal(race.leaveGarage('unknown'), false);
    const t = race.time, oldLine = race.humanProfile();
    for (let i = 0; i < 300; i++) race.update(.05, { ...idle, throttle: 1 });
    assert.equal(race.time, t);
    assert.equal(e.pit.stopT, 0);
    assert.equal(e.stops, 0);
    assert.ok(race.leaveGarage('high'));
    assert.equal(race.leaveGarage('low'), false);
    assert.deepEqual(e.body.p, carParams('formA', 'high', true, T.def.steerLock));
    assert.equal(e.body.diff, 35);
    assert.notEqual(race.humanProfile(), oldLine);
    advance(race, () => !e.pit);
    assert.equal(e.stops, 1);
    assert.equal(e.body.compound, 'S');
    assert.ok(e.pitExit && Math.abs(e.body.speed() - T.pit.speed) < .3 && !e.pitReq);
    assert.equal(e.lapStart, null, T.id);
    assert.equal(e.lastLap, null);
    assert.equal(e.bestLap, null);
    assert.deepEqual(race.trialLaps, []);
  }
});

// Jump over the rest of the circuit, then drive through the actual timing beam.
function cross(race, seconds) {
  race.time += seconds;
  race.place(race.player, race.T.length - .2, 0, 40);
  race.update(1 / 60, idle);
}

test('only valid flying laps rank, with the setup used at the time, across visits and rewinds', () => {
  const race = new Race(circuits[0], { mode: 'trial', grid, pits: 'required' });
  const e = race.player;
  cross(race, 10);
  cross(race, 82);
  const first = e.bestLap, trace = e.bestTrace;
  e.lapValid = false;
  cross(race, 79);
  assert.equal(e.lastLapValid, false);
  assert.deepEqual(race.trialLaps, [{ lap: 1, time: first, downforce: 'balanced' }]);
  const snap = takeSnapshot(race);
  pit(race, true);
  assert.ok(race.leaveGarage('low'));
  advance(race, () => !e.pit);
  cross(race, 65);
  assert.equal(e.bestLap, first);
  assert.equal(e.bestTrace, trace);
  assert.equal(race.trialLaps.length, 1);
  const flyingLap = e.lap;
  cross(race, 80);
  assert.ok(e.bestLap < first);
  assert.deepEqual(race.trialLaps[1], { lap: flyingLap, time: e.bestLap, downforce: 'low' });
  pit(race, true);
  assert.ok(race.leaveGarage('high'));
  advance(race, () => !e.pit);
  assert.equal(e.stops, 2);
  assert.equal(race.trialLaps.length, 2);
  assert.ok(!race.events.some(ev => /WINDOW|EARLY STOP|PENALTY/.test(ev.text)));
  restoreSnapshot(race, snap);
  assert.equal(race.trialLaps.length, 1);
  assert.equal(e.bestLap, first);
  assert.equal(e.body.p.downforce, 'balanced');
});

test('qualifying starts as a flying lap and cannot open the garage', () => {
  const T = circuits.find(t => t.id === 'vallmar');
  const race = new Race(T, { mode: 'trial', qualifying: true, rollBack: 280, rollV: 55, grid });
  const e = race.player;
  // a flying start: at least 280 m back, on the racing line, at the speed a full lap carries there
  const back = T.length - e.gridS, i = Math.round(e.gridS / T.ds) % T.N;
  assert.ok(back >= 280 && back <= 1180);
  assert.ok(Math.abs(T.rl.kappa[i]) <= 1 / 600, 'never starts in a corner');
  assert.equal(e.gridD, T.rl.alpha[i]);
  assert.ok(e.body.speed() > 55, 'faster than the old fixed 198 km/h roll');
  assert.equal(race.requestPit(e), false);
  race.enterPit(e, T.pit.e0, T.pit.edgeD);
  assert.equal(e.pit.stop, false);
  advance(race, () => !e.pit);
  assert.equal(e.stops, 0);
});
