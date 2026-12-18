// The HUD's pit instructions and its DOM writes, run against a stand-in document.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createCanvasContext } from './canvas-mock.mjs';
const writes = {};
function element(id) {
  const el = { id, style: {}, dataset: {}, hidden: false, className: '', width: 300, height: 200, parentElement: { hidden: false },
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    appendChild() {}, querySelectorAll: () => [], setAttribute() {},
    getContext: () => createCanvasContext(el) };
  for (const prop of ['innerHTML', 'textContent']) {
    let value = '';
    Object.defineProperty(el, prop, { get: () => value, set(v) { value = String(v); writes[id] = (writes[id] || 0) + 1; } });
  }
  return el;
}
const els = {};
globalThis.document = { getElementById: (id) => (els[id] ??= element(id)), createElement: () => element('') };
globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} };
globalThis.localStorage = { getItem: () => null, setItem() {} };

const { HUD, pitGateStatus, pitSignal } = await import('../src/hud.js');
const { Race } = await import('../src/sim/race.js');
const { MOMENTS, momentSettings } = await import('../src/sim/moments.js');
const { buildGrid, makeField } = await import('../src/sim/grid.js');
const { TRACKS } = await import('../src/sim/tracks.js');
const { buildTrack } = await import('../src/sim/trackgen.js');

const T = buildTrack(TRACKS[0]);
function session(opts = {}) {
  const race = new Race(T, { grid: [{ isPlayer: true, team: 'Test' }], mode: 'race', laps: 5, pits: 'required', ...opts });
  race.state = 'racing'; race.racing = true;
  const e = race.player;
  e.launchPending = false;
  race.update(1 / 60, { steer: 0, throttle: 0, brake: 0 }); // (fills in the running order)
  e.lap = 1; e.lapStart = 0;
  return { race, e, P: race.T.pit };
}
function shown(race, e) {
  const hud = new HUD();
  hud.setTrack(race.T);
  hud.update(race, e, 1 / 60);
  return { hud, pit: els.pitbox.innerHTML, toast: els.toast?.textContent ?? '' };
}

test('the rolling handover gives way to the live objective, which clears on return to Grand Prix', () => {
  const s = momentSettings({ team: 0 }, MOMENTS.find(m => m.id === 'softs'));
  s.field = makeField(s);
  const race = new Race(T, { ...s, grid: buildGrid(s, { vehicle: s.vehicle, isPlayer: true, team: 'Test' }) });
  const { hud } = shown(race, race.player);
  assert.equal(els.bannerb.textContent, 'TAKE THE WHEEL');
  assert.match(els.momentGoal.innerHTML, /Podium on Softs.*Finish P3 or better.*2 laps left/);
  race.update(.04, { throttle: 1, brake: 0, steer: 0 });
  race.player.lap = race.laps;
  race.player.penalty = 3;
  hud.update(race, race.player, .04);
  assert.equal(els.banner.style.display, 'none');
  assert.match(els.momentGoal.innerHTML, /Final lap · \+3s at the flag/);
  const gp = session();
  hud.setTrack(gp.race.T);
  hud.update(gp.race, gp.e, .04);
  assert.equal(els.momentGoal.innerHTML, '');
});

test('a one or two lap race never tells the player a stop is required', () => {
  for (const laps of [1, 2]) {
    const { race, e } = session({ laps });
    assert.equal(race.pitRule, 'optional');
    for (const lap of [1, laps, laps + 1]) {
      e.lap = lap;
      const { pit } = shown(race, e);
      assert.ok(!/required|\+20s|PIT NOW|PIT WINDOW|PIT STOP/i.test(pit), `laps ${laps}, lap ${lap}: ${pit}`);
    }
  }
});

test('the one-stop rule still announces the stop and the penalty for missing it', () => {
  const { race, e } = session({ laps: 5 });
  assert.equal(race.pitRule, 'required');
  assert.match(shown(race, e).pit, /One stop is required/);
  e.lap = 5;
  assert.match(shown(race, e).pit, /\+20s at the flag/);
});

test('with pit stops off the weather call does not send the player to the pits', () => {
  // (changing weather now makes stops optional in the race itself; the HUD still must not relay a pit call when the rule is off)
  assert.equal(session({ pits: 'off', weather: 'raining' }).race.pitRule, 'optional');
  const { race, e } = session({ pits: 'off' });
  assert.equal(race.pitRule, 'off');
  race.events.push({ t: 0, type: 'warn', text: 'RAIN: PIT FOR WET TYRES' });
  const off = shown(race, e);
  assert.ok(!/PIT|BOX/i.test(off.toast), off.toast);
  assert.ok(!/PIT FOR/i.test(off.pit), off.pit);
  const on = session({ weather: 'raining' });
  on.race.events.push({ t: 0, type: 'warn', text: 'RAIN: PIT FOR WET TYRES' });
  assert.equal(shown(on.race, on.e).toast, 'RAIN: PIT FOR WET TYRES');
});

