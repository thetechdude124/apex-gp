import test from 'node:test';
import assert from 'node:assert/strict';
import { InputFilter } from '../src/inputfilter.js';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { TRACKS } from '../src/sim/tracks.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { boxOffset, brakingDistance } from '../src/sim/pit.js';
import { pitGateStatus, pitSignal } from '../src/hud.js';

const idle = { steer: 0, throttle: 0, brake: 0 };
const gas = { ...idle, throttle: 1 }, brake = { ...idle, brake: 1 };
const circuits = TRACKS.map(def => buildTrack(def));
const home = circuits.find(t => t.id === 'vallmar');

function session(opts = {}, track = home) {
  const race = new Race(track, { grid: [{ isPlayer: true, team: 'Test' }], laps: 5, pits: 'required', ...opts });
  race.state = 'racing';
  race.racing = true;
  const e = race.player;
  e.launchPending = false;
  e.lap = 2;
  e.pitReq = true;
  return { race, e, b: e.body, P: race.T.pit };
}

function cross({ race, e, P }, speed, distance = 1, input = idle) {
  race.place(e, P.lim0 - distance, P.side * P.lat(P.lim0 - distance), speed);
  assert.equal(e.pit, null);
  for (let i = 0; i < 600 && !e.pit; i++) race.substep(SUBSTEP, input);
  assert.ok(e.pit && e.pit.r >= P.lim0 && e.pit.r < P.lim0 + .5);
  return e.pit;
}

function park({ race, e, P }, along = 0, lat = P.boxD) {
  const p = e.pit;
  p.r = p.box + along;
  race.place(e, p.r, P.side * lat);
  race.substep(SUBSTEP, brake);
}

test('pit speed guidance starts at the turn-in and updates before braking is due', () => {
  const { race, e, P } = session({ pitAssist: false });
  const r = P.e0 + 35;
  const edge = race.T.width / 2;
  race.place(e, r, P.side * (edge - .1), 100 / 3.6);
  assert.equal(pitSignal(race, e), null, 'requesting a stop on track is not an entry');
  e.pitReq = false;
  race.place(e, r, P.side * (edge + .1), 100 / 3.6);
  const distance = race.pitEntryDistance(e);
  assert.ok(distance > brakingDistance(e, P.speed) + 8);
  assert.deepEqual(pitSignal(race, e), ['blue', 'LIMITER WILL BRAKE', `ENTRY LINE IN ${Math.ceil(distance)} M`, { limit: 60, speed: 100 }]);

  race.place(e, P.lim0 - 4, P.side * P.laneD, 84 / 3.6);
  const urgent = pitSignal(race, e);
  assert.deepEqual(urgent.slice(0, 2), ['red', 'LIMITER BRAKING']);
  assert.deepEqual(urgent[3], { limit: 60, speed: 84 });
  race.pitAssist = true;
  assert.equal(pitSignal(race, e)[1], 'ASSIST BRAKING');
  race.place(e, P.lim0 - 2, P.side * P.laneD, 60.2 / 3.6);
  assert.equal(pitSignal(race, e)[3].speed, '60+', 'a small overspeed must not look safe');
  for (const speed of [60, 53]) {
    race.place(e, P.lim0 - 2, P.side * P.laneD, speed / 3.6);
    const safe = pitSignal(race, e);
    assert.equal(safe[0], 'green');
    assert.equal(safe[1], 'LIMITER ON');
    assert.deepEqual(safe[3], { limit: 60, speed });
  }
});

