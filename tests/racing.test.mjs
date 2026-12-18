import test from 'node:test';
import assert from 'node:assert/strict';
import { CarBody, SURF, SURF_WET, DIFF_DEFAULT, computeProfile } from '../src/sim/physics.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { carParams, CLASSES, VEHICLES, rivalVehicle, roomVehicle } from '../src/sim/vehicles.js';
import { takeSnapshot, restoreSnapshot } from '../src/sim/snapshot.js';
import { cleanProfile } from '../src/net/session.js';
import { cfg, resolveSessionTime } from '../src/options.js';
import { prefs } from '../src/prefs.js';

const T = buildTrack(TRACKS[0]);

test('open lobbies keep every requested chassis and class locks preserve eligible models', () => {
  for (const host of Object.keys(VEHICLES)) {
    for (const guest of Object.keys(VEHICLES)) {
      assert.equal(roomVehicle(guest, host, 'mixed'), guest);
      const sameClass = VEHICLES[guest].classId === VEHICLES[host].classId;
      assert.equal(roomVehicle(guest, host, 'single'), sameClass ? guest : host);
    }
  }
});

const idle = { throttle: 0, brake: 0, steer: 0 };
const gas = { ...idle, throttle: 1 };
function raceWith(opts = {}) {
  return new Race(T, { mode: 'race', laps: 5, pits: 'off', grid: [{ isPlayer: true, team: 'Test' }], ...opts });
}
function runLights(r) {
  r.start();
  while (!r.racing) r.update(1 / 60, idle);
}
function jumpOnFive(r) {
  r.start();
  while (r.lightsOn < 5) r.update(1 / 60, idle);
  while (!r.racing) r.update(1 / 60, gas);
}

test('the first post-lights press launches a stationary car and records its reaction', () => {
  const r = raceWith(), e = r.player;
  runLights(r);
  r.update(1 / 30, idle);
  assert.equal(e.body.speed(), 0);
  r.update(1 / 30, { ...gas, reaction: 0.218 });
  assert.equal(e.reaction, 0.218);
  assert.ok(e.body.speed() > 0);
  assert.equal(e.driveThroughDue, 0);
});

test('a stationary pole sitter keeps the lead until a rival actually passes', () => {
  const r = raceWith({ grid: [{ isPlayer: true }, { vehicle: 'formA', startDelay: 0, skill: 1 }] });
  runLights(r);
  r.update(1 / 30, idle);
  const rival = r.entries[1];
  assert.ok(rival.body.speed() > 0);
  assert.ok(rival.s < r.player.s);
  assert.equal(r.player.pos, 1);
  for (let i = 0; i < 240 && r.player.pos === 1; i++) r.update(1 / 60, idle);
  assert.equal(r.player.pos, 2);
});

test('pressing on five reds and holding through lights-out earns one penalty and requires a fresh press', () => {
  const r = raceWith(), e = r.player;
  jumpOnFive(r);
  for (let i = 0; i < 10; i++) r.update(1 / 30, gas);
  assert.equal(e.body.speed(), 0);
  assert.equal(e.driveThroughDue, 3);
  assert.equal(r.events.filter(x => x.type === 'pen').length, 1);
  r.update(1 / 60, { ...gas, rawThrottle: 0.03 }); // filtering and trigger noise after release
  assert.equal(e.reaction, null);
  r.update(1 / 60, { ...gas, rawThrottle: 0.42 });
  assert.ok(e.body.speed() > 0);
  assert.equal(e.driveThroughDue, 3);
});

test('presses on lights one through four are free, including a hold through lights-out', () => {
  for (let light = 1; light <= 4; light++) {
    const r = raceWith();
    r.start();
    while (r.lightsOn < light) r.update(1 / 60, idle);
    while (!r.racing) r.update(1 / 60, gas);
    r.update(1 / 60, gas);
    assert.equal(r.player.driveThroughDue, 0);
    assert.equal(r.player.body.speed(), 0);
    r.update(1 / 60, idle);
    r.update(1 / 60, gas);
    assert.ok(r.player.body.speed() > 0);
    assert.equal(r.player.driveThroughDue, 0);
  }
});

test('a queued key press is judged against the lights visible at its timestamp', () => {
  const r = raceWith();
  runLights(r);
  r.update(1 / 60, { ...idle, throttlePressed: true, fiveReds: false, reaction: -1.2 });
  assert.equal(r.player.driveThroughDue, 0);
  assert.equal(r.player.launchPending, true);
  r.update(1 / 60, { ...idle, throttlePressed: true, fiveReds: true, reaction: -0.01 });
  assert.equal(r.player.driveThroughDue, 3);
  assert.equal(r.player.launchPending, true);
});

test('a brief tap counts only on five reds on the shared start clock', () => {
  const r = raceWith();
  r.startAt(0.1, 5.5);
  while (r.lightsOn < 4) r.update(1 / 60, idle);
  r.update(0.001, { ...idle, throttlePressed: true });
  assert.equal(r.player.driveThroughDue, 0);
  while (r.lightsOn < 5) r.update(1 / 60, idle);
  r.update(0.001, { ...idle, throttlePressed: true });
  assert.equal(r.player.driveThroughDue, 3);
  while (!r.racing) r.update(1 / 60, idle);
  r.update(1 / 60, gas);
  assert.ok(r.player.body.speed() > 0);
});

test('an unserved drive-through is a DSQ, never a winner or a chequered flag for other cars', () => {
  const r = raceWith({ grid: [{ isPlayer: true }, { remote: true }] });
  jumpOnFive(r);
  const e = r.player;
  e.lap = 3; e.idx = 0; e.s = 0;
  r.timing(e, T.N - 1, T.length - 1);
  r.updatePositions();
  assert.equal(e.dsq, true);
  assert.equal(r.order.at(-1), e);
  assert.equal(r.leaderFinished, undefined);
  assert.equal(r.finishOrder.length, 0);
  const other = raceWith({grid:[{remote:true}, {isPlayer:true}]});
  other.netTiming(other.entries[0], r.timingOf(e));
  assert.ok(other.entries[0].dsq);
  assert.equal(other.finishOrder.length, 0);
});

