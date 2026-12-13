// Online rooms with no relay server and no WebRTC: the public meeting points carry the game
// themselves (MeshPath in src/net/link.js). Two fake MQTT brokers run in this process.
//   node --experimental-default-type=module --test tests/net-mesh.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting'); await wait(20); } };

// ---- a fake public MQTT broker per host name: CONNECT, SUBSCRIBE, PUBLISH, PINGREQ
const socks = new Set(), down = new Set();
const str = (b, o) => { const n = (b[o] << 8) | b[o + 1]; return [Buffer.from(b.subarray(o + 2, o + 2 + n)).toString(), o + 2 + n]; };
globalThis.WebSocket = class {
  constructor(url) {
    this.url = url; this.host = new URL(url).hostname; this.readyState = 0; this.subs = new Set(); this.sent = 0;
    const ok = url.includes('emqx') || url.includes('hivemq');
    setTimeout(() => { if (!ok || down.has(this.host)) { this.readyState = 3; this.onerror?.(); this.onclose?.(); return; } this.readyState = 1; socks.add(this); this.onopen?.(); }, 10);
  }
  _say(bytes) { setTimeout(() => { if (this.readyState === 1) this.onmessage?.({ data: Uint8Array.from(bytes).buffer }); }, 3); }
  send(d) {
    if (this.readyState !== 1) return;
    const b = d instanceof Uint8Array ? d : new Uint8Array(d), t = b[0] >> 4;
    let o = 1; while (b[o] & 128) o++; o++;
    if (t === 1) this._say([0x20, 2, 0, 0]);
    else if (t === 8) { const [topic] = str(b, o + 2); this.subs.add(topic); this._say([0x90, 3, b[o], b[o + 1], 0]); }
    else if (t === 12) this._say([0xD0, 0]);
    else if (t === 3) { this.sent++; const [topic] = str(b, o); for (const s of socks) if (s.host === this.host && s.subs.has(topic)) s._say(b); }
  }
  close() { if (this.readyState === 3) return; this.readyState = 3; socks.delete(this); setTimeout(() => this.onclose?.(), 1); }
};
globalThis.location = { search: '?meetonly=emqx,hivemq&relay=off', origin: 'http://localhost', pathname: '/' };
const link = await import('../src/net/link.js');
const open = [];
test.after(() => { for (const x of open) x.close(); });

test('with no direct connection possible, the meeting points carry the game', async () => {
  const got = [];
  const host = await link.hostRoom(link.newCode(), (l) => got.push(l));
  const p = await link.joinRoom(host.code);
  await until(() => got.length === 1);
  open.push(host, p, got[0]);
  assert.equal(p.kind, 'mesh'); assert.equal(got[0].kind, 'mesh');
  const seen = [];
  got[0].onmsg = (m) => seen.push(m.n);
  for (let i = 0; i < 100; i++) p.send({ n: i });
  await until(() => seen.length === 100);
  assert.deepEqual(seen, [...Array(100).keys()], 'in order, no copies, though every message went over both brokers');
  // positions: at most 15 a second over the meeting points
  let fast = 0; got[0].onfast = () => fast++;
  const buf = new Uint8Array(721).buffer, t0 = Date.now();
  while (Date.now() - t0 < 1000) { p.fast(buf); await wait(33); }
  await wait(100);
  assert.ok(fast >= 10 && fast <= 16, `positions in a second: ${fast}`);
  // one broker goes away mid-stream: nothing is lost
  for (const s of [...socks]) if (s.host.includes('emqx')) s.close();
  down.add('broker.emqx.io');
  for (let i = 100; i < 150; i++) p.send({ n: i });
  await until(() => seen.length === 150);
  assert.deepEqual(seen.slice(100), [...Array(50).keys()].map((i) => i + 100));
  down.clear();
});

test('session over the meeting points: join, lobby, and the path shown as mesh', async () => {
  const { Net } = await import('../src/net/session.js');
  const a = new Net(), b = new Net();
  await a.host({ name: 'Ada' }, { track: 'x', laps: 3 });
  await b.join(a.code, { name: 'Bo' });
  open.push({ close: () => { a.leave(); b.leave(); } });
  await until(() => b.players.length === 2 && a.players.length === 2);
  assert.equal(b.via, 'mesh');
  assert.equal(a.players[1].via, 'mesh');
});

test('joining a room code nobody hosts says so', async () => {
  await assert.rejects(link.joinRoom('ZZZZZ'), /noroom/);
});
