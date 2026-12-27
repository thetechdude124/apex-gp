import test from 'node:test';
import assert from 'node:assert/strict';
import { AIDriver } from '../src/sim/ai.js';
import { aiParams, NIGHTMARE } from '../src/sim/difficulty.js';
import { steerCommand } from '../src/sim/physics.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { carParams } from '../src/sim/vehicles.js';

const T = buildTrack(TRACKS.find(t => t.id === 'monaco'));
const idle = { steer: 0, throttle: 0, brake: 0 };

test('the extended steering rack reaches the hotel hairpin without changing high-speed steering', () => {
  const race = new Race(T, { grid: [{ isPlayer: true, vehicle: 'formA' }, { skill: .95, vehicle: 'formA' }] });
  const b = race.player.body, stock = carParams('formA', 'balanced', true);
  assert.equal(b.p.steerMax, race.entries[1].body.p.steerMax);
  const angle = v => {
    b.vx = v;
    return steerCommand(b, 1) * b.p.steerMax;
  };
  // The inner racing line is about 8 m in radius at the apex.
  assert.ok(angle(6) > Math.atan(b.p.L / 8));
  assert.ok(stock.steerMax < Math.atan(b.p.L / 8));
  const fast = angle(55);
  b.p = stock;
  assert.ok(Math.abs(fast - angle(55)) < 1e-9);
});

test('every class clears the walls through the flying start and a full timed lap, dry and wet', t => {
  t.mock.method(Math, 'random', () => .5);
  for (const vehicle of ['formA', 'formB', 'proto1', 'proto2', 'falke']) {
    for (const weather of ['dry', 'wet']) {
      const race = new Race(T, { mode: 'trial', weather, grid: [{ isPlayer: true, vehicle }] });
      const e = race.player;
      e.ai = new AIDriver(e, race, { ...aiParams(NIGHTMARE), consistency: 1 });
      e.autopilot = true;
      let hairpin = Infinity, tunnel = 0;
      for (let i = 0; i < 155 * 30 && !e.lastLap; i++) {
        race.update(1 / 30, idle);
        if (e.s > 1240 && e.s < 1270) hairpin = Math.min(hairpin, e.body.speed());
        if (e.s > 1510 && e.s < 1900) tunnel = Math.max(tunnel, e.body.speed());
      }
      const label = `${vehicle} ${weather} at ${e.s.toFixed(1)} m`;
      assert.equal(e.impact, 0, label);
      assert.ok(!e.pit && !e.stops && !race.recoveries, label);
      assert.ok(hairpin > 7 && hairpin < 16 && tunnel > 40, label);
      assert.ok(e.lastLap > 0 && e.bestLap === e.lastLap && race.trialLaps.length === 1, label);
    }
  }
});

test('cars following nose to tail down from Mirabeau clear the inside of the hotel hairpin', t => {
  t.mock.method(Math, 'random', () => .5);
  const grid = ['A', 'B'].map(team => ({ team, vehicle: 'formA', ...aiParams(NIGHTMARE) }));
  const race = new Race(T, { grid, mode: 'race', laps: 4 });
  race.time = 60; race.raceStart = 0; race.racing = true; race.state = 'racing';
  const [lead, chase] = race.entries;
  for (const e of race.entries) {
    const i = Math.floor((1166 - e.id * 9) / T.ds);
    const line = T.lineL.alpha;
    const yaw = Math.atan2(line[i + 1] - line[i - 1], 2 * T.ds);
    e.lap = 2;
    race.place(e, T.ds * i, line[i], 23, yaw);
    e.ai.startEnd = 0;
    e.ai.u = e.ai.uTarget = 1;
  }
  for (let i = 0; i < 17 * 60 && chase.s < 1335; i++) {
    race.update(1 / 60, idle);
    // Check physical separation, since the inside line is much shorter.
    assert.ok(Math.hypot(lead.body.X - chase.body.X, lead.body.Y - chase.body.Y) > 5);
  }
  assert.ok(chase.s >= 1335 && !race.recoveries && !lead.impact && !chase.impact);
});
