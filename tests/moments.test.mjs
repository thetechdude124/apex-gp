import test from 'node:test';
import assert from 'node:assert/strict';
import { MOMENTS, momentResult, momentSettings } from '../src/sim/moments.js';
import { buildGrid, makeField } from '../src/sim/grid.js';
import { Race } from '../src/sim/race.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { COMPOUNDS, tyreGrip, warmGrip } from '../src/sim/physics.js';

const gas = { throttle: 1, steer: 0, brake: 0 };
const menu = Object.freeze({
  mode: 'trial', vehicle: 'proto2', track: 'hallberg', team: 3, diff: 8, laps: 5,
  grid: 'quali', mixed: true, rivalCounts: { proto1: 10 }, pits: 'required', damage: 'off',
  weather: 'random', time: 'night', downforce: 'high', tc: true, abs: false,
});
const tracks = new Map();
function launch(s) {
  if (!tracks.has(s.track)) tracks.set(s.track, buildTrack(TRACKS.find(t => t.id === s.track)));
  s.field ??= makeField(s);
  const me = { vehicle: s.vehicle, isPlayer: true, team: 'Player', compound: s.tyres, setup: { downforce: s.downforce } };
  return new Race(tracks.get(s.track), { ...s, grid: buildGrid(s, me), trackLimits: s.limits });
}
const start = id => launch(momentSettings(menu, MOMENTS.find(m => m.id === id)));

test('distinct rolling starts cover every circuit, override event rules locally and drive the actual field', () => {
  assert.equal(MOMENTS.length, 16);
  assert.equal(new Set(MOMENTS.map(m => m.id)).size, 16);
  assert.equal(new Set(MOMENTS.map(m => m.name)).size, 16);
  for (const t of TRACKS) assert.ok(MOMENTS.some(m => m.track === t.id), 'missing moment for ' + t.id);
  assert.deepEqual(new Set(MOMENTS.map(m => m.left)), new Set([1, 2, 3, 4]));
  for (const m of MOMENTS) {
    const s = momentSettings(menu, m);
    assert.equal(s.tc, menu.tc);
    assert.equal(s.abs, menu.abs);
    assert.ok(m.target > 0 && m.target <= m.start && m.start <= m.cars, m.name);
    const r = launch(s), p = r.player;
    assert.equal(r.T.def.id, m.track);
    assert.equal(r.mode, 'race');
    assert.equal(r.state, 'racing');
    assert.equal(r.weatherPlan, m.weather);
    assert.equal(r.pitRule, 'off');
    assert.equal(r.requestPit(p), false);
    assert.equal(r.order.length, m.cars);
    assert.equal(r.mixed, false);
    assert.equal(p.vehicle, m.vehicle);
    assert.equal(p.pos, m.start);
    assert.equal(p.body.p.downforce, m.downforce ?? 'balanced');
    assert.equal(momentResult(r), null);
    const positions = r.order.map(e => e.dist);
    for (const [k, e] of r.order.entries()) {
      const spec = e.isPlayer ? m.player : m.rivals, b = e.body;
      assert.ok(!e.launchPending && e.lap > 1 && e.lapStart < 0);
      assert.equal(r.laps - e.lap + 1, m.left);
      assert.equal(e.pos, e.startPos);
      assert.ok(!k || positions[k - 1] - e.dist > 10, m.name);
      assert.ok(b.speed() > 35 && Math.abs(e.d) < (r.T.halfWidth?.[e.idx] ?? r.T.width / 2), m.name);
      assert.equal(b.compound, spec.compound);
      assert.deepEqual([...e.used], [spec.compound]);
      assert.equal(b.tyreWear, spec.wear);
      assert.equal(b.ers, (spec.charge ?? 1) * b.p.ersCap);
      assert.equal(b.gripMul, COMPOUNDS[b.compound].mu * warmGrip(spec.warm ?? 1) * r.tyreFit(b.compound));
      assert.equal(e.dmg, spec.damage ?? 0);
      assert.equal(e.penalty, spec.penalty ?? 0);
      if (!e.isPlayer) {
        assert.equal(e.ai.startEnd, 0);
        assert.equal(e.ai.gq, b.gripMul * tyreGrip(b.tyreWear));
      }
    }
    for (let i = 0; i < 10; i++) r.update(.04, gas);
    for (const e of r.entries) assert.ok(e.dist > positions[e.id] + 10 && !e.dnf && !e.pit, m.name);
    assert.ok(p.body.tyreWear > m.player.wear);
    assert.equal(momentResult(r), null);
  }
});