test('manual limiter picks up below 60 before the line and regulates drive all the way to the exit', () => {
  for (const vehicle of Object.keys(VEHICLES)) for (const tc of [true, false]) {
    const grid = [{ isPlayer: true, vehicle, assists: { tc, abs: true }, setup: { diff: 100 } }];
    const { race, e, b, P } = session({ grid, pitAssist: false, pits: 'off', weather: 'wet' });
    e.pitReq = false;
    race.place(e, P.lim0 - 22, P.side * P.laneD, 20);
    for (let i = 0; i < 240 && b.speed() > P.speed; i++) race.substep(SUBSTEP, brake);
    assert.ok(!e.pit && race.pitEntryDistance(e) > 10);
    assert.equal(pitGateStatus(race, e)[1], 'LIMITER ON');
    const boost = { ...gas, ers: true };
    for (let i = 0; i < 30 / SUBSTEP && !e.pitExit; i++) {
      race.substep(SUBSTEP, boost);
      assert.ok(b.speed() <= P.speed + 1e-6 && !b.spinR && !b.slideR && !b.deploying, vehicle);
      assert.ok(!e.pit?.owed);
    }
    assert.ok(e.pitExit && !e.impact, vehicle);
    assert.ok(b.speed() > P.speed - .01 && Math.abs(b.axS) < .05, vehicle);
    assert.ok(e.input.throttle < .1 && b.ers === b.p.ersCap, vehicle);
    race.update(.05, boost);
    assert.ok(b.speed() > P.speed && !e.pit, vehicle);
  }
});

test('leaving the approach or choosing unlimited restores full power before the line', () => {
  for (const pitLimit of [true, false]) {
    const { race, e, P, b } = session({ pitAssist: false, pitLimit });
    race.place(e, P.lim0 - 10, P.side * P.laneD, P.speed);
    race.update(.05, gas);
    assert.equal(b.speed() > P.speed + .1, !pitLimit);
    race.place(e, P.lim0 - 8, 0, P.speed);
    race.update(.05, gas);
    assert.ok(e.pitReq && b.speed() > P.speed + .1 && !e.pit);
  }
});

test('a full-throttle departure on cold wet tyres stays within grip with TC off', () => {
  for (const vehicle of Object.keys(VEHICLES)) {
    const grid = [{ isPlayer: true, vehicle, assists: { tc: false, abs: true } }];
    const s = session({ grid, pitAssist: false, weather: 'wet' }), { race, e, P, b } = s;
    const p = cross(s, 15);
    park(s);
    assert.equal(pitSignal(race, e)[1], 'HOLD BRAKE');
    for (let i = 0; i < 180 && !p.serviced; i++) race.update(1 / 60, brake);
    assert.ok(p.serviced && b.warm === 0);
    for (let i = 0; i < 6 / SUBSTEP; i++) {
      race.substep(SUBSTEP, { ...gas, ers: true });
      assert.ok(!b.spinR && !b.slideR && !b.deploying && b.speed() <= P.speed + 1e-6, vehicle);
    }
    assert.ok(b.speed() > P.speed - .01 && !e.impact, vehicle);
  }
});

test('unlimited entry has no speed warning, even at the limiter line', () => {
  const { race, e, P } = session({ pitLimit: false, pits: 'off' });
  race.place(e, P.lim0 - 1, P.side * P.laneD, 120 / 3.6);
  assert.equal(pitGateStatus(race, e)[0], 'approach');
  assert.equal(pitSignal(race, e), null);
});

test('assist and the 60 km/h rule default on, with braking before the sign and handback at pit exit', () => {
  const { race, e, P, b } = session();
  assert.ok(race.pitLimit && race.pitAssist);
  race.place(e, P.lim0 - 30, P.side * P.lat(P.lim0 - 30), 100 / 3.6);
  assert.equal(pitGateStatus(race, e)[1], 'PIT ENTRY');
  let slowed = false;
  for (let i = 0; i < 300 && !e.pit; i++) {
    race.update(1 / 60, gas);
    if (!e.pit && e.input.brake) slowed = true;
  }
  const p = e.pit;
  assert.ok(slowed && p.assisted && p.limiter);
  assert.equal(p.owed, 0, 'braked for the line in time: nothing to give back');
  for (let i = 0; i < 2400 && e.pit; i++) race.update(1 / 60, gas);
  assert.equal(e.stops, 1);
  assert.equal(p.dur, 2.5);
  assert.ok(!p.jumped && !p.limiter && !e.pit && e.exitLane);
  assert.ok(Math.abs(e.s - P.lim1) < .5);
  assert.equal(pitGateStatus(race, e)[1], 'LIMITER OFF');
  race.update(.05, gas);
  assert.ok(b.speed() > P.speed);
});