test('arriving fast at the pit entry is not reported as an offence', () => {
  for (const pitAssist of [true, false]) {
    const { race, e, P } = session({ pitAssist });
    e.lap = 2;
    race.place(e, P.lim0 - 60, P.side * P.lat(P.lim0 - 60), 100 / 3.6);
    assert.ok(race.pitEntryDistance(e) != null);
    const texts = [pitSignal(race, e), pitGateStatus(race, e)].flat().filter((x) => typeof x === 'string').join(' | ');
    assert.ok(!/TOO FAST|SPEEDING/i.test(texts), texts);
    assert.match(texts, /LIMITER/);
  }
  // the dead three second hold can no longer be shown, whatever a pit record carries
  const { race, e, P } = session({ pitAssist: false });
  e.lap = 2;
  race.place(e, P.lim0 - 1, P.side * P.lat(P.lim0 - 1), 50 / 3.6);
  for (let i = 0; i < 600 && !e.pit; i++) race.update(1 / 120, { steer: 0, throttle: 0.3, brake: 0 });
  assert.ok(e.pit);
  e.pit.wait = 3; e.pit.exitHold = true;
  const texts = [pitSignal(race, e), pitGateStatus(race, e)].flat().filter((x) => typeof x === 'string').join(' | ');
  assert.ok(!/SPEEDING/i.test(texts), texts);
});

test('readouts are written to the page only when their text changes', () => {
  const { race, e } = session();
  const hud = new HUD();
  hud.setTrack(race.T);
  hud.update(race, e, 1 / 60);
  const before = { ...writes };
  for (let i = 0; i < 30; i++) hud.update(race, e, 1 / 60); // (nothing moves: the race clock is not advanced)
  for (const id of ['lap', 'pos', 'speed', 'gear', 'tyre', 'lastlap', 'bestlap', 'curlap', 'pitbox', 'drstxt', 'flag']) assert.equal(writes[id] || 0, before[id] || 0, id);
  e.lap = 3;
  hud.update(race, e, 1 / 60);
  assert.equal(writes.lap, before.lap + 1);
  assert.match(els.lap.innerHTML, /LAP <b>3<\/b>\/5/);
});

test('the HUD holds the best-lap delta for 0.8 seconds while the lap clock runs', () => {
  const { race, e } = session();
  e.bestTrace = [0, 10.25, 10.5];
  e.idx = 10;
  race.time = 10;
  const { hud } = shown(race, e);
  const initialWrites = writes.delta;
  const update = time => {
    race.time = time;
    hud.update(race, e, 1 / 60);
    return els.delta.textContent;
  };
  assert.equal(els.delta.textContent, '-0.25');
  e.idx = 20;
  assert.equal(update(10.799), '-0.25');
  assert.equal(els.delta.className, 'faster');
  assert.equal(writes.delta, initialWrites);
  assert.equal(els.curlap.textContent, '10.799');
  assert.equal(update(10.8), '+0.30');
  assert.equal(els.delta.className, 'slower');
  assert.equal(update(11.599), '+0.30');
  assert.equal(update(11.6), '+1.10');
  assert.equal(update(10.6), '+0.10'); // flashback
  e.lapStart = 10.65;
  e.idx = 0;
  assert.equal(update(10.7), '');
  assert.equal(els.delta.className, '');
});

test('names, colours and key names are escaped on the timing screens', () => {
  const { race, e } = session();
  e.name = '<img src=x onerror=alert(1)>'; e.short = '<b>'; e.color = '#fff"><script>'; e.team = '<i>T';
  const hud = new HUD();
  hud.setTrack(race.T);
  hud.update(race, e, 1);
  hud.results(race);
  for (const id of ['tower', 'results']) assert.ok(!/<img|<script|<b>"|<i>T/.test(els[id].innerHTML), els[id].innerHTML);
  assert.match(els.results.innerHTML, /&lt;img src=x/);
});

test('large fields keep the player and leaders visible with the actual qualifying and race ranks', () => {
  const rivals = Array.from({ length: 39 }, (_, i) => ({
    name: 'Rival ' + i, short: 'R' + i, vehicle: 'formA', team: 'T' + (i % 10), skill: .8, time: 70 + i,
  }));
  const me = { name: 'You', short: 'YOU', vehicle: 'formA', team: 'T9', isPlayer: true };
  const { race, e } = session({ grid: [...rivals, me] });
  shown(race, e);
  const check = () => {
    const html = els.tower.innerHTML;
    assert.equal(html.match(/class="row/g).length, 20);
    assert.match(html, /class="p">1<\/span>/);
    assert.match(html, /class="row me"><span class="p">40<\/span>/);
  };
  check();
  race.mode = 'trial';
  race.quali = { board: rivals, time: 120 };
  shown(race, e);
  check();
});
