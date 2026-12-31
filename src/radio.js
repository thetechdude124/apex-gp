// The race engineer. Flags and instructions take precedence over battles,
// lap reports and corner coaching. A driver can also ask for a live update.
//
// Every phrase is a recorded clip (src/radio-lines.js lists them, assets/radio/ holds them). A
// message is a few clips played in a row through a radio channel (audio.js: narrow band, a little
// grit, slight static, a beep either side), with its words shown in the on-screen callout.
import { fixed as F, named as N, gap as G, pos as P, MAX_TURN } from './radio-lines.js';
import { Coach } from './coach.js';
import { markPracticeBraking } from './sim/practice.js';
import { Traffic } from './radio-traffic.js';

const QUIET = 12; // seconds he leaves between messages that are not urgent
const REQUEST_GAP = 5; // a fresh press can break the quiet period, never a live call

const BASE = new URL('../assets/radio/', import.meta.url);

// what he says when the race raises one of its banners (null: nothing)
function onEvent(ev, race, p) {
  const text = ev.text; let m;
  if (/^YELLOW FLAG ·/.test(text)) return [[N('crashed', race.entries[ev.car])], 1];
  if (ev.dmg && !/^FRONT WING/.test(text)) return null; // (only the open-wheeler lines are recorded so far: the HUD says what broke)
  if (/^FRONT WING DAMAGE/.test(text)) return [[F(race.pitRule !== 'off' && race.laps - p.lap >= 1 ? 'dmg_box' : 'dmg_stay')], 1];
  if (/^CRASHED · OUT/.test(text)) return [[F('out_me')], 2];
  if (/^SAFETY CAR DEPLOYED/.test(text)) return [[F(race.scStop(p) ? 'sc_box' : 'sc_out')], 2];
  if (/^SAFETY CAR IN THIS LAP/.test(text)) return [[F('sc_in')], 2];
  if (/^GREEN FLAG/.test(text)) return [[F('green')], 2];
  if (/^OVERTOOK UNDER SAFETY CAR/.test(text)) return [[F('sc_give')], 1];
  if (/^STAY BEHIND THE SAFETY CAR/.test(text)) return [[F('sc_stay')], 1];
  if (/PENALTY: OVERTOOK UNDER/.test(text)) return [[F('sc_pen')], 1];
  if ((m = text.match(/TRACK LIMITS WARNING (\d)/))) return [[F(`tl_${Math.min(3, +m[1])}`)], 1];
  if (/PENALTY: TRACK LIMITS/.test(text)) return [[F('tl_pen')], 1];
  if (/^LAP INVALIDATED/.test(text)) return [[F('lap_deleted')], 0];
  if (/^RAIN IS ON THE WAY/.test(text)) return [[F('rain_soon')], 1];
  if (/^THE RAIN IS EASING/.test(text)) return [[F('rain_easing')], 1];
  if (/^RAIN: PIT FOR WET/.test(text)) return [[F('rain_box')], 1];
  if (/^TRACK IS DRYING/.test(text)) return [[F('dry_box')], 1];
  if (/^NO PIT STOP MADE/.test(text)) return [[F('no_stop')], 1];
  if (/^LAST CHANCE/.test(text)) return [[F('box_last')], 1];
  if (/^PIT WINDOW OPEN:/.test(text)) return [[F('window')], 0];
  if (/^PIT WINDOW OPENS ON LAP/.test(text)) return [[F('early')], 0];
  if (/^TYRES ARE GOING OFF/.test(text)) return [[F('box_tyres')], 1];
  if (/^PIT ENTRY MISSED/.test(text)) return [[F('missed')], 1];
  if (/^FALSE START/.test(text)) return [[F('jump')], 1];
  if (/^DISQUALIFIED/.test(text)) return [[F('dsq')], 1];
  if (/^CHEQUERED FLAG/.test(text)) return [p.pos === 1 ? [F('win')] : p.pos === 2 ? [F('p2')] : p.pos === 3 ? [F('p3')] : [F('flag'), P(p.pos)], 2];
  return null;
}

export class Radio {
  // show(text | null): the on-screen callout
  constructor(audio, show) {
    this.audio = audio; this.show = show || (() => {}); this.voice = true; this.on = true;
    this.clips = new Map(); this.decoded = new Map(); this.next = null; this.busy = false; this.gen = 0;
    this.reset(null);
  }
  reset(race) {
    const p = race?.player;
    this.seen = race ? race.events.length : 0;
    this.st = { lap: p?.lap ?? 0, sec: p?.sectorIdx ?? 0, wear: 0, wasPit: false, outT: 0,
      last: -Infinity, asked: -Infinity, pos: 0, lose: '' };
    this.traffic = new Traffic();
    this.coach = null;
    this.stop();
  }

