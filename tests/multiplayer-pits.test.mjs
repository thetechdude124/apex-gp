import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { pitGateStatus } from '../src/hud.js';

const idle = { steer: 0, brake: 0, throttle: 0 };
const drive = { ...idle, steer: -.2, throttle: .8 };
const hallberg = buildTrack(TRACKS.find(t => t.id === 'hallberg'));

function online(T, remote = false) {
  const grid = [{ isPlayer: true, team: 'Apex', vehicle: 'formA' }];
  if (remote) grid.push({ remote: true, friend: true, team: 'Other' });
  const race = new Race(T, { grid, mode: 'race', laps: 5, pits: 'required',
    clock: remote ? null : () => race.time });
  race.startAt(0, 5);
  race.time = 5;
  race.substep(SUBSTEP, idle);
  race.player.launchPending = false;
  race.player.lap = 2;
  return race;
}

test('a pit request leaves the approach under control and cannot pull a passing car off the straight', () => {
  const T = hallberg, P = T.pit, r = online(T, true), e = r.player;
  e.pitReq = true;
  for (const s of [P.e0 + 5, P.entryEnd - 2, P.nose0 + 1, P.lim0 - .3]) {
    r.place(e, s, P.lat(s), 30);
    r.substep(SUBSTEP, drive);
    assert.equal(e.pit, null);
    assert.equal(e.input.steer, drive.steer);
    assert.ok(Math.abs(e.d - P.lat(s)) < .01);
  }
  assert.equal(pitGateStatus(r, e)[0], 'approach');
  r.place(e, P.lim0 - .05, T.width / 2 - 1, 40);
  r.substep(SUBSTEP, drive);
  assert.equal(e.pit, null);
  assert.equal(pitGateStatus(r, e), null);
  assert.equal(r.events.filter(a => a.text === 'PIT ENTRY MISSED').length, 1);
  r.place(e, P.lim0 + .05, P.laneD, 25);
  e.body.psi += Math.PI;
  r.substep(SUBSTEP, idle);
  assert.equal(e.pit, null, 'reversing through the speed line');
});

test('online service and drive-throughs give control back under the signs on every circuit', t => {
  t.mock.method(Math, 'random', () => .5);
  for (const def of TRACKS) {
    const T = def.id === 'hallberg' ? hallberg : buildTrack(def);
    const P = T.pit;
    for (const driveThrough of [false, true]) {
      const r = online(T, driveThrough), e = r.player;
      if (driveThrough) e.driveThroughDue = 3;
      e.pitReq = true;
      r.place(e, P.lim0 - 2, P.side * (P.laneD + .6), 34);
      assert.equal(pitGateStatus(r, e)?.[0], 'approach', T.id);
      for (let k = 0; k < 30 && !e.pit; k++) {
        assert.ok(P.rel(e.s) < P.lim0, T.id);
        r.substep(SUBSTEP, drive);
      }
      assert.ok(e.pit && e.pit.r >= P.lim0 && e.pit.r < P.lim0 + .2, T.id);
      assert.equal(e.pit.stop, !driveThrough);
      assert.equal(e.input.steer, 0);
      assert.equal(pitGateStatus(r, e)[0], 'req');
      let countdown = false;
      for (let k = 0; k < 80 / SUBSTEP && e.pit; k++) {
        // (it arrives 2 m before the line at 34 m/s: there is no clamp at the line any more, so it is braked in the first metres of the lane)
        assert.ok(e.pit.r < P.lim1 && (e.body.speed() <= P.speed + .001 || e.pit.r < P.lim0 + 30), T.id);
        if (P.lim1 - e.pit.r < 10) countdown ||= pitGateStatus(r, e)[1].startsWith('CONTROL IN');
        r.substep(SUBSTEP, drive);
      }
      assert.ok(countdown && !e.pit && e.pitExit, T.id);
      assert.equal(e.stops, driveThrough ? 0 : 1);
      assert.equal(e.driveThroughDue, 0);
      assert.equal(pitGateStatus(r, e)[0], 'released');
      const gate = P.lanePos(P.lim1);
      assert.ok(Math.hypot(e.body.X - gate.x, e.body.Y - gate.y) < .2, T.id);
      assert.ok(Math.abs(e.body.speed() - P.speed) < .01, T.id);
      r.substep(SUBSTEP, drive);
      assert.equal(e.input.steer, drive.steer);
      assert.ok(Math.hypot(e.body.X - gate.x, e.body.Y - gate.y) < .4, T.id + ' stays on pit side');
      r.time += 3;
      assert.equal(pitGateStatus(r, e), null);
    }
  }
});

test('the manually driven entry follows the bypass past the island and back to the pit straight', () => {
  for (const def of TRACKS.filter(t => t.pitSpec?.bypassPts)) {
    const T = buildTrack(def), P = T.pit, r = online(T), e = r.player;
    r.place(e, P.e0, P.side * P.edgeD, 20);
    let onBranch = false, last = P.e0;
    for (let s = P.e0; s < P.lim0; s += .5) {
      const a = P.lanePos(s), b = P.lanePos(s + .25);
      e.body.setPose(a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x), 20);
      const pr = r.updateTrackPos(e);
      r.walls(e, pr, 0);
      const progress = P.rel(e.s);
      assert.ok(Math.abs(progress - last) < 1, T.id + ' jumped at ' + s);
      last = progress;
      assert.ok(Math.hypot(e.body.X - a.x, e.body.Y - a.y) < .01, T.id + ' unexpected wall at ' + s);
      if (s > P.entryEnd && s < P.e1) {
        assert.ok(e.bypassU != null && r.pitEntryDistance(e) > 0, T.id);
        assert.ok(Math.abs(e.h - a.h) < .01 && Math.abs(P.rel(e.s) - s) < .01, T.id);
        onBranch = true;
      }
    }
    const distance = r.pitEntryDistance(e);
    assert.ok(onBranch && e.bypassU == null && distance > 0 && distance < 1, T.id);
  }
});
