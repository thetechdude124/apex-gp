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

const T = buildTrack(TRACKS.find(t => t.id === 'vallmar'));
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
  const hud = new HUD(); hud.towerStyle = 'live';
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

test('Meadow teaches the first lap and keeps both braking prompts on later laps', () => {
  const track = buildTrack(TRACKS.find(t => t.id === 'meadow'));
  const race = new Race(track, { mode: 'trial', practice: true, grid: [{ isPlayer: true, vehicle: 'formA' }] });
  const e = race.player;
  const { hud, pit } = shown(race, e);
  assert.match(pit, /W .*accelerate/);
  assert.doesNotMatch(pit, /PIT ENTRY/);
  assert.equal(els.drs.hidden, true);
  e.lap = 1;
  function advice(s, d = 0, kmh = 180) {
    race.place(e, s, d, kmh / 3.6);
    hud.update(race, e, 1 / 60);
    return els.pitbox.innerHTML;
  }
  for (const [i, { start, end, left, targetKmh }] of track.def.turns.entries()) {
    const direction = left ? 'LEFT.*A' : 'RIGHT.*D';
    assert.match(advice(start, 0, targetKmh), new RegExp(`TURN ${i + 1} OF 6.*${direction} /`));
    if (!track.def.turns[i + 1]?.brakeAt) assert.match(advice(end), /STRAIGHT/);
  }
  assert.match(advice(300, 15), /reset your car/);
  e.lap = 2;
  assert.equal(advice(300), '');
  for (const { brakeAt, targetKmh } of track.def.turns.filter(t => t.brakeAt)) {
    assert.match(advice(brakeAt - 40), /Brake at the red sign/);
    assert.match(advice(brakeAt + 1), new RegExp(`BRAKE.*S /.*${targetKmh} km/h`));
    assert.match(advice(brakeAt + 40, 0, targetKmh), /Release the brake/);
  }
  e.pitReq = true;
  assert.match(advice(300), /PIT ENTRY/);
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
  const hud = new HUD(); hud.towerStyle = 'live';
  hud.setTrack(race.T);
  hud.update(race, e, 1 / 60);
  const before = { ...writes };
  for (let i = 0; i < 30; i++) hud.update(race, e, 1 / 60); // (nothing moves: the race clock is not advanced)
  for (const id of ['lap', 'pos', 'speed', 'gear', 'tyre', 'lastlap', 'bestlap', 'curlap', 'pitbox', 'drstxt', 'flag', 'tower']) assert.equal(writes[id] || 0, before[id] || 0, id);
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
  const hud = new HUD(); hud.towerStyle = 'live';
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
  assert.deepEqual(rows().map(r => r.rank), ['P1', 'P2', 'P3', 'P36', 'P37', 'P38', 'P39', 'P40']);
  assert.match(els.tower.innerHTML, /class="row me"><span class="p">P40<\/span>/);
  assert.match(els.tower.innerHTML, /row split/);
  race.mode = 'trial';
  race.quali = { board: rivals, time: 120 };
  shown(race, e);
  assert.equal(rows().length, 20);
  assert.match(els.tower.innerHTML, /class="p">1<\/span>/);
  assert.match(els.tower.innerHTML, /class="row me"><span class="p">40<\/span>/);
});

function rows() {
  return els.tower.innerHTML.split('<div class="row').slice(1).map(row => ({
    rank: row.match(/class="p">([^<]+)/)[1], name: row.match(/class="n">([^<]+)/)[1],
    gap: row.match(/class="g[^"]*">(.+?)<\/span>/)[1].replace(/<[^>]+>/g, ''),
  }));
}

const grid = (...vehicles) => vehicles.map((vehicle, i) => ({
  vehicle, short: 'D' + i, name: 'Driver ' + i, team: 'T' + i, skill: .8, isPlayer: i === 2,
}));

test('standings use adjacent checkpoint, full-lap and classified intervals, including the player', () => {
  const { race, e } = session({ grid: grid('formA', 'formA', 'formA', 'formA') });
  const [leader, next, , last] = race.entries;
  const gaps = () => {
    race.updatePositions();
    shown(race, e);
    assert.match(els.tower.innerHTML, /STANDINGS.*INTERVAL/);
    return rows().map(r => r.gap);
  };
  next.gap = 3.5; e.gap = 4.75; last.gap = 4.75;
  assert.deepEqual(gaps(), ['LEADER', '+3.5', '+1.3', '+0.0']);
  leader.dist += T.length;
  assert.deepEqual(gaps(), ['LEADER', '+1 LAP', '+1.3', '+0.0']);
  for (const [i, car] of race.entries.entries()) {
    car.finLaps = i === 0 ? 5 : 4;
    car.finishedAt = [400, 403.5, 405.25, 406][i];
  }
  race.state = 'finished';
  assert.deepEqual(gaps(), ['WINNER', '+1 LAP', '+1.750', '+0.750']);
  last.dsq = true; e.dnf = true;
  assert.deepEqual(gaps(), ['WINNER', '+1 LAP', 'OUT', 'DSQ']);
});

function cross(race, car, time) {
  race.time = time; car.idx = 0; car.s = 0;
  race.timing(car, T.N - 1, T.length - 1);
}

