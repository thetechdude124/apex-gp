import test from 'node:test';
import assert from 'node:assert/strict';
import { Recorder } from '../src/replay.js';

test('a replay shows each car as damaged as it was at that moment, not as it is now', () => {
  const body = { X: 0, Y: 0, psi: 0, vx: 50, delta: 0, rpm: 9000, drsOpen: false, compound: 'M', gear: 5, p: { wheelR: .33 }, wheelAng: 0 };
  const e = { body, idx: 0, d: 0, dmg: 0, input: { throttle: 1, brake: 0 } };
  const race = { entries: [e], time: 0, T: { ds: 4 } };
  const rec = new Recorder(1);
  for (let i = 0; i < 90; i++) { race.time = i / 30; if (i === 45) e.dmg = .4; if (i === 75) { e.crashed = true; e.dmg = 1; } rec.sample(race, 1 / 30); }
  rec.apply(race, .5, 1 / 60);
  assert.equal(e.dmg, 0); assert.equal(e.crashed, false); assert.equal(e.dnf, false);
  rec.apply(race, 2, 1 / 60);
  assert.equal(e.dmg, .4); assert.equal(e.crashed, false);
  rec.apply(race, 2.8, 1 / 60);
  assert.ok(e.crashed && e.dnf && e.dmg === 1);
  rec.apply(race, .5, 1 / 60);
  assert.equal(e.dmg, 0); assert.equal(e.crashed, false);
});

function car(extra = {}) {
  const body = { X: 0, Y: 0, psi: 0, vx: 50, delta: 0, rpm: 9000, drsOpen: false, compound: 'M', gear: 5, p: { wheelR: .33 }, wheelAng: 0 };
  return { body, idx: 0, d: 0, dmg: 0, input: { throttle: 1, brake: 0 }, ...extra };
}

test('the end of a replay shows the damage of its last sample', () => {
  const e = car(), race = { entries: [e], time: 0, T: { ds: 4 } }, rec = new Recorder(1);
  for (let i = 0; i < 30; i++) { race.time = i / 30; if (i === 29) { e.crashed = true; e.dmg = 1; } rec.sample(race, 1 / 30); }
  e.crashed = false; e.dmg = 0;
  rec.apply(race, 29 / 30, 1 / 60);
  assert.ok(e.crashed && e.dnf && e.dmg === 1, 'the wreck in the final sample is shown');
  rec.apply(race, 28.5 / 30, 1 / 60);
  assert.equal(e.crashed, false);
});

test('a replay leaves a DNF that was not a crash alone, and dates a wreck from when it happened', () => {
  const out = car({ dnf: true }), hit = car(), race = { entries: [out, hit], time: 0, T: { ds: 4 }, surf: { track: { mu: 1 } } }, rec = new Recorder(2);
  hit.surfF = hit.surfR = { mu: .4, drag: 9 }; // (standing in the gravel when the replay starts)
  for (let i = 0; i < 90; i++) { race.time = 10 + i / 30; if (i === 60) { hit.crashed = hit.dnf = true; hit.dmg = 1; hit.wreckT = race.time; } rec.sample(race, 1 / 30); }
  rec.apply(race, 10.5, 1 / 60);
  assert.equal(out.dnf, true, 'classified out at the flag: still out during the replay');
  assert.equal(out.crashed, false);
  assert.equal(hit.dnf, false); assert.equal(hit.wreckT, undefined);
  assert.equal(hit.surfF, race.surf.track, 'not the surface the car stood on when the replay began');
  rec.apply(race, 12.9, 1 / 60); // (jumped straight to the end)
  assert.ok(hit.dnf && hit.crashed);
  assert.ok(Math.abs(hit.wreckT - 12) < 1e-3, 'the wreck is as old as it is, not as old as the jump');
  rec.apply(race, 10.5, 1 / 60);
  assert.equal(hit.dnf, false); assert.equal(out.dnf, true);
});