test('a final-lap drive-through follows the lane to exit and counts without tyre service', () => {
  const r = raceWith({ laps: 1 }), e = r.player, P = T.pit;
  jumpOnFive(r);
  assert.equal(e.driveThroughDue, 1);
  r.update(1 / 60, idle); r.update(1 / 60, gas);
  const entry = P.lim0 - .1;
  r.place(e, entry, P.side * P.lat(entry), P.speed - 1); e.lap = 1; e.pitReq = true;
  r.update(1 / 60, gas);
  assert.equal(e.pit.stop, false);
  let crossed = false;
  for (let i = 0; e.pit && i < 2400; i++) {
    r.update(1 / 60, idle);
    if (e.pit?.finishCross != null) { crossed = true; assert.ok(e.driveThroughDue); assert.equal(e.finishedAt, null); }
  }
  assert.ok(crossed);
  assert.equal(e.pit, null);
  assert.equal(e.driveThroughDue, 0);
  assert.equal(e.stops, 0);
  assert.ok(e.finishedAt > 0 && !e.dsq);
});

test('flashback restores a pending penalty and time trial keeps its rolling start', () => {
  const r = raceWith();
  jumpOnFive(r);
  const snap = takeSnapshot(r);
  r.player.driveThroughDue = 0;
  restoreSnapshot(r, snap);
  assert.equal(r.player.driveThroughDue, 3);
  const trial = raceWith({mode:'trial'});
  trial.update(1 / 60, gas);
  assert.ok(trial.player.body.speed() > 30);
  assert.equal(trial.player.launchPending, false);
  assert.equal(trial.player.driveThroughDue, 0);
});

test('old differential levels migrate once and the new zero is a real player setting', () => {
  for (let level = 1; level <= 5; level++) {
    prefs.set('cfg', {rotation:level});
    assert.equal(cfg.get('diffOpen'), (level - 1) * 25);
  }
  for (const value of [0, 1, 5, 42, 100]) {
    cfg.set('diffOpen',value);
    const r = raceWith({grid:[{isPlayer:true, setup:{diff:cfg.get('diffOpen')}}, {remote:true}]});
    assert.equal(r.player.body.diff, value);
    assert.equal(r.entries[1].body.diff, null);
  }
  prefs.set('cfg', {});
  assert.equal(cfg.get('diffOpen'), DIFF_DEFAULT);
});

test('increasing differential openness progressively reduces coast yaw damping', () => {
  const yaw = (diff) => {
    const b = new CarBody(carParams('formA', 'balanced', true));
    b.diff = diff; b.vx = 35; b.r = 0.2;
    b.step(1 / 240, idle, { front: SURF.track, rear: SURF.track });
    return b.r;
  };
  for (const value of [0, 25, 50, 75, 99]) assert.ok(yaw(value) < yaw(value + 1));
});

function straight(vehicle, setup, drs) {
  const b = new CarBody(carParams(vehicle, setup));
  b.drsOpen = drs;
  const env = {front:SURF.track, rear:SURF.track, tc:true, abs:true};
  for (let i = 0; i < 90 * 240; i++) b.step(1 / 240, gas, env);
  assert.equal(b.gear, b.p.gears.length);
  return b.speed() * 3.6;
}
test('FA DRS raises terminal speed with matched power and clean air across all three setups', () => {
  for (const setup of ['low', 'balanced', 'high']) {
    assert.ok(straight('formA', setup, true) > straight('formA', setup, false) + 15);
  }
  assert.ok(straight('formA', 'low', false) > straight('formA', 'high', false));
  assert.ok(carParams('formA', 'high').ClA > carParams('formA', 'low').ClA);
});

test('mixed and single-class grids, AI profiles and online vehicle selection', () => {
  const allClasses = new Set(Object.keys(CLASSES));
  for (const id of Object.keys(VEHICLES)) {
    const cls = VEHICLES[id].classId;
    const rivals = Array.from({length:allClasses.size - 1}, (_, i) => rivalVehicle(i, id, true));
    assert.deepEqual(new Set([cls, ...rivals.map(id => VEHICLES[id].classId)]), allClasses);
    assert.equal(VEHICLES[rivalVehicle(2, id, false)].classId, cls);
    assert.equal(cleanProfile({vehicle:id,downforce:'low'}).vehicle, id);
    const p = carParams(id), e = new CarBody(p);
    e.setPose(0, 0, 0, 95);
    assert.equal(e.gear, p.gears.length);
  }
  const r = raceWith({grid:[{vehicle:'falke',isPlayer:true}, {vehicle:'formB',skill:0.98}, {vehicle:'ashford',remote:true}]});
  r.updatePositions();
  assert.deepEqual(r.entries.map(e=>e.classPos),[1,1,2]);
  assert.equal(r.player.body.p.ersCap, 0);
  assert.equal(r.player.body.p.drsCd, 0);
  assert.notEqual(r.profileFor(1,1,1,r.entries[1].body.p), r.profileFor(1,1,1,r.player.body.p));
  assert.ok(r.profileFor(1,1,1,carParams('falke')) !== r.profileFor(1,1,1,r.player.body.p));
  assert.ok(computeProfile(T, T.rl, carParams('formA')).lap < computeProfile(T, T.rl, carParams('falke')).lap);
});

test('DRS still needs the zone and eligibility, and braking closes the flap', () => {
  for (const vehicle of ['formA', 'formB', 'proto1', 'proto2', 'falke']) {
    const r = raceWith({mode:'trial', grid:[{isPlayer:true, vehicle}]}), e = r.player;
    const z = T.drs[0], idx = (z.start + 4) % T.N;
    r.place(e, idx * T.ds, 0, 60);
    r.update(1 / 60, {...gas, drs:true});
    assert.equal(e.body.drsOpen, false);
    e.drsAvail = true;
    r.update(1 / 60, {...gas, drs:true});
    assert.equal(e.body.drsOpen, false, 'DRS given for another zone does not open in this one');
    e.drsArmedFor = z.start;
    r.update(1 / 60, {...gas, drs:true});
    assert.equal(e.body.drsOpen, vehicle === 'formA' || vehicle === 'formB');
    r.update(1 / 60, {...idle, brake:0.8});
    assert.equal(e.body.drsOpen, false);
  }
});

