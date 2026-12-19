import test from 'node:test';
import assert from 'node:assert/strict';
import { Radio } from '../src/radio.js';
import { allClips } from '../src/radio-lines.js';
import { Race } from '../src/sim/race.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';

const track = buildTrack(TRACKS[0]);
const clips = new Set(allClips().map(c => c.id));

function session(vehicle = 'mercedes') {
  const grid = [{ short: 'VAR' }, { isPlayer: true }, { short: 'ARA' }].map(e => ({ ...e, vehicle }));
  const race = new Race(track, { grid, laps: 8, mode: 'race', pits: 'off' });
  Object.assign(race, { racing: true, state: 'racing', time: 30, raceStart: 0, drsEnabled: true });
  const [a, p, b] = race.entries;
  for (const e of race.entries) { e.lap = 2; e.launchPending = false; }
  race.order = [a, p, b]; p.interval = 3; b.interval = 2;
  const calls = [], radio = new Radio({});
  radio.loaded = true;
  radio.reset(race);
  // Capture the clips at dispatch. Exercise the real busy channel separately below.
  radio.play = make => {
    const call = typeof make === 'function' ? make() : make;
    for (const line of call) assert.ok(clips.has(line.id), line.id);
    calls.push(call.map(line => line.id).join(' '));
  };
  function tick(seconds = 0, ask = false, live = true) {
    race.time += seconds;
    radio.update(race, p, 1 / 60, live, ask);
  }
  return { race, a, p, b, radio, calls, tick };
}

test('passing at the line does not turn the old target into a tenth-behind warning', () => {
  const { race, a, p, b, calls, tick } = session();
  race.place(a, 400, 2, 40); race.place(p, 396, -2, 40); race.place(b, 250, 0, 40);
  race.updatePositions(); tick();
  for (const e of race.entries) e.lap++;
  race.place(p, 404, -2, 40); race.place(a, 400, 2, 40); race.place(b, 250, 0, 40);
  race.updatePositions();
  assert.equal(p.pos, 1);
  assert.ok(Math.abs(a.interval - 0.1) < 0.001);
  tick(1);
  assert.deepEqual(calls, ['p_1']);
  tick(1, true);
  assert.equal(calls.at(-1), 'p_1'); // the button uses the same post-pass filter
  tick(15);
  assert.equal(calls.length, 2); // a steady tenth is still not news
  p.sectorIdx = 1; a.interval = 1.9; tick(10);
  p.sectorIdx = 2; a.interval = 0.7; tick(20);
  assert.match(calls.at(-1), /^behind_VAR gap_7 close_by_\d gap_12$/);
});

test('a pass leaves a new target ahead and does not carry DRS or trends across rivals', () => {
  const { race, a, p, b, calls, tick } = session('formA');
  race.order = [a, b, p]; p.pos = 3; p.interval = 1.9; p.sectorIdx = 1; tick();
  race.order = [a, p, b]; p.pos = 2; p.interval = 0.8; b.interval = 0.1; p.sectorIdx = 2;
  p.drsAvail = b.drsAvail = true;
  tick(15, true);
  assert.deepEqual(calls, ['ahead_VAR gap_8']);
  tick(20);
  assert.equal(calls.length, 1);
  b.drsNote = { t: race.time }; tick();
  assert.equal(calls.at(-1), 'def_ARA');
  tick(20); assert.equal(calls.length, 2);
});

test('only a meaningful change on the same car earns a split or lap report', () => {
  const { p, b, calls, tick } = session();
  p.sectorIdx = 1; p.interval = 1.7; tick();
  p.sectorIdx = 2; p.interval = 0.9; tick(25);
  assert.match(calls[0], /^ahead_VAR gap_9 catch_by_\d gap_8$/);
  p.lap++; p.sectorIdx = 0; tick(30);
  assert.match(calls[1], /^p_2$/);
  p.lap++; tick(75); // five laps left
  p.lap++; tick(75); // four laps left and no change
  assert.equal(calls.length, 3);
  b.interval = 1.5; p.lap++; tick(75);
  assert.match(calls.at(-1), /^laps_3_\d behind_ARA gap_15 close_by_\d gap_5$/);
});