  // The recordings come as one bundle (assets/radio/pack.bin, see tools/radio/pack.mjs), fetched once
  // when the session starts. Until it has arrived (or if it never does) a clip is fetched on its own.
  bytes(id) {
    if (this.clips.has(id)) return this.clips.get(id);
    if (this.packReady) {
      return this.packReady.then(() => {
        if (this.clips.has(id)) return this.clips.get(id);
        if (this.packOk) return null;
        return this._fetchClip(id);
      });
    }
    return this._fetchClip(id);
  }
  _fetchClip(id) {
    if (!this.clips.has(id)) this.clips.set(id, fetch(new URL(`${id}.mp3`, BASE)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(id)))).catch(() => { this.clips.delete(id); return null; }));
    return this.clips.get(id);
  }
  clip(id) {
    if (!this.decoded.has(id)) this.decoded.set(id, Promise.resolve(this.bytes(id)).then((b) => (b && this.audio.ctx ? this.audio.ctx.decodeAudioData(b.slice(0)) : null)).catch(() => null).then((buf) => { if (!buf) this.decoded.delete(id); return buf; }));
    return this.decoded.get(id);
  }
  preload() {
    if (this.loaded || typeof fetch === 'undefined') return;
    this.loaded = true;
    this.packReady = Promise.all([
      fetch(new URL('pack.json?v=63', BASE)).then((r) => (r.ok ? r.json() : Promise.reject(new Error('pack.json')))),
      fetch(new URL('pack.bin?v=63', BASE)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('pack.bin')))),
    ])
      .then(([at, bin]) => { this.packOk = true; for (const id in at) this.clips.set(id, bin.slice(at[id][0], at[id][0] + at[id][1])); })
      .catch(() => { this.packOk = false; /* no bundle: clips are fetched one by one if available */ });
  }

  // Instructions interrupt routine calls, including requests. One instruction
  // can wait briefly behind another. A restart, crash or finish cuts in at once.
  say(segs, urgent = 0) {
    if (!segs || !this.on) return false;
    if ((this.busy || this.next) && (urgent === 2 || (this.busy && urgent > this.priority))) this.stop();
    if (this.busy || this.next) { if (urgent) this.next = { segs, until: Date.now() + 4000 }; return !!urgent; }
    this.play(segs, urgent);
    return true;
  }
  stop() {
    this.gen++; this.busy = false; this.next = null;
    for (const s of this.playing || []) { try { s.stop(); } catch (e) { /* not started */ } }
    this.playing = []; this.audio.radio?.(false); this.show(null);
  }
  async play(make, priority) {
    const segs = typeof make === 'function' ? make() : make;
    if (!segs?.length) return;
    this.busy = true; this.priority = priority;
    const gen = this.gen, text = segs.map((s) => s.text).join(' '), ctx = this.audio.ctx;
    const done = () => {
      if (gen !== this.gen) return;
      this.audio.radio?.(false); this.show(null); this.busy = false; this.playing = [];
      // Reserve the channel for a pending instruction during the radio break.
      if (this.next) setTimeout(() => {
        if (gen !== this.gen) return;
        const n = this.next; this.next = null;
        if (n && Date.now() < n.until) this.play(n.segs, 1);
      }, 300);
    };
    // the words go up at once; the voice joins them if the recordings are to hand within a moment, and otherwise this one is read, not heard
    this.show(text);
    const late = new Promise((r) => setTimeout(r, 500, null));
    const bufs = this.voice && ctx && this.audio.volume !== 0 ? await Promise.race([Promise.all(segs.map((s) => this.clip(s.id))), late]) : null;
    if (gen !== this.gen) return;
    if (!bufs || bufs.some((b) => !b)) { setTimeout(done, 1500 + text.length * 50); return; } // no voice: the callout alone
    const input = this.audio.radio(true);
    let t = ctx.currentTime + 0.16;
    this.playing = bufs.map((b) => { const src = ctx.createBufferSource(); src.buffer = b; src.connect(input); src.start(t); t += b.duration + 0.04; return src; });
    setTimeout(done, (t - ctx.currentTime + 0.08) * 1000);
  }

  update(race, p, dt, live, request = false) {
    if (!this.loaded) this.preload();
    // the calls that cannot wait are decoded ahead of time, so the first one is as quick as the rest
    if (!this.warm && this.audio.ctx && this.clips.size > 100) { this.warm = true; for (const id of this.clips.keys()) if (/^(out_me|sc_|green|yellow|dmg_|box_|tl_|crashed_X|flag)/.test(id)) this.clip(id); }
    const n = race.events.length;
    if (n < this.seen) this.seen = n;
    const s = this.st, talk = live && this.on && p && !p.autopilot && !race.quali?.done && !race.inGarage;
    let announced = false;
    for (; this.seen < n; this.seen++) {
      const ev = race.events[this.seen];
      const r = talk && !(p.dnf && !/^CRASHED/.test(ev.text)) && onEvent(ev, race, p);
      if (r && this.say(r[0], r[1])) { s.last = race.time; announced = true; }
    }
    if (!talk || !race.racing || p.finishedAt != null || p.dsq || p.dnf || p.retired) return;

    const raceMode = race.mode === 'race';
    const yellow = raceMode && !p.pit && !race.scOut && race.flagAt(p.idx, p) === 'yellow';
    if (yellow && !s.yel && !race.sc && p.body.speed() > 20) {
      // The car may be clear by the time another call finishes.
      this.say(() => !p.pit && race.flagAt(p.idx, p) === 'yellow' ? [F('yellow')] : null, 1);
      s.last = race.time; announced = true;
    }
    s.yel = yellow;
    const done = p.sectorIdx !== s.sec ? (p.sectorIdx + 2) % 3 : -1;
    const lap = p.lap > s.lap && p.lap >= 2;
    s.sec = p.sectorIdx; s.lap = p.lap;
    const ask = request && race.time - s.asked >= REQUEST_GAP;
    const free = !announced && !this.busy && !this.next && (ask || race.time - s.last >= QUIET);
    // Keep observing while the channel is occupied. Never save a snapshot to read later.
    let call = raceMode && this.raceCall(race, p, dt, done, lap, free, ask);
    if (!this.coach) {
      let prof = race.profileFor(1.0).I.v;
      if (race.practiceKmh) {
        const cap = race.practiceKmh / 3.6, v = Float64Array.from(prof, s => Math.min(s, cap));
        if (race.T.def.turns) {
          markPracticeBraking(race.T, v);
          for (let pass = 0; pass < 2; pass++) for (let i = 0; i < v.length; i++) {
            const prev = v[(i - 1 + v.length) % v.length];
            v[i] = Math.min(v[i], Math.sqrt(prev * prev + 2 * 6.5 * race.T.ds));
          }
        }
        prof = v;
      }
      this.coach = new Coach(prof, race.T.ds, race.T.def.turns);
    }
    if (p.pit || race.scOut || yellow) this.coach.cur = null;
    else {
      const advice = this.coaching(race, p, free && !call);
      if (free && !call) {
        if (ask && !raceMode) call = advice || this.soloUpdate(race, p);
        else if (!raceMode || race.time - race.raceStart >= 15) call = advice || this.sector(race, p, done);
      }
    }
    if (call && this.say(call)) {
      s.last = race.time;
      if (ask) s.asked = race.time;
    }
  }

  raceCall(race, p, dt, done, lap, free, ask) {
    const s = this.st, left = race.laps - Math.max(1, p.lap) + 1;
    if (p.pit || race.scOut) {
      if (this.traffic.pos != null) this.traffic = new Traffic();
      s.pos = p.pos; s.wasPit = !!p.pit; s.outT = 0;
      if (p.pit) s.wear = 0;
      if (!free || !ask) return;
      if (p.pit) return [P(p.pos)];
      const sc = race.sc;
      if (sc.owe?.sc != null) return [F('sc_stay')];
      if (Object.keys(sc.owe || {}).length) return [F('sc_give')];
      if (sc.phase === 'inlap' || sc.phase === 'restart') return [F('sc_in')];
      return [F(!p.driveThroughDue && race.scStop(p) ? 'sc_box' : 'sc_out')];
    }

    const traffic = this.traffic;
    const pitted = race.order && traffic.watch(race, p, done >= 0, lap);
    const { ahead, behind } = traffic;
    if (s.wasPit) { s.wasPit = false; s.outT = 2.5; s.outLap = p.lap; }
    const leaving = s.outT > 0 && (s.outT -= dt) <= 0;
    if (!free) return;
    if (s.yel) return ask ? [F('yellow')] : null;
    if (p.lap < 1) return ask ? [P(p.pos)] : null;
    if (leaving) {
      const call = [F('out'), P(p.pos)];
      if (ahead?.gap != null && ahead.gap < 6) call.push(N('ahead', ahead.car), G(ahead.gap));
      return call;
    }
    if (!ask && (s.outT > 0 || race.time - race.raceStart < 15)) return;

    const stops = race.pitRule !== 'off' && left > 1 && !p.driveThroughDue;
    const due = race.pitRule === 'required' && p.stops === 0;
    if (ask && stops && race.wrongTyres(p)) return [F(race.wantWets() ? 'rain_box' : 'dry_box')];
    if (ask && stops && due && left === 2) return [F('box_last')];
    if (stops && p.body.tyreWear > 0.8 && (ask || s.wear < 2)) { s.wear = 2; return [F('tyres_low')]; }

    // DRS belongs to the chasing car, which can be a different class from us.
    if (behind?.drs && race.time - behind.told > 120) { behind.told = race.time; return [N('def', behind.car)]; }
    if (ahead?.drs && race.time - ahead.told > 120) { ahead.told = race.time; return [F('have_drs')]; }
    if (pitted) return [N('pitted', pitted)];

    if (ask || lap || done >= 0) {
      const battle = traffic.report(race, p, left, lap, ask);
      const call = [];
      if (lap || (ask && !battle)) {
        if (left === 1) call.push(F('last_lap'));
        else if ([2, 3, 5, 10].includes(left)) call.push(F(`laps_${left}`));
        if (p.pos !== s.pos || ask) { s.pos = p.pos; call.push(P(p.pos)); }
      }
      if (battle) return call.concat(battle);
      if (ask && stops && due && p.lap >= p.plan.window[0] && p.lap <= p.plan.window[1]) call.push(F('window'));
      if (call.length) return call;
      if (lap && p.lap >= 3 && p.lastLapValid && p.lap - 1 > (s.outLap ?? -1)) {
        if (race.bestBy === p && p.lastLap === p.bestLap) return [F('fastest')];
        const loss = this.sectorLoss(race, p);
        if (loss) return loss;
      }
    }
    if (stops && p.body.tyreWear > 0.5 && s.wear < 1) { s.wear = 1; return [F('tyres_half')]; }
  }

  coaching(race, p, free) {
    const fighting = (this.traffic.ahead && p.interval < 0.8) || this.traffic.behind?.car.interval < 0.8;
    const clean = race.wetness < 0.2 && Math.abs(p.d) < race.T.width / 2 + 1 && !fighting && p.body.tyreWear < 0.8;
    const verdict = this.coach.feed(p.idx, p.body.speed(), p.input?.brake ?? 0, p.lap, clean, race.time, Math.abs(p.d) > race.T.width / 2 + 1.2);
    if (!free || !verdict || fighting || race.wetness >= 0.2) return;
    const d = this.coach.detail, say = [F(d.last ? 'last_corner' : `turn_${Math.min(MAX_TURN, d.turn)}`), F(verdict)];
    if (verdict === 'brake_early' && d.later >= 10) say.push(F(`later_${Math.min(60, d.later)}`));
    else if (verdict === 'too_hot') say.push(F(`earlier_${d.earlier}`));
    else if (verdict === 'over_slow' && d.kmh >= 5) say.push(F(`kmh_${Math.min(30, d.kmh)}`));
    else if (this.coach.lost >= 0.25 && this.coach.lost < 3) say.push(F('lost'), G(this.coach.lost));
    return say;
  }

  sector(race, p, done) {
    if (done < 0 || p.lap < 2 || !(done === 2 ? p.lastLapValid : p.lapValid)) return;
    const t = done === 2 ? p.lastSectors?.[2] : p.curSectors[done];
    const others = race.entries.filter((e) => e !== p && e.bestSectors[done] != null);
    if (t != null && others.length && others.every((e) => t < e.bestSectors[done])) return [F(`purple_${done + 1}`)];
    if (t != null && !others.length && p.bestSectors[done] === t && p.lap >= 3) return [F(`pb_${done + 1}`)];
  }

  // Compare only with a car the driver can reasonably match on a mixed grid.
  sectorLoss(race, p) {
    let worst = null;
    for (let q = 0; q < 3; q++) {
      const mine = p.lastSectors?.[q];
      if (mine == null) continue;
      for (const e of race.entries) {
        if (e === p || e.classId !== p.classId || e.bestSectors[q] == null) continue;
        const d = mine - e.bestSectors[q];
        if (d > (worst?.d ?? 0.15)) worst = { q, e, d };
      }
    }
    if (!worst || worst.d >= 3) return;
    const key = `${worst.q}:${worst.e.id}:${Math.round(worst.d * 5)}`;
    if (key === this.st.lose) return;
    this.st.lose = key;
    return [F(`lose_${worst.q + 1}`), N('quicker', worst.e), G(worst.d)];
  }

  // In qualifying and Time Trial there's no meaningful race position. Give the
  // driver a reference from their last split, or name the next braking corner.
  soloUpdate(race, p) {
    if (p.drsAvail && !p.body.drsOpen && p.body.p.drsCd) return [F('have_drs')];
    const q = (p.sectorIdx + 2) % 3;
    const pb = this.sector(race, p, q);
    if (pb) return pb;
    const corners = this.coach.corners;
    const next = corners.findIndex(c => c.a > p.idx);
    const c = corners[Math.max(0, next)];
    const turn = c?.turn ?? Math.max(0, next) + 1, last = c?.last ?? next === corners.length - 1;
    return [F(last ? 'last_corner' : `turn_${Math.min(MAX_TURN, turn)}`)];
  }
}
