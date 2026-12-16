// The HUD's pit instructions and its DOM writes, run against a stand-in document.
import test from 'node:test';
import assert from 'node:assert/strict';

// --- a document just big enough for hud.js: every element remembers what was written to it
const writes = {};
function element(id) {
  const el = { id, style: {}, dataset: {}, hidden: false, className: '', width: 300, height: 200, parentElement: { hidden: false },
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    appendChild() {}, querySelectorAll: () => [], setAttribute() {},
    getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } }) };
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
