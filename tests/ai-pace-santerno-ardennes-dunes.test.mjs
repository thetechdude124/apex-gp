import test from 'node:test';
import assert from 'node:assert/strict';
import { aiParams } from '../src/sim/difficulty.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { CLASSES, VEHICLES } from '../src/sim/vehicles.js';

const idle = { steer: 0, throttle: 0, brake: 0 };

// Keep the same car and battery across the line. The peak on the first
// flying lap can be substantially higher than on the second.
function drive(T, vehicle, [start, end], diff = 120, weather = 'dry') {
  const grid = [{ vehicle, short: 'MAR', compound: 'M', ...aiParams(diff, 5) }];
  const race = new Race(T, { mode: 'trial', grid, weather, trackLimits: 'on' });
  const [e] = race.entries;
  const laps = [];
  let peak = 0, corner = Infinity;
  for (let step = 0; step < 30 * 400 && laps.length < 2; step++) {
    const lap = e.lap;
    race.update(1 / 30, idle);
    if (lap && e.lap !== lap) {
      assert.ok(e.lastLapValid && !e.impact && !race.recoveries, vehicle);
      assert.ok(Number.isFinite(corner), vehicle);
      laps.push({ time: e.lastLap, peak, corner });
      peak = 0;
      corner = Infinity;
    }
    if (!e.lap) continue;
    const speed = e.body.speed();
    peak = Math.max(peak, speed);
    if (e.s > start && e.s < end) corner = Math.min(corner, speed);
  }
  assert.equal(laps.length, 2, vehicle);
  return laps;
}

for (const [id, corner, gtCorner = corner] of [
  ['santerno', [2715, 2755]],                  // Acque Minerali
  ['ardennes', [3685, 3760], [6060, 6125]],    // Pouhon / Blanchimont
  ['dunes', [3650, 3740]],                     // T12
]) {
  const def = TRACKS.find(t => t.id === id);
  test(`${def.name} experts carry more speed through the bend without raising lap peaks`, t => {
    // Avoid keeping a mock call record for every physics step.
    const random = Math.random;
    t.after(() => { Math.random = random; });
    Math.random = () => .5;
    const circuit = buildTrack(def);
    // The Ardennes forGrid hook closes over its track. Build both layouts
    // from the right definition so endurance cars get a real control run.
    const baseline = buildTrack({ ...def, aiCornerPace: undefined });
    for (const { start, end } of circuit.drs) {
      for (let i = start; i !== end; i = (i + 1) % circuit.N) {
        for (const cls of Object.keys(CLASSES)) {
          assert.equal(def.aiCornerPace(i * circuit.ds, cls), 0, cls + ' in DRS zone');
        }
      }
    }
    for (const [vehicle, { classId }] of Object.entries(VEHICLES)) {
      const bend = classId === 'gtc' ? gtCorner : corner;
      const before = drive(baseline, vehicle, bend);
      const after = drive(circuit, vehicle, bend);
      for (const [i, lap] of after.entries()) {
        const label = vehicle + ' lap ' + (i + 1);
        assert.ok(lap.corner > before[i].corner, label + ' minimum corner speed');
        assert.ok(lap.time < before[i].time, label + ' time');
        assert.ok(lap.peak <= before[i].peak + .03, label + ' peak speed in m/s');
      }
    }
    for (const [diff, weather] of [[50, 'dry'], [110, 'dry'], [120, 'wet']]) {
      assert.deepEqual(drive(circuit, 'proto1', corner, diff, weather),
        drive(baseline, 'proto1', corner, diff, weather));
    }
  });
}