test('Santerno preserves lap length, corner elevations and the main-straight DRS zone', () => {
  const track = buildTrack(TRACKS.find(t => t.id === 'santerno'));
  assert.ok(Math.abs(track.length - 4909) < 0.5);
  const height = metres => track.h[Math.round(metres / track.ds)];
  assert.ok(Math.abs(height(2325) - height(2740) - 21.09) < 0.6);
  assert.ok(Math.abs(height(3360) - height(2740) - 18.90) < 0.6);
  assert.ok(Math.abs(Math.min(...track.grade) + 0.091) < 0.002);
  assert.ok(Math.abs(Math.max(...track.grade) - 0.0938) < 0.002);
  assert.equal(track.drs.length, 1);
  assert.ok(track.drs[0].start > track.drs[0].end);
});

test('Ardennes preserves 7.004 km scale, 102 m elevation, multi-type kerbs, banking, dual DRS, clean pit lane, and Day/Night lighting options', () => {
  const def = TRACKS.find(t => t.id === 'ardennes');
  assert.ok(def, 'ardennes track should be registered');
  assert.equal(def.time, 'day');
  assert.deepEqual(def.timeOptions.map(o => o.value), ['day', 'night']);
  assert.equal(resolveSessionTime(def, { weather: 'dry' }), 'day');
  assert.equal(resolveSessionTime(def, { weather: 'wet' }), 'overcast');
  assert.equal(resolveSessionTime(def, { trackTimes: { ardennes: 'night' }, weather: 'dry' }), 'night');
  assert.equal(resolveSessionTime(def, { trackTimes: { ardennes: 'night' }, weather: 'wet' }), 'night');
  assert.equal(resolveSessionTime(def, { time: 'sunset', trackTimes: { ardennes: 'night' }, weather: 'dry' }), 'sunset');

  const ardennes = buildTrack(def);
  assert.ok(Math.abs(ardennes.length - 7004) < 0.5);
  const height = metres => ardennes.h[Math.round(metres / ardennes.ds) % ardennes.N];
  const elevSpan = Math.max(...ardennes.h) - Math.min(...ardennes.h);
  assert.ok(elevSpan > 100 && elevSpan < 104, `expected ~102 m elevation span, got ${elevSpan.toFixed(2)}`);
  assert.ok(height(1800 - 560) - height(1495 - 560) > 25, 'Raidillon climbs sharply out of Eau Rouge');
  assert.ok(height(2535) > height(4985) + 99, 'Malmedy sits ~102 m above Stavelot');
  assert.ok(Math.max(...ardennes.grade) > 0.14 && Math.max(...ardennes.grade) < 0.16, 'Raidillon peaks near 15% on the 2025 survey');
  // inside walls stay strictly inside the local curvature center (no ribbon folding at La Source / Bus Stop)
  for (let i = 0; i < ardennes.N; i++) {
    if (ardennes.kappa[i] > 0.01) assert.ok(ardennes.wallL[i] < 1 / ardennes.kappa[i] - 0.5);
    if (ardennes.kappa[i] < -0.01) assert.ok(ardennes.wallR[i] < 1 / -ardennes.kappa[i] - 0.5);
  }
  // dual FIA DRS zones (Kemmel Straight and wrap-around pit straight) and official sector splits
  assert.equal(ardennes.drs.length, 2);
  assert.ok(ardennes.drs[0].start < ardennes.drs[0].end);
  assert.ok(ardennes.drs[1].start > ardennes.drs[1].end);
  assert.ok(Math.abs(ardennes.sectors[1] * ardennes.ds - 2127) < 4);
  assert.ok(Math.abs(ardennes.sectors[2] * ardennes.ds - 4933) < 4);
  // The 2025 road survey separates six cast profiles and the gravel beds.
  const types = new Set([...ardennes.kerbL, ...ardennes.kerbR]);
  for (const t of [1, 2, 3, 4, 5, 6]) assert.ok(types.has(t), `missing kerb type ${t}`);
  const r = new Race(ardennes, { mode: 'trial', laps: 1, pits: 'off', grid: [{ isPlayer: true, vehicle: 'formA' }] });
  const at = s => Math.round(((s - 560 + 7004) % 7004) / ardennes.ds);
  const bus = at(190), raidillon = at(1600), pouhon = at(4300);
  assert.equal(r.surfaceAt(bus, -ardennes.halfWidth[bus] - .9), SURF.kerbHigh);
  assert.equal(r.surfaceAt(raidillon, -ardennes.halfWidth[raidillon] - .9), SURF.kerb);
  assert.equal(r.surfaceAt(pouhon, -10), SURF.runoff);
  assert.equal(r.surfaceAt(pouhon, -26), SURF.gravel);
  assert.ok(ardennes.camber[at(4235)] < -0.04);
  assert.ok(ardennes.camber[raidillon] > 0.04);
  assert.equal(ardennes.pit.e0, 192 - 560);
  assert.equal(ardennes.pit.x1, 1020 - 560);
});

