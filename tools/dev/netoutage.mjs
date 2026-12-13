// Outage rehearsal for the meeting layer (src/net/link.js) against fake servers on a simulated clock:
//   node --experimental-default-type=module tools/dev/netoutage.mjs
// Expect about one attempt a minute per server during an outage, every server back afterwards,
// a reconnect when a server goes silent, and nothing after the room is closed.
// Fake servers on a simulated clock. PeerJS and MQTT speak enough of their protocols to open.
let now = 0; const q = [];
const real = setTimeout;
globalThis.setTimeout = (f, ms = 0) => { const t = { f, at: now + ms }; q.push(t); return t; };
globalThis.clearTimeout = (t) => { const i = q.indexOf(t); if (i >= 0) q.splice(i, 1); };
globalThis.setInterval = (f, ms) => { const t = { f, at: now + ms, every: ms }; q.push(t); return t; };
globalThis.clearInterval = globalThis.clearTimeout;
Object.defineProperty(globalThis, 'performance', { value: { now: () => now } });
globalThis.location = { search: '' };
const socks = []; const mode = { down: false, pong: true };
const kind = (u) => (u.includes('peerjs') ? 'peerjs' : u.includes('tracker') ? 'tracker' : 'mqtt:' + new URL(u).hostname.split('.')[1]);
globalThis.WebSocket = class {
  constructor(url) { this.url = url; this.kind = kind(url); this.readyState = 0; this.born = now; socks.push(this);
    const bad = mode.down || this.kind === 'tracker';
    setTimeout(() => { if (this.readyState === 3) return; if (bad) { this.readyState = 3; this.onerror?.(); this.onclose?.(); } else { this.readyState = 1; this.onopen?.(); if (this.kind === 'peerjs') this.onmessage?.({ data: '{"type":"OPEN"}' }); } }, 50); }
  send(d) { if (this.kind.startsWith('mqtt')) { const t = d[0] >> 4; const say = (a) => setTimeout(() => this.readyState === 1 && this.onmessage?.({ data: Uint8Array.from(a).buffer }), 20);
    if (t === 1) say([0x20, 2, 0, 0]); else if (t === 8) say([0x90, 3, 0, 1, 0]); else if (t === 12 && mode.pong) say([0xD0, 0]); } }
  close() { if (this.readyState !== 3) { this.readyState = 3; this.onclose?.(); } } };
const run = async (until) => { for (;;) { q.sort((a, b) => a.at - b.at); if (!q.length || q[0].at > until) break; const t = q[0]; now = t.at; if (t.every) t.at += t.every; else q.shift(); t.f(); await new Promise((r) => real(r, 0)); if (socks.length > 3000) { console.log('RUNAWAY'); process.exit(1); } } now = until; };
const count = (from) => { const c = {}; for (const s of socks.slice(from)) c[s.kind] = (c[s.kind] || 0) + 1; return JSON.stringify(c); };
const { hostRoom, meetStatus } = await import('../../src/net/link.js');
const p = hostRoom('ABCDE', () => {}); await run(4000); const room = await p;
console.log('room open, servers up:', meetStatus().filter((x) => x.up).map((x) => x.name).join(','));
let n = socks.length;
await run(5 * 60e3); console.log('5 quiet minutes, new connection attempts:', count(n), '(tracker is down throughout in this test)');
n = socks.length; mode.down = true; for (const s of socks.filter((s) => s.readyState === 1)) s.close();
await run(now + 10 * 60e3); console.log('10 minute outage of everything, attempts:', count(n), 'up:', meetStatus().filter((x) => x.up).length);
mode.down = false; await run(now + 90e3); console.log('servers back, up after 90 s:', meetStatus().filter((x) => x.up).map((x) => x.name).join(','));
n = socks.length; mode.pong = false; await run(now + 60e3); console.log('MQTT servers go silent (connection still looks open): reconnect attempts in 60 s:', count(n));
mode.pong = true; await run(now + 60e3); console.log('up:', meetStatus().filter((x) => x.up).map((x) => x.name).join(','));
n = socks.length; room.close(); await run(now + 10 * 60e3); console.log('room closed, attempts in the next 10 minutes:', count(n));
process.exit(0);
