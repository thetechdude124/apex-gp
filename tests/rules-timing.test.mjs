// Lap timing, DRS, classification, the qualifying start and the weather call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { computeProfile } from '../src/sim/physics.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';

const circuits = TRACKS.map(def => buildTrack(def));
const track = id => circuits.find(t => t.id === id);
const idle = { throttle: 0, brake: 0, steer: 0 }, gas = { ...idle, throttle: 1 };

function racing(T, opts = {}) {
  const race = new Race(T, { grid: [{ isPlayer: true, team: 'A' }, { team: 'B', skill: .9 }, { team: 'C', skill: .9 }], laps: 5, ...opts });
  race.state = 'racing'; race.racing = true; race.raceStart = 0;
  for (const e of race.entries) { e.launchPending = false; e.lap = 2; }
  return race;
}

test('a DRS zone that ends after the next detection line does not wipe that zone (Styria zone 2)', () => {
  let found = 0;
  for (const T of circuits) {
    const inside = (z, i) => (z.start <= z.end ? i >= z.start && i < z.end : i >= z.start || i < z.end);
    for (const a of T.drs) for (const b of T.drs) {
      if (a === b || !inside(a, b.detect)) continue;
      found++;
      const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, vehicle: 'formA' }] }), e = race.player, at = i => { const prev = e.idx = i - 1; e.idx = i; e.s = i * T.ds; race.timing(e, prev, prev * T.ds); };
      at(b.detect);
      assert.ok(e.drsAvail && e.drsArmedFor === b.start, T.id + ': armed for the second zone');
      // still in the first zone: what was given for the second does not open here
      race.place(e, (b.detect + 3) * T.ds, 0, 70);
      race.update(1 / 60, { ...gas, drs: true });
      assert.equal(e.body.drsOpen, false, T.id);
      at(a.end);
      assert.equal(e.drsAvail, true, T.id + ': the first zone ending leaves the second armed');
      race.place(e, (b.start + 4) * T.ds, 0, 70);
      race.update(1 / 60, { ...gas, drs: true });
      assert.equal(e.body.drsOpen, true, T.id + ': and it opens in its own zone');
      at(b.end);
      assert.equal(e.drsAvail, false, T.id);
    }
  }
  assert.ok(found >= 1 && track('styria').drs.length === 3, 'Styria has the overlapping pair');
});

test('nose to tail at the last checkpoint (interval exactly 0) is within the DRS second; the leader never is', () => {
  const T = track('vallmar'), race = racing(T, { grid: [{ isPlayer: true, team: 'A', vehicle: 'formA' }, { team: 'B', vehicle: 'formA' }] });
  race.drsEnabled = true;
  const [e, lead] = race.entries, z = T.drs[0];
  const at = (car, i) => { car.idx = i; car.s = i * T.ds; race.timing(car, i - 1, (i - 1) * T.ds); };
  e.pos = 2; e.interval = 0;
  at(e, z.detect);
  assert.equal(e.drsAvail, true);
  assert.deepEqual([e.drsNote.ok, e.drsNote.gap], [true, 0]);
  lead.pos = 1; lead.interval = 0;
  at(lead, z.detect);
  assert.equal(lead.drsAvail, false);
  e.interval = 1.0;
  at(e, z.detect);
  assert.equal(e.drsAvail, false);
});

test('a reset or recovery just before the line does not swallow the lap', () => {
  for (const T of circuits) {
    for (const back of [1, 2, 3]) {
      const race = racing(T), e = race.player;
      race.place(e, (T.N - back) * T.ds, 0, 30);
      race.recover(e);
      assert.ok(e.idx > T.N * .8, `${T.id}: put back before the line, not past it (idx ${e.idx})`);
      for (let i = 0; i < 240 * 4 && e.idx > T.N * .5; i++) race.substep(SUBSTEP, gas);
      assert.equal(e.lap, 3, T.id + ': crossing it then counts');
    }
  }
});

test('backing over the line and crossing it again sets no lap time, in a race either', () => {
  for (const opts of [{}, { mode: 'trial', qualifying: true }, { mode: 'trial' }]) {
    const T = track('vallmar'), race = racing(T, opts), e = race.player;
    race.time = 100; e.lap = 2; e.lapStart = 95; e.lapValid = true; // crossed the line five seconds ago
    e.idx = T.N - 1; e.s = T.length - 1;
    race.timing(e, 1, 2); // rolled back over it
    assert.equal(e.lap, 1);
    assert.equal(e.lapStart, null, 'the lap in progress is abandoned');
    race.time = 102; e.idx = 1; e.s = 2;
    race.timing(e, T.N - 1, T.length - 1);
    assert.equal(e.lap, 2);
    assert.equal(e.lastLap, null, 'no seven-second lap');
    assert.equal(e.bestLap, null);
    assert.equal(race.bestLap ?? null, null);
    assert.ok(e.lapStart > 101.9 && e.lapStart <= 102, 'a lap is timed from the new crossing');
  }
});