test('an overspeed crossing is braked by the car, not clamped, and carries no hold, penalty or message', () => {
  const s = session({ pitAssist: 'off' }), { race, e, b, P } = s;
  const p = cross(s, 100 / 3.6);
  assert.ok(!p.assisted && p.limiter);
  assert.ok(b.speed() * 3.6 > 90, 'still at speed just past the line');
  let v = b.speed(), hardest = 0, steps = 0;
  for (; steps < 240 && b.speed() > P.speed + 1e-6; steps++) {
    race.substep(SUBSTEP, gas);
    hardest = Math.max(hardest, (v - b.speed()) / SUBSTEP);
    v = b.speed();
    assert.equal(e.input.brake, 1, 'the limiter is on the brakes, whatever the pedals say');
  }
  assert.ok(steps > 40 && steps < 240, 'slowed over a fraction of a second, not in one step');
  assert.ok(hardest < 50, 'no harder than the car can brake: ' + hardest.toFixed(0) + ' m/s2');
  for (let i = 0; i < 90; i++) race.update(1 / 60, gas);
  assert.ok(b.speed() <= P.speed + 1e-6);
  park(s);
  assert.notEqual(pitSignal(race, e)[1], 'SPEEDING');
  race.update(.05, brake);
  assert.ok(p.stopT > 0 && p.stopT <= .051, 'the crew starts at once');
  for (let i = 0; i < 140; i++) race.update(1 / 60, brake);
  assert.equal(e.stops, 1);
  assert.equal(b.compound, p.to);
  assert.ok(Math.abs(e.lastStop - 2.15) < .01);
  assert.equal(e.penalty, 0);
  assert.equal(race.events.filter(ev => ev.type === 'pen').length, 0);
  assert.ok(!('wait' in p) && !('exitHold' in p), 'the speeding hold is gone');
  assert.ok(b.speed() < .01); // normal brake physics resume on green, including grade
  assert.equal(pitSignal(race, e)[0], 'green');
  race.update(.05, gas);
  assert.ok(b.speed() > 0);
});

test('unlimited manual entry preserves speed, requires a stationary car in its box and allows reversing', () => {
  const s = session({ pitAssist: 'off', pitLimit: 'off' }), { race, e, b, P } = s;
  const p = cross(s, 100 / 3.6);
  assert.ok(!p.limiter && !p.assisted && !p.owed && b.speed() > 27);
  park(s, 0, P.laneD);
  assert.equal(p.phase, 'in');
  park(s, 4);
  assert.equal(pitSignal(race, e)[1], 'BOX PASSED');
  for (let i = 0; i < 55; i++) race.update(1 / 60, brake);
  assert.ok(b.vx < 0 && p.r < p.box + 4);
  assert.equal(e.stops, 0);
});

test('first brake timing and final alignment both affect service, even after a correction', () => {
  function duration(error, offset = 0) {
    const s = session({ pitAssist: false }), { race, e, P } = s;
    const p = cross(s, 15);
    p.r = p.box - brakingDistance(e) - error;
    race.place(e, p.r, P.side * P.boxD, 15);
    race.substep(SUBSTEP, brake);
    park(s, offset);
    assert.equal(p.phase, 'stop');
    return p.dur;
  }
  assert.equal(duration(0), 2.15);
  assert.ok(duration(4) > 2.15 && duration(-4) > 2.15);
  assert.ok(duration(0, -1) > 2.15 && duration(0, 1) > 2.15);
});

