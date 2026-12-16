// Connections between players. The room's host is the hub: every other player holds one link to
// the host. A link (Hybrid, below) carries two kinds of message:
//   reliable  (JSON, in order, never lost)   lobby, race start, timing data
//   fast      (binary, newest wins)          car positions, 30 times a second
// over whichever path between the two machines works best at the moment, changing path without
// losing or reordering anything (every reliable message is numbered, acknowledged and sent again
// on the new path if it was not acknowledged on the old one):
//   direct  a peer-to-peer WebRTC connection. Quickest, but impossible when both players are
//           behind strict firewalls (many school, office and some mobile networks).
//   relay   our own relay server (RELAY_WS; tools/relay/), one WebSocket on port 443 to it from
//           each browser. Works on any network that can open a web page. Set up by the game's
//           owner; when it is set, every room uses it from the first second and upgrades to direct
//           in the background.
//   mesh    the public meeting points themselves (below) carrying the game data, encrypted. Used
//           when there is no relay server, or it cannot be reached, and a direct connection fails.
//           Slower (positions 15 times a second) and their ports are blocked on some networks.
// Browsers also need a meeting point to find each other without our relay: five public ones of
// three kinds are used at once (see POINTS), because any one can be down for an hour at a time.
// For tests there is a transport that only reaches other tabs of the same browser
// (BroadcastChannel, ?net=local): no network involved at all.
const BROKER = 'wss://0.peerjs.com/peerjs?key=peerjs';
// Raise this and the number in version.json together with every change that players must have:
// a page still running an older build fetches itself afresh when the lobby opens.
export const BUILD = 48;
// The relay server (see tools/relay/README.md), e.g. 'wss://apex-gp-relay.<account>.workers.dev'.
// Empty: no relay server; rooms use direct connections and the meeting points. ?relay=ws://… on
// the page's address overrides it (tests, a relay on the home network); ?relay=off switches it off.
const RELAY_WS = '';
// An address is something anybody can put in a link, and whoever runs a relay sees the network
// address of everyone who connects and everything said in the room. So the relay a link names is
// only used once the player has said yes to it in the lobby (relayAsk / allowRelay), in this page,
// this time. One on this same machine (the tests) needs no asking.
const wsUrl = (u) => (typeof u === 'string' && /^wss?:\/\/[^\s]+$/.test(u) ? u.replace(/\/+$/, '') : '');
const relayQ = () => (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('relay') : null);
const sameMachine = (u) => { try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(u).hostname); } catch (e) { return false; } };
let relayAnswer = null; // null: not asked yet | true | false
// the relay the page's address names that the player has not been asked about yet ('' if none)
export const relayAsk = () => { const u = wsUrl(relayQ()); return u && relayAnswer == null && !sameMachine(u) ? u : ''; };
export const allowRelay = (yes) => { relayAnswer = !!yes; };
const relayUrl = () => {
  const q = relayQ();
  if (q === 'off') return '';
  const u = wsUrl(q);
  return u && (relayAnswer === true || sameMachine(u)) ? u : wsUrl(RELAY_WS);
};
const flag = (name) => typeof location !== 'undefined' && new RegExp(`[?&]${name}=1`).test(location.search);
// STUN servers tell a browser its public address so two players can connect directly.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] };
// A TURN service lets WebRTC itself go through a relay (see tools/relay/README.md). With RELAY_WS
// set it is not needed: the relay server carries the game when a direct connection fails.
const TURN = '';
// (Safari before 16 has no AbortSignal.timeout)
const within = (ms) => { if (AbortSignal.timeout) return AbortSignal.timeout(ms); const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
let turnAt = -1e9;
async function turn() {
  if (!TURN || performance.now() - turnAt < 5 * 60e3) return;
  turnAt = performance.now();
  try {
    const got = await (await fetch(TURN, { signal: within(4000) })).json();
    const list = (Array.isArray(got) ? got : got?.iceServers) || [];
    const ok = list.filter((x) => x && (typeof x.urls === 'string' || Array.isArray(x.urls)));
    if (ok.length) ICE.iceServers = [...ICE.iceServers.filter((x) => !x.relay), ...ok.map((x) => ({ urls: x.urls, username: x.username, credential: x.credential, relay: true }))];
  } catch (e) { turnAt = performance.now() - 4.5 * 60e3; /* try again in half a minute */ }
}
// (the browser rejects entries with fields it does not know)
const iceConfig = () => ({ iceServers: ICE.iceServers.map(({ urls, username, credential }) => (username ? { urls, username, credential } : { urls })) });
const PREFIX = 'agp1-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
// (room codes and the keys that hold a player's place on the relay must not be guessable: the
// browser's own random numbers, not Math.random; 32 letters, so five bits of each byte)
const rnd = (n) => {
  const b = new Uint8Array(n);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(b); else for (let i = 0; i < n; i++) b[i] = Math.random() * 256;
  let s = ''; for (let i = 0; i < n; i++) s += ALPHABET[b[i] & 31];
  return s;
};
export const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const newCode = () => rnd(5);
const local = () => new URLSearchParams(location.search).get('net') === 'local';
// ?netdebug=1 logs each step of making a connection to the browser console
const dbg = (...a) => { if (/[?&]netdebug=1/.test(location.search)) console.log('[net]', ...a); };
const rtcOk = () => typeof RTCPeerConnection !== 'undefined' && !flag('nortc');
const now = () => performance.now();

// One connected player, as seen from this machine.
class Link {
  constructor() { this.open = false; this._onmsg = null; this.inbox = []; this.onfast = null; this.onclose = null; this.closed = false; this.kind = ''; this.onkind = null; }
  // A message can arrive before anyone is listening (the other side's link can be ready a moment
  // before ours is handed over): it is kept and delivered as soon as a listener is set.
  get onmsg() { return this._onmsg; }
  set onmsg(f) { this._onmsg = f; while (f && this._onmsg === f && this.inbox.length) f(this.inbox.shift()); }
  _msg(m) { if (this._onmsg) this._onmsg(m); else if (this.inbox.length < 200) this.inbox.push(m); }
  _up() { this.open = true; }
  _down() { if (this.closed) return; this.closed = true; this.open = false; this.onclose?.(); }
}

// ------------------------------------------------------------------ meeting points
class Broker {
  constructor(id) {
    this.id = id; this.on = {}; this.dead = false;
    this.ready = new Promise((ok, fail) => {
      const token = Math.random().toString(36).slice(2);
      let ws;
      try { ws = this.ws = new WebSocket(`${BROKER}&id=${id}&token=${token}&version=1.5.4`); } catch (e) { fail(new Error('offline')); return; }
      const timer = setTimeout(() => fail(new Error('offline')), 12000);
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        dbg('broker >', m.type, m.src || '');
        if (m.type === 'OPEN') { clearTimeout(timer); this.beat = setInterval(() => { if (ws.readyState === 1) ws.send('{"type":"HEARTBEAT"}'); }, 5000); ok(); }
        else if (m.type === 'ID-TAKEN') { clearTimeout(timer); fail(new Error('taken')); }
        else if (m.type === 'ERROR' || m.type === 'INVALID-KEY') { clearTimeout(timer); fail(new Error('offline')); }
        else if (m.type !== 'CLOSED' && Object.hasOwn(this.on, m.type)) this.on[m.type]?.(m.src, m.payload); // (a type like "__proto__" is not a handler, and CLOSED is ours to say)
      };
      ws.onerror = () => { clearTimeout(timer); fail(new Error('offline')); };
      ws.onclose = () => { clearInterval(this.beat); if (!this.dead) this.on.CLOSED?.(); };
    });
  }
  send(type, dst, payload) { dbg('broker <', type, dst, this.ws?.readyState); if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type, dst, payload })); }
  close() { this.dead = true; clearInterval(this.beat); try { this.ws?.close(); } catch (e) { /* already closed */ } }
}