test('slicks and wets keep their own grip as rain arrives or clears, with no unscheduled service', () => {
  for (const id of ['cloudburst', 'sunbreak']) {
    const r = start(id), p = r.player, other = r.entries.find(e => !e.isPlayer);
    const wetting = id === 'cloudburst';
    assert.equal(p.body.compound === 'W', false);
    assert.equal(other.body.compound, 'W');
    assert.equal(r.rain, 1);
    assert.equal(r.wetness, wetting ? 0 : 1);
    r.weatherUpdate(56);
    r.update(.04, gas);
    assert.equal(r.wetness, wetting ? 1 : 0);
    assert.equal(r.wrongTyres(p), wetting);
    assert.equal(r.wrongTyres(other), !wetting);
    assert.equal(p.body.gripMul < other.body.gripMul, wetting);
    assert.ok(r.entries.every(e => !e.pitReq));
  }
  const rain = start('rain-call');
  assert.equal(rain.player.pos, rain.order.length);
  assert.ok(rain.entries.every(e => rain.wrongTyres(e) === !e.isPlayer));
});

// Drive across the line with the ordinary substeps, timing and classification.
function cross(r, e) {
  if (r.leaderFinished) for (let i = 0; i < 8; i++) r.update(.04, gas);
  e.lap = r.laps;
  r.place(e, r.T.length - .5, 0, 45);
  r.update(.04, gas);
  assert.ok(e.finCross != null && e.finLaps === r.laps);
}

test('defending a place mid-race earns nothing until the flag, and losing it at the flag fails', () => {
  for (const ahead of [0, 1]) {
    const r = start('cloudburst');
    assert.equal(r.player.pos, 1);
    assert.equal(momentResult(r), null);
    if (ahead) cross(r, r.entries[1]);
    assert.equal(momentResult(r), null);
    cross(r, r.player);
    assert.deepEqual(momentResult(r), { success: !ahead, finish: ahead ? 'P2' : 'P1' });
  }
});

test('an initial time penalty can turn first across the line into a loss', () => {
  for (const caught of [false, true]) {
    const r = start('penalty');
    cross(r, r.player);
    assert.equal(r.player.pos, 1);
    assert.equal(momentResult(r), null);
    if (caught) cross(r, r.entries[0]);
    while (r.time < r.player.finishedAt) r.update(.04, gas);
    assert.deepEqual(momentResult(r), { success: !caught, finish: caught ? 'P2' : 'P1' });
  }
});

test('retirement and disqualification cannot pass, and retry restores the original race and rivals', () => {
  const s = momentSettings(menu, MOMENTS.find(m => m.id === 'nose'));
  const r = launch(s);
  r.hit(r.player, 25);
  assert.deepEqual(momentResult(r), { success: false, finish: 'DNF' });
  const retry = launch(s);
  assert.deepEqual(retry.entries.map(e => [e.name, e.ai?.skill]), r.entries.map(e => [e.name, e.ai?.skill]));
  assert.equal(retry.player.dmg, .75);
  assert.equal(retry.player.finishedAt, null);
  assert.equal(retry.time, 0);
  assert.equal(retry.events.length, 0);
  assert.equal(momentResult(retry), null);
  retry.disqualify(retry.player, 1);
  assert.deepEqual(momentResult(retry), { success: false, finish: 'DSQ' });
});

test('regular Grand Prix still gets a stationary grid, normal wet tyre selection and stops', () => {
  const r = launch({ ...menu, mode: 'race', grid: 'custom', gridPosition: 2, weather: 'drying', pits: 'off', mixed: false, opps: 4 });
  assert.equal(r.state, 'grid');
  assert.equal(r.pitRule, 'optional');
  assert.equal(r.laps, menu.laps);
  assert.equal(r.entries.length, 5);
  assert.equal(r.player.pos, 2);
  assert.ok(r.entries.every(e => !e.lap && !e.body.speed() && e.body.compound === 'W' && !e.body.tyreWear));
  assert.equal(r.player.launchPending, true);
  assert.equal(momentResult(r), null);
});