test('releasing the brake or pressing throttle on red causes one lurch and one 1.5 second delay', () => {
  for (const pedal of [{ ...brake, rawBrake: 0 }, { ...brake, rawThrottle: 1 }]) {
    const s = session({ pitAssist: false }), { race, e, b } = s;
    const p = cross(s, 15);
    park(s);
    race.update(.05, brake);
    const x = b.X, y = b.Y, progress = p.stopT;
    race.update(.05, pedal);
    assert.equal(pitSignal(race, e)[1], 'EARLY RELEASE');
    for (let i = 0; i < 28; i++) race.update(.05, pedal);
    assert.ok(Math.abs(Math.hypot(b.X - x, b.Y - y) - .36) < .001);
    assert.equal(p.stopT, progress);
    assert.equal(b.speed(), 0);
    for (let i = 0; i < 50 && !p.serviced; i++) race.update(.05, pedal);
    assert.equal(e.stops, 1);
    assert.ok(Math.abs(e.lastStop - 3.65) < .01);
    assert.equal(pitSignal(race, e)[1], 'GO');
  }
});

test('unrestricted first-box braking can start before the gate without changing later sessions', () => {
  const track = circuits.find(t => t.id === 'valles');
  const s = session({ pitAssist: false, pitLimit: false }, track);
  const p = cross(s, 40, 5, brake);
  assert.ok(p.brakeDistance > p.box - s.P.lim0);
  assert.equal(p.owed, 0);
  assert.ok(!s.race.exitLine().release);
  assert.equal(session({}, track).race.exitLine().release.speed, s.P.speed);

  const limited = session({ pitAssist: false }, track);
  const first = cross(limited, 17, 1, brake);
  limited.race.update(.05, brake);
  limited.race.update(.05, idle);
  assert.equal(first.brakeError, undefined, 'slowing for the entry line is separate from stopping in the box');
});

test('assist can drive an unrestricted lane, and a late limited arrival gets no hold or penalty', () => {
  for (const pitLimit of [true, false]) {
    const s = session({ pitLimit }), { race, e, P, b } = s;
    const p = cross(s, 100 / 3.6, 1, gas);
    assert.ok(p.assisted);
    assert.equal(p.limiter, pitLimit);
    assert.ok(b.speed() > P.speed, 'not clamped at the line');
    if (!pitLimit) assert.ok(b.speed() > P.speed);
    for (let i = 0; i < 2400 && e.pit; i++) race.update(1 / 60, gas);
    assert.ok(!e.pit && e.stops === 1);
    assert.ok(Math.abs(e.lastStop - 2.5) < .01);
    assert.equal(e.penalty, 0);
    if (!pitLimit) assert.ok(b.speed() > P.speed);
  }
});

test('a tap at the box cue and a manual brake press work on both sides, in every car', () => {
  for (const track of circuits) for (const vehicle of Object.keys(VEHICLES)) for (const weather of ['dry', 'wet']) {
    const grid = [{ isPlayer: true, vehicle, setup: { diff: 100 }, assists: { tc: false, abs: true, esc: true } }];
    const { race, e, b, P } = session({ grid, weather, pitAssist: false }, track);
    const label = [track.id, vehicle, weather].join(' ');
    // Start in the fast lane, or just before the gate for the shortest entries.
    const r = Math.max(P.lim0 - 1, P.boxes[e.box] - 42);
    race.place(e, r, P.side * P.lat(r), 16);
    if (P.boxAt) {
      // The fast lane is straight even where the main track curves.
      const a = P.lanePos(r), f = P.lanePos(r + 1);
      b.psi = Math.atan2(f.y - a.y, f.x - a.x);
    }
    if (r > P.lim0) race.enterPit(e, r, P.lat(r));
    const filter = new InputFilter();
    // Monaco's garages are between the racing surface and the fast lane.
    const boxSide = P.boxSide ?? P.side;
    let tapAt, brakeAt, linedUp = false;
    for (let i = 0; i < 6 * 60 && e.pit?.phase !== 'stop'; i++) {
      // React to each HUD prompt after 200 ms at 60 frames per second.
      const action = pitSignal(race, e)?.[1];
      if (action === (boxSide > 0 ? 'TAP LEFT' : 'TAP RIGHT')) tapAt ??= i + 12;
      if (action === 'LINING UP') linedUp = true;
      if (action === 'BRAKE') brakeAt ??= i + 12;
      const steer = i === tapAt ? boxSide : 0;
      const brk = i >= brakeAt ? 1 : 0;
      const cmd = filter.update(1 / 60, { steer, thr: 1 - brk, brk }, b);
      race.update(1 / 60, { ...cmd, rawBrake: brk, rawThrottle: 1 - brk });
      assert.ok(!b.spinR && !b.slideR && !e.impact, label);
    }
    const p = e.pit;
    assert.ok(linedUp && p?.phase === 'stop' && p.brakeHeld && !p.jumped, label);
    assert.ok(Math.abs(p.box - p.r) < 1 && Math.abs(p.lat - (P.boxAt?.(p.r) ?? P.boxD)) < .5, label);
  }
});

