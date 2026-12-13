// Connections between players. The room's host is the hub: every other player holds one
// peer-to-peer WebRTC link to the host, with two data channels:
//   reliable   (ordered JSON)             lobby, race start, timing data
//   fast       (unordered, never resent)  car positions, 30 times a second
// Browsers need a meeting point to find each other. That is the only thing a server is used for:
// it passes the connection offer and answer between two browsers and then drops out. No game data
// goes through it. Five public ones of three different kinds are used at once (see POINTS), because
// any one of them can be down or refusing connections for an hour at a time: a room works as long
// as host and player can both reach the same one.
// For tests there is a second transport that only reaches other tabs of the same browser
// (BroadcastChannel, ?net=local): no network involved at all.
const BROKER = 'wss://0.peerjs.com/peerjs?key=peerjs';
// Raise this and the number in version.json together with every change that players must have:
// a page still running an older build fetches itself afresh when the lobby opens.
export const BUILD = 3;
// STUN servers tell a browser its public address so two players can connect directly.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }] };
// Two players who are both behind strict firewalls (many school and office networks) cannot
// connect directly: their traffic has to pass through a relay (TURN) server. No free public one
// exists, so the game ships without one. To add one, set RELAY to the address of a small service
// of your own that answers with { "iceServers": [{ "urls": "turn:…", "username": "…", "credential": "…" }] }
// (see tools/relay/README.md). The credentials are short-lived, so they are asked for again
// every few minutes; if the service does not answer, the game carries on with direct connections.
const RELAY = '';
let relayAt = -1e9;
async function relay() {
  if (!RELAY || performance.now() - relayAt < 5 * 60e3) return;
  relayAt = performance.now();
  try {
    const got = await (await fetch(RELAY, { signal: AbortSignal.timeout(4000) })).json();
    const list = (Array.isArray(got) ? got : got?.iceServers) || [];
    const ok = list.filter((x) => x && (typeof x.urls === 'string' || Array.isArray(x.urls)));
    if (ok.length) ICE.iceServers = [...ICE.iceServers.filter((x) => !x.relay), ...ok.map((x) => ({ urls: x.urls, username: x.username, credential: x.credential, relay: true }))];
  } catch (e) { relayAt = performance.now() - 4.5 * 60e3; /* try again in half a minute */ }
}
// (the browser rejects entries with fields it does not know)
const iceConfig = () => ({ iceServers: ICE.iceServers.map(({ urls, username, credential }) => (username ? { urls, username, credential } : { urls })) });
const PREFIX = 'agp1-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const rnd = (n) => Array.from({ length: n }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
export const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const newCode = () => rnd(5);
const local = () => new URLSearchParams(location.search).get('net') === 'local';
// ?netdebug=1 logs each step of making a connection to the browser console
const dbg = (...a) => { if (/[?&]netdebug=1/.test(location.search)) console.log('[net]', ...a); };

// One connected player, as seen from this machine.
class Link {
  constructor() { this.open = false; this._onmsg = null; this.inbox = []; this.onfast = null; this.onclose = null; this.closed = false; }
  // A message can arrive before anyone is listening (the other side's link can be ready a moment
  // before ours is handed over): it is kept and delivered as soon as a listener is set.
  get onmsg() { return this._onmsg; }
  set onmsg(f) { this._onmsg = f; while (f && this._onmsg === f && this.inbox.length) f(this.inbox.shift()); }
  _msg(m) { if (this._onmsg) this._onmsg(m); else if (this.inbox.length < 200) this.inbox.push(m); }
  _up() { this.open = true; }
  _down() { if (this.closed) return; this.closed = true; this.open = false; this.onclose?.(); }
}