test('Styria Ring Styria preserves 4.318 km scale, ~65 m Styrian elevation, multi-type kerbs, 2024 gravel strips, 3 DRS zones, and authentic T10-bypass / T1-exit pit lane', () => {
  const rbr = buildTrack(TRACKS.find(t => t.id === 'styria'));
  assert.ok(Math.abs(rbr.length - 4318) < 0.5, `expected 4318 m, got ${rbr.length}`);
  const height = metres => rbr.h[Math.round(metres / rbr.ds) % rbr.N];
  const elevSpan = Math.max(...rbr.h) - Math.min(...rbr.h);
  assert.ok(elevSpan > 62 && elevSpan < 68, `expected ~65 m elevation span, got ${elevSpan.toFixed(2)}`);
  assert.ok(height(1278) > height(0) + 62, 'Turn 3 Turn 3 sits ~65 m above Start/Finish');
  assert.ok(height(1278) > height(2075) + 24, 'Schönberg straight drops steeply from T3 into T4');
  assert.ok(Math.max(...rbr.grade) > 0.10 && Math.max(...rbr.grade) < 0.145, `expected ~11-12% max climb, got ${(Math.max(...rbr.grade) * 100).toFixed(2)}%`);
  assert.ok(Math.min(...rbr.grade) < -0.075 && Math.min(...rbr.grade) > -0.115, `expected ~8-10% max descent, got ${(Math.min(...rbr.grade) * 100).toFixed(2)}%`);
  // inside walls stay strictly inside the local curvature center (zero folding at T1, T3, T4, T10)
  for (let i = 0; i < rbr.N; i++) {
    if (rbr.kappa[i] > 0.01) assert.ok(rbr.wallL[i] < 1 / rbr.kappa[i] - 0.5);
    if (rbr.kappa[i] < -0.01) assert.ok(rbr.wallR[i] < 1 / -rbr.kappa[i] - 0.5);
  }
  // 3 FIA DRS zones & official sector splits
  assert.equal(rbr.drs.length, 3);
  assert.ok(rbr.drs[0].start > rbr.drs[0].end, 'Main straight DRS wraps over Start/Finish');
  assert.ok(rbr.drs[1].start < rbr.drs[1].end && rbr.drs[2].start < rbr.drs[2].end);
  assert.ok(Math.abs(rbr.sectors[1] * rbr.ds - (1268 - 170)) < 4);
  assert.ok(Math.abs(rbr.sectors[2] * rbr.ds - (2906 - 60)) < 4);
  // all six kerb types + 2024 gravel-strip runoff present and physically active
  const kTypes = new Set([...rbr.kerbL, ...rbr.kerbR]);
  for (const t of [1, 2, 3, 4, 5, 6]) assert.ok(kTypes.has(t), `missing kerb type ${t}`);
  const r = new Race(rbr, { mode: 'race', laps: 5, pits: 'on', grid: [{ isPlayer: true, vehicle: 'formA', team: 'Apex' }] });
  const w2 = rbr.width / 2;
  assert.equal(r.surfaceAt(Math.round(375 / rbr.ds), w2 + 1.8), SURF.sausage); // T1 exit yellow baguette
  assert.equal(r.surfaceAt(Math.round(2590 / rbr.ds), w2 + 0.9), SURF.kerbHigh); // T6 tall stepped apex
  assert.equal(r.surfaceAt(Math.round(3720 / rbr.ds), w2 + 2.5), SURF.gravel); // T9 exit 2024 FIA gravel strip
  assert.equal(r.surfaceAt(Math.round(3940 / rbr.ds), w2 + 2.5), SURF.gravel); // T10 exit 2024 FIA gravel strip
  // authentic Styria Ring pit lane: right-side entry after T9 bypassing T10, 360 m speed limit, exit after T1
  const P = rbr.pit;
  assert.equal(P.side, -1);
  assert.ok(P.bypass && P.bypass.len > 220);
  assert.equal(P.lim1 - P.lim0, 360);
  assert.ok(P.e0 < -550 && P.x1 > 430);
  // The driver takes the bypass, then assist services the car between the signs.
  r.start();
  while (!r.racing) r.update(1 / 60, idle);
  const e = r.player;
  r.place(e, ((P.e0 + 8) + rbr.length) % rbr.length, P.side * (w2 - 1.2), 55);
  e.lap = 2; e.pitReq = true;
  r.update(1 / 60, { ...idle, throttle: 0.5 });
  assert.equal(e.pit, null);
  const idxT10 = Math.round(3868 / rbr.ds);
  let sepT10 = 0;
  for (let s = P.e0 + 10; s < P.lim0 - .5; s += .5) {
    const a = P.lanePos(s), b = P.lanePos(s + .25);
    e.body.setPose(a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x), 15);
    r.update(1 / 60, idle);
    assert.equal(e.pit, null);
    if (s > -480 && s < -420) sepT10 = Math.max(sepT10, Math.hypot(e.body.X - rbr.x[idxT10], e.body.Y - rbr.y[idxT10]));
  }
  assert.ok(sepT10 > 30, `pit bypass should cut well inside Turn 10, got ${sepT10.toFixed(1)} m`);
  for (let q = 0; !e.pit && q < 10; q++) r.update(1 / 60, idle);
  assert.ok(e.pit?.stop);
  for (let q = 0; e.pit && q < 4000; q++) r.update(1 / 60, idle);
  assert.equal(e.pit, null);
  assert.equal(e.stops, 1);
  assert.ok(e.exitLane && Math.abs(e.s - P.lim1) < .5, 'controls return before the T1 exit road');
});