// ---- more meeting points. Two more kinds of public server do the same job:
//   MQTT brokers       publish/subscribe; we subscribe to one topic per player
//   WebTorrent tracker  passes a message from one member of a "swarm" to another (port 443, so it
//                       gets through networks that block the MQTT ports)
// Anyone can listen on these, so the topic and swarm names come from a hash of the room code and
// every message is encrypted with a key made from the room code: an onlooker sees neither the code
// nor the players' network addresses.
const enc = new TextEncoder(), dec = new TextDecoder();
const sha = (text) => crypto.subtle.digest('SHA-256', enc.encode(text));
const hexOf = async (text, n) => Array.from(new Uint8Array(await sha(text)), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, n);
const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
async function sealer(room) {
  const key = await crypto.subtle.importKey('raw', await sha('agp1 key ' + room), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const tag = await hexOf('agp1 topic ' + room, 24), swarm = await hexOf('agp1 swarm ' + room, 20);
  return {
    swarm,
    peer: (id) => hexOf('agp1 peer ' + room + id, 20),
    topic: (id) => `agp1/${tag}/${id === PREFIX + room ? 'host' : id.slice(PREFIX.length)}`,
    async seal(obj) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
      const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
    },
    async open(bytes) {
      try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)))); } catch (e) { return null; }
    },
  };
}
// What the two kinds share; same interface as Broker. A subclass supplies the wire:
//   _hello()          the socket is open: sign in and start listening on our own address
//   _wire(data)       a frame arrived: call _listening(...) once we are listening, _in(bytes) per message
//   _out(dst, bytes)  deliver bytes to dst
// `unique` (the host, where the wire can do it): fail with 'taken' if somebody already answers on
// this room's address. A player who gets no word back from the host within 5 s is told EXPIRE, as
// the PeerJS broker does.
class Sealed {
  constructor(name, url, id, room, unique, protocol) {
    this.name = name; this.id = id; this.on = {}; this.dead = false; this.opened = false; this.unique = unique; this.token = rnd(10); this.sealed = true;
    this.heard = new Set(); this.asked = new Set(); this.timers = []; this.box = null; this.lastRx = 0;
    this.tx = Promise.resolve(); this.rx = Promise.resolve();
    this.ready = new Promise((ok, fail) => {
      const timer = setTimeout(() => fail(new Error('offline')), 12000);
      this._ok = () => { this.opened = true; clearTimeout(timer); dbg(name, 'open'); ok(); };
      this._no = (why) => { clearTimeout(timer); fail(new Error(why)); };
      let ws;
      try { ws = this.ws = protocol ? new WebSocket(url, protocol) : new WebSocket(url); } catch (e) { this._no('offline'); return; }
      ws.binaryType = 'arraybuffer';
      ws.onopen = async () => { try { this.box = await sealer(room); if (ws.readyState === 1) await this._hello(); } catch (e) { this._no('offline'); } };
      ws.onmessage = (ev) => { this.lastRx = performance.now(); try { this._wire(ev.data); } catch (e) { /* a frame we cannot read */ } };
      ws.onerror = () => this._no('offline');
      ws.onclose = () => { clearInterval(this.beat); this._no('offline'); if (!this.dead) this.on.CLOSED?.(); };
    });
  }
  // `ping` is sent every `every` ms and the server answers it. No word from the server for 2.5
  // periods means the connection is dead even if the browser has not noticed: drop it, so that it
  // is made again.
  _listening(every, ping) {
    const ws = this.ws;
    this.beat = setInterval(() => {
      if (ws.readyState !== 1) return;
      if (performance.now() - this.lastRx > every * 2.5) { dbg(this.name, 'silent: reconnecting'); const end = ws.onclose; ws.onclose = null; try { ws.close(); } catch (e) { /* closed */ } end(); return; }
      ping();
    }, every);
    if (this.unique) { this._publish(this.id, { type: 'WHO', src: this.token }); this.timers.push(setTimeout(() => { if (!this.dead && ws.readyState === 1) this._ok(); }, 900)); } else this._ok();
  }
  _in(bytes) { // one at a time, in the order they arrived
    this.rx = this.rx.then(async () => {
      const m = await this.box.open(bytes); if (!m || typeof m !== 'object' || this.dead) return;
      if (!RAW.has(m.type) || m.type === 'MHI') dbg(this.name, '>', m.type, m.src || '');
      if (m.type === 'WHO') { if (this.opened && this.unique && m.src !== this.token) this._publish(this.id, { type: 'HERE', src: this.token }); }
      else if (m.type === 'HERE') { if (!this.opened && m.src !== this.token) this._no('taken'); }
      else if (this.opened && typeof m.src === 'string' && m.src.length <= 64 && WIRE.has(m.type)) { this.heard.add(m.src); this.on[m.type]?.(m.src, m.payload); }
    }).catch(() => {});
  }
  _publish(dst, obj) {
    this.tx = this.tx.then(async () => { const data = await this.box.seal(obj); if (this.ws?.readyState === 1) await this._out(dst, data); }).catch(() => {});
  }
  send(type, dst, payload) {
    if (type !== 'FAST' && type !== 'DATA' && type !== 'MPING' && type !== 'MPONG') dbg(this.name, '<', type, dst);
    if (this.ws?.readyState !== 1 || !this.box) return;
    this._publish(dst, { type, src: this.id, payload });
    if (!this.heard.has(dst) && !this.asked.has(dst)) {
      this.asked.add(dst);
      this.timers.push(setTimeout(() => { if (!this.dead && !this.heard.has(dst)) this.on.EXPIRE?.(dst); }, 5000));
    }
  }
  close() { this.dead = true; clearInterval(this.beat); for (const t of this.timers) clearTimeout(t); try { this.ws?.close(); } catch (e) { /* already closed */ } }
}

