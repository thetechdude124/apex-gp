// The Cloudflare relay (tools/relay/worker/worker.js) against a small stand-in for the Workers
// runtime: WebSocketPair, Durable Object state with hibernatable sockets, storage and alarms.
//   node --test tests/net-worker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

class End { constructor() { this.got = []; this.peer = null; this.att = null; this.closed = null; }
  send(d) { this.peer.got.push(d); } close(code, why) { this.closed = [code, why]; this.peer.closed = [code, why]; }
  serializeAttachment(v) { this.att = structuredClone(v); } deserializeAttachment() { return structuredClone(this.att); } }
globalThis.WebSocketPair = class { constructor() { const a = new End(), b = new End(); a.peer = b; b.peer = a; this[0] = a; this[1] = b; } };
globalThis.WebSocketRequestResponsePair = class { constructor(q, a) { this.q = q; this.a = a; } };
const OrigResponse = globalThis.Response;
globalThis.Response = class extends OrigResponse { constructor(body, init = {}) { super(body, init.status === 101 ? { status: 200 } : init); this.webSocket = init.webSocket; this.realStatus = init.status ?? 200; } };

const { default: worker, Room } = await import('../tools/relay/worker/worker.js');
const objects = new Map(), store = new Map();
function stateFor(name) {
  const socks = [], kv = new Map(); let alarm = null;
  const state = { acceptWebSocket: (ws) => socks.push(ws), getWebSockets: () => socks.filter((s) => !s.closed), setWebSocketAutoResponse() {},
    storage: { get: async (k) => kv.get(k), put: async (k, v) => { kv.set(k, structuredClone(v)); }, setAlarm: async (t) => { alarm = t; } }, alarmAt: () => alarm };
  store.set(name, state); return state;
}
const env = { ROOMS: { idFromName: (n) => n, get: (n) => { if (!objects.has(n)) objects.set(n, new Room(stateFor(n))); return objects.get(n); } } };
const connect = async (code, role, key, origin = 'https://thetechdude124.github.io') => {
  const res = await worker.fetch(new Request(`https://relay.example/r/${code}?role=${role}&key=${key}&v=1`, { headers: { Upgrade: 'websocket', Origin: origin } }), env);
  return { res, ws: res.webSocket, server: res.webSocket?.peer, room: objects.get(code) };
};

test('rooms: claim, join, pass messages both ways, refuse strangers', async () => {
  const bad = await connect('ABCDE', 'host', 'aaaaaaaa11', 'https://evil.example');
  assert.equal(bad.res.realStatus, 403);
  const cg = await connect('CG123', 'host', 'cgkey12345', 'https://kerbstone-gp.game-files.crazygames.com');
  assert.equal(cg.res.realStatus, 101);
  assert.deepEqual(JSON.parse(cg.ws.got.at(-1)), { op: 'ok', id: 0 });
  const h = await connect('ABCDE', 'host', 'hostkey123');
  assert.deepEqual(JSON.parse(h.ws.got.at(-1)), { op: 'ok', id: 0 });
  const t = await connect('ABCDE', 'host', 'otherkey12');
  assert.deepEqual(JSON.parse(t.ws.got[0]), { op: 'err', why: 'taken' });
  const no = await connect('ZZZZZ', 'join', 'playerkey1');
  assert.deepEqual(JSON.parse(no.ws.got[0]), { op: 'err', why: 'noroom' });
  const p = await connect('ABCDE', 'join', 'playerkey1');
  assert.deepEqual(JSON.parse(p.ws.got[0]), { op: 'ok', id: 1 });
  assert.deepEqual(JSON.parse(h.ws.got.at(-1)), { op: 'join', id: 1 });
  await h.room.webSocketMessage(p.server, '0:{"s":1,"m":{"t":"hello"}}');
  assert.equal(h.ws.got.at(-1), '1:{"s":1,"m":{"t":"hello"}}');
  await h.room.webSocketMessage(h.server, '1:{"s":1}');
  assert.equal(p.ws.got.at(-1), '0:{"s":1}');
  await h.room.webSocketMessage(h.server, Uint8Array.from([1, 9, 9]).buffer);
  assert.deepEqual([...p.ws.got.at(-1)], [0, 9, 9]);
  // a player leaving is told to the host after the grace time
  p.server.closed = [1000, '']; await h.room.webSocketClose(p.server);
  const st = store.get('ABCDE');
  assert.ok(st.alarmAt() > Date.now());
  const realNow = Date.now; Date.now = () => realNow() + 25000;
  await h.room.alarm();
  Date.now = realNow;
  assert.deepEqual(JSON.parse(h.ws.got.at(-1)), { op: 'leave', id: 1 });
});

test('a flood is cut off', async () => {
  const h = await connect('FLOOD', 'host', 'hostkey999');
  const p = await connect('FLOOD', 'join', 'playerkey9');
  for (let i = 0; i < 2000 && !p.server.closed; i++) await h.room.webSocketMessage(p.server, '0:x');
  assert.deepEqual(JSON.parse(p.ws.got.at(-1)), { op: 'err', why: 'rate' });
});
