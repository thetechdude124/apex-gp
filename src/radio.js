// The race engineer. He speaks only when he has something the driver can use, in the clipped
// phrases of a real team radio:
//   every lap: laps to go, the gap ahead and behind by name and how each moved that lap, what the
//   car ahead is on or owes (tyres, a stop, a penalty), and the sector that cost you most;
//   as it happens: the car behind getting DRS, a rival pitting, the fastest sector of anyone,
//   pit calls, penalties, track limits, the weather;
//   and where you are giving time away in a corner: braking, minimum speed, exit (src/coach.js).
// No praise, no running commentary, and never two messages close together unless one is urgent.
//
// Every phrase is a recorded clip (src/radio-lines.js lists them, assets/radio/ holds them). A
// message is a few clips played in a row through a radio channel (audio.js: narrow band, a little
// grit, slight static, a beep either side), with its words shown in the on-screen callout.
import { fixed as F, named as N, gap as G, pos as P, allClips, MAX_TURN } from './radio-lines.js';
import { Coach } from './coach.js';

const QUIET = 12; // seconds he leaves between messages that are not urgent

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
    this.st = { lap: p?.lap ?? 0, gaps: null, wear: 0, wasPit: false, outT: 0, last: -99, def: null, defT: -99, drsOn: null, drsT: -99, pos: 0, na: null, nb: null, pitted: null, sec: p?.sectorIdx ?? 0, lose: '' };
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

  // A message is live or it is nothing: there is no queue, and he never waits for a recording. If
  // he is already talking, an ordinary message is dropped; an urgent one (a pit call, a penalty)
  // waits for him to finish, but only a few seconds; the ones that cannot wait (you have crashed,
  // the safety car, the green flag) cut him off. segs may be a function, called at the moment he
  // starts to speak, so the position and the gaps in it are the ones that are true right then (it
  // returns null to say nothing after all).
  say(segs, urgent) {
    if (!segs || !this.on) return false;
    if (this.busy && urgent === 2) this.stop();
    if (this.busy) { if (urgent) this.next = { segs, until: Date.now() + 4000 }; return !!urgent; }
    this.play(segs);
    return true;
  }
  stop() {
    this.gen++; this.busy = false; this.next = null;
    for (const s of this.playing || []) { try { s.stop(); } catch (e) { /* not started */ } }
    this.playing = []; this.audio.radio?.(false); this.show(null);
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

  update(race, p, dt, live) {
    if (!this.loaded) this.preload();
    // the calls that cannot wait are decoded ahead of time, so the first one is as quick as the rest
    if (!this.warm && this.audio.ctx && this.clips.size > 100) { this.warm = true; for (const id of this.clips.keys()) if (/^(out_me|sc_|green|yellow|dmg_|box_|tl_|crashed_X|flag)/.test(id)) this.clip(id); }
    const n = race.events.length;
    if (n < this.seen) this.seen = n;
    const talk = live && this.on && p && !p.autopilot;
    for (; this.seen < n; this.seen++) {
      const ev = race.events[this.seen];
      const r = talk && !(p.dnf && !/^CRASHED/.test(ev.text)) && onEvent(ev, race, p); // (out of the race: he asks if you are all right, and that is all)
      if (r) this.say(r[0], r[1]);
    }
    if (!talk || !race.racing || p.finishedAt != null || p.dsq) return;
    const s = this.st;
    // a message that is not urgent waits its turn: if he spoke a moment ago, it is simply not said
    const tell = (segs, urgent) => { if (!urgent && race.time - s.last < QUIET) return false; if (!this.say(segs, urgent)) return false; s.last = race.time; return true; };

    // where time is going in the corners (qualifying and time trial too)
    if (!this.coach) this.coach = new Coach(race.profileFor(1.0).I.v, race.T.ds);
    if (p.pit) this.coach.cur = null;
    else {
      const near = race.order?.[race.order.indexOf(p) - 1];
      const clean = race.wetness < 0.2 && !race.scOut && Math.abs(p.d) < race.T.width / 2 + 1 && !(near && p.interval > 0 && p.interval < 0.5) && p.body.tyreWear < 0.8;
      const verdict = this.coach.feed(p.idx, p.body.speed(), p.input?.brake ?? 0, p.lap, clean, race.time, Math.abs(p.d) > race.T.width / 2 + 1.2);
      if (verdict) {
        // "Turn four. You're braking too early. Try twenty metres later."
        const d = this.coach.detail, say = [F(d.last ? 'last_corner' : `turn_${Math.min(MAX_TURN, d.turn)}`), F(verdict)];
        if (verdict === 'brake_early' && d.later >= 10) say.push(F(`later_${Math.min(60, d.later)}`));
        else if (verdict === 'too_hot') say.push(F(`earlier_${d.earlier}`));
        else if (verdict === 'over_slow' && d.kmh >= 5) say.push(F(`kmh_${Math.min(30, d.kmh)}`));
        else if (this.coach.lost >= 0.25 && this.coach.lost < 3) say.push(F('lost'), G(this.coach.lost));
        tell(say);
      }
    }

    // a sector just finished: fastest of anyone, or (alone on track) your own best
    const done = p.sectorIdx !== s.sec ? (s.sec = p.sectorIdx, (p.sectorIdx + 2) % 3) : -1;
    if (done >= 0 && p.lap >= 2 && !p.pit && (done === 2 ? p.lastLapValid : p.lapValid)) {
      const t = done === 2 ? p.lastSectors?.[2] : p.curSectors[done], others = race.entries.filter((e) => e !== p && e.bestSectors[done] != null);
      if (t != null && others.length && others.every((e) => t < e.bestSectors[done])) tell([F(`purple_${done + 1}`)]);
      else if (t != null && !others.length && p.bestSectors[done] === t && p.lap >= 3) tell([F(`pb_${done + 1}`)]);
    }
    if (race.mode !== 'race' || !race.order) return;
    // a yellow flag ahead (a car stopped or crawling on the road), once each time
    const yel = !race.scOut && race.flagAt(p.idx) === 'yellow' && p.body.speed() > 20;
    if (yel && !s.yel && !race.sc) tell([F('yellow')], true);
    s.yel = yel;
    if (race.scOut) { s.lap = p.lap; s.gaps = null; s.pos = p.pos; this.coach.cur = null; return; } // behind the safety car there is nothing to add
    const T = race.time - race.raceStart, k = race.order.indexOf(p), ahead = race.order[k - 1], behind = race.order[k + 1];
    const left = race.laps - p.lap + 1, drs = race.drsEnabled && p.body.p.drsCd > 0;

    // in and out of the pits: where you have come out, and the gap to the car in front
    if (p.pit) { s.wasPit = true; return; }
    if (s.wasPit) { s.wasPit = false; s.outT = 2.5; s.wear = 0; s.gaps = null; s.outLap = p.lap; s.lap = p.lap; s.pos = p.pos; } // (the pit exit call stands in for this lap's update)
    if (s.outT > 0 && (s.outT -= dt) <= 0) tell(() => { const a = race.order[race.order.indexOf(p) - 1]; return a && p.interval < 6 ? [F('out'), P(p.pos), N('ahead', a), G(p.interval)] : [F('out'), P(p.pos)]; }, true) ;
    if (s.outT > 0 || T < 15) return; // (the run to the first corner sorts itself out without him)

    // attacked: the car behind has DRS on you (or, where there is no DRS, is right on you)
    if (behind && behind.finishedAt == null && !behind.pit && (drs ? behind.drsAvail : p.lap >= 2 && behind.interval > 0 && behind.interval < 0.5) && (s.def !== behind.id || race.time - s.defT > 120)) {
      if (tell(drs ? [N('def', behind)] : [N('behind', behind), G(behind.interval)])) { s.def = behind.id; s.defT = race.time; }
    }
    // attacking: you have DRS on the car ahead (said when you get it on a new car, not every zone)
    if (drs && p.drsAvail && ahead && !ahead.pit && (s.drsOn !== ahead.id || race.time - s.drsT > 120)) {
      if (tell([F('have_drs')])) { s.drsOn = ahead.id; s.drsT = race.time; }
    }
    // a car you are racing has pitted
    for (const e of [s.na, s.nb]) if (e && e.pit && s.pitted !== e.id && e.finishedAt == null && tell([N('pitted', e)])) s.pitted = e.id;
    s.na = ahead && !ahead.pit && p.interval < 4 ? ahead : null; s.nb = behind && !behind.pit && behind.interval < 4 ? behind : null;

    // tyres, once a stint at each stage
    const wear = p.body.tyreWear;
    if (race.pitRule !== 'off' && left > 1) {
      if (wear > 0.8 && s.wear < 2) { if (tell([F('tyres_low')])) s.wear = 2; }
      else if (wear > 0.5 && s.wear < 1 && tell([F('tyres_half')])) s.wear = 1;
    }

    // Every lap, across the line, the update a driver gets on a real radio: laps to go, position if
    // it has changed, the gap to the car ahead and whether it is coming or going, what he is on, the
    // car behind the same way. Then where the lap was lost against the field.
    if (p.lap !== s.lap) {
      s.lap = p.lap;
      if (left < 1 || p.lap < 2) return; // (crossing the line off the grid is not a lap)
      const g = { a: ahead && p.interval < 10 ? p.interval : null, b: behind && behind.finishedAt == null && behind.interval < 10 ? behind.interval : null, an: ahead?.id, bn: behind?.id };
      const o = s.gaps, da = o && o.an === g.an && g.a != null && o.a != null ? g.a - o.a : 0, db = o && o.bn === g.bn && g.b != null && o.b != null ? g.b - o.b : 0;
      s.gaps = g;
      const say = [];
      if (left === 1) say.push(F('last_lap'));
      else if (left === 2 || left === 3 || left === 5 || left === 10) say.push(F(`laps_${left}`));
      if (p.pos !== s.pos) { s.pos = p.pos; say.push(P(p.pos)); }
      if (g.a != null) {
        say.push(N('ahead', ahead), G(g.a));
        if (da < -0.15) say.push(F('catch_by'), G(-da)); else if (da > 0.3) say.push(F('away'));
        if (ahead.penalty > 0 && g.a < ahead.penalty + 3) say.push(F('pen_ahead'));
        else if (g.a < 2.5 && race.pitRule === 'required' && ahead.stops === 0 && p.stops > 0) say.push(F('must_stop'));
        else if (g.a < 2.5 && ahead.body.compound !== p.body.compound && /^[SMH]$/.test(ahead.body.compound)) say.push(F(`t_${ahead.body.compound}`)); // (only the dry compounds have a line: any other value, from a remote car say, is passed over, not looked up)
      }
      if (g.b != null) {
        say.push(N('behind', behind), G(g.b));
        if (db < -0.15) say.push(F('close_by'), G(-db));
      }
      if (p.penalty > 0 && left <= 2 && g.b != null && g.b < p.penalty + 2) say.push(F('pen_carry'));
      // the lap just done against the field: the fastest lap, or the sector that costs you most and who is quickest there
      if (say.length <= 6 && p.lap >= 3 && p.lastLap != null && p.lap - 1 > (s.outLap ?? -1)) { // (not a lap with a pit stop in it)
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
      if (say.length) tell(say, true); // (the lap update is the one message that waits for him to finish, briefly)
    }
  }
}