// A small MQTT 3.1.1 client: connect, subscribe to one topic, publish.
const mstr = (text) => { const b = enc.encode(text); return Uint8Array.from([b.length >> 8, b.length & 255, ...b]); };
function mqttPacket(head, ...parts) {
  const chunks = parts.map((x) => (x instanceof Uint8Array ? x : Uint8Array.from(x)));
  const n = chunks.reduce((a, c) => a + c.length, 0), len = [];
  let x = n; do { const d = x % 128; x = Math.floor(x / 128); len.push(x > 0 ? d | 128 : d); } while (x > 0);
  const out = new Uint8Array(1 + len.length + n); out[0] = head; out.set(len, 1);
  let o = 1 + len.length; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
class MqttBroker extends Sealed {
  constructor(name, url, id, room, unique, login) { super(name, url, id, room, unique, 'mqtt'); this.login = login; }
  _hello() {
    const [user, pass] = this.login || [];
    this.ws.send(user ? mqttPacket(0x10, mstr('MQTT'), [4, 0xC2, 0, 30], mstr('agp' + rnd(16)), mstr(user), mstr(pass))
      : mqttPacket(0x10, mstr('MQTT'), [4, 2, 0, 30], mstr('agp' + rnd(16))));
  }
  _wire(data) {
    const add = new Uint8Array(data), old = this.buf || new Uint8Array(0), b = new Uint8Array(old.length + add.length);
    b.set(old); b.set(add, old.length);
    let o = 0;
    for (;;) {
      let len = 0, mul = 1, i = o + 1, whole = false;
      for (; i < b.length && i < o + 5; i++) { len += (b[i] & 127) * mul; mul *= 128; if (!(b[i] & 128)) { whole = true; i++; break; } }
      if (!whole || b.length - i < len) break;
      this._packet(b[o], b.subarray(i, i + len)); o = i + len;
    }
    this.buf = b.slice(o);
  }
  _packet(head, body) {
    const type = head >> 4, ws = this.ws;
    if (type === 2) { if (body[1] !== 0) this._no('offline'); else ws.send(mqttPacket(0x82, [0, 1], mstr(this.box.topic(this.id)), [0])); }
    else if (type === 9) { if (body[2] & 0x80) this._no('offline'); else this._listening(15000, () => ws.send(Uint8Array.from([0xC0, 0]))); }
    else if (type === 3) { const tl = (body[0] << 8) | body[1]; this._in(body.slice(2 + tl + ((head & 6) ? 2 : 0))); }
  }
  _out(dst, data) { this.ws.send(mqttPacket(0x30, mstr(this.box.topic(dst)), data)); }
}

// A WebTorrent tracker passes an "answer" from one member of a swarm to the member it names. The
// room is the swarm; our messages travel as the answer's text.
class TrackerBroker extends Sealed {
  constructor(name, url, id, room) { super(name, url, id, room, false); }
  async _hello() { this.me = await this.box.peer(this.id); this._announce('started'); }
  _announce(event) {
    const m = { action: 'announce', info_hash: this.box.swarm, peer_id: this.me, numwant: 0, uploaded: 0, downloaded: 0, left: 1, offers: [] };
    if (event) m.event = event;
    this.ws.send(JSON.stringify(m));
  }
  _wire(data) {
    const m = JSON.parse(typeof data === 'string' ? data : dec.decode(data));
    if (m['failure reason']) { dbg(this.name, 'refused:', m['failure reason']); if (!this.opened) this._no('offline'); return; }
    if (m.answer?.sdp) { if (m.info_hash === this.box.swarm) this._in(unb64(m.answer.sdp)); return; }
    if (!this.signedIn && m.action === 'announce' && m.interval !== undefined) { this.signedIn = true; this._listening(30000, () => this._announce()); }
  }
  async _out(dst, data) {
    const to = await this.box.peer(dst);
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ action: 'announce', info_hash: this.box.swarm, peer_id: this.me, to_peer_id: to, offer_id: rnd(20).toLowerCase(), answer: { type: 'answer', sdp: b64(data) } }));
  }
}