test('Dunes International Circuit preserves 5.412 km scale, desert elevation, off-camber T10, 3 DRS zones, multi-type kerbs, clean pit lane, and Night/Day lighting options', () => {
  const def = TRACKS.find(t => t.id === 'dunes');
  assert.ok(def, 'dunes track should be registered');
  assert.equal(def.floodlit, true);
  assert.equal(def.time, 'night');
  assert.deepEqual(def.timeOptions.map(o => o.value), ['night', 'day']);

  // Night / Day session lighting resolution & wet-weather interaction
  assert.equal(resolveSessionTime(def, { weather: 'dry' }), 'night');
  assert.equal(resolveSessionTime(def, { weather: 'wet' }), 'night');
  assert.equal(resolveSessionTime(def, { trackTimes: { dunes: 'day' }, weather: 'dry' }), 'day');
  assert.equal(resolveSessionTime(def, { trackTimes: { dunes: 'day' }, weather: 'wet' }), 'overcast');
  assert.equal(resolveSessionTime(def, { time: 'sunset', trackTimes: { dunes: 'night' }, weather: 'dry' }), 'sunset');

  const bah = buildTrack(def);
  assert.ok(Math.abs(bah.length - 5412) < 0.5, `expected 5412 m, got ${bah.length}`);
  const height = metres => bah.h[Math.round(metres / bah.ds) % bah.N];
  const elevSpan = Math.max(...bah.h) - Math.min(...bah.h);
  assert.ok(elevSpan > 15 && elevSpan < 21, `expected ~18 m elevation span, got ${elevSpan.toFixed(2)}`);
  assert.ok(height(1366) > height(0) + 12, 'Turn 4 sits high above Start/Finish');
  assert.ok(height(2498) - height(2576) > 5, 'Turn 9 into Turn 10 drops steeply downhill');
  assert.ok(height(3678) > height(470) + 15, 'Turn 12 crest sits ~18 m above Turn 1 braking dip');

  // inside walls stay strictly inside local curvature center (no folding at T1 or T10)
  for (let i = 0; i < bah.N; i++) {
    if (bah.kappa[i] > 0.01) assert.ok(bah.wallL[i] < 1 / bah.kappa[i] - 0.5);
    if (bah.kappa[i] < -0.01) assert.ok(bah.wallR[i] < 1 / -bah.kappa[i] - 0.5);
  }

  // Turn 10 is a left turn (kappa > 0) with positive (off-camber) cross-slope
  const idxT10 = Math.round(2576 / bah.ds);
  assert.ok(bah.kappa[idxT10] > 0.02, 'Turn 10 curves left');
  assert.ok(bah.camber[idxT10] > 0.02, 'Turn 10 is off-camber');

  // 3 FIA DRS zones & sector splits
  assert.equal(bah.drs.length, 3);
  assert.ok(bah.drs[0].start > bah.drs[0].end, 'Main straight DRS wraps over Start/Finish');
  assert.ok(bah.drs[1].start < bah.drs[1].end && bah.drs[2].start < bah.drs[2].end);
  assert.ok(Math.abs(bah.sectors[1] * bah.ds - 1480) < 4);
  assert.ok(Math.abs(bah.sectors[2] * bah.ds - 3810) < 4);

  // all 5 kerb types present and physically active
  const kTypes = new Set([...bah.kerbL, ...bah.kerbR]);
  for (const t of [1, 2, 3, 4, 5]) assert.ok(kTypes.has(t), `missing kerb type ${t}`);
  const r = new Race(bah, { mode: 'race', laps: 5, pits: 'on', grid: [{ isPlayer: true, vehicle: 'formA', team: 'Apex' }] });
  const w2 = bah.width / 2;
  assert.equal(r.surfaceAt(Math.round(1440 / bah.ds), w2 + 1.8), SURF.sausage); // T4 exit yellow sausage
  assert.equal(r.surfaceAt(Math.round(3330 / bah.ds), w2 + 0.9), SURF.kerbHigh); // T11 tall stepped apex

  // right-side main-straight pit lane + end-to-end pit stop
  const P = bah.pit;
  assert.equal(P.side, -1);
  assert.equal(P.lim1 - P.lim0, 390);
  r.start();
  while (!r.racing) r.update(1 / 60, idle);
  const e = r.player;
  r.place(e, ((P.e0 + 8) + bah.length) % bah.length, P.side * (w2 - 1.2), 55);
  e.lap = 2; e.pitReq = true;
  r.update(1 / 60, { ...idle, throttle: 0.5 });
  assert.equal(e.pit, null);
  r.place(e, P.lim0 - .1, P.side * P.laneD, P.speed - 1);
  r.update(1 / 60, idle);
  assert.ok(e.pit && e.pit.stop, 'car enters Dunes pit lane cleanly');
  for (let q = 0; e.pit && q < 4000; q++) r.update(1 / 60, idle);
  assert.equal(e.pit, null);
  assert.equal(e.stops, 1);
  assert.ok(e.exitLane && Math.abs(e.s - P.lim1) < .5);
});

test('Sakhir shoulders follow the varying track width, stay inside the barriers and use the correct dry and wet grip', () => {
  const T = buildTrack(TRACKS.find(t => t.id === 'dunes'));
  const at = m => Math.round(m / T.ds);
  assert.ok(T.halfWidth[at(520)] > 8.5 && T.halfWidth[at(2500)] === 7);
  for (const side of [1, -1]) {
    const { paved, gravel, wall, distance } = T.edges[side];
    assert.equal(wall, side > 0 ? T.wallL : T.wallR);
    for (let i = 0; i < T.N; i++) {
      const w = T.halfWidth[i];
      assert.ok(w < paved[i] && paved[i] <= gravel[i] && gravel[i] <= wall[i] + 1e-5);
      assert.ok(side * T.rl.alpha[i] <= w - 1);
      if (i > 0) assert.ok(distance[i] > distance[i - 1]);
      // Forward motion along the barrier must never reverse on the inside of a hairpin.
      const j = (i + 1) % T.N;
      const dx = T.x[j] - T.x[i] + side * (wall[j] * T.nx[j] - wall[i] * T.nx[i]);
      const dy = T.y[j] - T.y[i] + side * (wall[j] * T.ny[j] - wall[i] * T.ny[i]);
      assert.ok(dx * T.tx[i] + dy * T.ty[i] > 0, `fold at ${i * T.ds} m`);
    }
  }
  for (const weather of ['dry', 'wet']) {
    const r = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }], weather });
    const S = weather === 'wet' ? SURF_WET : SURF;
    assert.equal(r.surfaceAt(at(520), 8.25), S.track);
    assert.equal(r.surfaceAt(at(520), 9.4), S.kerbFlat);
    assert.equal(r.surfaceAt(at(568), 48), S.runoff);
    assert.equal(r.surfaceAt(at(1366), 48), S.runoff);
    assert.equal(r.surfaceAt(at(1366), 58), S.gravel);
    const i = at(1320), edge = T.edges[1].paved;
    const boundary = (edge[i] + edge[i + 1]) / 2;
    assert.equal(r.surfaceAt(i, boundary - 0.01, 0.5), S.runoff);
    assert.equal(r.surfaceAt(i, boundary + 0.01, 0.5), S.gravel);
    assert.equal(r.surfaceAt(at(1720), 19), S.gravel);
    assert.equal(r.surfaceAt(at(1720), -13), S.sand);
    assert.equal(r.surfaceAt(at(3400), -10), S.astroturf);
    assert.equal(r.surfaceAt(0, -T.pit.laneD), S.runoff);
  }
});

