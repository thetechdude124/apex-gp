// One room on the relay: the rules, written once and used by both the Cloudflare Worker (worker.js)
// and the local test server (../local.mjs). The host claims a room code; players join it; the
// relay passes messages between the host and each player and nothing else (players never hear
// each other directly, as with the peer-to-peer links: the host is the hub).
//
// Wire (all frames on one WebSocket per browser):
//   text  "{…}"          control, between the relay and a browser (see OPS below)
//   text  "<id>:<data>"  a reliable message. The host writes the player's id it is for; a player
//                        always writes 0. Each side receives it with the SENDER's id in front.
//   binary [id][data]    a fast message (car positions), same addressing in the first byte
//   text  "ping"         answered "pong" (keeps the connection and NAT mappings alive)
//
// Control from the relay:
//   {"op":"ok","id":N}            in the room; N is your id (the host is 0)
//   {"op":"err","why":W}          W: taken | noroom | full | version | bad | rate; the socket closes
//   {"op":"join","id":N}          (to the host) player N is connected
//   {"op":"leave","id":N}         (to the host) player N has gone for good
//   {"op":"away"} / {"op":"back"} (to players) the host's connection dropped / came back
//   {"op":"err","why":"gone"}     (to players) the host has gone for good; the socket closes
// A browser that drops can come back with the same key within GRACE ms and keeps its id; nobody
// is told it left unless it does not.
export const VERSION = 1;
export const MAX_PLAYERS = 12;     // keep equal to MAX_PLAYERS in src/net/session.js
export const GRACE = 20000;
export const MAX_FRAME = 16384;    // bytes
// messages a second, per connection: the host sends each player its own position packet 30 times
// a second, so its budget grows with the room. A burst of up to BURST seconds' worth is allowed (a
// browser that comes back after a drop sends everything that was not acknowledged at once).
const RATE = (role) => (role === 'host' ? 45 * MAX_PLAYERS + 60 : 150);
const BURST = 5;
const MAX_ID = 250;                // a player's id is one byte on the wire (and at most three digits)
// (kept by key, not by connection: closing and opening again does not earn a fresh burst. Forgotten
// if the room sleeps, which only happens when it is quiet anyway.)
const bucketsOf = (room) => room.buckets || (room.buckets = new Map());
// keys come from the address of the request: "constructor" is a legal one, and must not find
// Object.prototype's
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);

const ctl = (sock, obj) => { try { sock.send(JSON.stringify(obj)); } catch (e) { /* closed */ } };
const fail = (sock, why) => { ctl(sock, { op: 'err', why }); try { sock.close(4000, why); } catch (e) { /* closed */ } };

// `room` is the adapter: sockets() -> live sockets, meta(sock)/setMeta(sock, m), and a small
// persistent store get(k)/put(k, v) plus setAlarm(at) and now().
export async function open(room, sock, q) {
  const role = q.role === 'host' ? 'host' : 'join', key = String(q.key || '');
  if (+q.v !== VERSION) return fail(sock, 'version');
  if (!/^[A-Za-z0-9]{8,32}$/.test(key)) return fail(sock, 'bad');
  const live = room.sockets().filter((s) => s !== sock);
  const host = live.find((s) => room.meta(s)?.role === 'host');
  const pend = (await room.get('pend')) || {};
  if (role === 'host') {
    const was = await room.get('host');
    if (host && room.meta(host).key !== key) return fail(sock, 'taken');
    if (!host && was && was !== key && own(pend, was)) return fail(sock, 'taken'); // the host is only away
    if (host) { room.setMeta(host, { ...room.meta(host), replaced: true }); try { host.close(4001, 'replaced'); } catch (e) { /* closed */ } }
    room.setMeta(sock, { role: 'host', key, id: 0 });
    delete pend[key];
    await room.put('host', key); await room.put('pend', pend);
    ctl(sock, { op: 'ok', id: 0 });
    // (players are only here without a host when it is coming back after a drop)
    for (const s of live) if (room.meta(s)?.role === 'join') { ctl(s, { op: 'back' }); ctl(sock, { op: 'join', id: room.meta(s).id }); }
    return;
  }
  const hostKey = await room.get('host');
  if (!host && !(hostKey && own(pend, hostKey))) return fail(sock, 'noroom');
  if (key === hostKey) return fail(sock, 'bad'); // (a player's connection must not stand in for the host's)
  const ids = (await room.get('ids')) || {};
  let id = own(ids, key);
  const same = live.find((s) => room.meta(s)?.role === 'join' && room.meta(s).key === key);
  if (same) { room.setMeta(same, { ...room.meta(same), replaced: true }); try { same.close(4001, 'replaced'); } catch (e) { /* closed */ } }
  if (id == null) {
    const players = new Set(live.filter((s) => room.meta(s)?.role === 'join').map((s) => room.meta(s).id));
    for (const k of Object.keys(pend)) if (k !== hostKey && own(ids, k) != null) players.add(ids[k]);
    if (players.size >= MAX_PLAYERS - 1) return fail(sock, 'full');
    // the next id nobody holds: after MAX_ID the count starts again at 1, and a player who has
    // been in the room since then still has theirs (two players on one id hear each other's messages)
    const held = new Set(Object.values(ids));
    id = (await room.get('next')) || 1;
    for (let n = 0; n < MAX_ID && held.has(id); n++) id = id >= MAX_ID ? 1 : id + 1;
    await room.put('next', id >= MAX_ID ? 1 : id + 1);
    ids[key] = id; await room.put('ids', ids);
  }
  const back = Object.hasOwn(pend, key); delete pend[key]; await room.put('pend', pend);
  room.setMeta(sock, { role: 'join', key, id });
  ctl(sock, { op: 'ok', id });
  if (!host) ctl(sock, { op: 'away' });
  else if (!back && !same) ctl(host, { op: 'join', id });
}