// Every meeting point at once, behind the same interface. Nothing here depends on any one of them:
//   - a message goes out over every one that is open (and again over any that opens in the next
//     20 s); the receiver drops the copies, so a message lost or delayed on one path still arrives
//   - the host keeps trying the ones that are down, one attempt at a time each, waiting longer
//     after each failure (3 s, 6 s … up to a minute, each with a random part so that many hosts do
//     not all come back in the same instant): an outage is never answered with a flood of attempts
//   - "no such room" is only said once every meeting point that is open has said so
// ?meetonly=name,name and ?meetdown=name,name (tests) switch meeting points off, to rehearse an outage.
const POINTS = [
  ['peerjs', (id) => new Broker(id)],
  // shiftr.io's public broker is on port 443, like an ordinary website: it gets through school and
  // office firewalls that block the others' ports (8084, 8884, 8081). Its public login is public/public.
  ['shiftr', (id, room, host) => new MqttBroker('shiftr', 'wss://public.cloud.shiftr.io', id, room, host, ['public', 'public'])],
  ['emqx', (id, room, host) => new MqttBroker('emqx', 'wss://broker.emqx.io:8084/mqtt', id, room, host)],
  ['hivemq', (id, room, host) => new MqttBroker('hivemq', 'wss://broker.hivemq.com:8884/mqtt', id, room, host)],
  ['mosquitto', (id, room, host) => new MqttBroker('mosquitto', 'wss://test.mosquitto.org:8081/', id, room, host)],
  // (not every tracker will do: tracker.webtorrent.dev only passes on answers to offers it has seen)
  ['tracker', (id, room) => new TrackerBroker('tracker', 'wss://tracker.openwebtorrent.com/', id, room)],
];
// Game data carried by the meeting points themselves, for a pair of players who cannot connect
// directly (see MeshPath): never stored for resending and never de-duplicated here (Hybrid does both).
const RAW = new Set(['MHI', 'DATA', 'FAST', 'MPING', 'MPONG']);
// what another player may say through a sealed meeting point (CLOSED and EXPIRE are for the
// meeting point itself to report: taken from a message, they would let one player cut off another's)
const WIRE = new Set(['OFFER', 'ANSWER', 'CANDIDATE', ...RAW]);
let lastMeet = null;
// for the lobby: [{ name, up }] of the room being hosted or joined
export const meetStatus = () => (lastMeet ? lastMeet.parts.map((p) => ({ name: p.name, up: p.open })) : []);
class Meet {
  constructor(id, room, host) {
    this.id = id; this.on = {}; this.dead = false; this.host = host; this.heard = new Set(); this.seen = new Set(); this.log = []; this.gone = new Map();
    const q = new URLSearchParams(location.search), only = q.get('meetonly')?.split(','), down = q.get('meetdown')?.split(',') || [];
    const sealed = !!globalThis.crypto?.subtle;
    this.parts = POINTS.filter(([name]) => (name === 'peerjs' || sealed) && (!only || only.includes(name)) && !down.includes(name))
      .map(([name, make]) => ({ name, make: () => make(id, room, host), b: null, open: false, trying: false, wait: 3000, timer: null }));
    lastMeet = this;
    this.ready = new Promise((ok, fail) => {
      let left = this.parts.length, up = 0, taken = false, done = false, grace = false;
      const settle = () => {
        if (done) return;
        if (taken) { done = true; this.close(); fail(new Error('taken')); }
        else if (up && (left === 0 || grace || !host)) { done = true; ok(); }
        else if (left === 0) { done = true; this.close(); fail(new Error('offline')); }
      };
      if (!left) settle();
      for (const part of this.parts) {
        this._start(part).then(() => {
          up++; left--;
          // the host waits a moment for the others, so that a room code in use on any of them is noticed
          if (host && up === 1) this.graceT = setTimeout(() => { grace = true; settle(); }, 1500);
          settle();
        }, (e) => { left--; if (e.message === 'taken' && !done) taken = true; else this._retry(part); settle(); });
      }
    });
  }
  _start(part) {
    const b = part.b = part.make(); part.trying = true;
    const pass = (type) => (src, p) => {
      if (typeof src !== 'string' || src.length > 64) return;
      this.heard.add(src);
      if (!RAW.has(type)) {
        const key = type + src + JSON.stringify(p); // the same message arrives once per meeting point
        if (this.seen.has(key)) return;
        this.seen.add(key); if (this.seen.size > 2000) this.seen.clear();
      }
      this.on[type]?.(src, p, part.name);
    };
    const lost = (src) => {
      if (this.heard.has(src)) return;
      if (!this.gone.has(src)) this.gone.set(src, new Set());
      this.gone.get(src).add(part); this._expire(src);
    };
    b.on = { OFFER: pass('OFFER'), ANSWER: pass('ANSWER'), CANDIDATE: pass('CANDIDATE'), EXPIRE: lost, LEAVE: lost,
      MHI: pass('MHI'), DATA: pass('DATA'), FAST: pass('FAST'), MPING: pass('MPING'), MPONG: pass('MPONG'),
      CLOSED: () => { if (part.b !== b || !part.open) return; dbg(part.name, 'lost'); part.open = false; part.b = null; for (const src of [...this.gone.keys()]) this._expire(src); this._retry(part); } };
    return b.ready.then(() => {
      part.trying = false;
      if (this.dead) { b.close(); return; }
      part.open = true; part.wait = 3000;
      const now = performance.now();
      for (const [at, type, dst, payload] of this.log) if (now - at < 20000) b.send(type, dst, payload);
    }, (e) => { part.trying = false; b.close(); if (part.b === b) part.b = null; for (const src of [...this.gone.keys()]) this._expire(src); throw e; });
  }
  _expire(src) {
    if (this.dead || this.heard.has(src)) return;
    const said = this.gone.get(src);
    if (said && this.parts.some((p) => p.open) && this.parts.every((p) => (p.open ? said.has(p) : !p.trying))) { this.gone.delete(src); this.on.EXPIRE?.(src); }
  }
  _retry(part) {
    if (!this.host || this.dead || part.timer) return;
    part.timer = setTimeout(() => {
      part.timer = null;
      if (this.dead) return;
      this._start(part).catch(() => { part.wait = Math.min(part.wait * 2, 60000); this._retry(part); });
    }, part.wait * (0.75 + Math.random() * 0.5));
  }
  send(type, dst, payload) {
    if (RAW.has(type)) { for (const p of this.parts) if (p.open && p.b.sealed) p.b.send(type, dst, payload); return; }
    this.log.push([performance.now(), type, dst, payload]); if (this.log.length > 80) this.log.shift();
    for (const p of this.parts) if (p.open) p.b.send(type, dst, payload);
  }
  // over one meeting point only (car positions, and the pings that choose which one)
  sendVia(name, type, dst, payload) { const p = this.parts.find((x) => x.name === name); if (p?.open) p.b.send(type, dst, payload); }
  // the open meeting points that can carry game data (the PeerJS broker cannot: it only passes on
  // connection offers shaped exactly like its own client's)
  carriers() { return this.parts.filter((p) => p.open && p.b.sealed).map((p) => p.name); }
  close() { this.dead = true; clearTimeout(this.graceT); for (const p of this.parts) { clearTimeout(p.timer); p.b?.close(); } }
}
// ------------------------------------------------------------------ one link, several paths
// A path is { kind, up, r(text), f(bytes), close() } and calls link._rin / _fin with what it
// receives, link._pathUp / _pathDown(path, dead) as it comes and goes.
// On the wire every reliable message is {"s":n,"a":k,"m":…}: s numbers it, a acknowledges all the
// other side's messages up to k. The receiver delivers in number order, drops copies and holds
// anything early; the sender keeps what is not acknowledged and sends it again on whatever path is
// best after a while, or at once when a path opens. {"a":k} alone is an acknowledgement (and, every
// 2 s, a heartbeat); {"bye":1} closes the link at once; "x" instead of "m" is for the link itself
// (WebRTC set-up carried over the relay).
const RANK = { direct: 0, relay: 1, mesh: 2 };
class Hybrid extends Link {
  constructor(name, { offerer = false, signal = 'ctl' } = {}) {
    super();
    this.name = name; this.paths = []; this.offerer = offerer; this.signal = signal; this.cleanup = [];
    this.sseq = 0; this.unacked = []; this.rseq = 0; this.hold = new Map();
    this.lastRx = now(); this.lastTx = 0; this.ackT = null; this.tries = 0; this.pc = null; this.ice = [];
    this.tick = setInterval(() => this._tick(), 500);
  }
  get best() { let b = null; for (const p of this.paths) if (p.up && (!b || RANK[p.kind] < RANK[b.kind])) b = p; return b; }
  also(f) { this.cleanup.push(f); }
  add(p) { p.link = this; this.paths.push(p); if (p.up) this._pathUp(p); return p; }
  _pathUp(p) {
    if (this.closed) { p.close(); return; }
    this.lastRx = now();
    this._kind();
    if (!this.open) {
      this._up(); dbg(this.name, 'link open via', p.kind); this.onopen?.();
      if (this.signal === 'ctl' && this.offerer) this._direct();
    }
    this._resend(0); // anything not yet acknowledged goes again on the (perhaps new) best path
  }
  _pathDown(p, dead) {
    if (this.closed) return;
    if (dead) {
      this.paths = this.paths.filter((x) => x !== p);
      // a direct connection that dropped is tried again (it may have been a network change)
      if (p.kind === 'direct' && this.signal === 'ctl' && this.offerer && this.tries < 3) setTimeout(() => this._direct(), 8000);
    }
    this._kind();
    if (!this.paths.length) { dbg(this.name, 'no path left'); this.close(true); return; }
    if (this.best) this._resend(0);
  }
  _kind() { const k = this.best?.kind || ''; if (k !== this.kind) { this.kind = k; dbg(this.name, 'path now', k || 'none'); this.onkind?.(k); } }
  _write(str) { const p = this.best; if (p) { p.r(str); this.lastTx = now(); } }
  _resend(age) { const t = now(); for (const u of this.unacked) if (t - u[2] >= age) { u[2] = t; this._write(u[1]); } }
  _seq(field, v) {
    if (this.closed) return;
    const s = ++this.sseq, str = JSON.stringify({ s, a: this.rseq, [field]: v });
    this.unacked.push([s, str, now()]);
    if (this.unacked.length > 3000) { dbg(this.name, 'nothing acknowledged for too long'); this.close(true); return; }
    this._write(str);
  }
  send(obj) { this._seq('m', obj); }
  fast(buf) { const p = this.best; if (p) p.f(buf); }
  _rin(str) {
    if (this.closed) return;
    this.lastRx = now();
    let m; try { m = JSON.parse(str); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.bye) { dbg(this.name, 'closed by the other side'); this.close(true); return; }
    if (typeof m.a === 'number') while (this.unacked.length && this.unacked[0][0] <= m.a) this.unacked.shift();
    if (typeof m.s !== 'number') return;
    if (!this.ackT) this.ackT = setTimeout(() => { this.ackT = null; if (!this.closed) this._write(JSON.stringify({ a: this.rseq })); }, 100);
    if (m.s <= this.rseq || this.hold.has(m.s) || this.hold.size > 3000) return;
    this.hold.set(m.s, m);
    while (this.hold.has(this.rseq + 1)) {
      const x = this.hold.get(this.rseq + 1); this.hold.delete(++this.rseq);
      if (x.x) this._ctl(x.x); else if ('m' in x) this._msg(x.m);
      if (this.closed) return;
    }
  }
  _fin(buf) { if (this.closed) return; this.lastRx = now(); this.onfast?.(buf); }
  _tick() {
    if (this.closed) return;
    const t = now();
    if (this.open && t - this.lastRx > 25000) { dbg(this.name, 'nothing heard for 25 s'); this.close(true); return; }
    if (this.unacked.length) this._resend(this.best?.kind === 'mesh' ? 1500 : 2500);
    if (t - this.lastTx > 2000) this._write(JSON.stringify({ a: this.rseq }));
  }
  close(remote = false) {
    if (this.closed) return;
    if (!remote) for (const p of this.paths) if (p.up) p.r('{"bye":1}');
    clearInterval(this.tick); clearTimeout(this.ackT);
    const ps = this.paths; this.paths = [];
    try { this.pc?.close(); } catch (e) { /* closed */ }
    setTimeout(() => { for (const p of ps) p.close(); for (const f of this.cleanup) f(); }, remote ? 0 : 250); // (let the goodbye go first)
    this._down();
  }

