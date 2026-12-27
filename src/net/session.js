// Online rooms: who is in the room, the shared clock, starting a race together and keeping the
// cars in step during it.
//
// How a race is shared: every car is simulated on exactly one machine. Each player's machine
// drives that player's own car (so the controls answer instantly, whatever the connection), the
// host's machine also drives the AI cars. Thirty times a second every machine sends where its cars
// are; everyone else shows them from that (Race.netState / Race.remoteStep). Lap times, pit stops
// and the finish are reported by the car's owner twice a second (Race.netTiming).
import { vehicleId, SETUPS, VEHICLES } from '../sim/vehicles.js';
import { TEAMS } from '../teams.js';
import { conditionsFor } from '../sim/conditions.js';
import { GRID_SIZE } from '../sim/grid.js';
import { hostRoom, joinRoom, newCode, cleanCode, supported } from './link.js';

export { cleanCode, supported };
export const PROTO = 5;   // Shared time and weather schedules, drawn from the host's seed.
export const MAX_PLAYERS = 12;
const REC = 36;           // bytes per car in a position packet
const CODES = ['S', 'M', 'H', 'W'];
const PHASES = ['in', 'stop', 'out'];
const VIA = ['direct', 'relay', 'mesh', 'local'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d = null) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const VMAX = 140;         // m/s: no car here reaches 500 km/h, so a sample that claims more is not a car
const LATE = 15;          // s: how far back a finish may be reported (a connection that dropped at the flag)

// Everything that arrives from another machine is treated as untrusted text: names end up in the
// page, so they are cut down to plain characters here.
export function cleanProfile(p) {
  p = p || {};
  const name = text(p.name, 200).replace(/[^\p{L}\p{N} .'_-]/gu, '').trim().slice(0, 24) || 'Driver'; // (only text is a name: {} would read "object Object")
  const short = text(p.short, 200).replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3).toUpperCase() || name.slice(0, 3).toUpperCase();
  const car = p.car || {};
  return { name, short, vehicle: vehicleId(p.vehicle), downforce: Object.hasOwn(SETUPS, p.downforce) ? p.downforce : 'balanced', team: clamp(Math.round(num(p.team, 0)), 0, 9),
    car: { custom: !!car.custom, color: hex(car.color, '#d01818'), color2: hex(car.color2, '#ffffff'), number: clamp(Math.round(num(car.number, 0)), 0, 99) } };
}

// The room settings as a player's machine takes them from the host: known keys, known shapes.
export function cleanCfg(c) {
  if (!c || typeof c !== 'object') return null;
  const out = { fieldType: c.fieldType === 'single' ? 'single' : 'mixed', track: text(c.track, 40), time: text(c.time, 40), laps: clamp(Math.round(num(c.laps, 5)), 1, 50),
    weather: text(c.weather, 16), ai: ['full', 'none', 'custom'].includes(c.ai) ? c.ai : 'auto', diff: clamp(num(c.diff, 50), 0, 120) };
  if (c.timeSteps || c.weatherSteps) {
    const { timeSteps, weatherSteps } = conditionsFor({}, { ...out, timeSteps: c.timeSteps, weatherSteps: c.weatherSteps });
    Object.assign(out, { timeSteps, weatherSteps, byLap: c.byLap === true });
  }
  const rc = c.rivalCounts;
  if (rc && typeof rc === 'object') {
    out.rivalCounts = {};
    for (const id of Object.keys(VEHICLES)) { const n = Object.hasOwn(rc, id) ? num(rc[id]) : null; if (n != null) out.rivalCounts[id] = clamp(Math.floor(n), 0, GRID_SIZE); }
  }
  return out;
}

// The start message as a player's machine takes it from the host. Null (the message is ignored)
// unless it is a grid this machine can build: a list of at most GRID_SIZE cars, each with a real
// vehicle, tyre and set-up, exactly one of them this player's.
export function cleanGo(m, me) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.grid) || !m.grid.length || m.grid.length > GRID_SIZE) return null;
  const seq = num(m.seq), tGo = num(m.tGo);
  if (seq == null || tGo == null) return null;
  const grid = [];
  let mine = 0;
  for (const g of m.grid) {
    if (!g || typeof g !== 'object') return null;
    const ai = g.ai ? 1 : 0, o = ai ? 0 : Math.round(num(g.o, -1));
    if (!ai && o === me) mine++;
    const team = clamp(Math.round(num(g.team, 0)), 0, TEAMS.length - 1);
    const seat = clamp(Math.round(num(g.seat, 0)), 0, TEAMS[team].drivers.length - 1);
    const base = { vehicle: vehicleId(g.vehicle), o, ai, team, seat };
    if (ai) {
      for (const k of ['skill', 'brake', 'aggression', 'consistency', 'racecraft', 'startDelay', 'level', 'lineBias']) { const v = num(g[k]); if (v != null) base[k] = v; }
      grid.push({ ...base, c: CODES.includes(g.c) ? g.c : 'M' });
    } else {
      const cu = g.custom && typeof g.custom === 'object' ? { color: hex(g.custom.color, '#d01818'), color2: hex(g.custom.color2, '#ffffff') } : null;
      grid.push({ ...base, downforce: Object.hasOwn(SETUPS, g.downforce) ? g.downforce : 'balanced', name: text(g.name, 40), short: text(g.short, 8), num: clamp(Math.round(num(g.num, 0)), 0, 99), custom: cu });
    }
  }
  if (mine !== 1) return null;
  return { ...m, seq, tGo, grid };
}