export function message(room, sock, data) {
  const m = room.meta(sock);
  if (!m || m.replaced) return;
  const size = typeof data === 'string' ? data.length : data.byteLength;
  if (size > MAX_FRAME) return fail(sock, 'bad');
  // rate: a leaky bucket per browser
  const now = room.now(), buckets = bucketsOf(room);
  let b = buckets.get(m.key); if (!b) buckets.set(m.key, (b = { n: 0, t: now }));
  b.n = Math.max(0, b.n - (now - b.t) * RATE(m.role) / 1000) + 1; b.t = now;
  if (b.n > RATE(m.role) * BURST) return fail(sock, 'rate');
  const live = room.sockets();
  const find = (id) => live.find((s) => { const x = room.meta(s); return x && !x.replaced && (id === 0 ? x.role === 'host' : x.role === 'join' && x.id === id); });
  if (typeof data === 'string') {
    if (data === 'ping') { try { sock.send('pong'); } catch (e) { /* closed */ } return; }
    if (data[0] === '{') return; // nothing a browser may say to the relay after the handshake
    const c = data.indexOf(':');
    if (c < 1 || c > 3) return;
    const to = m.role === 'host' ? +data.slice(0, c) : 0;
    if (m.role === 'host' && !(to > 0)) return;
    const s = find(to);
    if (s) try { s.send(m.id + data.slice(c)); } catch (e) { /* closed */ }
    return;
  }
  const u8 = new Uint8Array(data);
  if (u8.length < 2) return;
  const to = m.role === 'host' ? u8[0] : 0;
  if (m.role === 'host' && !to) return;
  const s = find(to);
  if (!s) return;
  const out = new Uint8Array(u8.length); out.set(u8); out[0] = m.id;
  try { s.send(out); } catch (e) { /* closed */ }
}

// A connection ended. It is held for GRACE ms in case the same browser comes back.
export async function close(room, sock) {
  const m = room.meta(sock);
  if (!m || m.replaced || m.done) return;
  room.setMeta(sock, { ...m, done: true });
  const pend = (await room.get('pend')) || {};
  pend[m.key] = room.now() + (room.grace ?? GRACE);
  await room.put('pend', pend);
  if (m.role === 'host') for (const s of room.sockets()) if (s !== sock && room.meta(s)?.role === 'join') ctl(s, { op: 'away' });
  // (the alarm is for whoever is due first: setting it for this one would put off everybody who
  // left before, for as long as connections keep dropping)
  await room.setAlarm(Math.min(...Object.values(pend)) + 50);
}

// Whoever did not come back in time has gone: tell the others.
export async function alarm(room) {
  const pend = (await room.get('pend')) || {}, now = room.now(), ids = (await room.get('ids')) || {};
  const hostKey = await room.get('host');
  let next = Infinity, gone = false;
  const live = room.sockets().filter((s) => !room.meta(s)?.replaced && !room.meta(s)?.done);
  for (const [key, at] of Object.entries(pend)) {
    if (at > now) { next = Math.min(next, at); continue; }
    delete pend[key]; room.buckets?.delete(key);
    if (key === hostKey) {
      for (const s of live) if (room.meta(s)?.role === 'join') fail(s, 'gone');
      await room.put('host', null); await room.put('ids', {}); await room.put('next', 1);
      for (const k of Object.keys(pend)) delete pend[k];
      room.buckets?.clear();
      gone = true; next = Infinity;
      break;
    }
    const host = live.find((s) => room.meta(s)?.role === 'host');
    if (host && own(ids, key) != null) ctl(host, { op: 'leave', id: ids[key] });
    delete ids[key];
  }
  await room.put('pend', pend);
  if (hostKey && !gone) await room.put('ids', ids); // (the room has just been emptied: the old list must not come back)
  if (next < Infinity) await room.setAlarm(next + 50);
}

