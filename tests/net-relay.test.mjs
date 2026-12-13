// Online rooms through the relay server (tools/relay/local.mjs, the same rules as the Cloudflare
// one), with no WebRTC at all: the path a player gets on a network that blocks direct connections.
// Node 20 needs its WebSocket client switched on:
//   node --experimental-websocket --experimental-default-type=module --test tests/net-relay.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { startRelay } from '../tools/relay/local.mjs';

const haveWS = typeof WebSocket !== 'undefined';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 5000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting'); await wait(20); } };

let relay, link;
test.before(async () => {
  if (!haveWS) return;
  relay = await startRelay(0, { grace: 1500 });
  globalThis.location = { search: `?relay=ws://127.0.0.1:${relay.port}&meetonly=none`, origin: 'http://localhost', pathname: '/' };
  link = await import('../src/net/link.js');
});
const open = [];
test.after(() => { for (const x of open) x.close(); relay?.close(); });

// a host and n players at link level
async function room(n, code = link.newCode()) {
  const got = [];
  const host = await link.hostRoom(code, (l) => got.push(l));
  const players = [];
  for (let i = 0; i < n; i++) players.push(await link.joinRoom(host.code));
  await until(() => got.length === n);
  open.push(host, ...got, ...players);
  return { host, got, players };
}

test('players join through the relay; reliable messages arrive in order, positions arrive', { skip: !haveWS && 'needs --experimental-websocket' }, async () => {
  const { host, got, players } = await room(2);
  assert.equal(players[0].kind, 'relay');
  assert.equal(got[0].kind, 'relay');
  const seen = [[], []], fast = [0, 0];
  got.forEach((l, k) => { l.onmsg = (m) => seen[k].push(m.n); l.onfast = (b) => { if (new Uint8Array(b)[0] === 7) fast[k]++; }; });
  for (let i = 0; i < 300; i++) for (const p of players) p.send({ n: i });
  const buf = new Uint8Array(721); buf[0] = 7;
  for (let i = 0; i < 20; i++) for (const p of players) p.fast(buf.buffer);
  await until(() => seen[0].length === 300 && seen[1].length === 300);
  assert.deepEqual(seen[0], [...Array(300).keys()]);
  await until(() => fast[0] >= 18 && fast[1] >= 18);
  // and the other way
  const back = [];
  players[1].onmsg = (m) => back.push(m.n);
  for (let i = 0; i < 50; i++) got[1].send({ n: i });
  await until(() => back.length === 50);
  assert.deepEqual(back, [...Array(50).keys()]);
  host.close(); for (const p of players) p.close();
});

test('a room code already hosted is not taken over: the second host gets a new code', { skip: !haveWS }, async () => {
  const a = await link.hostRoom('QQQQQ', () => {});
  const b = await link.hostRoom('QQQQQ', () => {});
  open.push(a, b);
  assert.equal(a.code, 'QQQQQ');
  assert.notEqual(b.code, 'QQQQQ');
  a.close(); b.close();
});

test('joining a code nobody hosts says so', { skip: !haveWS }, async () => {
  await assert.rejects(link.joinRoom('ZZZZZ'), /noroom/);
});

test('a dropped connection comes back by itself and nothing sent meanwhile is lost or doubled', { skip: !haveWS }, async () => {
  const { host, got, players } = await room(1);
  const seen = [];
  got[0].onmsg = (m) => seen.push(m.n);
  let closed = false; players[0].onclose = () => { closed = true; };
  for (let i = 0; i < 100; i++) players[0].send({ n: i });
  relay.kill(host.code, 'join'); // the player's network drops for a moment
  for (let i = 100; i < 200; i++) players[0].send({ n: i });
  await until(() => seen.length === 200, 10000);
  assert.deepEqual(seen, [...Array(200).keys()]);
  assert.equal(closed, false);
  assert.equal(players[0].kind, 'relay');
  host.close(); players[0].close();
});

test('the host dropping for a moment does not end the room', { skip: !haveWS }, async () => {
  const { host, got, players } = await room(1);
  const seen = [];
  players[0].onmsg = (m) => seen.push(m.n);
  relay.kill(host.code, 'host');
  for (let i = 0; i < 30; i++) got[0].send({ n: i });
  await until(() => seen.length === 30, 10000);
  assert.deepEqual(seen, [...Array(30).keys()]);
  host.close(); players[0].close();
});

test('a host that leaves closes the players\' links at once; one that vanishes, after the grace time', { skip: !haveWS }, async () => {
  let r = await room(2);
  let n = 0; for (const p of r.players) p.onclose = () => n++;
  r.got.forEach((l) => l.close()); r.host.close();
  await until(() => n === 2, 3000);
  r = await room(1);
  let gone = false; r.players[0].onclose = () => { gone = true; };
  const t0 = Date.now();
  // the host's machine just disappears: no goodbye, and its page never reconnects
  r.got[0].paths.find((p) => p.kind === 'relay').sock._end('test');
  await until(() => gone, 30000);
  assert.ok(Date.now() - t0 >= 1000, 'players wait for the host to come back first');
});

test('a player who leaves is noticed by the host', { skip: !haveWS }, async () => {
  const { host, got, players } = await room(2);
  let left = 0; got[0].onclose = () => left++;
  players[0].close();
  await until(() => left === 1, 3000);
  assert.equal(got[1].closed, false);
  host.close(); players[1].close();
});

test('session: hello, welcome and the lobby over the relay, with each player\'s path', { skip: !haveWS }, async () => {
  const { Net } = await import('../src/net/session.js');
  const a = new Net(), b = new Net();
  await a.host({ name: 'Ada' }, { track: 'x', laps: 3 });
  open.push({ close: () => { a.leave(); b.leave(); } });
  await b.join(a.code, { name: 'Bo' });
  await until(() => b.players.length === 2 && a.players.length === 2);
  assert.equal(b.via, 'relay');
  await until(() => b.players.find((p) => p.id === b.id)?.via === 'relay');
  let closed = '';
  b.on.closed = (why) => { closed = why; };
  a.leave();
  await until(() => closed, 3000);
  assert.match(closed, /closed the room/);
});