  // A direct WebRTC connection set up with this link's own messages (when it runs over the relay
  // server, which then needs no help from the public meeting points). The joining player offers.
  _direct(offer = null) {
    if (!rtcOk() || this.closed || this.paths.some((p) => p.kind === 'direct')) return;
    if (this.offerer) this.tries++;
    try { this.pc?.close(); } catch (e) { /* closed */ }
    let pc;
    try { pc = this.pc = new RTCPeerConnection(iceConfig()); } catch (e) { return; }
    this.ice = [];
    const path = new RtcPath(pc, this);
    path.onfail = () => { if (this.pc === pc) this.pc = null; dbg(this.name, 'direct connection failed: staying on', this.kind || 'nothing'); };
    pc.onicecandidate = (ev) => { const c = ev.candidate; if (c && c.candidate) this._seq('x', { ice: { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex } }); };
    (async () => {
      if (this.offerer) {
        path.channel(pc.createDataChannel('r'));
        path.channel(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
        await pc.setLocalDescription(await pc.createOffer());
      } else {
        pc.ondatachannel = (ev) => path.channel(ev.channel);
        await pc.setRemoteDescription(offer); this._flushIce();
        await pc.setLocalDescription(await pc.createAnswer());
      }
      if (this.pc === pc) this._seq('x', { sdp: desc(pc.localDescription) });
    })().catch((e) => { dbg(this.name, 'direct set-up failed', e?.message); path.close(); });
  }
  _flushIce() { const pc = this.pc; if (!pc) return; for (const c of this.ice.splice(0)) pc.addIceCandidate(c).catch(() => {}); }
  _ctl(x) {
    if (x.sdp?.type === 'offer' && !this.offerer) this._direct(x.sdp);
    else if (x.sdp?.type === 'answer' && this.pc && !this.pc.answered) { this.pc.answered = true; this.pc.setRemoteDescription(x.sdp).then(() => this._flushIce(), () => {}); }
    else if (x.ice) { if (this.pc?.remoteDescription) this.pc.addIceCandidate(x.ice).catch(() => {}); else this.ice.push(x.ice); }
  }
}
const desc = (d) => ({ type: d.type, sdp: d.sdp });

// ------------------------------------------------------------------ path: direct (WebRTC)
// Two data channels: 'r' reliable and ordered, 'u' unordered and never resent. Added to its link
// only once both are open; onfail() if that never happens.
class RtcPath {
  constructor(pc, link) {
    this.kind = 'direct'; this.pc = pc; this.link = link; this.up = false; this.dead = false; this.added = false; this.rc = null; this.uc = null; this.onfail = null;
    const st = () => {
      const s = pc.connectionState || pc.iceConnectionState; // (Firefox before 113 has only the second)
      dbg('direct', s);
      if (s === 'failed' || s === 'closed') this.close();
      // a dropped connection sometimes recovers by itself: give it a few seconds
      else if (s === 'disconnected') { clearTimeout(this.dropT); this.dropT = setTimeout(() => { const s2 = pc.connectionState || pc.iceConnectionState; if (s2 !== 'connected' && s2 !== 'completed') this.close(); }, 6000); }
    };
    pc.onconnectionstatechange = st; pc.oniceconnectionstatechange = st;
    this.timer = setTimeout(() => { if (!this.up) this.close(); }, 15000);
  }
  channel(ch) {
    ch.binaryType = 'arraybuffer'; // (Firefox and Safari otherwise hand over a Blob)
    if (ch.label === 'r') { this.rc = ch; ch.onmessage = (ev) => { if (typeof ev.data === 'string') this.link._rin(ev.data); }; }
    else { this.uc = ch; ch.onmessage = (ev) => { const d = ev.data; if (d instanceof ArrayBuffer) this.link._fin(d); else if (ArrayBuffer.isView(d)) this.link._fin(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)); }; }
    ch.onclose = () => this.close();
    const check = () => {
      if (this.up || this.dead || this.rc?.readyState !== 'open' || this.uc?.readyState !== 'open') return;
      this.up = true; clearTimeout(this.timer); dbg('direct channels open');
      if (!this.added) { this.added = true; this.link.add(this); } else this.link._pathUp(this);
    };
    ch.onopen = check; check();
  }
  r(str) { if (this.rc?.readyState === 'open') { try { this.rc.send(str); } catch (e) { /* closing */ } } }
  // positions are only worth sending fresh: when the line is backed up, skip a beat
  f(buf) { if (this.uc?.readyState === 'open' && this.uc.bufferedAmount < 32768) { try { this.uc.send(buf); } catch (e) { /* closing */ } } }
  close() {
    if (this.dead) return;
    this.dead = true; this.up = false; clearTimeout(this.timer); clearTimeout(this.dropT);
    try { this.pc.close(); } catch (e) { /* closed */ }
    if (this.added) this.link._pathDown(this, true); else this.onfail?.();
  }
}

