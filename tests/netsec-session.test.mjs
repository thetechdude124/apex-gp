// What a room takes from other machines (src/net/session.js): a player cannot end or win somebody
// else's race with a made-up message, and a host cannot crash or freeze the players' pages.
//   node --test tests/netsec-session.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location = { search: '?net=local', origin: 'http://localhost', pathname: '/', hostname: 'localhost' };
const { buildTrack } = await import('../src/sim/trackgen.js');
const { TRACKS } = await import('../src/sim/tracks.js');
const { Race, SUBSTEP } = await import('../src/sim/race.js');
const { Net, cleanGo, cleanCfg, PROTO } = await import('../src/net/session.js');
const { GRID_SIZE, GRID_SEATS } = await import('../src/sim/grid.js');

const idle = { steer: 0, brake: 0, throttle: 0 };
const T = buildTrack(TRACKS.find(t => t.id === 'vallmar'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// a host with one remote player (car 1) and one AI car, lights out at t = 5
function hosted(laps = 5, track = T) {
  const net = new Net();
  net.role = 'host'; net.id = 0; net.seq = 1; net.players = [{ id: 0 }, { id: 1 }]; net.owner = [0, 1, 0];
  net.go = { tGo: 0, grid: [{}, {}, {}] }; net.inRace = true;
  const race = new Race(track, { grid: [{ isPlayer: true, team: 'A', vehicle: 'formA' }, { remote: true, friend: true, team: 'B' }, { team: 'C', skill: .8 }], mode: 'race', laps, clock: () => race.time });
  race.startAt(0, 5); race.time = 5;
  net.attach(race);
  race.substep(SUBSTEP, idle);
  return { net, race, e: race.entries[1] };
}
// one position record for car i, as _pack writes it
function fast(net, i, { t, X, Y, wx = 0, wy = 0, lap = 0, ghost = false }) {
  const buf = new ArrayBuffer(37), dv = new DataView(buf), o = 1;
  dv.setUint8(0, net.seq & 255); dv.setUint8(o, i); dv.setUint8(o + 2, ghost ? 64 : 0); dv.setUint8(o + 3, lap);
  dv.setFloat32(o + 4, t, true); dv.setFloat32(o + 8, X, true); dv.setFloat32(o + 12, Y, true);
  dv.setInt16(o + 18, Math.round(wx * 100), true); dv.setInt16(o + 20, Math.round(wy * 100), true);
  return buf;
}

test('a made-up finish neither wins the race nor ends it for everybody else', () => {
  const { net, race, e } = hosted();
  for (let i = 0; i < 240; i++) race.substep(SUBSTEP, idle);
  net._slowIn({ t: 'slow', seq: 1, cars: [{ i: 1, fa: -1000, fl: 999999, fc: -1000, bl: 0.001, ll: 0.001, st: 1, u: 'SM' }] }, 1);
  race.updatePositions();
  assert.equal(e.finishedAt, null, 'no laps driven: not a finish');
  assert.equal(race.state, 'racing');
  assert.equal(race.finishOrder.length, 0);
  assert.ok(!race.leaderFinished);
  assert.equal(race.bestLap ?? null, null, 'a 1 ms lap is not a fastest lap');
  assert.ok(!race.player.dnf);
  // a car that says it stopped is out, with no time: it cannot start the clock that classifies the rest
  net._slowIn({ t: 'slow', seq: 1, cars: [{ i: 1, fa: 3, fl: 999, fc: 3, dnf: 1 }] }, 1);
  assert.equal(e.finishedAt, 1e9);
  assert.ok(e.finLaps < race.laps);
  race.time += 400; race.updatePositions();
  assert.equal(race.state, 'racing');
  assert.ok(!race.player.dnf);
});

test('a real finish is taken, at the time it happened', () => {
  const { net, race, e } = hosted(2);
  const lap = T.length / 60, x = T.x[5], y = T.y[5];
  race.time = 5 + 2 * lap + 1;
  net._fastIn(fast(net, 1, { t: race.time - .05, X: x, Y: y, wx: 10, lap: 3 }), 1);
  assert.equal(e.net.lap, 3);
  const fc = race.time - .4;
  net._slowIn({ t: 'slow', seq: 1, cars: [{ i: 1, fa: fc + 3, fl: 2, fc, bl: lap, ll: lap, st: 1, u: 'SM', pn: 3 }] }, 1);
  assert.equal(e.finLaps, 2);
  assert.ok(Math.abs(e.finishedAt - (fc + 3)) < 1e-9);
  assert.ok(Math.abs(e.bestLap - lap) < 1e-9);
  assert.equal(race.leaderFinished, true);
  assert.equal(net.slow[1].fa, e.finishedAt, 'and passed on to the other players');
});

test('the tower inherits the lap crossing time from the owner, never the packet arrival time', () => {
  const { net, race, e } = hosted();
  const owner = race.player;
  owner.lap = 1; owner.lapStart = 10; owner.idx = 0; owner.s = 0;
  race.time = 90;
  race.timing(owner, T.N - 1, T.length - 1);
  const record = { ...race.timingOf(owner), i: e.id };
  const send = fields => net._slowIn({ seq: net.seq, cars: [{ ...record, ...fields }] }, 1);
  for (const now of [90.5, 91, 94]) {
    race.time = now;
    send();
    assert.equal(e.lastLap, 80);
    assert.equal(e.lastLapAt, 90);
    assert.equal(net.slow[e.id].la, 90);
  }
  for (const la of [null, undefined, '90', Infinity, 0, 100]) {
    send({ la });
    assert.equal(e.lastLapAt, null);
  }
  send({ ll: 0 });
  assert.equal(e.lastLapAt, null);
});

test('a finish before the laps can have been driven, or dated back, is not the winner', () => {
  const { net, race, e } = hosted(5);
  race.time = 40; // nowhere near five laps
  net._fastIn(fast(net, 1, { t: 39.9, X: T.x[5], Y: T.y[5], lap: 255 }), 1);
  assert.ok(e.net.lap <= 2, 'lap count held to what the clock allows: ' + e.net.lap);
  net._slowIn({ t: 'slow', seq: 1, cars: [{ i: 1, fa: 39, fl: 5, fc: 39 }] }, 1);
  assert.equal(e.finishedAt, null);
  // later, with the laps plausibly done, a claim dated minutes back is moved to the recent past
  race.time = 5 + 5 * T.length / 60;
  net._fastIn(fast(net, 1, { t: race.time - .1, X: T.x[5], Y: T.y[5], lap: 6 }), 1);
  net._slowIn({ t: 'slow', seq: 1, cars: [{ i: 1, fa: 20, fl: 5, fc: 20 }] }, 1);
  assert.ok(e.finishedAt >= race.time - 15.001 && e.finishedAt <= race.time + 1, String(e.finishedAt));
});

test('positions: no time stamps from the future, nothing off the map, no impossible speed, no lap 255', () => {
  const { net, race, e } = hosted();
  const x = T.x[10], y = T.y[10];
  const bad = [{ t: 1e38, X: x, Y: y }, { t: race.time + 30, X: x, Y: y }, { t: 5.01, X: 3e38, Y: y }, { t: 5.01, X: x, Y: NaN }, { t: 5.01, X: x, Y: y, wx: 300 }, { t: NaN, X: x, Y: y }];
  for (const b of bad) net._fastIn(fast(net, 1, b), 1);
  assert.equal(e.net ?? null, null, 'none of them was taken');
  assert.equal(net.latestT[1], -1, 'and the next real sample is still welcome');
  net._fastIn(fast(net, 1, { t: 5.01, X: x, Y: y, wx: 20, lap: 255 }), 1);
  assert.equal(e.net.X, Math.fround(x));
  assert.ok(e.net.lap <= 1);
  for (let i = 0; i < 20; i++) race.substep(SUBSTEP, idle);
  assert.ok(Number.isFinite(e.body.X) && Number.isFinite(e.dist));
  assert.ok(!race.drsEnabled, 'DRS is not switched on by a claimed lap');
  // somebody else's car is not theirs to move
  net._fastIn(fast(net, 2, { t: 5.02, X: x, Y: y }), 1);
  assert.equal(race.entries[2].net ?? null, null);
  // not a buffer at all
  net._fastIn(null, 1); net._fastIn('x'.repeat(80), 1);
});

test('position packets preserve Monaco hairpin steering and the standard steering scale elsewhere', () => {
  for (const track of [T, buildTrack(TRACKS.find(t => t.id === 'monaco'))]) {
    const { net, race, e } = hosted(5, track);
    const lock = track.def.steerLock ?? .3;
    for (const delta of [-lock, .2, lock]) {
      race.time += 1 / 30;
      race.player.body.delta = delta;
      const packet = new Uint8Array(37);
      packet[0] = net.seq;
      const record = new DataView(packet.buffer, 1);
      net._pack(race.player, e.id, record);
      if (track === T) assert.equal(record.getInt8(26), Math.round(delta * 300));
      net._fastIn(packet.buffer, 1);
      assert.ok(Math.abs(e.net.delta - delta) < .002, track.id + ' steering ' + delta);
    }
  }
});

test('a car that arrives from further than it could have driven cannot be hit for a moment', () => {
  const { net, race, e } = hosted();
  const far = Math.floor(T.N / 2);
  net._fastIn(fast(net, 1, { t: 5.01, X: T.x[10], Y: T.y[10] }), 1);
  e.ghost = 0;
  net._fastIn(fast(net, 1, { t: 5.05, X: T.x[10] + 1, Y: T.y[10] }), 1);
  assert.equal(e.ghost, 0, 'driving along is not a jump');
  net._fastIn(fast(net, 1, { t: 5.09, X: T.x[far], Y: T.y[far], wx: 60 }), 1);
  assert.ok(e.ghost > 0);
  e.ghost = 0;
  net._fastIn(fast(net, 1, { t: 5.13, X: T.x[far] + 1, Y: T.y[far], wx: 60 }), 1);
  assert.ok(e.ghost > 0, 'and for a moment afterwards');
  assert.ok(Math.hypot(T.x[far] - T.x[10], T.y[far] - T.y[10]) > 30);
});

test('a full room grid keeps every seat on the client and driving profiles on the host', () => {
  const host = new Net(), client = new Net();
  host.role = 'host'; host.players = [{ id: 0 }, { id: 1 }];
  client.role = 'client'; client.id = 1; client.synced = true;
  let start;
  host.links.set(1, { send(m) {
    const json = JSON.stringify(m);
    if (m.t === 'go') start = json;
    client._fromHost(JSON.parse(json));
  } });
  const grid = GRID_SEATS.map(({ team, seat }, i) => i < 2
    ? { team, seat, ai: 0, o: i, vehicle: 'formA', name: 'Driver ' + i, takeover: { skill: .8 } }
    : { team, seat, ai: 1, o: 0, vehicle: 'mercedes', c: 'H', skill: .9, level: 50 });
  try {
    host.startRace({ grid });
    assert.ok(Buffer.byteLength(start) < 16 * 1024);
    assert.deepEqual(client.go.grid.map(({ team, seat }) => ({ team, seat })), GRID_SEATS);
    assert.deepEqual(client.owner, host.owner);
    assert.equal(client.go.grid.at(-1).c, 'H');
    assert.equal(client.go.grid.at(-1).skill, undefined);
    assert.equal(host.go.grid.at(-1).skill, .9);
    assert.equal(host.go.grid[1].takeover.skill, .8);
  } finally { host.endRace(); }
});

test('a player page survives anything the host sends', () => {
  const mk = () => { const n = new Net(); n.role = 'client'; n.id = 1; n.link = { send() {}, close() {} }; n.synced = true; return n; };
  let net = mk(), gone = 0; net.on.go = () => gone++;
  const seat = { o: 1, ai: 0, team: 0, seat: 1, vehicle: 'formA', downforce: 'balanced', name: 'B', short: 'B', num: 7 };
  const junk = [null, 5, 'x', { t: 'lobby', players: 'no' }, { t: 'lobby', players: [null, 3, 'a', { id: 0, name: {}, car: 'x' }], cfg: 7 },
    { t: 'go', seq: 2, tGo: 0, grid: null }, { t: 'go', seq: 2, tGo: 0 }, { t: 'go', seq: 2, tGo: 0, grid: [] }, { t: 'go', seq: 2, tGo: 0, grid: [null] },
    { t: 'go', seq: 2, tGo: 0, grid: new Array(5000).fill(seat) }, { t: 'go', seq: 2, tGo: 0, grid: [{ o: 0, ai: 1 }] }, { t: 'go', seq: 2, tGo: 0, grid: [seat, seat] },
    { t: 'go', seq: 'x', tGo: 0, grid: [seat] }, { t: 'go', seq: 2, tGo: 'soon', grid: [seat] },
    { t: 'pong', c: 'x', h: 'y' }, { t: 'pong' }, { t: 'pong', c: performance.now() + 1e9, h: 1 }, { t: 'pong', c: performance.now(), h: null },
    { t: 'lights', seq: 0, at: 'x', out: {} }, { t: 'slow', seq: 0, cars: [null] }, { t: '__proto__' }, { t: 'constructor' }];
  for (const m of junk) net._fromHost(m);
  assert.equal(gone, 0, 'no race was started from a grid this page cannot build');
  assert.ok(Number.isFinite(net.now()), 'the room clock is still a number');
  assert.equal(net.players.length, 1);
  assert.equal(net.players[0].name, 'Driver');
  // a good start still goes through, with every field made safe
  net._fromHost({ t: 'go', seq: 2, tGo: 1, track: 'x', grid: [seat, { o: 0, ai: 1, team: 3, seat: 0, vehicle: 'toString', c: 'constructor', skill: 'fast', level: 50 }, { o: 0, ai: 0, vehicle: 'formA', downforce: '__proto__', custom: { color: 'red' } }] });
  assert.equal(gone, 1);
  const g = net.go.grid;
  assert.equal(g[1].c, 'M'); assert.equal(g[1].vehicle, 'formA'); assert.equal(g[1].skill, undefined); assert.equal(g[1].level, 50);
  assert.equal(g[2].downforce, 'balanced'); assert.match(g[2].custom.color, /^#[0-9a-f]{6}$/);
  assert.deepEqual(net.owner, [1, 0, 0]);
  assert.equal(cleanGo({ seq: 1, tGo: 0, grid: new Array(GRID_SIZE + 1).fill(seat) }, 1), null);
  assert.equal(cleanGo({ seq: 1, tGo: 0, grid: [seat] }, 2), null, 'this player is not on the grid');
  // room settings: known keys, known shapes
  const c = cleanCfg({ track: {}, laps: 1e9, ai: 'constructor', diff: 'x', fieldType: 7, rivalCounts: { formA: 1e9, toString: 4, nope: 2 }, extra: 'x'.repeat(1e5) });
  assert.deepEqual({ ...c, rivalCounts: undefined }, { fieldType: 'mixed', track: '', time: '', laps: 50, weather: '', ai: 'auto', diff: 50, rivalCounts: undefined });
  assert.deepEqual(c.rivalCounts, { formA: GRID_SIZE });
  // the room closing while the circuit loads does not throw
  net = mk(); net.reset();
  assert.ok(Number.isFinite(net.clock()()));
  net.attach({ entries: [] });
  assert.equal(net.race, null);
});

test('one player asking over and over does not make the host flood the room', async () => {
  const host = new Net();
  host.role = 'host'; host.id = 0; host.nextId = 1; host.synced = true; host.cfg = {}; host.players = [{ id: 0, name: 'H', host: true }];
  const mkLink = () => ({ sent: [], send(m) { this.sent.push(m); }, close() {}, kind: 'relay' });
  const a = mkLink(), b = mkLink();
  host._accept(a); host._accept(b);
  a.onmsg({ t: 'hello', v: PROTO, p: { name: 'A' } }); b.onmsg({ t: 'hello', v: PROTO, p: { name: 'B' } });
  const before = b.sent.filter((m) => m.t === 'lobby').length;
  for (let i = 0; i < 500; i++) { a.onmsg({ t: 'me', p: { name: 'A' + i } }); a.onmsg({ t: 'ping', c: i }); }
  assert.ok(b.sent.filter((m) => m.t === 'lobby').length - before <= 1);
  assert.ok(a.sent.filter((m) => m.t === 'pong').length <= 2, 'and pings are answered at a sane rate');
  await wait(400);
  const after = b.sent.filter((m) => m.t === 'lobby');
  assert.ok(after.length - before >= 1 && after.length - before <= 2, 'the change still reaches everybody');
  assert.equal(after.at(-1).players.find((p) => p.id === 1).name, 'A499');
  host.reset();
});

test('a record ghost that is not rows of numbers is no ghost, not a crash', async () => {
  const { ghostFrames } = await import('../src/net/leaderboard.js');
  for (const bad of [null, {}, { trace: 'x' }, { trace: [] }, { trace: [null, [1, 2], ['a', 0, 0, 0, 0]] }, { trace: [[0, 0, 0, 0, 0]] }]) assert.equal(ghostFrames(bad), null);
  assert.deepEqual(ghostFrames({ trace: [[0, 100, 200, 1000, 300, 9], null, [1000, 200, 200, 0, 300, 9]] }), [[0, 1, 2, 1, 3], [1, 2, 2, 0, 3]]);
});

test('client keeps reporting rtt after the rolling 10-sample window fills', () => {
  const client = new Net(), sent = [];
  client.role = 'client';
  client.link = { send(m) { sent.push(m); }, close() {} };
  for (let i = 0; i < 20; i++) {
    const c = performance.now() - (20 + (i % 5));
    client._fromHost({ t: 'pong', c, h: i });
  }
  assert.equal(client.samples.length, 10);
  assert.equal(sent.filter((m) => m.t === 'rtt').length, 5);
  client.reset();
});