test('box alignment needs a deliberate turn, cancels on opposite lock and never stops the car by itself', () => {
  const s = session({ pitAssist: false }), { race, e, b, P } = s;
  const p = cross(s, 16);
  p.r = p.box - 30;
  race.place(e, p.r, P.side * P.laneD, 16);
  const drive = keySteer => race.update(1 / 60, { ...gas, keySteer, steer: keySteer * .2 });
  drive(0);
  assert.ok(!p.align && !e.input.steer);
  drive(P.side);
  drive(0);
  assert.ok(p.align);
  drive(-P.side);
  assert.ok(!p.align && e.input.steer === -P.side * .2);
  drive(P.side);
  for (let i = 0; i < 150 && p.r < p.box + 3; i++) drive(0);
  assert.ok(!p.align && p.phase === 'in' && b.speed() > 15);
  assert.equal(pitSignal(race, e)[1], 'BOX PASSED');
});

// Follow the visible chevrons with steering and pedals only. The first and last
// stalls exercise opposite ends of the apron and both exit layouts at Ardennes.
test('manual gate-to-gate stops on every circuit in dry FA and wet GT', () => {
  for (const track of circuits) {
    for (const wet of [false, true]) {
      const s = session({ pitAssist: false, pitLimit: !wet, weather: wet ? 'wet' : 'dry',
        grid: [{ isPlayer: true, vehicle: wet ? 'falke' : 'formA' }] }, track);
      const { race, e, b, P } = s;
      e.box = wet ? P.boxes.length - 1 : 0;
      const p = cross(s, 15);
      assert.equal(p.assisted, false);
      let braking = false;
      for (let i = 0; i < 120 * 60 && e.pit; i++) {
        if (p.phase === 'stop') { race.update(1 / 60, brake); continue; }
        const d = p.box - p.r, v = b.speed();
        const target = P.lanePos(p.r + 6, boxOffset(P, Math.max(0, (d - 6) * (p.serviced ? -1 : 1))));
        const dx = target.x - b.X, dy = target.y - b.Y;
        const curvature = 2 * (dy * Math.cos(b.psi) - dx * Math.sin(b.psi)) / (dx * dx + dy * dy);
        const steer = Math.atan(curvature * (b.p.L + v * v * .00045)) / b.p.steerMax;
        braking = !p.serviced && (braking || d <= brakingDistance(e));
        const throttle = !braking && v < (p.serviced ? 10 : 15) ? .75 : 0;
        race.update(1 / 60, { steer, throttle, brake: braking ? 1 : 0 });
      }
      const label = track.id + ' box ' + (e.box + 1);
      assert.equal(e.stops, 1, label);
      assert.ok(Math.abs(p.brakeError) < .5 && !p.jumped, label);
      assert.equal(e.impact, 0, label);
      assert.ok(!e.pit && !p.limiter && Math.abs(e.s - P.lim1) < .5, label);
    }
  }
});