// ------------------------------------------------------------------ path: our relay server
// One WebSocket per browser (see tools/relay/worker/hub.js for the wire). It comes back by itself
// after a drop (same key, so the same place in the room) for up to 20 s.
class RelaySocket {
  constructor(base, code, role) {
    this.url = `${base}/r/${code}?role=${role}&key=${rnd(16)}&v=1`; this.role = role; this.paths = new Map();
    this.dead = false; this.up = false; this.away = false; this.wait = 500; this.dropAt = 0; this.onpeer = null; this.onend = null;
    this.ready = new Promise((ok, fail) => { this._ok = ok; this._fail = fail; });
    this.ready.catch(() => {});
    this.firstT = setTimeout(() => this._end('offline'), 8000);
    this._connect();
    this.beat = setInterval(() => {
      const ws = this.ws; if (ws?.readyState !== 1) return;
      if (now() - this.lastRx > 15000) { dbg('relay silent: reconnecting'); try { ws.close(); } catch (e) { /* closed */ } this._lost(ws); return; }
      ws.send('ping');
    }, 5000);
  }
  _connect() {
    if (this.dead) return;
    let ws;
    try { ws = this.ws = new WebSocket(this.url); } catch (e) { this._lost(null); return; }
    ws.binaryType = 'arraybuffer'; this.lastRx = now();
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.lastRx = now();
      const d = ev.data;
      if (typeof d !== 'string') { if (d.byteLength > 1) this.paths.get(new Uint8Array(d)[0])?._fin(d.slice(1)); return; }
      if (d === 'pong') return;
      if (d[0] === '{') { let m; try { m = JSON.parse(d); } catch (e) { return; } this._ctl(m); return; }
      const c = d.indexOf(':'); if (c < 1) return;
      this.paths.get(+d.slice(0, c))?._rin(d.slice(c + 1));
    };
    ws.onclose = () => this._lost(ws);
  }
  _ctl(m) {
    dbg('relay >', m.op, m.id ?? m.why ?? '');
    if (m.op === 'ok') {
      this.id = m.id; this.up = true; this.dropAt = 0; this.wait = 500; clearTimeout(this.firstT); this._ok();
      if (this.role === 'join') this.paths.get(0)?._set(true);
    } else if (m.op === 'err') this._end(m.why || 'offline');
    else if (m.op === 'join') this.onpeer?.(m.id);
    else if (m.op === 'leave') { const p = this.paths.get(m.id); this.paths.delete(m.id); p?._kill(); }
    else if (m.op === 'away') { this.away = true; this.paths.get(0)?._set(false); }
    else if (m.op === 'back') { this.away = false; this.paths.get(0)?._set(true); }
  }
  _lost(ws) {
    if (this.dead || (ws && this.ws !== ws)) return;
    this.ws = null; this.up = false;
    for (const p of this.paths.values()) p._set(false);
    if (!this.dropAt) this.dropAt = now();
    if (this.id == null) { this.retryT = setTimeout(() => this._connect(), 1000); return; } // (never in: firstT ends it)
    if (now() - this.dropAt > 20000) { this._end('offline'); return; }
    dbg('relay lost: reconnecting in', this.wait, 'ms');
    this.retryT = setTimeout(() => this._connect(), this.wait); this.wait = Math.min(this.wait * 2, 4000);
  }
  _end(why) {
    if (this.dead) return;
    this.dead = true; this.up = false; clearTimeout(this.firstT); clearTimeout(this.retryT); clearInterval(this.beat);
    dbg('relay ended:', why);
    const ws = this.ws; this.ws = null; try { ws?.close(); } catch (e) { /* closed */ }
    this._fail(new Error(why));
    for (const p of [...this.paths.values()]) p._kill();
    this.paths.clear();
    this.onend?.(why);
  }
  sendR(id, str) { const ws = this.ws; if (this.up && ws?.readyState === 1) ws.send(`${id}:${str}`); }
  sendF(id, buf) {
    const ws = this.ws;
    if (!this.up || ws?.readyState !== 1 || ws.bufferedAmount > 65536) return; // (backed up: skip a beat)
    const u = new Uint8Array(buf.byteLength + 1); u[0] = id; u.set(new Uint8Array(buf), 1); ws.send(u);
  }
  close() { this._end('closed'); }
}
class RelayPath {
  constructor(sock, id) { this.kind = 'relay'; this.sock = sock; this.id = id; this.up = false; this.dead = false; this.link = null; }
  _set(up) { if (this.dead || up === this.up) return; this.up = up; if (up) this.link?._pathUp(this); else this.link?._pathDown(this, false); }
  _kill() { if (this.dead) return; this.dead = true; this.up = false; this.link?._pathDown(this, true); }
  _rin(s) { this.link?._rin(s); }
  _fin(b) { this.link?._fin(b); }
  r(str) { this.sock.sendR(this.id, str); }
  f(buf) { this.sock.sendF(this.id, buf); }
  close() { this.dead = true; this.up = false; if (this.sock.role === 'join') this.sock.close(); else this.sock.paths.delete(this.id); }
}