test('valid laps follow each driver across passes and expire at their own crossing plus three seconds', () => {
  const { race, e } = session({ grid: grid('formA', 'formA', 'formA') });
  const [leader, rival] = race.entries;
  const { hud } = shown(race, e);
  function read(time) {
    race.time = time;
    race.updatePositions();
    hud.update(race, e, .25);
    return rows().map(r => r.name + ' ' + r.gap);
  }
  e.lap = 0; e.lapStart = null;
  cross(race, rival, 10); cross(race, e, 11);
  assert.ok(read(11).every(value => !value.includes('LAP ')), 'grid crossings');
  leader.dist = 2 * T.length + 200;
  cross(race, rival, 81.25); cross(race, e, 82);
  rival.dist += 30; rival.gap = 3; e.gap = 4;
  assert.deepEqual(read(82), ['D0 LEADER', 'D1 LAP 1:11.250', 'D2 LAP 1:11.000']);
  e.dist += 50; e.gap = 2;
  assert.deepEqual(read(84.24), ['D0 LEADER', 'D2 LAP 1:11.000', 'D1 LAP 1:11.250']);
  assert.deepEqual(read(84.25), ['D0 LEADER', 'D2 LAP 1:11.000', 'D1 +1.0']);
  assert.deepEqual(read(85), ['D0 LEADER', 'D2 +2.0', 'D1 +1.0']);
  // A second lap can take exactly the same amount of time.
  cross(race, e, 153);
  assert.ok(read(153).includes('D2 LAP 1:11.000'));
  e.lapValid = false;
  cross(race, e, 224);
  assert.ok(!read(224).some(v => v.includes('LAP ')));
  e.pitOutT = 226;
  cross(race, e, 295);
  assert.ok(!read(295).some(v => v.includes('LAP ')), 'pit out-lap');
  e.idx = T.N - 1; e.s = T.length - 1;
  race.timing(e, 0, 0);
  cross(race, e, 297);
  assert.ok(!read(297).some(v => v.includes('LAP ')), 're-crossing cannot replay a stale time');
});

test('mixed traffic uses wrapped road position and actual passage times across classes and laps', () => {
  const { race, e } = session({ grid: grid('formA', 'falke', 'proto1', 'proto2', 'formA', 'formA', 'formA', 'formA') });
  const { hud } = shown(race, e);
  function run(time, station) {
    race.time = time;
    race.entries.forEach((car, i) => {
      const offset = [28, 10, 0, -8, -33, 150, 1, -1][i];
      car.dist = [4, 2, 3, 5, 3, 6, 1, 1][i] * T.length + station + offset;
      car.s = (car.dist + T.length) % T.length;
    });
    race.entries[6].pit = {};
    race.entries[7].gone = true;
    race.updatePositions();
    hud.update(race, e, .25);
    return rows();
  }
  run(40, -50);
  const before = run(41, -5); // GT3 just over the line, player just before it
  assert.match(els.tower.innerHTML, /ON TRACK.*↑ AHEAD.*↓ BEHIND/);
  assert.match(els.tower.innerHTML, /D1<\/span><small class="category gtc">GT3/);
  assert.deepEqual(before.map(r => r.name), ['D0', 'D1', 'D2', 'D3', 'D4']);
  assert.deepEqual(before.map(r => r.rank), ['P3', 'P6', 'P4', 'P2', 'P5']);
  assert.deepEqual(before.map(r => r.gap), ['↑ 0.6s', '↑ 0.2s', '—', '↓ 0.2s', '↓ 0.7s']);
  assert.deepEqual(run(41.2, 4), before); // car behind now on the other side of the line
  hud.toggleTower();
  assert.equal(run(41.4, 13).length, 8);
  assert.match(els.tower.innerHTML, /STANDINGS.*INTERVAL/);
  hud.toggleTower();
  assert.deepEqual(run(41.6, 22), before);
  race.entries[1].dnf = true;
  race.entries[3].dsq = true;
  assert.deepEqual(run(41.8, 31).map(r => r.name), ['D5', 'D0', 'D2', 'D4']);
});

test('an off-screen crossing only flashes for the remaining time when the driver comes into view', () => {
  const { race, e } = session({ grid: grid('falke', 'formA', 'formA', 'formA', 'formA', 'formA') });
  const rival = race.entries[0];
  rival.lap = 1; rival.lapStart = 12;
  cross(race, rival, 100);
  race.entries.slice(1).forEach((car, i) => race.place(car, [230, 200, 180, 250, 160][i], 0));
  race.updatePositions();
  const { hud } = shown(race, e);
  assert.ok(!rows().some(r => r.name === 'D0'));
  race.place(rival, 210, 0);
  race.time = 102;
  race.updatePositions();
  hud.update(race, e, .25);
  assert.equal(rows()[1].gap, 'LAP 1:28.000');
  hud.toggleTower();
  hud.update(race, e, .01);
  assert.equal(rows().find(r => r.name === 'D0').gap, 'LAP 1:28.000');
  hud.toggleTower();
  race.time = 103;
  hud.update(race, e, .01);
  assert.equal(rows()[1].name, 'D0');
  assert.match(rows()[1].gap, /^↑ /);
});

test('the classic timing tower is the default: every car, gap to the leader, no header', () => {
  const { race, e } = session();
  const hud = new HUD();
  hud.setTrack(race.T);
  hud.update(race, e, 1 / 60);
  const html = els.tower.innerHTML;
  assert.equal(html.split('<div class="row').length - 1, race.entries.length);
  assert.ok(!/towerHead|STANDINGS|ON TRACK/.test(html), html.slice(0, 200));
  assert.match(html, /class="p">1<\/span>.*LEADER/);
  hud.toggleTower();
  assert.ok(!hud.swapTower, 'the swap key belongs to the live tower');
});