// a player who has not typed a name gets a numbered one, so the timing screens can tell people apart
const named = (p, id) => (p.name === 'Driver' || p.name === 'You' ? { ...p, name: `Driver ${id + 1}`, short: `D${id + 1}`.slice(0, 3) } : p);

export class Net {
  constructor() {
    this.on = {}; // lobby(), go(msg), end(), closed(why), say(text)
    this.reset();
  }

  reset() {
    this.role = null;      // null | 'host' | 'client'
    this.code = '';
    this.id = 0;           // my player id (the host is 0)
    this.players = [];     // { id, name, short, team, car, host, waiting, ping }
    this.cfg = null;       // room settings, chosen by the host
    this.links = new Map();
    this.link = null; this.room = null;
    this.offset = 0; this.samples = []; this.pongs = 0; this.ping = 0; this.synced = false;
    this.seq = 0; this.inRace = false; this.race = null; this.go = null;
    this.pendingGo = null; this.pendingLights = null;
    clearInterval(this.pingTimer); clearInterval(this.lobbyTimer); clearTimeout(this.lightsTimer); clearTimeout(this.soonT); this.soonT = null;
  }

  get active() { return !!this.role; }
  get isHost() { return this.role === 'host'; }
  get me() { return this.players.find((p) => p.id === this.id) || null; }
  // how this player's link to the host runs at the moment: 'direct', 'relay' (our relay server),
  // 'mesh' (the public meeting points) or '' (none, or this is the host)
  get via() { return this.role === 'client' ? this.link?.kind || '' : ''; }
  // the room's clock: seconds, the same on every machine
  now() { return performance.now() / 1000 + this.offset; }

  // ------------------------------------------------------------------ rooms
  async host(profile, cfg, code) {
    this.leave();
    const room = await hostRoom(cleanCode(code) || newCode(), (link) => this._accept(link));
    this.room = room; this.code = room.code; this.role = 'host'; this.id = 0; this.nextId = 1; this.synced = true;
    this.players = [{ id: 0, ...named(cleanProfile(profile), 0), host: true, waiting: false, ping: 0 }];
    this.cfg = cfg;
    this.lobbyTimer = setInterval(() => { if (!this.inRace) this._broadcastLobby(); }, 3000); // keeps the ping column fresh
    this.on.lobby?.();
  }