test('Sakhir relief loads the car through dips and resolves each wheel over the raised kerb teeth', () => {
  const T = buildTrack(TRACKS.find(t => t.id === 'dunes'));
  const at = m => Math.round(m / T.ds);
  assert.ok(T.verticalCurve[at(2482)] < 0 && T.verticalCurve[at(2576)] > 0);
  const load = curve => {
    const body = new CarBody();
    body.setPose(0, 0, 0, 45);
    body.step(1 / 120, idle, { front: SURF.track, rear: SURF.track, grade: 0, verticalCurve: curve });
    return body.rideLoad;
  };
  assert.ok(load(T.verticalCurve[at(2482)]) < load(0));
  assert.ok(load(T.verticalCurve[at(2576)]) > load(0));

  const r = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }] });
  const i = at(3330), w = T.halfWidth[i], e = r.player;
  const heights = [];
  for (let q = 0; q < 45; q++) {
    e.frac = q / 45;
    const left = r.axleSurface(e, 'bF', i, w + 0.4);
    assert.ok(left.roll > 0 && left.kerb === 1);
    heights.push(left.h);
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.01);
  assert.ok(Math.min(...heights) > 0.03 && Math.max(...heights) < 0.06);
  e.frac = 0.5;
  const brush = r.axleSurface(e, 'bF', i, w - 0.77).bump;
  assert.ok(brush > 0 && brush < 0.15);
  assert.ok(r.axleSurface(e, 'bF', i, w + 0.4).bump > 1);
  const start = at(3260);
  assert.equal(r.axleSurface(e, 'bR', start, T.halfWidth[start], -1.6).kerb, 0);
  assert.equal(r.axleSurface(e, 'bF', start, T.halfWidth[start], 1.6).kerb, 1);
});

test('changeable weather starts partway through a one-lap race or an open time trial', () => {
  for (const mode of ['race', 'trial']) {
    const r = raceWith({ laps: 1, mode, weather: 'raining', changeAt: 0.4 });
    if (mode === 'race') runLights(r);
    r.updatePositions();
    r.weatherUpdate(0.1);
    assert.equal(r.changing, false);
    r.player.dist = 1.85 * T.length;
    r.weatherUpdate(0.1);
    assert.equal(r.changing, true);
    assert.ok(r.rain > 0);
  }
});

test('the engineer only speaks with information, live, and every phrase has a recording', async () => {
  const { Radio } = await import('../src/radio.js');
  const { allClips, gap, pos, named } = await import('../src/radio-lines.js');
  const { readFileSync, statSync } = await import('node:fs');
  const ids = new Set(allClips().map((c) => c.id));
  const pack = JSON.parse(readFileSync(new URL('../assets/radio/pack.json', import.meta.url)));
  const binSize = statSync(new URL('../assets/radio/pack.bin', import.meta.url)).size;
  for (const id of ids) {
    const entry = pack[id];
    assert.ok(Array.isArray(entry) && entry.length === 2 && entry[1] > 0 && entry[0] >= 0 && entry[0] + entry[1] <= binSize,
      `missing or invalid radio bundle range for ${id}: run tools/radio/pack.mjs`);
  }
  assert.deepEqual(gap(0.42), { id: 'gap_4', text: '0.4.' }); assert.equal(gap(1.23).id, 'gap_12'); assert.equal(gap(14.2).id, 'sec_14'); assert.equal(pos(4).text, 'P4.');
  assert.equal(pos(40).id, 'p_40'); assert.equal(named('ahead', { short: 'WES' }).id, 'ahead_WES');
  assert.equal(named('ahead', { short: 'VAR' }).text, 'Gap to Varga ahead,'); assert.equal(named('ahead', { short: 'VAR', remote: true }).id, 'ahead_X');
  const said = [], radio = new Radio({});
  radio.say = (segs) => { if (typeof segs === 'function') segs = segs(); for (const s of segs) assert.ok(ids.has(s.id), s.id); said.push(segs.map((s) => s.text).join(' ')); return true; };
  const grid = [{ name: 'Elias Varga', short: 'VAR', team: 'A' }, { isPlayer: true, team: 'B' }, { name: 'Kenji Arakawa', short: 'ARA', team: 'C' }];
  const r = new Race(T, { mode: 'race', laps: 5, pits: 'off', grid });
  radio.reset(r); runLights(r);
  const rnd = Math.random; Math.random = () => 0; // (he has more than one way of saying most things: take the first)
  const p = r.player, [a, , b] = r.entries, tick = (n = 1) => { for (let i = 0; i < n; i++) radio.update(r, p, 1 / 60, true); };
  r.order = [a, p, b]; p.pos = 2; p.interval = 3.0; b.interval = 2.5; r.drsEnabled = true;
  r.time = r.raceStart + 30; p.lap = 1; tick();
  assert.equal(said.length, 0); // nothing to report yet
  p.lap = 2; tick();
  assert.equal(said.at(-1), 'P2. Gap to Varga ahead, 3.0.'); // opening target, no steady rear gap
  r.time += 80; p.interval = 2.6; b.interval = 2.0; a.body.compound = 'H'; a.penalty = 3; p.lap = 3; tick();
  assert.equal(said.at(-1), "Three laps to go. Gap to Varga ahead, 2.6. He's got a time penalty. Just stay with him."); // one decision takes precedence over both lap deltas
  r.time += 5; b.interval = 0.8; b.drsAvail = true; tick();
  assert.equal(said.length, 2); // he spoke a moment ago: not said, and not saved up for later
  r.time += 10; tick();
  assert.equal(said.at(-1), 'Arakawa behind has DRS.');
  r.time += 30; a.pit = { serviced: false }; tick();
  assert.equal(said.at(-1), 'Varga has pitted.'); a.pit = null;
  r.events.push({ t: r.time, type: 'pen', text: '+3s PENALTY: TRACK LIMITS' }); tick();
  assert.equal(said.at(-1), "That's a three second penalty for track limits.");
  let n = said.length; r.time += 20; r.events.push({ t: r.time, type: 'radio', text: 'DRS ENABLED' }); tick();
  assert.equal(said.length, n); // DRS being switched on for the field is not news: only having it is
  p.drsAvail = true; tick(); assert.equal(said.at(-1), 'You have DRS.');
  n = said.length; r.events.push({ t: r.time, type: 'pen', text: '+3s PENALTY: TRACK LIMITS' }); radio.update(r, p, 1 / 60, false);
  assert.equal(said.length, n); // silent in replays and rewinds
  Math.random = rnd;
});