// ------------------------------------------------------------------ WebRTC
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
        dbg('broker >', m.type, m.src || '');
        if (m.type === 'OPEN') { clearTimeout(timer); this.beat = setInterval(() => { if (ws.readyState === 1) ws.send('{"type":"HEARTBEAT"}'); }, 5000); ok(); }
        else if (m.type === 'ID-TAKEN') { clearTimeout(timer); fail(new Error('taken')); }
        else if (m.type === 'ERROR' || m.type === 'INVALID-KEY') { clearTimeout(timer); fail(new Error('offline')); }
        else this.on[m.type]?.(m.src, m.payload);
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
    this.name = name; this.id = id; this.on = {}; this.dead = false; this.opened = false; this.unique = unique; this.token = rnd(10);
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
      const m = await this.box.open(bytes); if (!m || this.dead) return;
      dbg(this.name, '>', m.type, m.src || '');
      if (m.type === 'WHO') { if (this.opened && this.unique && m.src !== this.token) this._publish(this.id, { type: 'HERE', src: this.token }); }
      else if (m.type === 'HERE') { if (!this.opened && m.src !== this.token) this._no('taken'); }
      else if (this.opened && m.src) { this.heard.add(m.src); this.on[m.type]?.(m.src, m.payload); }
    }).catch(() => {});
  }
  _publish(dst, obj) {
    this.tx = this.tx.then(async () => { const data = await this.box.seal(obj); if (this.ws?.readyState === 1) await this._out(dst, data); }).catch(() => {});
  }
  send(type, dst, payload) {
    dbg(this.name, '<', type, dst);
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
  constructor(name, url, id, room, unique) { super(name, url, id, room, unique, 'mqtt'); }
  _hello() { this.ws.send(mqttPacket(0x10, mstr('MQTT'), [4, 2, 0, 30], mstr('agp' + rnd(16)))); }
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
  ['emqx', (id, room, host) => new MqttBroker('emqx', 'wss://broker.emqx.io:8084/mqtt', id, room, host)],
  ['hivemq', (id, room, host) => new MqttBroker('hivemq', 'wss://broker.hivemq.com:8884/mqtt', id, room, host)],
  ['mosquitto', (id, room, host) => new MqttBroker('mosquitto', 'wss://test.mosquitto.org:8081/', id, room, host)],
  // (not every tracker will do: tracker.webtorrent.dev only passes on answers to offers it has seen)
  ['tracker', (id, room) => new TrackerBroker('tracker', 'wss://tracker.openwebtorrent.com/', id, room)],
];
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
      this.heard.add(src);
      const key = type + src + JSON.stringify(p); // the same message arrives once per meeting point
      if (this.seen.has(key)) return;
      this.seen.add(key); if (this.seen.size > 2000) this.seen.clear();
      this.on[type]?.(src, p);
    };
    const lost = (src) => {
      if (this.heard.has(src)) return;
      if (!this.gone.has(src)) this.gone.set(src, new Set());
      this.gone.get(src).add(part); this._expire(src);
    };
    b.on = { OFFER: pass('OFFER'), ANSWER: pass('ANSWER'), CANDIDATE: pass('CANDIDATE'), EXPIRE: lost, LEAVE: lost,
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
    this.log.push([performance.now(), type, dst, payload]); if (this.log.length > 80) this.log.shift();
    for (const p of this.parts) if (p.open) p.b.send(type, dst, payload);
  }
  close() { this.dead = true; clearTimeout(this.graceT); for (const p of this.parts) { clearTimeout(p.timer); p.b?.close(); } }
}

class RtcLink extends Link {
  constructor(pc) {
    super();
    this.pc = pc; this.r = null; this.u = null;
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      dbg('connection', s);
      if (s === 'failed' || s === 'closed') this._down();
      // a dropped connection sometimes recovers by itself: give it a few seconds
      if (s === 'disconnected') { clearTimeout(this.dropT); this.dropT = setTimeout(() => { if (pc.connectionState !== 'connected') this.close(); }, 6000); }
    };
  }
  _channel(ch) {
    ch.binaryType = 'arraybuffer';
    if (ch.label === 'r') { this.r = ch; ch.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } this._msg(m); }; ch.onclose = () => this._down(); }
    else { this.u = ch; ch.onmessage = (ev) => { if (ev.data instanceof ArrayBuffer) this.onfast?.(ev.data); }; }
    dbg('channel', ch.label, ch.readyState);
    const up = () => { if (this.r?.readyState === 'open' && this.u?.readyState === 'open' && !this.open) { dbg('link open'); this._up(); this.onopen?.(); } };
    ch.onopen = up; up();
  }
  send(obj) { if (this.r?.readyState === 'open') { try { this.r.send(JSON.stringify(obj)); } catch (e) { /* closing */ } } }
  // positions are only worth sending fresh: when the line is backed up, skip a beat
  fast(buf) { if (this.u?.readyState === 'open' && this.u.bufferedAmount < 32768) { try { this.u.send(buf); } catch (e) { /* closing */ } } }
  close() { clearTimeout(this.dropT); try { this.pc.close(); } catch (e) { /* closed */ } this._down(); }
}

// The broker only passes on messages shaped exactly like the PeerJS client's own, so ours are.
function trickle(pc, broker, peer, connectionId) {
  pc.onicecandidate = (ev) => {
    const c = ev.candidate;
    if (c && c.candidate) broker.send('CANDIDATE', peer, { candidate: { candidate: c.candidate, sdpMLineIndex: c.sdpMLineIndex, sdpMid: c.sdpMid }, type: 'data', connectionId });
  };
}
const desc = (d) => ({ type: d.type, sdp: d.sdp });

