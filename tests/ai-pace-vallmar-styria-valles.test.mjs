import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { CLASSES, VEHICLES } from '../src/sim/vehicles.js';
import { aiParams } from '../src/sim/difficulty.js';
import { Race, SUBSTEP } from '../src/sim/race.js';

// Minimum speed through a representative pair of bends, metres from the grid.
const bends = {
  vallmar: [[740, 800], [993, 1055]],   // T1 and T2
  styria: [[3625, 3690], [3850, 3880]], // T9 and T10
  valles: [[960, 1180], [3920, 3970]],  // T3 and T13
};
const idle = { steer: 0, throttle: 0, brake: 0 };

function drive(T, vehicle, diff = 120, weather = 'dry') {
  const grid = [{ vehicle, short: 'MAR', compound: 'M', ...aiParams(diff, 5) }];
  const race = new Race(T, { mode: 'trial', grid, weather, trackLimits: 'on' });
  const [e] = race.entries, turns = bends[T.id], laps = [];
  let peak = 0, minima = turns.map(() => Infinity);
  // Sample every physics step. A frame can straddle the peak just before braking.
  for (let step = 0; step < 320 / SUBSTEP && laps.length < 2; step++) {
    const lap = e.lap;
    race.update(SUBSTEP, idle);
    if (lap && e.lap !== lap) {
      assert.ok(e.lastLapValid && !e.impact && !e.contact && !e.limits && !race.recoveries, vehicle);
      laps.push({ time: e.lastLap, peak, minima });
      peak = 0;
      minima = turns.map(() => Infinity);
    }
    if (!e.lap) continue;
    const v = e.body.speed();
    peak = Math.max(peak, v);
    for (let j = 0; j < turns.length; j++) {
      if (e.s > turns[j][0] && e.s < turns[j][1]) minima[j] = Math.min(minima[j], v);
    }
  }
  assert.equal(laps.length, 2, vehicle);
  return laps;
}

for (const id of Object.keys(bends)) {
  test(id + ' experts carry more corner speed without raising consecutive lap peaks', t => {
    t.mock.method(Math, 'random', () => .5);
    const T = buildTrack(TRACKS.find(def => def.id === id));
    const baseline = { ...T, def: { ...T.def, aiCornerPace: undefined } };
    for (let i = 0; i < T.N; i++) {
      if (Math.abs(T.rl.kappa[i]) > 1 / 400) continue;
      for (const cls of Object.keys(CLASSES)) assert.equal(T.def.aiCornerPace(i * T.ds, cls), 0);
    }
    for (const vehicle of Object.keys(VEHICLES)) {
      const before = drive(baseline, vehicle), after = drive(T, vehicle);
      for (const [i, lap] of after.entries()) {
        const label = vehicle + ' lap ' + (i + 1);
        assert.ok(lap.time < before[i].time, label);
        assert.ok(lap.peak <= before[i].peak + .03, label + ' peak in m/s');
        for (const [j, speed] of lap.minima.entries()) {
          assert.ok(Number.isFinite(speed) && speed > before[i].minima[j], label + ' at ' + bends[id][j][0]);
        }
      }
    }
    for (const [diff, weather] of [[50, 'dry'], [110, 'dry'], [120, 'wet']]) {
      assert.deepEqual(drive(T, 'proto1', diff, weather), drive(baseline, 'proto1', diff, weather));
    }
  });
}
