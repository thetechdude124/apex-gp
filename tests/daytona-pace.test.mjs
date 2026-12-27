import test from 'node:test';
import assert from 'node:assert/strict';
import { aiParams } from '../src/sim/difficulty.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';

const T = buildTrack(TRACKS.find(t => t.id === 'daytona'));
const idle = { throttle: 0, brake: 0, steer: 0 };
const rival = vehicle => ({ vehicle, short: 'MAR', ...aiParams(110, 5) });

test.beforeEach(t => {
  // Remove random driver errors so we measure the racing line itself.
  const random = Math.random;
  t.after(() => { Math.random = random; });
  Math.random = () => .5;
});

test('each class completes clean dry and wet laps over both banks and the Le Mans Chicane', () => {
  for (const vehicle of ['formA', 'formB', 'proto1', 'proto2', 'volante']) {
    for (const weather of ['dry', 'wet']) {
      const race = new Race(T, { grid: [rival(vehicle)], mode: 'trial', weather, trackLimits: 'on' });
      const [car] = race.entries;
      let firstBank = Infinity, chicane = Infinity, lastBank = Infinity;
      while (race.time < 200 && car.lastLap == null) {
        race.update(1 / 30, idle);
        if (car.lap !== 1) continue;
        const v = car.body.speed();
        if (car.s > 2600 && car.s < 3000) firstBank = Math.min(firstBank, v);
        if (car.s > 3800 && car.s < 4050) chicane = Math.min(chicane, v);
        if (car.s > 4550 && car.s < 4950) lastBank = Math.min(lastBank, v);
      }
      const id = vehicle + ' ' + weather;
      assert.ok(car.lastLapValid && !car.impact && !race.recoveries, id);
      assert.equal(car.lastSectors.length, 3, id);
      // The banked arcs are sustained high-speed corners. A solver that
      // treats their slopes as flat or reverses the bank can force a lift.
      for (const bank of [firstBank, lastBank]) {
        assert.ok(Number.isFinite(bank) && bank > 50 && bank > chicane + 15, id);
      }
    }
  }
});

test('a rival on a pit call leaves the banking, stops and rejoins before the International Horseshoe', () => {
  const race = new Race(T, { grid: [rival('proto1')], mode: 'race', laps: 3, pits: 'optional' });
  const [car] = race.entries, P = T.pit;
  race.start();
  while (race.time < 120 && !(car.lap === 1 && car.s > 4100)) race.update(1 / 30, idle);
  assert.equal(car.lap, 1);
  assert.ok(race.requestPit(car));

  let entry = false, service = false, exit = false;
  while (race.time < 220 && !(car.lap === 2 && car.s > 1200)) {
    race.update(1 / 30, idle);
    const p = car.pit;
    if (!p) continue;
    if (p.r < P.lim0) entry = true;
    if (p.phase === 'stop') {
      service = true;
      assert.equal(car.body.speed(), 0);
      assert.equal(p.r, P.boxes[car.box]);
    }
    if (p.r >= P.nose0 && p.r <= P.nose1) {
      const wall = P.dividerAt(p.r);
      assert.ok(wall - P.wallHalf > T.halfWidth[car.idx], 'divider clear of the racing surface');
      assert.ok(car.d * P.side > wall + P.wallHalf + 1, 'car clear of the pit wall');
      if (p.r > P.lim1) exit = true;
    } else if (p.r > P.nose1) {
      // Assisted cars can't yet steer around traffic on the racing line.
      assert.ok((car.d - T.rl.alpha[car.idx]) * P.side > 2, 'room for a passing car at the merge');
    }
    if (p.r >= P.lim0 && p.r < P.lim1) assert.ok(p.v <= P.speed + .01);
  }
  assert.ok(entry && service && exit);
  assert.equal(car.stops, 1);
  assert.ok(!car.pit && !car.pitReq && !car.impact && !car.limits && !race.recoveries);
  assert.ok(car.lap === 2 && car.s > 1200 && Math.abs(car.d) < T.halfWidth[car.idx]);
});