  async join(code, profile) {
    this.leave();
    code = cleanCode(code);
    const link = await joinRoom(code);
    return new Promise((ok, fail) => {
      // the hello is sent until it is answered (the host ignores the copies): one lost at the very
      // start of a connection does not cost the player the room
      const hello = () => link.send({ t: 'hello', v: PROTO, p: cleanProfile(profile) });
      const again = setInterval(hello, 1500);
      const timer = setTimeout(() => { clearInterval(again); link.close(); fail(new Error('timeout')); }, 10000);
      link.onclose = () => { clearTimeout(timer); clearInterval(again); fail(new Error('blocked')); };
      link.onmsg = (m) => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'deny') { clearTimeout(timer); clearInterval(again); link.onclose = null; link.close(); fail(new Error(m.why === 'version' ? 'version' : m.why === 'full' ? 'full' : 'blocked')); return; }
        if (m.t !== 'welcome' || !(num(m.id, 0) > 0)) return; // (an id that is not one would never be found on a grid)
        clearTimeout(timer); clearInterval(again);
        this.role = 'client'; this.code = code; this.id = m.id; this.link = link;
        link.onmsg = (x) => this._fromHost(x);
        link.onfast = (buf) => this._fastIn(buf, 0);
        link.onkind = () => this.on.lobby?.();
        link.onclose = () => { const was = this.active; this.reset(); if (was) this.on.closed?.('The host left, or the connection was lost.'); };
        let n = 0;
        const ping = this._ping = () => { link.send({ t: 'ping', c: performance.now() }); if (++n === 8) { clearInterval(this.pingTimer); this.pingTimer = setInterval(ping, 2000); } };
        this.pingTimer = setInterval(ping, 400); ping();
        ok();
      };
      hello();
    });
  }

  leave() {
    if (!this.role) return;
    const links = this.isHost ? this.links.values() : [this.link];
    for (const link of links) {
      if (!link) continue;
      link.onclose = link.onmsg = link.onfast = null;
      link.send({ t: this.isHost ? 'closed' : 'bye' });
      setTimeout(() => link.close(), 300);
    }
    this.room?.close();
    this.reset();
    this.on.lobby?.();
  }

  setProfile(profile) {
    if (!this.role) return;
    const p = cleanProfile(profile);
    if (this.isHost) { Object.assign(this.players[0], named(p, 0)); this._changed(); } else this.link.send({ t: 'me', p });
  }

  setCfg(patch) { if (this.isHost) { Object.assign(this.cfg, patch); this._changed(); } }

  _broadcast(m, racersOnly = false) {
    for (const p of this.players) { if (p.id === 0 || (racersOnly && p.waiting)) continue; this.links.get(p.id)?.send(m); }
  }
  _broadcastLobby() { this._broadcast({ t: 'lobby', players: this.players, cfg: this.cfg, racing: this.inRace }); }
  _changed() { if (this.isHost) this._broadcastLobby(); this.on.lobby?.(); }
  // A change a player's machine asked for. Each one costs the host a message to everybody, so however
  // fast they come the room is told four times a second at most (a flood of them used to push the
  // host over the relay server's limit, which closed the room).
  _changedSoon() { if (this.soonT) return; this.soonT = setTimeout(() => { this.soonT = null; if (this.role) this._changed(); }, 250); }

  // ------------------------------------------------------------------ host: one connected player
  _accept(link) {
    let p = null, pingAt = -1e9;
    // (a player reached through the meeting points waits a few seconds for a direct connection
    // before saying hello)
    const kick = setTimeout(() => { if (!p) link.close(); }, 15000);
    link.onmsg = (m) => {
      if (!m || typeof m !== 'object') return;
      if (!p) {
        if (m.t !== 'hello') return;
        clearTimeout(kick);
        const deny = (why) => { link.send({ t: 'deny', why }); setTimeout(() => link.close(), 500); };
        if (m.v !== PROTO) return deny('version');
        if (this.players.length >= MAX_PLAYERS) return deny('full');
        p = { id: this.nextId, ...named(cleanProfile(m.p), this.nextId++), host: false, waiting: this.inRace, ping: 0, via: link.kind || '' };
        link.onkind = (k) => { p.via = k || ''; this._changedSoon(); }; // (direct, relay or mesh: shown in the lobby)
        link.id = p.id; this.links.set(p.id, link); this.players.push(p);
        link.send({ t: 'welcome', id: p.id });
        this.on.say?.(`${p.name.toUpperCase()} JOINED`);
        this._changed();
        return;
      }
      if (m.t === 'ping') { const t = performance.now(); if (t - pingAt >= 100) { pingAt = t; link.send({ t: 'pong', c: num(m.c, 0), h: this.now() }); } } // (a player asks every 400 ms at most)
      else if (m.t === 'rtt') p.ping = clamp(Math.round(num(m.ms, 0)), 0, 9999);
      else if (m.t === 'me') { Object.assign(p, named(cleanProfile(m.p), p.id)); this._changedSoon(); }
      else if (m.t === 'ready') { if (m.seq === this.seq) { p.ready = true; this._maybeLights(); } }
      else if (m.t === 'slow') this._slowIn(m, p.id);
      else if (m.t === 'bye') link.close();
    };
    link.onfast = (buf) => { if (p) this._fastIn(buf, p.id); };
    link.onclose = () => {
      clearTimeout(kick);
      if (!p || !this.players.includes(p)) return;
      this.players = this.players.filter((x) => x !== p); this.links.delete(p.id);
      // a car left without its driver is taken over by the host's AI
      if (this.race) this.race.entries.forEach((e, i) => {
        if (this.owner[i] !== p.id) return;
        this.owner[i] = 0;
        this.race.takeOver(e, this.go.grid[i].takeover ?? this.go.takeover);
      });
      this.on.say?.(this.inRace && !p.waiting ? `${p.name.toUpperCase()} LEFT · AI TAKES OVER` : `${p.name.toUpperCase()} LEFT`);
      this._changed();
      this._maybeLights();
    };
  }

  // ------------------------------------------------------------------ client: messages from the host
  _fromHost(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'pong') {
      const t = performance.now(), c = num(m.c), rtt = t - c;
      if (c == null || num(m.h) == null || !(rtt >= 0 && rtt < 60000)) return; // (not an answer to a ping of ours: it would put NaN in the room's clock)
      this.samples.push({ rtt, off: num(m.h, 0) + rtt / 2000 - t / 1000 });
      if (this.samples.length > 10) this.samples.shift();
      const best = this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)); // the quickest round trip is the cleanest measurement
      this.offset = best.off; this.ping = best.rtt;
      if (!this.synced) { this.synced = true; if (this.pendingGo) { const g = this.pendingGo; this.pendingGo = null; this._go(g); } }
      if (++this.pongs % 4 === 0) this.link.send({ t: 'rtt', ms: best.rtt });
    } else if (m.t === 'lobby') {
      const before = this.players;
      this.players = (Array.isArray(m.players) ? m.players : []).filter((p) => p && typeof p === 'object').slice(0, MAX_PLAYERS).map((p) => ({ id: num(p.id, -1), ...cleanProfile(p), host: p.id === 0, waiting: !!p.waiting, ping: num(p.ping, 0), via: VIA.includes(p.via) ? p.via : '' }));
      this.cfg = cleanCfg(m.cfg) || this.cfg;
      this.hostRacing = !!m.racing;
      if (this.race) for (const p of before) if (!this.players.some((x) => x.id === p.id) && !p.waiting) {
        this.race.entries.forEach((e, i) => { if (this.owner[i] === p.id) { this.owner[i] = 0; e.friend = false; } }); // the host's AI has that car now
        this.on.say?.(`${p.name.toUpperCase()} LEFT · AI TAKES OVER`);
      }
      this.on.lobby?.();
    } else if (m.t === 'go') { const g = cleanGo(m, this.id); if (!g) return; if (this.synced) this._go(g); else this.pendingGo = g; }
    else if (m.t === 'lights') { if (this.race && m.seq === this.seq) this.race.startAt(num(m.at, 0), clamp(num(m.out, 6), 1, 20)); else this.pendingLights = m; }
    else if (m.t === 'slow') this._slowIn(m, 0);
    else if (m.t === 'end') { this.inRace = false; this.race = null; this.go = null; this.on.end?.(); }
    else if (m.t === 'closed') { const l = this.link; l.onclose = null; l.close(); this.reset(); this.on.closed?.('The host closed the room.'); }
  }

  // ------------------------------------------------------------------ race start
  // host: go = { track, laps, weather, time, timeSteps, weatherSteps, byLap, seed, pits, pitLimit, limits, grid: [{ o: owner id, ai, team, seat, takeover, ... }] }
  startRace(go) {
    if (!this.isHost || this.inRace) return;
    this.seq++;
    for (const p of this.players) { p.waiting = false; p.ready = false; }
    const msg = { t: 'go', seq: this.seq, tGo: this.now(), ...go };
    this.inRace = true;
    // Only the host runs the AI and takes over dropped cars. Keep the 40-car start
    // message small enough for the relay by leaving those profiles on the host.
    const grid = msg.grid.map(({ takeover, ...g }) => g.ai
      ? { ai: 1, o: 0, team: g.team, seat: g.seat, vehicle: g.vehicle, c: g.c } : g);
    this._broadcast({ ...msg, grid });
    this._broadcastLobby();
    this._go(msg);
    // if somebody's machine is still loading after a quarter of a minute, start without waiting
    clearTimeout(this.lightsTimer);
    this.lightsTimer = setTimeout(() => this._maybeLights(true), 15000);
  }

  _go(m) {
    this.seq = m.seq; this.go = m; this.inRace = true; this.race = null; this.pendingLights = null;
    this.owner = m.grid.map((g) => num(g.o, 0));
    this.on.go?.(m);
  }

  // the race clock for this event: seconds since the host sent the start message
  // (the room can close while the circuit is still loading: there is no event then)
  clock() { const t0 = this.go ? this.go.tGo : this.now(); return () => this.now() - t0; }

  // main.js calls this when its Race for the event is built and on screen
  attach(race) {
    if (!this.role || !this.go || (!this.isHost && !this.link)) return; // the room closed while the circuit was loading
    this.race = race;
    const n = race.entries.length, T = race.T;
    // Keep the signed byte's existing scale unless a circuit needs more lock (Monaco).
    this.steerScale = T.def?.steerLock > 127 / 300 ? 127 / T.def.steerLock : 300;
    this.latest = new Array(n).fill(null); this.latestT = new Float64Array(n).fill(-1);
    this.slow = new Array(n).fill(null); this.kin = new Array(n).fill(null);
    this.fastT = 0; this.slowT = 0;
    this._limits(race);
    if (this.isHost) { this.players[0].ready = true; this._maybeLights(); }
    else {
      this.link.send({ t: 'ready', seq: this.seq });
      const l = this.pendingLights;
      if (l && l.seq === this.seq) race.startAt(num(l.at, 0), clamp(num(l.out, 6), 1, 20));
    }
  }

  // what a remote car can plausibly report on this circuit (see _fastIn, _slowIn): where it can be,
  // and the least time a lap can take (an average of 360 km/h)
  _limits(race) {
    const T = race.T, n = race.entries.length;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < T.N; i++) { const x = T.x[i], y = T.y[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    this.box = [x0 - 500, x1 + 500, y0 - 500, y1 + 500]; this.minLap = T.length / 100;
    this.seenX = new Float64Array(n); this.seenY = new Float64Array(n); this.seenT = new Float64Array(n).fill(-1); this.jumpT = new Float64Array(n).fill(-1e9);
  }

  _maybeLights(force = false) {
    if (!this.isHost || !this.inRace || !this.race || this.race.lightsAt != null) return;
    if (!force && !this.players.every((p) => p.waiting || p.ready)) return;
    clearTimeout(this.lightsTimer);
    const at = this.clock()() + 3.2, out = 5.4 + Math.random() * 2.2;
    this._broadcast({ t: 'lights', seq: this.seq, at, out }, true);
    this.race.startAt(at, out);
  }

  // host: everyone goes back to the room
  endRace() {
    if (!this.isHost || !this.inRace) return;
    this.inRace = false; this.race = null; this.go = null;
    clearTimeout(this.lightsTimer);
    for (const p of this.players) p.waiting = false;
    this._broadcast({ t: 'end' });
    this._changed();
    this.on.end?.();
  }

  // ------------------------------------------------------------------ during the race
  frame(dt) {
    const race = this.race;
    if (!race) return;
    this.fastT += dt; this.slowT += dt;
    if (this.fastT >= 1 / 30) { this.fastT = Math.min(this.fastT - 1 / 30, 1 / 30); this._sendFast(); }
    if (this.slowT >= 0.5) { this.slowT = 0; this._sendSlow(); }
  }

  _sendFast() {
    const race = this.race, es = race.entries;
    for (let i = 0; i < es.length; i++) {
      if (es[i].remote) continue;
      const rec = this.latest[i] || (this.latest[i] = new Uint8Array(REC));
      this._pack(es[i], i, new DataView(rec.buffer));
      this.latestT[i] = race.time;
    }
    const head = this.seq & 255;
    if (!this.isHost) {
      const mine = []; for (let i = 0; i < es.length; i++) if (!es[i].remote && this.latest[i]) mine.push(i);
      const out = new Uint8Array(1 + mine.length * REC); out[0] = head;
      mine.forEach((i, k) => out.set(this.latest[i], 1 + k * REC));
      this.link.fast(out.buffer);
      return;
    }
    for (const p of this.players) {
      if (p.id === 0 || p.waiting) continue;
      const link = this.links.get(p.id); if (!link) continue;
      const out = new Uint8Array(1 + es.length * REC); out[0] = head;
      let k = 0;
      for (let i = 0; i < es.length; i++) if (this.owner[i] !== p.id && this.latest[i]) out.set(this.latest[i], 1 + REC * k++);
      link.fast(out.buffer.slice(0, 1 + REC * k));
    }
  }

  _pack(e, i, dv) {
    const race = this.race, b = e.body, p = e.pit, inp = e.input || {};
    const c = Math.cos(b.psi), s = Math.sin(b.psi), wx = b.vx * c - b.vy * s, wy = b.vx * s + b.vy * c;
    // acceleration over the ground, from the change in velocity since the last sample
    const kin = this.kin[i] || (this.kin[i] = { wx, wy, t: race.time, ax: 0, ay: 0, X: b.X, Y: b.Y });
    const d = race.time - kin.t;
    if (Math.hypot(b.X - kin.X, b.Y - kin.Y) > 6) { kin.ax = kin.ay = 0; } // the car was moved (reset to track)
    else if (d > 1e-3) { kin.ax += (clamp((wx - kin.wx) / d, -60, 60) - kin.ax) * 0.7; kin.ay += (clamp((wy - kin.wy) / d, -60, 60) - kin.ay) * 0.7; }
    kin.wx = wx; kin.wy = wy; kin.t = race.time; kin.X = b.X; kin.Y = b.Y;
    const cmp = Math.max(0, CODES.indexOf(b.compound));
    dv.setUint8(0, i);
    dv.setUint8(1, (b.drsOpen ? 1 : 0) | (b.lockF ? 2 : 0) | (b.spinR ? 4 : 0) | (b.harvest > 0.2 ? 8 : 0) | (b.deploying ? 16 : 0) | (cmp << 5) | (p ? 128 : 0));
    dv.setUint8(2, p ? Math.max(0, PHASES.indexOf(p.phase)) | (p.stop ? 4 : 0) | (p.serviced ? 8 : 0) | (Math.max(0, CODES.indexOf(p.to)) << 4) | (e.ghost > 0 ? 64 : 0) : (e.ghost > 0 ? 64 : 0));
    dv.setUint8(3, clamp(e.lap, 0, 255));
    dv.setFloat32(4, race.time, true); dv.setFloat32(8, b.X, true); dv.setFloat32(12, b.Y, true);
    dv.setInt16(16, Math.round(Math.atan2(s, c) * 1e4), true);
    dv.setInt16(18, clamp(Math.round(wx * 100), -32767, 32767), true); dv.setInt16(20, clamp(Math.round(wy * 100), -32767, 32767), true);
    dv.setInt16(22, clamp(Math.round(b.r * 2000), -32767, 32767), true);
    dv.setInt8(24, clamp(Math.round(kin.ax * 2), -127, 127)); dv.setInt8(25, clamp(Math.round(kin.ay * 2), -127, 127));
    dv.setInt8(26, clamp(Math.round(b.delta * this.steerScale), -127, 127));
    dv.setUint8(27, clamp(Math.round(b.rpm / 60), 0, 255));
    dv.setUint8(28, clamp(b.gear | 0, 0, 15) | (Math.round(clamp(inp.throttle || 0, 0, 1) * 15) << 4));
    dv.setUint8(29, Math.round(clamp(inp.brake || 0, 0, 1) * 15) | (Math.round(clamp(b.slideF || 0, 0, 1) * 3) << 4) | (Math.round(clamp(b.slideR || 0, 0, 1) * 3) << 6));
    dv.setUint16(30, clamp(e.idx, 0, 65535), true);
    dv.setUint8(32, p ? clamp(Math.round(p.stopT * 20), 0, 255) : 0); dv.setUint8(33, p ? clamp(Math.round(p.dur * 20), 0, 255) : 0);
    dv.setUint8(34, Math.round(clamp(b.tyreWear || 0, 0, 1) * 255));
    dv.setUint8(35, p?.jump > 0 ? 1 : 0);
  }

  _fastIn(buf, from) {
    const race = this.race;
    if (!race || !(buf instanceof ArrayBuffer) || buf.byteLength < 1 + REC) return;
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    if (u8[0] !== (this.seq & 255)) return; // from the previous race
    // Nothing here is taken on trust: a time stamp from the future would shut out every later
    // sample, a position off the map or a speed no car reaches is not a car, and nobody can be on
    // a lap there has not been time to reach (laps decide the order and switch DRS on).
    const box = this.box, tMax = race.time + 1, lapMax = race.racing ? 1 + Math.floor(Math.max(0, race.time - race.raceStart) / this.minLap) : 1;
    for (let o = 1; o + REC <= u8.length; o += REC) {
      const i = u8[o], e = race.entries[i];
      if (!e || !e.remote) continue;
      if (this.isHost && this.owner[i] !== from) continue; // a player only speaks for their own car
      const t = dv.getFloat32(o + 4, true);
      if (!(t > this.latestT[i]) || t > tMax) continue;
      const f1 = u8[o + 1], f2 = u8[o + 2], g = u8[o + 28], h = u8[o + 29];
      const X = dv.getFloat32(o + 8, true), Y = dv.getFloat32(o + 12, true), wx = dv.getInt16(o + 18, true) / 100, wy = dv.getInt16(o + 20, true) / 100;
      if (!(X >= box[0] && X <= box[1] && Y >= box[2] && Y <= box[3]) || wx * wx + wy * wy > VMAX * VMAX) continue; // (NaN fails the first test too)
      // a car that arrives from further away than it could have driven (put back on the track by
      // its driver, or placed on top of somebody on purpose) cannot be hit for a moment
      if (this.seenT[i] >= 0 && Math.hypot(X - this.seenX[i], Y - this.seenY[i]) > 12 + VMAX * clamp(t - this.seenT[i], 0, 1)) this.jumpT[i] = t;
      this.seenX[i] = X; this.seenY[i] = Y; this.seenT[i] = t;
      this.latestT[i] = t;
      race.netState(e, {
        t, X, Y, psi: dv.getInt16(o + 16, true) / 1e4, wx, wy,
        r: dv.getInt16(o + 22, true) / 2000, ax: dv.getInt8(o + 24) / 2, ay: dv.getInt8(o + 25) / 2, delta: dv.getInt8(o + 26) / this.steerScale,
        rpm: u8[o + 27] * 60, gear: g & 15, input: { throttle: (g >> 4) / 15, brake: (h & 15) / 15, steer: 0 },
        slideF: ((h >> 4) & 3) / 3, slideR: ((h >> 6) & 3) / 3,
        drs: !!(f1 & 1), lockF: !!(f1 & 2), spinR: !!(f1 & 4), harvest: !!(f1 & 8), deploying: !!(f1 & 16), compound: CODES[(f1 >> 5) & 3],
        pit: f1 & 128 ? { phase: PHASES[Math.min(2, f2 & 3)], stop: !!(f2 & 4), serviced: !!(f2 & 8), to: CODES[(f2 >> 4) & 3], paused: !!u8[o + 35], stopT: u8[o + 32] / 20, dur: Math.max(0.5, u8[o + 33] / 20) } : null,
        ghost: !!(f2 & 64) || t - this.jumpT[i] < 1.5, lap: Math.min(u8[o + 3], lapMax), idx: Math.min(race.T.N - 1, dv.getUint16(o + 30, true)), wear: u8[o + 34] / 255,
      });
      if (this.isHost) (this.latest[i] || (this.latest[i] = new Uint8Array(REC))).set(u8.subarray(o, o + REC)); // passed on to the other players
    }
  }

  _sendSlow() {
    const race = this.race, es = race.entries;
    for (let i = 0; i < es.length; i++) if (!es[i].remote) this.slow[i] = race.timingOf(es[i]);
    if (!this.isHost) { this.link.send({ t: 'slow', seq: this.seq, cars: this.slow.filter((r, i) => r && !es[i].remote) }); return; }
    for (const p of this.players) {
      if (p.id === 0 || p.waiting) continue;
      this.links.get(p.id)?.send({ t: 'slow', seq: this.seq, cars: this.slow.filter((r, i) => r && this.owner[i] !== p.id) });
    }
  }

  _slowIn(m, from) {
    const race = this.race;
    if (!race || m.seq !== this.seq || !Array.isArray(m.cars) || m.cars.length > race.entries.length) return;
    const now = race.time, minLap = this.minLap, lapT = (v) => (v != null && v >= minLap && v < 36000 ? v : null);
    for (const r of m.cars) {
      const i = num(r?.i, -1), e = Number.isInteger(i) ? race.entries[i] : null;
      if (!e || !e.remote) continue;
      if (this.isHost && this.owner[i] !== from) continue;
      const rec = { i, ll: lapT(num(r.ll)), bl: lapT(num(r.bl)), st: clamp(Math.round(num(r.st, 0)), 0, 99), pn: clamp(num(r.pn, 0), 0, 999), pr: r.pr ? 1 : 0,
        u: String(r.u || '').replace(/[^SMHW]/g, '').slice(0, 4), fa: null, fl: 0, fc: 0, ns: r.ns ? 1 : 0, dsq: !!r.dsq, dt: clamp(Math.round(num(r.dt, 0)), 0, 3), dnf: r.dnf ? 1 : 0 };
      // Optional tower timestamp on the shared clock. Never start a new flash on receipt.
      const at = num(r.la);
      if (rec.ll != null && at != null && at >= race.raceStart + rec.ll && at <= now + 1) rec.la = at;
      // The end of a car's race decides everybody's result (the order, and when those still out
      // are classified), so it has to be possible. A car that stopped has no time; one that took
      // the flag crossed the line a moment ago, not in the past or the future, after as many laps
      // as its positions showed and no more than the race has, and only the winner's flag or the
      // full distance ends a race. A report that fails comes again in half a second.
      if (num(r.fa) != null && e.finishedAt == null) {
        const fl = clamp(Math.round(num(r.fl, 0)), 0, race.laps), fc = clamp(num(r.fc, now), now - LATE, now + 1);
        if (rec.dnf) { rec.fa = 1e9; rec.fl = Math.min(fl, race.laps - 1); rec.fc = fc; }
        else if (rec.dsq) { rec.fa = fc; rec.fl = fl; rec.fc = fc; }
        else if (race.racing && (e.net?.lap ?? 0) > fl && (fl === race.laps || race.leaderFinished)) { rec.fa = fc + clamp(num(r.fa) - num(r.fc, 0), 0, 999); rec.fl = fl; rec.fc = fc; }
      }
      race.netTiming(e, rec);
      if (this.isHost) this.slow[i] = rec;
    }
  }
}