// ------------------------------------------------------------------ path: the meeting points
// Game data carried, encrypted, by the public meeting points that can carry it (MQTT brokers and the
// tracker). Reliable messages go over every one of them (the link drops the copies); positions go
// over the one with the quickest round trip, at most 15 times a second, to stay a light load on a
// free public service.
class MeshPath {
  constructor(meet, dst) {
    this.kind = 'mesh'; this.meet = meet; this.dst = dst; this.up = false; this.dead = false; this.rtt = {}; this.lastF = 0; this.link = null;
    this.pingT = setInterval(() => { if (this.up) for (const n of meet.carriers()) meet.sendVia(n, 'MPING', dst, { t: now(), n }); }, 2000);
  }
  _heard() { if (this.up || this.dead) return; this.up = true; this.link?._pathUp(this); }
  _pong(p) { if (p && typeof p.t === 'number' && typeof p.n === 'string') { const r = now() - p.t, o = this.rtt[p.n]; this.rtt[p.n] = o == null ? r : o * 0.7 + r * 0.3; } }
  via() { const c = this.meet.carriers(); let b = c[0], br = Infinity; for (const n of c) { const r = this.rtt[n]; if (r != null && r < br) { br = r; b = n; } } return b; }
  r(str) { this.meet.send('DATA', this.dst, str); }
  f(buf) {
    const t = now(); if (t - this.lastF < 62) return;
    const n = this.via(); if (!n) return;
    this.lastF = t; this.meet.sendVia(n, 'FAST', this.dst, b64(new Uint8Array(buf)));
  }
  close() { this.dead = true; this.up = false; clearInterval(this.pingT); }
}
// what the meeting points hand over for one peer, routed to its link
function meshIn(meet, find) {
  meet.on.DATA = (src, s) => { const h = find(src); if (h && typeof s === 'string') { h.mesh._heard(); h._rin(s); } };
  meet.on.FAST = (src, s) => { const h = find(src); if (h && typeof s === 'string') { try { const u = unb64(s); h._fin(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); } catch (e) { /* not ours */ } } };
  meet.on.MPING = (src, p, via) => { if (find(src)) meet.sendVia(via, 'MPONG', src, p); };
  meet.on.MPONG = (src, p) => find(src)?.mesh._pong(p);
}

// The meeting points only pass on candidates shaped exactly like the PeerJS client's, so ours are.
function trickle(pc, meet, peer, connectionId) {
  pc.onicecandidate = (ev) => {
    const c = ev.candidate;
    if (c && c.candidate) meet.send('CANDIDATE', peer, { candidate: { candidate: c.candidate, sdpMLineIndex: c.sdpMLineIndex, sdpMid: c.sdpMid }, type: 'data', connectionId });
  };
}

// ------------------------------------------------------------------ host
// Host side through the meeting points: players' offers and mesh hellos. onlink(link) is called for
// each player whose link has opened.
const MAX_PEERS = 32;
async function meetHost(code, onlink) {
  let meet = null;
  for (let tries = 0; tries < 4 && !meet; tries++) {
    const m = new Meet(PREFIX + code, code, true);
    try { await m.ready; meet = m; } catch (e) { m.close(); if (e.message !== 'taken') throw e; code = newCode(); }
  }
  if (!meet) throw new Error('offline');
  const peers = new Map();
  const get = (src, make) => {
    let h = peers.get(src);
    if ((h && !h.closed) || !make) return h && !h.closed ? h : null;
    // (anyone who knows the room code can say hello under any number of names: each would be a
    // link, with timers and perhaps a WebRTC connection. A room holds 12; the rest wait.)
    if (peers.size >= MAX_PEERS) return null;
    h = new Hybrid('player ' + src.slice(-4), { signal: 'meet' });
    h.mesh = h.add(new MeshPath(meet, src)); h.rtc = null; h.pend = [];
    peers.set(src, h);
    h.onopen = () => onlink(h);
    h.also(() => { if (peers.get(src) === h) peers.delete(src); h.mesh.close(); });
    // nothing came of it: no reply on the meeting points and no direct connection
    const t = setTimeout(() => { if (!h.open) h.close(true); }, 30000);
    h.also(() => clearTimeout(t));
    return h;
  };
  meshIn(meet, (src) => get(src, false));
  meet.on.MHI = (src) => { const h = get(src, true); if (!h) return; h.mesh._heard(); meet.send('MHI', src, {}); };
  meet.on.OFFER = async (src, p) => {
    if (!rtcOk() || !p?.sdp) return;
    if (TURN) await turn();
    const h = get(src, true);
    if (!h || h.rtc || h.paths.some((x) => x.kind === 'direct')) return;
    let pc; try { pc = new RTCPeerConnection(iceConfig()); } catch (e) { return; }
    const path = h.rtc = new RtcPath(pc, h);
    path.onfail = () => { if (h.rtc === path) h.rtc = null; if (!h.best && !h.mesh.up) h.close(true); };
    h.also(() => path.close());
    pc.ondatachannel = (ev) => path.channel(ev.channel);
    trickle(pc, meet, src, p.connectionId);
    try {
      await pc.setRemoteDescription(p.sdp);
      for (const c of h.pend.splice(0)) pc.addIceCandidate(c).catch(() => {});
      h.pend = null;
      await pc.setLocalDescription(await pc.createAnswer());
      meet.send('ANSWER', src, { sdp: desc(pc.localDescription), type: 'data', connectionId: p.connectionId, browser: 'chrome' });
    } catch (e) { path.close(); }
  };
  meet.on.CANDIDATE = (src, p) => {
    const h = get(src, false); if (!h?.rtc || !p?.candidate) return;
    if (h.pend) h.pend.push(p.candidate); else h.rtc.pc.addIceCandidate(p.candidate).catch(() => {});
  };
  // (a meeting point dropping out does not hurt players who are already connected; Meet reconnects
  // so that late arrivals can still find the room)
  return { code, close() { meet.close(); for (const h of peers.values()) h.close(); } };
}

// Host side through the relay server.
function relayServe(sock, onlink) {
  sock.onpeer = (id) => {
    const had = sock.paths.get(id);
    if (had) { had._set(true); return; }
    const path = new RelayPath(sock, id), h = new Hybrid('player ' + id, { signal: 'ctl' });
    sock.paths.set(id, path);
    h.onopen = () => onlink(h);
    h.add(path);
    h.also(() => { if (sock.paths.get(id) === path) sock.paths.delete(id); });
    path._set(true);
  };
}

async function netHost(code, onlink) {
  if (TURN) await turn();
  const base = relayUrl();
  for (let tries = 0; tries < 4; tries++) {
    let sock = null;
    if (base) {
      sock = new RelaySocket(base, code, 'host');
      try { await sock.ready; } catch (e) { sock = null; if (e.message === 'taken') { code = newCode(); continue; } dbg('relay server unreachable (' + e.message + '): meeting points only'); }
    }
    if (sock) {
      relayServe(sock, onlink); lastRelay = sock;
      // the meeting points as well, for players whose network cannot reach the relay server
      let meet = null, closed = false;
      meetHost(code, onlink).then((m) => { if (closed) m.close(); else meet = m; }, () => {});
      return { code, close() { closed = true; sock.close(); meet?.close(); } };
    }
    try { return await meetHost(code, onlink); } catch (e) { if (e.message !== 'taken') throw e; code = newCode(); }
  }
  throw new Error('offline');
}

// ------------------------------------------------------------------ player
async function relayJoin(base, code) {
  const sock = new RelaySocket(base, code, 'join'), path = new RelayPath(sock, 0), h = new Hybrid('host', { offerer: true, signal: 'ctl' });
  sock.paths.set(0, path); h.add(path);
  h.also(() => sock.close());
  lastRelay = sock;
  try { await sock.ready; } catch (e) { h.close(true); throw e; }
  return h;
}