test('the corner coach calls early braking, over-slowing and slow exits as they happen, without nagging', async () => {
  const { Coach } = await import('../src/coach.js');
  const N = 600, ds = 5, v = new Float32Array(N).fill(80);
  for (let i = 200; i <= 240; i++) v[i] = 80 - (i - 200); // slows from 80 to 40 over 200 m
  for (let i = 241; i < 281; i++) v[i] = 40 + (i - 240);
  const c = new Coach(v, ds); assert.equal(c.corners.length, 1);
  const lap = (n, brakeAt, vmin) => { let out = null; for (let i = 150; i < 300; i++) out = c.feed(i, i < brakeAt ? 80 : v[i] * vmin / 40, i >= brakeAt && i < 240 ? 1 : 0, n, true) || out; return out; };
  assert.equal(lap(1, 196, 40), null); assert.equal(lap(2, 196, 40), null); // on the limit: nothing to say
  assert.equal(lap(3, 180, 40), 'brake_early');                             // 20 idx (100 m) early
  assert.deepEqual({ turn: c.detail.turn, last: c.detail.last, later: c.detail.later }, { turn: 1, last: true, later: 70 }); // which corner, and how much later he can brake
  assert.equal(lap(4, 180, 40), null);                                      // just told
  assert.equal(lap(5, 180, 40), 'brake_early');
  assert.equal(lap(8, 196, 30), 'over_slow');
  const exit = (n, k) => { let out = null; for (let i = 150; i < 300; i++) out = c.feed(i, i < 196 ? 80 : i <= 246 ? v[i] : v[i] * k, i >= 196 && i < 240 ? 1 : 0, n, true) || out; return out; };
  assert.equal(exit(12, 0.95), null); assert.equal(exit(13, 0.88), 'slow_exit');
});

test('safety car: a car stops, the field queues without overtaking, a flashback restores it, and the race goes green at the line', t => {
  // Keep the field and the breakdown reproducible. A wreck too far
  // into the runoff is cleared without calling the safety car.
  t.mock.method(Math, 'random', () => 0.9);
  const grid = [{ isPlayer: true, team: 'Test', name: 'Me' }];
  for (let k = 0; k < 7; k++) grid.push({ name: `Rival ${k}`, short: `R${k}`, team: `T${k >> 1}`, skill: 0.9 + 0.01 * k, aggression: 0.5, consistency: 0.98 });
  const r = new Race(T, { mode: 'race', laps: 6, pits: 'off', grid, safetyCar: { lap: 1, frac: 0.25 } });
  const p = r.player;
  p.ai = new AIDriver(p, r, { skill: 0.93, aggression: 0.5, consistency: 0.99 }); p.autopilot = true;
  r.start();
  const phases = [], L = T.length;
  let passes = 0, prev = null, snap = null, n = 0, greenAt = null, wasFlag = null;
  while (n++ < 60 * 600 && !(greenAt != null && r.time - greenAt > 3)) {
    r.update(1 / 60, idle);
    const c = r.sc;
    if (c && phases.at(-1) !== c.phase) phases.push(c.phase);
    if (c && c.phase === 'lead' && !snap && c.led > 5) { snap = takeSnapshot(r); wasFlag = { s: c.s, phase: c.phase }; }
    if (c && c.phase !== 'yellow' && c.t > 3) {
      const cur = {};
      for (const e of r.entries) if (!e.pit && !e.gone && !e.retired && e.body.speed() > 8) cur[e.id] = e.s;
      const w = (x) => { x = ((x % L) + L) % L; return x > L / 2 ? x - L : x; };
      if (prev) for (const i in cur) for (const j in cur) if (i < j && prev[i] != null && prev[j] != null) { const d0 = w(prev[i] - prev[j]), d1 = w(cur[i] - cur[j]); if (Math.abs(d0) < 40 && Math.abs(d1) < 40 && d0 * d1 < 0 && Math.abs(d1) > 1) passes++; }
      if (n % 30 === 0) prev = cur;
    } else prev = null;
    if (!c && phases.length && greenAt == null) greenAt = r.time;
  }
  assert.deepEqual(phases, ['yellow', 'deploy', 'join', 'lead', 'inlap', 'restart']);
  assert.equal(passes, 0, 'nobody overtakes behind the safety car');
  assert.ok(greenAt != null && r.time < r.raceStart + 420, 'the race goes green again');
  const out = r.entries.filter((e) => e.dnf);
  assert.equal(out.length, 1); assert.equal(out[0].pos, r.entries.length); assert.ok(out[0].gone && !out[0].isPlayer);
  assert.equal(r.flagAt(0), 'green'); assert.equal(r.drsEnabled, false, 'DRS stays off until the lap after the restart');
  assert.ok(r.events.some((e) => /^SAFETY CAR DEPLOYED/.test(e.text)) && r.events.some((e) => e.text === 'GREEN FLAG'));
  // a flashback into the safety car period brings it back as it was
  restoreSnapshot(r, snap);
  assert.equal(r.sc.phase, wasFlag.phase); assert.equal(r.sc.s, wasFlag.s); assert.equal(r.flagAt(0), 'sc');
  // the driver may not overtake: passing the car ahead and staying there costs five seconds
  p.autopilot = false;
  const ahead = r.entries.filter((e) => e !== p && !e.retired).sort((a, b) => (((a.s - p.s) % L + L) % L) - (((b.s - p.s) % L + L) % L))[0];
  r.sc.rel[ahead.id] = 10; r.sc.t = 10;
  r.place(p, ahead.s + 12, ahead.d, ahead.body.speed());
  for (let k = 0; k < 60 * 11 && !p.penalty; k++) { r.place(p, ahead.s + 12, ahead.d, ahead.body.speed()); r.safetyCar(1 / 60); r.time += 1 / 60; }
  assert.equal(p.penalty, 5);
  assert.ok(r.events.some((e) => /^OVERTOOK UNDER SAFETY CAR/.test(e.text)));
});