test('a car on a long lap is classified when it reaches the line, not given a DNF 90 s after the winner', () => {
  const race = racing(track('ardennes')), [win, slow, stuck] = race.entries;
  race.time = 1000;
  win.lap = 6; race.finish(win, 1000);
  slow.lastLap = 170; stuck.lastLap = null; stuck.finishedAt = null;
  race.time = 1100; race.updatePositions();
  assert.equal(race.state, 'racing', 'still waiting for the car that is lapping');
  assert.ok(slow.finishedAt == null && !slow.dnf);
  slow.lap = 6; race.finish(slow, 1150); // takes the flag 150 s after the winner
  assert.ok(!slow.dnf && slow.finishedAt === 1150);
  race.updatePositions();
  assert.equal(race.state, 'finished', 'a car that is not lapping gets the usual 90 s');
  assert.ok(stuck.dnf);

  const late = racing(track('ardennes')), [w, s] = late.entries;
  late.entries[2].finishedAt = 1; late.time = 1000; w.lap = 6; late.finish(w, 1000); s.lastLap = 170;
  late.time = 1000 + 1.15 * 170 - 1; late.updatePositions();
  assert.equal(late.state, 'racing');
  late.time += 2; late.updatePositions();
  assert.ok(late.state === 'finished' && s.dnf, 'but not for ever');
});

test('a qualifying lap starts on a straight at every circuit, Hallberg included', () => {
  const QUALI = { mode: 'trial', qualifying: true, rollBack: 280, rollV: 55 }; // what main.js passes
  for (const T0 of circuits) for (const [vehicle, weather] of [['formA', 'dry'], ['falke', 'wet']]) {
    const race = new Race(T0, { ...QUALI, weather, grid: [{ isPlayer: true, vehicle }] }), e = race.player, T = race.T;
    const label = `${T.id} ${vehicle} ${weather}`;
    let worst = 0;
    for (let q = -2; q * T.ds <= 120; q++) worst = Math.max(worst, Math.abs(T.rl.kappa[(e.idx + q + T.N) % T.N]));
    assert.ok(worst <= 1 / 590, `${label}: the line bends to a ${(1 / worst).toFixed(0)} m radius within 120 m of the start`);
    assert.ok(T.length - e.s >= 150 && T.length - e.s <= 1180, label);
    assert.ok(e.body.speed() > 35, label);
    // hands off for three quarters of a second: still on the road
    for (let i = 0; i < 45; i++) race.update(1 / 60, { ...idle, throttle: .3 });
    assert.ok(Math.abs(e.d) < (T.halfWidth?.[e.idx] ?? T.width / 2) && !e.impact, `${label}: ${e.d.toFixed(1)} m off the centre after 0.75 s`);
    if (T.id === 'hallberg') assert.ok(worst <= 1 / 1500 && T.length - e.s < 280, 'Hallberg: on the pit straight, after Turn 15');
  }
});

test('where there is no straight at all, the qualifying start is the straightest stretch at a speed a straight-wheeled car can hold', () => {
  const T0 = track('vallmar');
  const kappa = T0.rl.kappa.map((k, i) => 1 / 250 - (Math.abs(i - (T0.N - 300)) < 40 ? 1 / 1000 : 0)); // a bend everywhere, gentlest 600 m back
  const T = { ...T0, rl: { ...T0.rl, kappa } };
  const race = new Race(T, { mode: 'trial', qualifying: true, rollBack: 280, grid: [{ isPlayer: true, vehicle: 'formA' }] }), e = race.player;
  assert.ok(race.flyingK > 1 / 600 && race.flyingK < 1 / 250, 'no straight, so the straightest');
  assert.ok(Math.abs(e.idx - (T.N - 300)) < 45, 'not simply the minimum distance back: ' + (T.N - e.idx));
  const v = computeProfile(T, T.rl, e.body.p, 0.93, 1, 0.6).v;
  assert.ok(e.body.speed() <= .85 * v[e.idx] + 1e-6, 'slower than a car already turning would be');
});

test('weather stops remain possible, but the first drops or a break in rain do not trigger a pit call', () => {
  for (const [weather, pits] of [['raining', 'off'], ['raining', 'required'], ['drying', 'optional']]) {
    const race = racing(track('vallmar'), { weather, pits, changeAt: .2 });
    race.order = race.entries;
    race.entries[0].dist = race.T.length * 4.1;
    if (pits === 'off') assert.equal(race.pitRule, 'optional');
    race.weatherUpdate(.1);
    assert.ok(race.changing);
    assert.equal(race.wrongTyres(race.player), false);
    assert.ok(race.events.every(ev => !/PIT|BOX/.test(ev.text)));
    race.weatherUpdate(181);
    assert.equal(race.wrongTyres(race.player), true);
    assert.equal(race.nextCompound(race.player) === 'W', weather === 'raining');
  }
});