test('requests use current strategy, credible gaps or position, even during routine radio quiet', () => {
  const { race, a, p, b, calls, tick } = session();
  b.interval = 0.6; b.remote = true; tick(0, true);
  assert.deepEqual(calls, ['behind_X gap_6']);
  p.lap++; tick(1); tick(1, true);
  assert.equal(calls.length, 1); // no automatic lap echo or button spam
  b.pit = {}; tick(1); // rival's pit entry happened during radio quiet
  p.interval = 1.6; tick(3, true);
  assert.equal(calls.at(-1), 'ahead_VAR gap_16');
  a.penalty = 3; tick(6, true);
  assert.match(calls.at(-1), /^ahead_VAR gap_16 pen_ahead_\d$/);
  p.penalty = 3; p.lap = 7; b.pit = null; tick(6, true);
  assert.match(calls.at(-1), /behind_X gap_6 pen_carry_\d$/);
  race.pitRule = 'required'; tick(6, true);
  assert.match(calls.at(-1), /^box_last_\d$/);
  race.weatherPlan = 'raining'; race.changing = true; race.rain = .1; tick(6, true);
  assert.doesNotMatch(calls.at(-1), /^rain_box/);
  race.wetness = .76; tick(6, true);
  assert.match(calls.at(-1), /^rain_box_\d$/);
  race.pitRule = 'off'; a.retired = true; b.finishedAt = race.time;
  tick(6, true);
  assert.match(calls.at(-1), /^laps_2_\d p_2$/);
});

test('unavailable and out-of-range timing never invents a tenth or a capped gap', () => {
  const { p, b, calls, tick } = session();
  for (const gap of [0, 0.001, -1, NaN, Infinity, 55]) {
    p.interval = b.interval = gap; tick(6, true);
    assert.equal(calls.at(-1), 'p_2');
  }
  assert.equal(calls.length, 6);
});

test('a rival still owing a stop is news once, and the driver can ask again', () => {
  const { race, p, calls, tick } = session();
  race.pitRule = 'required'; p.stops = 1; p.interval = 1.4;
  p.lap++; tick();
  assert.match(calls[0], /^p_2 ahead_VAR gap_14 must_stop_\d$/);
  p.lap++; tick(80);
  assert.match(calls[1], /^laps_5_\d$/);
  tick(6, true);
  assert.match(calls[2], /^ahead_VAR gap_14 must_stop_\d$/);
});

test('solo updates give a braking corner or personal best instead of a fictitious race gap', () => {
  const { race, p, calls, tick } = session();
  race.mode = 'trial'; race.order = race.entries = [p];
  tick(0, true);
  assert.match(calls[0], /^(turn_\d+|last_corner)_0$/);
  p.lap = 3; p.sectorIdx = 1; p.curSectors[0] = p.bestSectors[0] = 29;
  tick(6, true);
  assert.equal(calls[1], 'pb_1_0');
  race.quali = { done: true }; tick(6, true);
  assert.equal(calls.length, 2);
});

test('manual calls stay in live play and respect the safety car and session reset', () => {
  const { race, p, radio, calls, tick } = session();
  tick(0, true, false); p.autopilot = true; tick(0, true); p.autopilot = false;
  race.racing = false; tick(0, true); race.racing = true;
  p.finishedAt = 27; tick(0, true); p.finishedAt = null;
  assert.deepEqual(calls, []);
  race.sc = { phase: 'lead', owe: {} }; tick(0, true);
  assert.match(calls[0], /^sc_out_\d$/);
  race.sc.phase = 'inlap'; tick(7, true);
  assert.match(calls[1], /^sc_in_\d$/);
  race.sc = null; race.time = 20; radio.reset(race); tick(0, true);
  assert.equal(calls.at(-1), 'behind_ARA gap_20');
});

test('an urgent event cuts into a text-only reply and neither requests nor lap reports get queued', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { race, p, radio, tick } = session();
  delete radio.play;
  const text = [];
  radio.voice = false;
  radio.show = line => { if (line) text.push(line); };
  tick(0, true); assert.match(text[0], /Arakawa behind, 2.0/);
  p.lap++; tick(20, true); tick(6, true);
  assert.equal(text.length, 1);
  assert.equal(radio.next, null);
  race.events.push({ text: '+3s PENALTY: TRACK LIMITS' }); tick(0, true);
  assert.match(text[1], /track limits/i);
  race.events.push({ text: 'SAFETY CAR DEPLOYED' }); tick();
  assert.match(text[2], /safety car/i);
  t.mock.timers.tick(10000);
  assert.equal(radio.busy, false);
  assert.equal(text.length, 3);
});

test('a request cannot displace a pending flag, and a cleared yellow is never read late', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { race, p, radio, tick } = session();
  delete radio.play;
  const shown = [];
  radio.show = line => { if (line) shown.push(line); };
  p.body.vx = 40;
  race.events.push({ text: 'GREEN FLAG' }); tick();
  race.hazards = [p.idx]; tick(1, true);
  assert.ok(radio.next);
  t.mock.timers.tick(1500 + shown[0].length * 50);
  assert.equal(radio.busy, false);
  race.hazards = []; tick(2, true); // the break between calls
  t.mock.timers.tick(500);
  assert.equal(radio.next, null);
  assert.equal(shown.length, 1);
  tick(1, true);
  assert.match(shown[1], /Arakawa behind/);
});