// Host side: listen on the room code for players' offers. onlink(link) is called for each player
// whose channels have opened. Returns { code, close() }.
async function rtcHost(code, onlink) {
  let broker = null;
  for (let tries = 0; tries < 4 && !broker; tries++) {
    const b = new Meet(PREFIX + code, code, true);
    try { await b.ready; broker = b; } catch (e) { b.close(); if (e.message !== 'taken') throw e; code = newCode(); }
  }
  if (!broker) throw new Error('offline');
  const peers = new Map();
  broker.on.OFFER = async (src, p) => {
    await relay();
    if (!p?.sdp || peers.has(src)) return;
    const pc = new RTCPeerConnection(iceConfig()), link = new RtcLink(pc);
    peers.set(src, { pc, pending: [] });
    link.onopen = () => onlink(link);
    const gone = link._down.bind(link); link._down = () => { peers.delete(src); gone(); };
    pc.ondatachannel = (ev) => link._channel(ev.channel);
    trickle(pc, broker, src, p.connectionId);
    try {
      await pc.setRemoteDescription(p.sdp);
      const st = peers.get(src); if (st) { for (const c of st.pending) pc.addIceCandidate(c).catch(() => {}); st.pending = null; }
      await pc.setLocalDescription(await pc.createAnswer());
      broker.send('ANSWER', src, { sdp: desc(pc.localDescription), type: 'data', connectionId: p.connectionId, browser: 'chrome' });
    } catch (e) { link.close(); }
  };
  broker.on.CANDIDATE = (src, p) => {
    const st = peers.get(src); if (!st || !p?.candidate) return;
    if (st.pending) st.pending.push(p.candidate); else st.pc.addIceCandidate(p.candidate).catch(() => {});
  };
  // (a meeting point dropping out does not hurt players who are already connected; Meet reconnects
  // so that late arrivals can still find the room)
  const api = { code, closed: false, close() { api.closed = true; broker.close(); } };
  return api;
}

// Player side: connect to the room's host. Resolves with the open link.
async function rtcJoin(code) {
  await relay();
  return new Promise((ok, fail) => {
    const me = PREFIX + rnd(12).toLowerCase(), host = PREFIX + code, connId = 'dc_' + rnd(10).toLowerCase();
    const broker = new Meet(me, code, false);
    const pc = new RTCPeerConnection(iceConfig()), link = new RtcLink(pc);
    let done = false, pending = [];
    const end = (err) => { if (done) return; done = true; clearTimeout(timer); broker.close(); if (err) { try { pc.close(); } catch (e) { /* closed */ } fail(err); } else ok(link); };
    const timer = setTimeout(() => end(new Error('timeout')), 25000);
    link.onopen = () => end();
    link.onclose = () => end(new Error('blocked'));
    broker.on.ANSWER = async (src, p) => {
      if (src !== host || !p?.sdp || pc.remoteDescription) return;
      try { await pc.setRemoteDescription(p.sdp); for (const c of pending) pc.addIceCandidate(c).catch(() => {}); pending = null; } catch (e) { end(new Error('blocked')); }
    };
    broker.on.CANDIDATE = (src, p) => { if (src !== host || !p?.candidate) return; if (pending) pending.push(p.candidate); else pc.addIceCandidate(p.candidate).catch(() => {}); };
    broker.on.EXPIRE = () => end(new Error('noroom')); // nobody is listening on that code
    broker.on.LEAVE = () => end(new Error('noroom'));
    broker.ready.then(async () => {
      link._channel(pc.createDataChannel('r'));
      link._channel(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
      trickle(pc, broker, host, connId);
      await pc.setLocalDescription(await pc.createOffer());
      broker.send('OFFER', host, { sdp: desc(pc.localDescription), type: 'data', connectionId: connId, label: connId, reliable: false, serialization: 'binary', browser: 'chrome' });
    }).catch((e) => end(e instanceof Error ? e : new Error('offline')));
  });
}

// ------------------------------------------------------------------ same-browser test transport
class TabLink extends Link {
  constructor(bc, me, peer) { super(); this.bc = bc; this.me = me; this.peer = peer; this._up(); }
  send(obj) { if (this.open) this.bc.postMessage({ to: this.peer, from: this.me, k: 'r', d: obj }); }
  fast(buf) { if (this.open) this.bc.postMessage({ to: this.peer, from: this.me, k: 'u', d: buf }); }
  close() { if (this.open) this.bc.postMessage({ to: this.peer, from: this.me, k: 'bye' }); this._down(); }
  _in(m) { if (!this.open) return; if (m.k === 'r') this._msg(m.d); else if (m.k === 'u') this.onfast?.(m.d); else if (m.k === 'bye') this._down(); }
}

function tabHost(code, onlink) {
  const bc = new BroadcastChannel('agp-room-' + code), links = new Map();
  bc.onmessage = (ev) => {
    const m = ev.data;
    if (m.to !== 'host') return;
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
      if (m.to !== me) return;
      if (m.k === 'ok') { clearTimeout(timer); link = new TabLink(bc, me, 'host'); ok(link); } else link?._in(m);
    };
    addEventListener('pagehide', () => link?.close());
    bc.postMessage({ to: 'host', from: me, k: 'join' });
  });
}

// ------------------------------------------------------------------ public
export const supported = () => (local() ? typeof BroadcastChannel !== 'undefined' : typeof RTCPeerConnection !== 'undefined' && typeof WebSocket !== 'undefined');
export const hostRoom = (code, onlink) => (local() ? Promise.resolve(tabHost(code, onlink)) : rtcHost(code, onlink));
export const joinRoom = (code) => (local() ? tabJoin(code) : rtcJoin(code));
