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
