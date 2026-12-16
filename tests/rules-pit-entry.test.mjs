// The pit lane speed limit after the speeding penalty was removed: nothing is clamped, nobody is
// penalised, and arriving too fast is not the quick way in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import * as pit from '../src/sim/pit.js';

const track = id => buildTrack(TRACKS.find(d => d.id === id));

// Drive from 250 m before the pit entry, flat out, along the lane and out of the far end without a
// stop. late: the car stays on the circuit (unseen by the pit approach) until that many metres before
// the entry line, then dives in; null: it follows the lane from its start.
function run(T0, { assist, late = null, vehicle = 'formA', weather = 'dry' }) {
  const race = new Race(T0, { grid: [{ isPlayer: true, team: 'Test', vehicle }], laps: 5, pits: 'off', weather, pitAssist: assist });
  race.state = 'racing'; race.racing = true;
  const e = race.player, b = e.body, T = race.T, P = T.pit;
  e.launchPending = false; e.lap = 2;
  const wrap = r => ((r % T.length) + T.length) % T.length, ix = r => Math.floor(wrap(r) / T.ds) % T.N;
  const prof = race.profileFor(.9, 1, weather === 'wet' ? .8 : 1, b.p).I.v;
  const r0 = P.e0 - 250;
  race.place(e, r0, T.rl.alpha[ix(r0)], prof[ix(r0)] * .97);
  if (late != null) {
    const real = race.pitEntryDistance.bind(race);
    race.pitEntryDistance = car => (!car.pit && P.lim0 - P.rel(car.s) > late ? null : real(car));
  }
  const latAt = r => r < P.e0 - 60 ? T.rl.alpha[ix(r)] : r < P.e0 ? P.side * Math.max(P.side * T.rl.alpha[ix(r)], T.width / 2 - 2) : P.side * P.lat(r);
  const out = { t: 0, vLine: 0, owed: 0, hardest: 0, slowest: Infinity, events: race.events, e };
  let was = false, v = b.speed();
  for (let i = 0; i < 240 * 90; i++) {
    const r = e.pit ? e.pit.r : P.rel(e.s), look = 8 + .3 * b.speed();
    const aim = e.pit ? P.lanePos(r + look, 0) : P.pos(wrap(r + look), latAt(r + look));
    const dx = aim.x - b.X, dy = aim.y - b.Y;
    const steer = Math.atan(2 * (dy * Math.cos(b.psi) - dx * Math.sin(b.psi)) / (dx * dx + dy * dy) * b.p.L) / b.p.steerMax;
    const limit = e.pit || r > P.e0 ? Infinity : prof[e.idx];
    race.substep(SUBSTEP, { steer: Math.max(-1, Math.min(1, steer)), throttle: v < limit ? 1 : 0, brake: v > limit + 2 ? 1 : 0 });
    out.t += SUBSTEP;
    out.hardest = Math.max(out.hardest, (v - b.speed()) / SUBSTEP);
    v = b.speed();
    if (e.pit && !was) { was = true; out.vLine = v; }
    if (e.pit) { out.owed = Math.max(out.owed, e.pit.owed); if (e.pit.r > P.lim0 + 150) out.slowest = Math.min(out.slowest, v); }
    if (was && !e.pit) return out;
  }
  assert.fail('never came out of the pit lane');
}

test('the speeding hold and its constants are gone', () => {
  assert.equal(pit.SPEED_WAIT, undefined);
  const race = new Race(track('vallmar'), { grid: [{ isPlayer: true, team: 'Test' }], laps: 5, pits: 'required' });
  race.state = 'racing'; race.racing = true;
  const e = race.player, P = race.T.pit;
  e.launchPending = false; e.lap = 2;
  race.place(e, P.lim0 - 1, P.side * P.laneD, 40);
  for (let i = 0; i < 100 && !e.pit; i++) race.substep(SUBSTEP, { steer: 0, throttle: 1, brake: 0 });
  assert.ok(e.pit && !('wait' in e.pit) && !('exitHold' in e.pit) && !('crossed' in e.pit));
});

test('with the assist off the limiter still brakes for the entry line, where the lane is long enough', () => {
  for (const [vehicle, weather] of [['formA', 'dry'], ['falke', 'dry'], ['falke', 'wet']]) {
    const x = run(track('dunes'), { assist: false, vehicle, weather });
    assert.ok(x.vLine < 16.67 + 4, `${vehicle}: down to about the lane speed by the line, not ${(x.vLine * 3.6).toFixed(0)} km/h`);
    assert.ok(x.owed < .2 && Math.abs(x.slowest - 16.67) < .1, `${vehicle}: nothing to give back (${x.owed.toFixed(2)} s), no slow running (${x.slowest.toFixed(1)} m/s)`);
    assert.equal(x.events.filter(ev => ev.type === 'pen').length, 0);
  }
});

test('a car arriving far too fast is braked at what a car can do, with or without the assist', () => {
  for (const assist of [true, false]) {
    const x = run(track('vallmar'), { assist, late: 0 });
    assert.ok(x.vLine > 70, 'flat out to the line: ' + (x.vLine * 3.6).toFixed(0) + ' km/h');
    assert.ok(x.hardest < 55, `braked at ${x.hardest.toFixed(0)} m/s2, not clamped`);
    assert.equal(x.events.filter(ev => ev.type === 'pen').length, 0, 'and not penalised or told off');
  }
});

test('diving into the lane late is not quicker than following it in, assist on or off', () => {
  for (const [id, vehicle, weather] of [['vallmar', 'formA', 'dry'], ['vallmar', 'falke', 'wet'], ['dunes', 'formA', 'dry'], ['santerno', 'formA', 'dry']]) {
    const T0 = track(id);
    for (const assist of [true, false]) {
      const honest = run(T0, { assist, vehicle, weather });
      assert.ok(honest.owed < .2 && Math.abs(honest.slowest - 16.67) < .1, `${id} ${vehicle}: following the lane in costs nothing (${honest.owed.toFixed(2)} s, ${honest.slowest.toFixed(1)} m/s)`);
      for (const late of [60, 30, 0]) {
        const dive = run(T0, { assist, late, vehicle, weather });
        const gain = honest.t - dive.t;
        assert.ok(gain < .35, `${id} ${vehicle} ${assist ? 'assist' : 'manual'}: a dive ${late} m from the line gains ${gain.toFixed(2)} s`);
        if (process.env.PIT_REPORT) console.log(id, vehicle, assist ? 'assist' : 'manual', 'late', late, 'gain', gain.toFixed(2), 'honest owed', honest.owed.toFixed(2), 'vLine', (dive.vLine * 3.6).toFixed(0), 'hardest', dive.hardest.toFixed(0));
        assert.ok(gain > -1, `${id} ${vehicle} ${assist ? 'assist' : 'manual'}: and is not punished for it either (${gain.toFixed(2)} s)`);
      }
    }
  }
});
