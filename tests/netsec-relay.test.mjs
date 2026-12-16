// The relay's room rules (tools/relay/worker/hub.js) and the local relay server
// (tools/relay/local.mjs) against a hostile or merely unlucky client.
//   node --experimental-default-type=module --experimental-websocket --test tests/netsec-relay.test.mjs
// HUB=<path> runs the room-rule tests against another copy of hub.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createHash } from 'node:crypto';

const hub = await import(process.env.HUB || '../tools/relay/worker/hub.js');
const { startRelay } = await import('../tools/relay/local.mjs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 4000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting'); await wait(15); } };

// a room as the Cloudflare runtime keeps it: what is attached to a socket and what is stored must
// survive a structured clone (a function does not), and time is ours to move
function mkRoom() {
  const socks = new Set(), kv = new Map();
  const room = { t: 1e6, alarmAt: null, socks,
    sockets: () => [...socks].filter((s) => !s.closed), meta: (s) => structuredClone(s.att), setMeta: (s, m) => { s.att = structuredClone(m); },
    get: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null), put: async (k, v) => { kv.set(k, structuredClone(v)); },
    setAlarm: async (at) => { room.alarmAt = at; }, now: () => room.t, kv };
  return room;
}
async function conn(room, role, key) {
  const s = { got: [], att: null, closed: null, send(d) { this.got.push(d); }, close(c, w) { this.closed = [c, w]; } };
  room.socks.add(s);
  await hub.open(room, s, { role, key, v: '1' });
  s.ctl = () => s.got.filter((d) => typeof d === 'string' && d[0] === '{').map((d) => JSON.parse(d));
  s.id = s.ctl().find((m) => m.op === 'ok')?.id;
  s.err = s.ctl().find((m) => m.op === 'err')?.why;
  return s;
}
const drop = async (room, s) => { s.closed = [1006, '']; await hub.close(room, s); };
const pass = async (room, ms) => { room.t += ms; await hub.alarm(room); };

test('an id is never given to a second player, however many have come and gone', async () => {
  const room = mkRoom(), host = await conn(room, 'host', 'hostkey001');
  const stay = await conn(room, 'join', 'stayer0001');
  assert.equal(stay.id, 1);
  for (let i = 0; i < 260; i++) {
    const p = await conn(room, 'join', 'visitor' + String(i).padStart(4, '0'));
    assert.ok(p.id >= 1 && p.id <= 250, 'an id is one byte: ' + p.id);
    assert.notEqual(p.id, stay.id, `visitor ${i} was given the id of a player who is still here`);
    await drop(room, p); await pass(room, 21000);
  }
  // and what the host sends to id 1 still reaches the one player it belongs to
  hub.message(room, host, '1:hi');
  assert.equal(stay.got.at(-1), '0:hi');
});

test('a key that is the name of something every object has is just a key', async () => {
  const room = mkRoom(), host = await conn(room, 'host', 'hostkey002');
  const ids = new Set();
  for (const key of ['constructor', 'toString', 'hasOwnProperty', 'isPrototypeOf', 'toLocaleString', 'propertyIsEnumerable']) {
    const p = await conn(room, 'join', key);
    assert.equal(typeof p.id, 'number', key + ' got ' + String(p.id));
    assert.ok(!ids.has(p.id)); ids.add(p.id);
  }
  // they count toward the room's limit like anybody else
  for (let i = 0; i < 12; i++) await conn(room, 'join', 'filler' + String(i).padStart(4, '0'));
  assert.equal(room.sockets().filter((s) => room.meta(s)?.role === 'join' && !s.closed).length, 11);
  // a host away under such a key is still the host
  const r2 = mkRoom(), h2 = await conn(r2, 'host', 'constructor');
  await drop(r2, h2);
  assert.equal((await conn(r2, 'host', 'someoneelse')).err, 'taken');
  assert.equal((await conn(r2, 'join', 'playerkey2')).id, 1);
  void host;
});

test('a player cannot take the host\'s place by using its key', async () => {
  const room = mkRoom(), host = await conn(room, 'host', 'hostkey003');
  const p = await conn(room, 'join', 'hostkey003');
  assert.equal(p.err, 'bad');
  assert.equal(host.closed, null);
});

test('everyone who left is told of in their own time, whoever leaves after them', async () => {
  const room = mkRoom(), host = await conn(room, 'host', 'hostkey004');
  const a = await conn(room, 'join', 'playerkeyA'), b = await conn(room, 'join', 'playerkeyB');
  await drop(room, a);
  const due = room.alarmAt;
  room.t += 15000;
  await drop(room, b);
  assert.ok(room.alarmAt <= due, 'a later leaver must not put the alarm off');
  await pass(room, 5100);
  assert.deepEqual(host.ctl().filter((m) => m.op === 'leave').map((m) => m.id), [a.id]);
  assert.ok(room.alarmAt > room.t, 'and the alarm is set again for the next one');
  await pass(room, 15000);
  assert.deepEqual(host.ctl().filter((m) => m.op === 'leave').map((m) => m.id), [a.id, b.id]);
});

