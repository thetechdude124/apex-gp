// Links between players (src/net/link.js): a relay server named in a link is not used until the
// player agrees, message types are not looked up on Object.prototype, and codes are not guessable.
//   node --experimental-default-type=module --experimental-websocket --test tests/netsec-link.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const opened = [];
let onOpen = null;
globalThis.WebSocket = class {
  constructor(url) { this.url = url; this.readyState = 0; opened.push(this); setTimeout(() => { this.readyState = 1; this.onopen?.(); onOpen?.(this); }, 1); }
  send() {} close() { this.readyState = 3; setTimeout(() => this.onclose?.(), 1); }
};
const page = (search) => { globalThis.location = { search, origin: 'https://game.example', pathname: '/', hostname: 'game.example' }; };
page('?relay=wss://attacker.example/x&meetonly=none');
const link = await import('../src/net/link.js');

test('a relay server named in a link is not connected to, or passed on, until the player says yes', async () => {
  assert.equal(link.relayAsk(), 'wss://attacker.example/x');
  assert.equal(link.relayStatus().configured, false);
  assert.equal(link.relayParam(), '', 'not copied into the invite');
  await assert.rejects(link.joinRoom('ABCDE'));
  await assert.rejects(link.hostRoom('ABCDE', () => {}));
  assert.equal(opened.filter((w) => w.url.includes('attacker')).length, 0);
  // no: asked once, still not used
  link.allowRelay(false);
  assert.equal(link.relayAsk(), '');
  assert.equal(link.relayStatus().configured, false);
  assert.equal(link.relayParam(), '');
  // yes: used, and the invite carries it (the lobby says so next to the link)
  link.allowRelay(true);
  assert.equal(link.relayStatus().configured, true);
  assert.equal(link.relayParam(), 'wss://attacker.example/x');
  const j = link.joinRoom('ABCDE'); j.catch(() => {});
  await wait(20);
  assert.equal(opened.filter((w) => w.url.startsWith('wss://attacker.example/x/r/ABCDE')).length, 1);
  for (const w of opened) w.onmessage?.({ data: '{"op":"err","why":"noroom"}' });
  await assert.rejects(j);
});

test('the same machine and "off" need no asking; an address that only looks local does', () => {
  link.allowRelay(false);
  for (const u of ['ws://localhost:8790', 'ws://127.0.0.1:8790', 'ws://[::1]:8790']) {
    page('?relay=' + u);
    assert.equal(link.relayAsk(), '', u); assert.equal(link.relayStatus().configured, true, u); assert.equal(link.relayParam(), u);
  }
  page('?relay=off');
  assert.equal(link.relayAsk(), ''); assert.equal(link.relayParam(), 'off');
  for (const u of ['ws://localhost.attacker.example', 'ws://127.0.0.1@attacker.example', 'ws://localhost:80@attacker.example/', 'wss://attacker.example/#localhost']) {
    page('?relay=' + encodeURIComponent(u));
    assert.equal(link.relayStatus().configured, false, u);
    assert.equal(link.relayParam(), '', u);
  }
  page('?relay=javascript:alert(1)');
  assert.equal(link.relayAsk(), ''); assert.equal(link.relayStatus().configured, false);
});

test('a meeting point cannot name a message type that is not one', async () => {
  page('?meetonly=peerjs&relay=off');
  const errors = [];
  const trap = (e) => errors.push(e); process.on('uncaughtException', trap);
  onOpen = (ws) => {
    ws.onmessage({ data: '{"type":"OPEN"}' });
    for (const type of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'CLOSED']) {
      try { ws.onmessage({ data: JSON.stringify({ type, src: 'agp1-x', payload: {} }) }); } catch (e) { errors.push(e); }
    }
    ws.onmessage({ data: 'null' }); ws.onmessage({ data: '7' });
  };
  const room = await link.hostRoom('ABCDE', () => {});
  await wait(1700);
  assert.deepEqual(errors, []);
  assert.deepEqual(link.meetStatus(), [{ name: 'peerjs', up: true }], 'and a message cannot claim the meeting point has closed');
  room.close(); onOpen = null; process.off('uncaughtException', trap);
});

test('room codes use the whole alphabet and the browser\'s random numbers', (t) => {
  t.mock.method(Math, 'random', () => { throw new Error('Math.random used for a room code'); });
  const seen = new Set();
  for (let i = 0; i < 400; i++) { const c = link.newCode(); assert.match(c, /^[A-HJ-NP-Z2-9]{5}$/); for (const ch of c) seen.add(ch); }
  assert.equal(seen.size, 32);
});