test('damage: forgiving by default (a real nose hit breaks the wing, contact never ends a race), realistic on request, and a wreck by the road brings out the safety car', () => {
  const grid = [{ isPlayer: true, team: 'Test', name: 'Me' }];
  for (let k = 0; k < 5; k++) grid.push({ name: `Rival ${k}`, short: `R${k}`, team: `T${k}`, skill: 0.92, aggression: 0.4, consistency: 0.99 });
  const make = (damage) => {
    const r = new Race(T, { mode: 'race', laps: 6, pits: 'required', grid, damage, safetyCar: 'on' });
    r.scPlan = null; // (no incident of the race's own making in this test)
    r.player.launchPending = false;
    runLights(r);
    for (let k = 0; k < 60 * 16; k++) r.update(1 / 60, { ...idle, throttle: k < 60 * 5 ? 0.5 : 0 });
    return r;
  };
  // forgiving
  let r = make('on'), p = r.player;
  r.hit(p, 9); assert.equal(p.dmg, 0);                                 // a scrape at an angle is nothing
  r.time += 1; r.hit(p, 15); assert.equal(p.dmg, 0);                   // nor is a knock under about 60 km/h
  r.hit(p, 30, false); assert.equal(p.dmg, 0);                         // tail first, or hit from behind: nothing
  r.time += 1;
  // one touch is one blow: many readings of the same contact count once, at its hardest
  for (let k = 0; k < 9; k++) r.hit(p, 19);
  const once = p.dmg; assert.ok(once >= 0.1 && once < 0.2, `one blow: ${once}`);
  assert.ok(r.events.some((e) => e.text === 'FRONT WING DAMAGE'));
  r.time += 1; r.hit(p, 60); r.time += 1; r.hit(p, 60);
  assert.ok(!p.dnf && p.dmg <= 0.5, 'a forgiving race is never ended by a hit, and never costs more than half');
  const rival = r.entries[3]; r.hit(rival, 60);
  assert.ok(!rival.dnf, 'nor is a rival\'s');
  // realistic
  r = make('full'); p = r.player;
  assert.ok(!p.dnf, `driving straight on at half throttle: ${p.dmg}`);
  r.time += 1; r.hit(p, 10); assert.ok(p.dmg > 0.15 && !p.dnf);
  const rv = r.entries[3]; r.hit(rv, 21);
  assert.ok(rv.dnf && rv.crashed && r.events.some((e) => /RIVAL 2 HAS CRASHED/.test(e.text)));
  for (let k = 0; k < 60 * 7 && !r.scOut; k++) r.update(1 / 60, { ...idle, throttle: 0.3 });
  assert.ok(r.scOut, 'the safety car is called for the wreck');
  assert.equal(r.order.at(-1), rv);
  r.time += 1; r.hit(p, 25);
  assert.ok(p.dnf && r.events.some((e) => e.text === 'CRASHED · OUT OF THE RACE'));
  const off = new Race(T, { mode: 'race', laps: 6, grid }); runLights(off); off.time += 20; off.hit(off.player, 30);
  assert.ok(!off.player.dnf && off.player.dmg === 0, 'with damage off nothing breaks');
});

test('safety car assist: a driver holding full throttle behind the safety car neither hits the queue nor passes anyone', () => {
  const grid = [{ isPlayer: true, team: 'Test', name: 'Me' }];
  for (let k = 0; k < 7; k++) grid.push({ name: `Rival ${k}`, short: `R${k}`, team: `T${k >> 1}`, skill: 0.9 + 0.01 * k, aggression: 0.5, consistency: 0.98 });
  const r = new Race(T, { mode: 'race', laps: 6, pits: 'off', grid, safetyCar: { lap: 1, frac: 0.25 }, damage: 'on' });
  const p = r.player, bot = new AIDriver(p, r, { skill: 0.93, aggression: 0.5, consistency: 0.99 });
  r.start();
  let held = 0, hits = 0, n = 0;
  while (n++ < 60 * 600 && !(r.sc && r.sc.phase === 'restart')) {
    const a = bot.control(1 / 60);
    const mash = r.scOut ? { ...a, throttle: 1, brake: 0 } : a; // under the safety car: foot to the floor
    if (p.launchPending && r.racing) p.launchPending = false;
    r.update(1 / 60, mash);
    if (p.scHold) held++;
    if (r.scOut && p.contact && r.time - p.contact < 1 / 60) hits++;
  }
  assert.ok(r.sc && r.sc.phase === 'restart', 'the safety car period ran');
  assert.ok(held > 60, 'the assist held the car back');
  assert.equal(hits, 0, 'no contact in the queue');
  assert.equal(p.penalty, 0, 'no overtaking penalty');
});