test('when the host is gone for good the room starts clean', async () => {
  const room = mkRoom(), host = await conn(room, 'host', 'hostkey005');
  const a = await conn(room, 'join', 'playerkeyA'), b = await conn(room, 'join', 'playerkeyB');
  await drop(room, host);
  await pass(room, 21000);
  assert.equal(a.closed?.[1], 'gone'); assert.equal(b.closed?.[1], 'gone');
  assert.deepEqual(room.kv.get('ids'), {}, 'the old list of ids is not written back');
  assert.equal(room.kv.get('host'), null);
  // the next room on this code: an old player's key gets a fresh id, not the one a newcomer has
  await conn(room, 'host', 'hostkey006');
  const n = await conn(room, 'join', 'newplayer1'), old = await conn(room, 'join', 'playerkeyB');
  assert.equal(n.id, 1);
  assert.notEqual(old.id, n.id);
});

test('closing the connection and opening it again does not earn a fresh burst', async () => {
  const room = mkRoom(); await conn(room, 'host', 'hostkey007');
  let p = await conn(room, 'join', 'floodkey01'), sent = 0;
  for (let round = 0; round < 8 && !p.err; round++) {
    for (let i = 0; i < 700; i++) { hub.message(room, p, '0:x'); sent++; }
    p.err = p.ctl().find((m) => m.op === 'err')?.why;
    if (!p.err) { const q = await conn(room, 'join', 'floodkey01'); p = q; }
  }
  assert.equal(p.err, 'rate');
  assert.ok(sent <= 1400, 'cut off within the one burst: ' + sent);
});

// ---- the local server
const raw = (port, { path = '/r/ABCDE?role=host&key=rawhostkey1&v=1', origin } = {}) => new Promise((ok, fail) => {
  const s = net.connect(port, '127.0.0.1'), key = Buffer.from('0123456789abcdef').toString('base64');
  let head = '';
  s.on('error', fail);
  s.on('data', (d) => { head += d.toString('latin1'); if (head.includes('\r\n\r\n')) ok({ s, status: +head.split(' ')[1], accept: createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') }); });
  s.on('close', () => ok({ s, status: +head.split(' ')[1] || 0 }));
  s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n${origin ? `Origin: ${origin}\r\n` : ''}\r\n`);
});
const frame = (op, fin, data) => { const n = data.length, h = n < 126 ? Buffer.from([(fin ? 128 : 0) | op, 128 | n]) : Buffer.from([(fin ? 128 : 0) | op, 128 | 126, n >> 8, n & 255]); return Buffer.concat([h, Buffer.alloc(4), data]); };

test('the local relay listens on this machine only, and only for the game\'s pages', async () => {
  const relay = await startRelay(0);
  try {
    assert.equal(relay.address, '127.0.0.1');
    assert.equal((await raw(relay.port, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await raw(relay.port, { origin: 'http://192.168.1.20:8000' })).status, 403, 'the home network only with --lan');
    for (const origin of [undefined, 'http://localhost:8080', 'http://127.0.0.1:5500', 'https://thetechdude124.github.io']) {
      const r = await raw(relay.port, { origin, path: `/r/${'ABCDEFGH'[Math.floor(Math.random() * 8)]}${Date.now() % 10000}`.padEnd(8, 'X').slice(0, 8) + '?role=join&key=rawjoinkey1&v=1' });
      assert.equal(r.status, 101, String(origin)); r.s.destroy();
    }
    const res = await fetch(`http://127.0.0.1:${relay.port}/health`);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
    // an address that is not one does not stop the server
    const bad = await raw(relay.port, { path: '//[' });
    assert.equal(bad.status, 404);
    assert.equal((await raw(relay.port, {})).status, 101);
  } finally { relay.close(); }
  const lan = await startRelay(0, { lan: true });
  try {
    const r = await raw(lan.port, { origin: 'http://192.168.1.20:8000' });
    assert.equal(r.status, 101); r.s.destroy();
    assert.equal((await raw(lan.port, { origin: 'https://evil.example' })).status, 403);
  } finally { lan.close(); }
});

test('the local relay: a message in endless pieces is cut off, and empty rooms are forgotten', async () => {
  const relay = await startRelay(0, { grace: 200 });
  try {
    const { s, status } = await raw(relay.port, {});
    assert.equal(status, 101);
    let closed = false; s.on('close', () => { closed = true; });
    const piece = Buffer.alloc(16000, 97);
    s.write(frame(1, false, piece));
    for (let i = 0; i < 40 && !closed; i++) { s.write(frame(0, false, piece)); await wait(5); }
    await until(() => closed);
    assert.equal(relay.rooms.has('ABCDE'), true, 'the host is given its grace time');
    await until(() => !relay.rooms.has('ABCDE'), 3000);
    // a look at a room nobody hosts leaves nothing behind
    const j = await raw(relay.port, { path: '/r/NOONE?role=join&key=rawjoinkey2&v=1' });
    j.s.destroy();
    await until(() => relay.rooms.size === 0, 3000);
  } finally { relay.close(); }
});
