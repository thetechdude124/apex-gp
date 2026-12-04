// The race engineer. He speaks only when he has something the driver can use, in the clipped
// phrases of a real team radio:
//   your sectors against the field (fastest of anyone, or where you lose most and to whom);
//   who is attacking and whether they have DRS;  who you have caught and what tyres he is on;
//   a gap that is closing, either way;  pit calls, penalties, track limits, the weather;
//   and where you are giving time away in a corner: braking, minimum speed, exit (src/coach.js).
// No praise, no running commentary, and never two messages close together unless one is urgent.
//
// Every phrase is a recorded clip (src/radio-lines.js lists them, assets/radio/ holds them). A
// message is a few clips played in a row through a radio channel (audio.js: narrow band, a little
// grit, slight static, a beep either side), with its words shown in the on-screen callout.
import { fixed as F, named as N, gap as G, pos as P, allClips } from './radio-lines.js';
import { Coach } from './coach.js';

const QUIET = 12; // seconds he leaves between messages that are not urgent

const BASE = new URL('../assets/radio/', import.meta.url);

// what he says when the race raises one of its banners (null: nothing)
function onEvent(text, race, p) {
  let m;
  if (/^DRS ENABLED/.test(text)) return [[F('drs_on')], 0];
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
    this.clips = new Map(); this.next = null; this.busy = false; this.gen = 0;
    this.reset(null);
  }
  reset(race) {
    const p = race?.player;
    this.seen = race ? race.events.length : 0;
    this.st = { lap: p?.lap ?? 0, gaps: null, wear: 0, wasPit: false, outT: 0, last: -99, def: null, defT: -99, fight: null, fightT: -99, was: new Map(), sec: p?.sectorIdx ?? 0, lose: '' };
    this.coach = null;
    this.next = null; this.gen++; this.busy = false;
    for (const s of this.playing || []) { try { s.stop(); } catch (e) { /* not started */ } }
    this.playing = []; this.audio.radio?.(false); this.show(null);
  }

  // the recordings are fetched once, ahead of time (preload), so a message starts the moment it is called
  bytes(id) {
    if (!this.clips.has(id)) this.clips.set(id, fetch(new URL(`${id}.mp3`, BASE)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(id)))).catch(() => { this.clips.delete(id); return null; }));
    return this.clips.get(id);
  }
  clip(id) { return this.bytes(id).then((b) => (b ? this.audio.ctx.decodeAudioData(b.slice(0)) : null)).catch(() => null); }
  preload() {
    if (this.loaded || typeof fetch === 'undefined') return;
    this.loaded = true;
    const ids = allClips().map((c) => c.id); let k = 0;
    const next = () => { if (k < ids.length) this.bytes(ids[k++]).then(next); };
    for (let n = 0; n < 6; n++) next();
  }

  // A message is live or it is nothing: there is no queue. If he is already talking, an ordinary
  // message is dropped; an urgent one (a pit call, a penalty) waits for him to finish, but only
  // for a few seconds. segs may be a function, called at the moment he starts to speak, so the
  // position and the gaps in it are the ones that are true right then (it returns null to say
  // nothing after all).
  say(segs, urgent) {
    if (!segs || !this.on) return false;
    if (this.busy) { if (urgent) this.next = { segs, until: Date.now() + (urgent === 2 ? 20000 : 5000) }; return !!urgent; }
    this.play(segs);
    return true;
  }
  async play(make) {
    const segs = typeof make === 'function' ? make() : make;
    if (!segs?.length) return;
    this.busy = true;
    const gen = this.gen, text = segs.map((s) => s.text).join(' '), ctx = this.audio.ctx;
    const done = () => {
      if (gen !== this.gen) return;
      this.audio.radio?.(false); this.show(null); this.busy = false; this.playing = [];
      const n = this.next; this.next = null;
      if (n && Date.now() < n.until) setTimeout(() => { if (gen === this.gen && !this.busy) this.play(n.segs); }, 300);
    };
    const bufs = this.voice && ctx && this.audio.volume !== 0 ? await Promise.all(segs.map((s) => this.clip(s.id))) : [];
    if (gen !== this.gen) return;
    this.show(text);
    if (!bufs.length || bufs.some((b) => !b)) { setTimeout(done, 1500 + text.length * 50); return; } // no voice: the callout alone
    const input = this.audio.radio(true);
    let t = ctx.currentTime + 0.16;
    this.playing = bufs.map((b) => { const src = ctx.createBufferSource(); src.buffer = b; src.connect(input); src.start(t); t += b.duration + 0.04; return src; });
    setTimeout(done, (t - ctx.currentTime + 0.08) * 1000);
  }

  update(race, p, dt, live) {
    if (!this.loaded && this.audio.ctx) this.preload();
    const n = race.events.length;
    if (n < this.seen) this.seen = n;
    const talk = live && this.on && p && !p.autopilot;
    for (; this.seen < n; this.seen++) {
      const r = talk && onEvent(race.events[this.seen].text, race, p);
      if (r) this.say(r[0], r[1]);
    }
    if (!talk || !race.racing || p.finishedAt != null || p.dsq) return;
    const s = this.st;
    const tell = (segs, urgent) => { if (!urgent && race.time - s.last < QUIET) return false; if (!this.say(segs, urgent)) return false; s.last = race.time; return true; };

    // where time is going in the corners (qualifying and time trial too)
    if (!this.coach) this.coach = new Coach(race.profileFor(1.0).I.v, race.T.ds);
    if (p.pit) this.coach.cur = null;
    else {
      const near = race.order?.[race.order.indexOf(p) - 1];
      const clean = race.wetness < 0.2 && Math.abs(p.d) < race.T.width / 2 + 1 && !(near && p.interval > 0 && p.interval < 0.5) && p.body.tyreWear < 0.8;
      const verdict = this.coach.feed(p.idx, p.body.speed(), p.input?.brake ?? 0, p.lap, clean);
      if (verdict) tell([F(verdict)]);
    }

    // a sector just finished: fastest of anyone, or (alone on track) your own best
    const done = p.sectorIdx !== s.sec ? (s.sec = p.sectorIdx, (p.sectorIdx + 2) % 3) : -1;
    if (done >= 0 && p.lap >= 2 && !p.pit && (done === 2 ? p.lastLapValid : p.lapValid)) {
      const t = done === 2 ? p.lastSectors?.[2] : p.curSectors[done], others = race.entries.filter((e) => e !== p && e.bestSectors[done] != null);
      if (t != null && others.length && others.every((e) => t < e.bestSectors[done])) tell([F(`purple_${done + 1}`)]);
      else if (t != null && !others.length && p.bestSectors[done] === t && p.lap >= 3) tell([F(`pb_${done + 1}`)]);
    }
    if (race.mode !== 'race' || !race.order) return;
    const T = race.time - race.raceStart, k = race.order.indexOf(p), ahead = race.order[k - 1], behind = race.order[k + 1];
    const left = race.laps - p.lap + 1, drs = race.drsEnabled && p.body.p.drsCd > 0;
    // a message that is not urgent waits its turn: if he spoke a moment ago, it is simply not said
    const line = (segs, urgent) => { if (!urgent && race.time - s.last < QUIET) return false; if (!this.say(segs, urgent)) return false; s.last = race.time; return true; };

    // in and out of the pits: where you have come out, and the gap to the car in front
    if (p.pit) { s.wasPit = true; return; }
    if (s.wasPit) { s.wasPit = false; s.outT = 2.5; s.wear = 0; s.gaps = null; s.outLap = p.lap; }
    if (s.outT > 0 && (s.outT -= dt) <= 0) line(() => { const a = race.order[race.order.indexOf(p) - 1]; return a && p.interval < 6 ? [F('out'), P(p.pos), N('ahead', a), G(p.interval)] : [F('out'), P(p.pos)]; }, true) && ahead && (s.fight = ahead.id, s.fightT = race.time);
    if (s.outT > 0 || p.lap < 2) return; // the first lap sorts itself out without him
    // (who was where a moment ago: a car that has just gone past you is not one you have "caught")
    if (behind) s.was.set(behind.id, race.time);

    // attacked: the car behind has DRS on you (or, where there is no DRS, is right on you)
    if (behind && behind.finishedAt == null && !behind.pit && (drs ? behind.drsAvail : behind.interval > 0 && behind.interval < 0.5) && (s.def !== behind.id || race.time - s.defT > 120)) {
      if (line(drs ? [N('def', behind)] : [N('behind', behind), G(behind.interval)])) { s.def = behind.id; s.defT = race.time; }
    }
    // attacking: you have caught someone. Who, how far, and what he is on if it differs from you
    if (ahead && !ahead.pit && p.interval > 0 && p.interval < 1.0 && race.time - (s.was.get(ahead.id) ?? -99) > 45 && (s.fight !== ahead.id || race.time - s.fightT > 120)) {
      const segs = [N('ahead', ahead), G(p.interval)];
      if (race.pitRule === 'required' && ahead.stops === 0 && p.stops > 0) segs.push(F('must_stop'));
      else if (ahead.body.compound !== p.body.compound && ahead.body.compound !== 'W') segs.push(F(`t_${ahead.body.compound}`));
      if (line(segs)) { s.fight = ahead.id; s.fightT = race.time; }
    }

    // tyres at the end of their life, once a stint
    if (race.pitRule !== 'off' && left > 1 && p.body.tyreWear > 0.8 && s.wear < 1 && line([F('tyres_low')])) s.wear = 1;

    // across the line: only a gap that is moving, and the last lap
    if (p.lap !== s.lap) {
      s.lap = p.lap;
      if (left < 1) return;
      const g = { a: ahead ? p.interval : null, b: behind && behind.finishedAt == null ? behind.interval : null, an: ahead?.id, bn: behind?.id };
      const o = s.gaps, da = o && o.an === g.an && g.a != null && o.a != null ? g.a - o.a : 0, db = o && o.bn === g.bn && g.b != null && o.b != null ? g.b - o.b : 0;
      s.gaps = g;
      const say = [];
      if (left === 1) say.push(F('last_lap'));
      if (db < -0.2 && g.b > 1 && g.b < 4) say.push(N('behind', behind), G(g.b), F('closing'));
      else if (da < -0.2 && g.a > 1 && g.a < 4) say.push(N('ahead', ahead), G(g.a), F('catching'));
      if (p.penalty > 0 && left <= 2 && g.b != null && g.b < p.penalty + 2) say.push(F('pen_carry'), N('behind', behind), G(g.b));
      // the lap just done against the field: the fastest lap, or the sector that costs you most and who is quickest there
      if (p.lap >= 3 && p.lastLap != null && p.lap - 1 > (s.outLap ?? -1)) { // (not a lap with a pit stop in it)
        if (race.bestBy === p && p.lastLap === p.bestLap) say.push(F('fastest'));
        else {
          let worst = null;
          for (let q = 0; q < 3; q++) {
            const mine = p.lastSectors?.[q]; if (mine == null) continue;
            for (const e of race.entries) if (e !== p && e.bestSectors[q] != null && mine - e.bestSectors[q] > (worst?.d ?? 0.15) && !race.entries.some((o) => o !== p && o.bestSectors[q] != null && o.bestSectors[q] < e.bestSectors[q])) worst = { q, e, d: mine - e.bestSectors[q] };
          }
          const key = worst ? `${worst.q}:${worst.e.id}:${Math.round(worst.d * 5)}` : '';
          if (worst && worst.d < 3 && key !== s.lose) { s.lose = key; say.push(F(`lose_${worst.q + 1}`), N('quicker', worst.e), G(worst.d)); }
        }
      }
      if (say.length) line(say, left === 1);
    }
  }
}
