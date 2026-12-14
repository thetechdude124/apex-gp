import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { boxOffset, brakingDistance } from '../src/sim/pit.js';
import { pitGateStatus, pitSignal } from '../src/hud.js';

const idle = { steer: 0, throttle: 0, brake: 0 };
const gas = { ...idle, throttle: 1 }, brake = { ...idle, brake: 1 };
const home = buildTrack(TRACKS[0]);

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
  assert.deepEqual(pitSignal(race, e), ['amber', 'TOO FAST', `ENTRY LINE IN ${Math.ceil(distance)} M`, { limit: 60, speed: 100 }]);

  race.place(e, P.lim0 - 4, P.side * P.laneD, 84 / 3.6);
  const urgent = pitSignal(race, e);
  assert.deepEqual(urgent.slice(0, 2), ['red', 'BRAKE']);
  assert.deepEqual(urgent[3], { limit: 60, speed: 84 });
  race.pitAssist = true;
  assert.equal(pitSignal(race, e)[1], 'ASSIST BRAKING');
  race.place(e, P.lim0 - 2, P.side * P.laneD, 60.2 / 3.6);
  assert.equal(pitSignal(race, e)[3].speed, '60+', 'a small overspeed must not look safe');
  for (const speed of [60, 53]) {
    race.place(e, P.lim0 - 2, P.side * P.laneD, speed / 3.6);
    const safe = pitSignal(race, e);
    assert.equal(safe[0], 'green');
    assert.deepEqual(safe[3], { limit: 60, speed });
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
  assert.equal(pitGateStatus(race, e)[1], 'TOO FAST');
  let slowed = false;
  for (let i = 0; i < 300 && !e.pit; i++) {
    race.update(1 / 60, gas);
    if (!e.pit && e.input.brake) slowed = true;
  }
  const p = e.pit;
  assert.ok(slowed && p.assisted && p.limiter);
  assert.equal(p.wait, 0);
  for (let i = 0; i < 2400 && e.pit; i++) race.update(1 / 60, gas);
  assert.equal(e.stops, 1);
  assert.equal(p.dur, 2.5);
  assert.ok(!p.jumped && !p.limiter && !e.pit && e.exitLane);
  assert.ok(Math.abs(e.s - P.lim1) < .5);
  assert.equal(pitGateStatus(race, e)[1], 'LIMITER OFF');
  race.update(.05, gas);
  assert.ok(b.speed() > P.speed);
});

test('an overspeed crossing clamps immediately and serves exactly one hold before the crew starts', () => {
  const s = session({ pitAssist: 'off' }), { race, e, b, P } = s;
  const p = cross(s, 100 / 3.6);
  assert.ok(!p.assisted && p.limiter);
  assert.ok(Math.abs(b.speed() * 3.6 - 60) < .001);
  assert.equal(p.wait, 3);
  for (let i = 0; i < 90; i++) race.update(1 / 60, gas);
  assert.ok(b.speed() <= P.speed + 1e-6);
  assert.equal(p.wait, 3);
  const old = b.compound;
  park(s);
  assert.equal(pitSignal(race, e)[1], 'SPEEDING');
  for (let i = 0; i < 3 * 240; i++) race.substep(SUBSTEP, brake);
  assert.equal(p.stopT, 0);
  assert.equal(b.compound, old);
  assert.equal(e.stops, 0);
  race.update(.05, brake);
  assert.ok(p.stopT > 0 && p.stopT <= .051);
  for (let i = 0; i < 140; i++) race.update(1 / 60, brake);
  assert.equal(e.stops, 1);
  assert.equal(b.compound, p.to);
  assert.ok(Math.abs(e.lastStop - 5.15) < .01);
  assert.equal(e.penalty, 0);
  assert.equal(race.events.filter(ev => ev.type === 'pen').length, 1);
  assert.ok(b.speed() < .01); // normal brake physics resume on green, including grade
  assert.equal(pitSignal(race, e)[0], 'green');
  race.update(.05, gas);
  assert.ok(b.speed() > 0);
});

test('unlimited manual entry preserves speed, requires a stationary car in its box and allows reversing', () => {
  const s = session({ pitAssist: 'off', pitLimit: 'off' }), { race, e, b, P } = s;
  const p = cross(s, 100 / 3.6);
  assert.ok(!p.limiter && !p.assisted && !p.wait && b.speed() > 27);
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
  const track = buildTrack(TRACKS.find(t => t.id === 'valles'));
  const s = session({ pitAssist: false, pitLimit: false }, track);
  const p = cross(s, 40, 5, brake);
  assert.ok(p.brakeDistance > p.box - s.P.lim0);
  assert.equal(p.wait, 0);
  assert.ok(!s.race.exitLine().release);
  assert.equal(session({}, track).race.exitLine().release.speed, s.P.speed);

  const limited = session({ pitAssist: false }, track);
  const first = cross(limited, 17, 1, brake);
  limited.race.update(.05, brake);
  limited.race.update(.05, idle);
  assert.equal(first.brakeError, undefined, 'slowing for the entry line is separate from stopping in the box');
});

test('assist can drive an unrestricted lane, while a late limited arrival still owes the three seconds', () => {
  for (const pitLimit of [true, false]) {
    const s = session({ pitLimit }), { race, e, P, b } = s;
    const p = cross(s, 100 / 3.6, 1, gas);
    assert.ok(p.assisted);
    assert.equal(p.wait, pitLimit ? 3 : 0);
    assert.equal(p.limiter, pitLimit);
    if (!pitLimit) assert.ok(b.speed() > P.speed);
    for (let i = 0; i < 2400 && e.pit; i++) race.update(1 / 60, gas);
    assert.ok(!e.pit && e.stops === 1);
    assert.ok(Math.abs(e.lastStop - (pitLimit ? 5.5 : 2.5)) < .01);
    assert.equal(e.penalty, 0);
    if (!pitLimit) assert.ok(b.speed() > P.speed);
  }
});

// Follow the visible chevrons with steering and pedals only. The first and last
// stalls exercise opposite ends of the apron and both exit layouts at Ardennes.
test('manual gate-to-gate stops on every circuit in dry FA and wet GT', () => {
  for (const def of TRACKS) {
    const track = def === TRACKS[0] ? home : buildTrack(def);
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
      const label = def.id + ' box ' + (e.box + 1);
      assert.equal(e.stops, 1, label);
      assert.ok(Math.abs(p.brakeError) < .5 && !p.jumped, label);
      assert.equal(e.impact, 0, label);
      assert.ok(!e.pit && !p.limiter && Math.abs(e.s - P.lim1) < .5, label);
    }
  }
});