// Through the meeting points: a direct connection if one can be made, and the meeting points
// themselves carrying the game if not. The link is handed over as soon as the direct connection
// opens, or a few seconds after the meeting-point path does if the direct one is slow or failing.
async function meetJoin(code) {
  if (TURN) await turn();
  return new Promise((ok, fail) => {
    const me = PREFIX + rnd(12).toLowerCase(), host = PREFIX + code, connId = 'dc_' + rnd(10).toLowerCase();
    const meet = new Meet(me, code, false), h = new Hybrid('host', { signal: 'meet' });
    const mesh = h.mesh = h.add(new MeshPath(meet, host));
    h.also(() => { mesh.close(); meet.close(); });
    let done = false, direct = rtcOk() ? 'trying' : 'no', pend = [], pc = null, hi = null, grace = null;
    const end = (err) => {
      if (done) return;
      done = true; clearTimeout(timer); clearTimeout(grace); clearInterval(hi);
      if (err) { h.close(true); fail(err); } else { dbg('joined via', h.kind); ok(h); }
    };
    const timer = setTimeout(() => end(new Error(meet.carriers().length || direct !== 'no' ? 'timeout' : 'blocked')), 25000);
    h.onkind = (k) => {
      if (k === 'direct' || (k === 'mesh' && direct === 'failed')) end();
      else if (k === 'mesh' && !grace) grace = setTimeout(() => end(), direct === 'trying' ? 5000 : 0);
    };
    meshIn(meet, (src) => (src === host ? h : null));
    meet.on.MHI = (src) => { if (src === host) mesh._heard(); };
    // (the answer comes once per meeting point, and the copies are not always identical: only the
    // first is used. Applying a second one used to fail the direct connection about half the time.)
    let answered = false;
    meet.on.ANSWER = async (src, p) => {
      if (src !== host || !p?.sdp || !pc || answered) return;
      answered = true;
      try { await pc.setRemoteDescription(p.sdp); for (const c of pend) pc.addIceCandidate(c).catch(() => {}); pend = null; } catch (e) { dbg('answer refused', e?.message); h.rtc?.close(); }
    };
    meet.on.CANDIDATE = (src, p) => { if (src !== host || !p?.candidate || !pc) return; if (pend) pend.push(p.candidate); else pc.addIceCandidate(p.candidate).catch(() => {}); };
    meet.on.EXPIRE = () => end(new Error('noroom')); // nobody is listening on that code
    meet.on.LEAVE = () => end(new Error('noroom'));
    meet.ready.then(async () => {
      const hello = () => { if (!mesh.up) meet.send('MHI', host, {}); };
      hello(); hi = setInterval(hello, 1000);
      if (direct === 'no') return;
      pc = new RTCPeerConnection(iceConfig());
      const path = h.rtc = new RtcPath(pc, h);
      path.onfail = () => { direct = 'failed'; dbg('direct connection failed'); if (mesh.up) end(); };
      h.also(() => path.close());
      path.channel(pc.createDataChannel('r'));
      path.channel(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
      trickle(pc, meet, host, connId);
      await pc.setLocalDescription(await pc.createOffer());
      meet.send('OFFER', host, { sdp: desc(pc.localDescription), type: 'data', connectionId: connId, label: connId, reliable: false, serialization: 'binary', browser: 'chrome' });
    }).catch((e) => end(e instanceof Error ? e : new Error('offline')));
  });
}

async function netJoin(code) {
  const base = relayUrl();
  let why = '';
  if (base) {
    try { return await relayJoin(base, code); } catch (e) {
      if (e.message === 'full') throw e;
      why = e.message;
      dbg('relay server: ' + why + ': trying the meeting points');
    }
  }
  try { return await meetJoin(code); } catch (e) {
    // the relay server knew the room was not there and the meeting points could not be asked
    if (why === 'noroom' && e.message === 'offline') throw new Error('noroom');
    throw e;
  }
}

// ------------------------------------------------------------------ same-browser test transport
class TabLink extends Link {
  constructor(bc, me, peer) { super(); this.bc = bc; this.me = me; this.peer = peer; this.kind = 'local'; this._up(); }
  send(obj) { if (this.open) this.bc.postMessage({ to: this.peer, from: this.me, k: 'r', d: obj }); }
  fast(buf) { if (this.open) this.bc.postMessage({ to: this.peer, from: this.me, k: 'u', d: buf }); }
  close() { if (this.open) this.bc.postMessage({ to: this.peer, from: this.me, k: 'bye' }); this._down(); }
  _in(m) { if (!this.open) return; if (m.k === 'r') this._msg(m.d); else if (m.k === 'u') this.onfast?.(m.d); else if (m.k === 'bye') this._down(); }
}

function tabHost(code, onlink) {
  const bc = new BroadcastChannel('agp-room-' + code), links = new Map();
  bc.onmessage = (ev) => {
    const m = ev.data;
    if (!m || m.to !== 'host') return;
    if (m.k === 'join') { const l = new TabLink(bc, 'host', m.from); links.set(m.from, l); bc.postMessage({ to: m.from, from: 'host', k: 'ok' }); onlink(l); }
    else links.get(m.from)?._in(m);
  };
  const close = () => {
    removeEventListener('pagehide', close);
    for (const link of links.values()) link.close();
    links.clear();
    bc.close();
  };
  addEventListener('pagehide', close);
  return { code, close };
}

function tabJoin(code) {
  return new Promise((ok, fail) => {
    const bc = new BroadcastChannel('agp-room-' + code), me = 'p' + rnd(8);
    let link = null;
    const timer = setTimeout(() => { bc.close(); fail(new Error('noroom')); }, 2500);
    bc.onmessage = (ev) => {
      const m = ev.data;
      if (!m || m.to !== me) return;
      if (m.k === 'ok') { clearTimeout(timer); link = new TabLink(bc, me, 'host'); ok(link); } else link?._in(m);
    };
    addEventListener('pagehide', () => link?.close());
    bc.postMessage({ to: 'host', from: me, k: 'join' });
  });
}


// ------------------------------------------------------------------ public
let lastRelay = null;
// for the lobby: is there a relay server, and is this page connected to it
export const relayStatus = () => ({ configured: !!relayUrl(), up: !!lastRelay?.up && !lastRelay.dead });
// for the invite link: the page's own ?relay=, but only if rooms here really use it (one the player
// has not agreed to is not passed on to friends)
export const relayParam = () => { const q = relayQ(); return q === 'off' || (wsUrl(q) && relayUrl() === wsUrl(q)) ? q : ''; };
// A browser needs WebSockets for any of this (every current one has them); WebRTC is a bonus.
export const supported = () => (local() ? typeof BroadcastChannel !== 'undefined' : typeof WebSocket !== 'undefined');
export const hostRoom = (code, onlink) => (local() ? Promise.resolve(tabHost(code, onlink)) : netHost(code, onlink));
export const joinRoom = (code) => (local() ? tabJoin(code) : netJoin(code));
