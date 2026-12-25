import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_RACE, FirstDrive, firstDriveSettings } from '../src/sim/firstDrive.js';
import { MOMENTS, momentResult } from '../src/sim/moments.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { buildGrid, makeField } from '../src/sim/grid.js';
import { offerFirstDrive } from '../src/onboarding.js';
import { prefs } from '../src/prefs.js';

const site = { inviteCode: () => null };
test('first run respects direct links, invites, past visits and all first-visit choices', () => {
  const show = (search = '', platform = site) => offerFirstDrive(new URLSearchParams(search), platform);
  assert.ok(show()); // storage unavailable
  for (const query of ['auto=hallberg', 'room=ABCDE', 'host=ABCDE', 'leaderboard=1', 'vehicle=f2', 'inspect=overview']) {
    assert.ok(!show(query), query);
  }
  assert.ok(!show('', { inviteCode: () => 'ABCDE' }));
  assert.ok(!show('', { ...site, instantMultiplayer: true }));
  globalThis.localStorage = { getItem: key => key === 'apex.tutorial' ? '1' : null };
  assert.ok(!show());
  delete globalThis.localStorage;
  for (const [k, v] of [['experience', 'beginner'], ['experience', 'experienced'], ['experience', 'skip'], ['laps5', 1], ['cfg', { laps: 12 }]]) {
    prefs.set(k, v);
    assert.ok(!show());
    prefs.set(k, null);
  }
  assert.ok(show('fit=1'));
});

const T = buildTrack(TRACKS.find(t => t.id === FIRST_RACE.track));
const menu = Object.freeze({
  team: 3, mode: 'trial', vehicle: 'marlow', mixed: true, grid: 'quali', manual: true,
  track: 'hallberg', limits: 'on', laps: 8, damage: 'full', pits: 'required', line: false,
  tc: false, abs: false, weather: 'rainy', time: 'night', weatherSteps: [{ lap: 4, weather: 'rainy' }],
});
const s = firstDriveSettings(menu);
s.field = makeField(s);
const me = { vehicle: s.vehicle, team: 'Test', isPlayer: true, setup: { downforce: s.downforce, diff: s.rotation },
  assists: { tc: s.tc, abs: s.abs, esc: s.steerAssist }, manual: s.manual };
const start = (practice = false) => new FirstDrive(T, { ...s, grid: buildGrid(s, me), trackLimits: s.limits }, practice);
const gas = { rawThrottle: 1, rawBrake: 0, rawSteer: 0 };
const coast = { ...gas, rawThrottle: 0 };
const brake = { ...coast, rawBrake: 1 };

test('the lesson waits for actual pedals and a right turn, then releases on green', () => {
  const r = start(true), p = r.player;
  for (const [step, action, wrong] of [
    ['go', gas, brake], ['stop', brake, gas], ['reverse', brake, gas], ['line', gas, brake],
    ['lift', coast, gas], ['brake', brake, coast], ['turn', { ...coast, rawSteer: -1 }, { ...coast, rawSteer: 1 }],
    ['corner', coast], ['exit', gas, coast],
  ]) {
    assert.equal(r.lesson, step);
    if (step === 'stop') assert.ok(p.body.vx >= 17);
    if (step === 'reverse') assert.ok(Math.abs(p.body.vx) < .6);
    if (step === 'line') assert.ok(p.body.gear === -1 && p.body.vx < -3);
    if (step === 'exit') assert.ok(p.s >= 328 && p.d < -3);
    if (wrong) {
      const t = r.time;
      for (let i = 0; i < 120; i++) r.update(.05, wrong);
      assert.equal(r.time, t, step);
      assert.equal(r.lesson, step);
    }
    for (let i = 0; i < 150 && r.lesson === step; i++) r.update(.05, action);
  }
  assert.equal(r.lesson, 'done');
  assert.ok(r.time < 17);
  assert.ok(!p.pit && !r.recoveries);
});

test('fresh rolling field stays unranked, waits for gas and freezes safely after letting go or holding the brake', () => {
  assert.ok(!MOMENTS.includes(FIRST_RACE));
  assert.equal(s.career, undefined);
  assert.equal(s.net, undefined);
  assert.equal(s.line, true);
  assert.equal(menu.line, false);
  for (const action of [coast, brake]) {
    const r = start(), p = r.player;
    assert.ok(!r.isTimeTrial && !r.quali && !r.clock && !r.scOn && !r.damage && !r.wet);
    assert.equal(r.pitRule, 'off');
    assert.equal(r.trackLimits, 'off');
    assert.equal(r.laps - p.lap + 1, 2);
    assert.equal(p.pos, 7);
    assert.ok(r.entries.every(e => e.body.speed() > 50 && e.lap === p.lap && !e.launchPending));
    for (let i = 0; i < 200; i++) r.update(.05, action);
    assert.equal(r.time, 0);
    for (let i = 0; i < 20; i++) r.update(.05, gas);
    for (let i = 0; i < 50; i++) r.update(.05, action);
    const dist = r.entries.map(e => e.dist);
    for (let i = 0; i < 600; i++) r.update(.05, action);
    assert.deepEqual(r.entries.map(e => e.dist), dist);
    assert.equal(momentResult(r), null);
    r.update(.05, gas);
    assert.ok(p.dist > dist[p.id] && !r.waiting && p.body.vx > 0);
  }
});

test('the assists leave room to steer and manually slow the car', () => {
  const left = start(), right = start();
  for (let i = 0; i < 30; i++) {
    left.update(.05, { ...gas, rawSteer: 1 });
    right.update(.05, { ...gas, rawSteer: -1 });
  }
  assert.ok(left.player.d > right.player.d + 1);
  for (let i = 0; i < 10; i++) {
    left.update(.05, gas);
    right.update(.05, brake);
  }
  assert.ok(left.player.body.vx > right.player.body.vx + 2);
});

// Full substeps on the real track. No teleporting a driver to the line or
// replacing timings: the same classifier as a normal race decides the win.
for (const style of ['throttle only', 'late steering and light trigger', 'braking on the final straight']) {
  test('two-lap chase with ' + style, () => {
    const r = start(), p = r.player, passes = [];
    const win = style !== 'braking on the final straight';
    for (let i = 0; i < 5000 && p.finCross == null; i++) {
      const pos = p.pos;
      const input = !win && r.finishDist - p.dist < 350 && i % 40 < 13 ? brake
        : style === 'late steering and light trigger' ? { ...gas, rawSteer: Math.sign(Math.sin(i * .34)), rawThrottle: .42 } : gas;
      r.update(.05, input);
      if (p.pos < pos) passes.push({ lap: p.lap, remaining: r.finishDist - p.dist });
      assert.ok(Math.abs(p.d) < T.halfWidth[p.idx] && !p.pit && !p.dnf && !p.dsq);
    }
    assert.ok(p.finCross != null && !r.recoveries && !p.penalty);
    assert.ok(passes.filter(x => x.lap === r.laps - 1).length >= 3);
    assert.ok(passes.filter(x => x.lap === r.laps).length >= 2);
    if (win) {
      assert.ok(passes.at(-1).remaining < 160);
      assert.equal(p.finLaps, r.laps);
      for (let i = 0; i < 20; i++) r.update(.05, gas);
      assert.ok(r.order[1].finCross - p.finCross < 1);
    }
    assert.deepEqual(momentResult(r), { success: win, finish: win ? 'P1' : 'P2' });
  });
}
