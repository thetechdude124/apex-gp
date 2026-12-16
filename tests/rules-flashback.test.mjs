// A flashback puts the race back as it was, including what it had not yet learned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Race } from '../src/sim/race.js';
import { takeSnapshot, restoreSnapshot } from '../src/sim/snapshot.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';

const T = buildTrack(TRACKS[0]);

test('rewinding past the leader finishing, a fastest lap or the weather warning forgets them', () => {
  const race = new Race(T, { grid: [{ isPlayer: true, team: 'A' }, { team: 'B', skill: .9 }], laps: 3, weather: 'raining', pits: 'required' });
  race.state = 'racing'; race.racing = true; race.raceStart = 0;
  for (const e of race.entries) { e.launchPending = false; e.lap = 3; }
  const [me, rival] = race.entries;
  race.time = 200;
  const snap = takeSnapshot(race);
  for (const k of ['leaderFinished', 'bestLap', 'bestSectors', 'warned', 'tCross']) assert.equal(race[k], undefined, k + ' not set yet');

  race.time = 230;
  rival.lap = 4; race.finish(rival, 230);          // the leader takes the flag
  race.bestLap = 71.5; race.bestBy = rival; race.bestSectors = [20, 25, 26.5]; race.warned = true; race.tCross = 230;
  assert.equal(race.leaderFinished, true);

  restoreSnapshot(race, snap);
  assert.equal(race.time, 200);
  assert.ok(!race.leaderFinished, 'the leader has not finished yet');
  assert.equal(race.bestLap ?? null, null);
  assert.equal(race.bestBy, null);
  assert.equal(race.bestSectors ?? null, null);
  assert.ok(!race.warned && !race.tCross);
  assert.equal(race.finishOrder.length, 0);
  assert.ok(rival.finishedAt == null);
  // the driver crosses the line to start the last lap: the race goes on
  me.idx = 1; me.s = 2; me.lap = 2;
  race.timing(me, T.N - 1, T.length - 1);
  assert.equal(me.lap, 3);
  assert.equal(me.finishedAt, null, 'not flagged a lap early');
  assert.ok(Object.keys(race).includes('T') && race.T === T && race.entries.length === 2 && race.player === me, 'references are left alone');

  // and what the race did know at the snapshot comes back
  race.bestLap = 70; race.bestSectors = [20, 24, 26]; race.leaderFinished = true;
  const later = takeSnapshot(race);
  race.bestLap = 60; race.bestSectors = null; race.leaderFinished = false;
  restoreSnapshot(race, later);
  assert.equal(race.bestLap, 70); assert.deepEqual(race.bestSectors, [20, 24, 26]); assert.equal(race.leaderFinished, true);
});
