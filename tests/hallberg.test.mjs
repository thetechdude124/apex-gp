import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { hallbergPracticeEnabled, startHallbergRun, updateHallbergRun } from '../src/sim/hallbergPractice.js';

const track = id => buildTrack(TRACKS.find(t => t.id === id));
const original = track('hallberg');
const layouts = ['hallberg-a', 'hallberg-b', 'hallberg-c'].map(track);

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
      assert.ok(Math.abs(e.s - (sector3 ? 2932 : 1250)) < 1);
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

test('Hallberg keeps the pit straight and shifts the hairpin and fast pair 100 m down the straight', () => {
  assert.ok(Math.abs(original.length - 4248) < 1);
  const tangent = Math.round(2400 / original.ds);
  for (const T of layouts) {
    assert.ok(T.length > original.length * 1.1 && T.length < original.length * 1.2);
    assert.deepEqual(T.sectors, [0, 1416, 2932].map(s => Math.round(s / T.ds)));
    for (let s = -440; s <= 3400; s += 10) {
      const shift = s < 2400 ? 0 : 100;
      const p = original.pit.pos(s, 0), q = T.pit.pos(s + shift, 0);
      assert.ok(Math.hypot(q.x - p.x - shift * original.tx[tangent],
        q.y - p.y - shift * original.ty[tangent]) < 0.1, T.id + ' at ' + s);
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
      { detect: at(1660), start: at(1908), end: at(2530) },
    ]);
    assert.ok(T.kappa[at(1870)] < -1 / 40 && Math.abs(T.kappa[at(1908)]) < 1 / 1000);
    assert.ok(T.kappa[at(2192)] < -1 / 300 && T.kappa[at(2750)] > 1 / 30);
  }
});

test('Hallberg time trials use DRS and mix fast, medium and slow turns on three distinct routes', t => {
  t.mock.method(Math, 'random', () => 0.5);
  // Dry F1 apex speeds at T9–10, a medium bend and the main slow corner on each route.
  const apexes = [[4208, 3712], [3676, 3936], [3640, 4057]];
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
        if (e.s > 2540 && e.s < 2800) assert.ok(!e.body.drsOpen);
        speeds[Math.round(e.s / 2)] = e.body.speed() * 3.6;
      }
      assert.ok(e.lastLapValid && e.lastSectors.length === 3 && !race.recoveries, T.id + ' ' + weather);
      assert.ok(Math.abs(opened - 1908) < 4);
      if (weather === 'dry') {
        const [fast1, fast2, medium, slow] = [3136, 3452, ...apexes[i]].map(s => speeds[Math.round(s / 2)]);
        assert.ok(fast1 > 250 && fast2 > 250);
        assert.ok(medium > 140 && medium < 220 && slow < 120);
      }
    }
  }
});
