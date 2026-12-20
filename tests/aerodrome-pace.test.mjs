import test from 'node:test';
import assert from 'node:assert/strict';
import { aiParams } from '../src/sim/difficulty.js';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const circuit = buildTrack(TRACKS.find(t => t.id === 'aerodrome'));
const baseline = { ...circuit, def: { ...circuit.def, aiCornerPace: undefined } };
const idle = { throttle: 0, brake: 0, steer: 0 };

test.beforeEach(t => {
  // Keep the driver draw and form fixed without recording every random call.
  const random = Math.random;
  t.after(() => { Math.random = random; });
  Math.random = () => .5;
});

// Keep the same car and battery across both flying laps. Sample the peak
// at every physics step so a brief lift into Stowe can't hide a faster run.
function drive(T, vehicle, diff = 120, weather = 'dry', compound = 'M') {
  const grid = [{ vehicle, short: 'MAR', compound, ...aiParams(diff, 5) }];
  const race = new Race(T, { mode: 'trial', weather, trackLimits: 'on', grid });
  const [e] = race.entries;
  const laps = [];
  let t1 = Infinity, t9 = Infinity, t11 = Infinity, t12 = Infinity;
  let peak = 0, wellington = 0, hangar = 0;
  while (race.time < 360 && laps.length < 2) {
    const lap = e.lap;
    race.update(SUBSTEP, idle);
    if (lap && e.lap !== lap) {
      assert.ok(e.lastLapValid && !e.impact && !race.recoveries, vehicle);
      laps.push({ time: e.lastLap, peak, wellington, hangar, t1, t9, t11, t12 });
      t1 = t9 = t11 = t12 = Infinity;
      peak = wellington = hangar = 0;
    }
    if (!e.lap) continue;
    const v = e.body.speed();
    peak = Math.max(peak, v);
    if (e.s > 1152 && e.s < 1760) wellington = Math.max(wellington, v);
    if (e.s > 4050 && e.s < 4825) hangar = Math.max(hangar, v);
    if (e.s > 260 && e.s < 325) t1 = Math.min(t1, v);
    if (e.s > 2930 && e.s < 2990) t9 = Math.min(t9, v);
    if (e.s > 3560 && e.s < 3630) t11 = Math.min(t11, v);
    if (e.s > 3730 && e.s < 3800) t12 = Math.min(t12, v);
  }
  assert.equal(laps.length, 2, vehicle);
  return laps;
}

test('Wickwind experts carry speed through Abbey, Copse and Maggots without a higher lap peak', () => {
  const cases = Object.keys(VEHICLES).map(vehicle => [vehicle, 'M']);
  // A soft-tyred Hypercar can carry spare battery out of Abbey into Wellington.
  cases.push(['proto1', 'S']);
  for (const [vehicle, compound] of cases) {
    const { classId } = VEHICLES[vehicle];
    const before = drive(baseline, vehicle, 120, 'dry', compound);
    const after = drive(circuit, vehicle, 120, 'dry', compound);
    for (const [i, lap] of after.entries()) {
      const id = vehicle + ' ' + compound + ' lap ' + (i + 1);
      assert.ok(lap.t1 > before[i].t1 && lap.t9 > before[i].t9 && lap.t11 > before[i].t11, id);
      if (classId !== 'proto2' && classId !== 'gtc') assert.ok(lap.t12 > before[i].t12, id);
      assert.ok(lap.time < before[i].time, id);
      for (const key of ['peak', 'wellington', 'hangar']) {
        assert.ok(lap[key] <= before[i][key] + .03, id + ' ' + key + ' speed in m/s');
      }
    }
  }
});

test('Wickwind leaves lower difficulty, wet laps and straight targets alone', () => {
  for (const [diff, weather] of [[50, 'dry'], [110, 'dry'], [120, 'wet']]) {
    assert.deepEqual(drive(circuit, 'proto1', diff, weather), drive(baseline, 'proto1', diff, weather));
  }
  for (const { classId } of Object.values(VEHICLES)) {
    for (const [start, end] of [[0, 220], [1152, 1760], [2550, 2880], [4050, 4825], [5700, circuit.length]]) {
      for (let s = start; s <= end; s++) assert.equal(circuit.def.aiCornerPace(s, classId), 0);
    }
  }
});
