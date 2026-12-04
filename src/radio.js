// The race engineer. He watches the race the way a pit wall does (who is ahead and behind and by
// how much, whether a gap is growing or shrinking, tyre life, pit calls, the weather) and tells
// the driver in the short repeated phrases of a real team radio. The banners the race raises are
// only his cue; he never reads them out.
//
// Every phrase is a recorded clip (src/radio-lines.js lists them, assets/radio/ holds them). A
// message is a few clips played in a row through a radio channel (audio.js: narrow band, a little
// grit, slight static, a beep either side), with its words shown in the on-screen callout.
import { fixed as F, named as N, gap as G, pos as P } from './radio-lines.js';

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
  if (/^PIT LANE: LIMITER/.test(text)) return [[F('limiter')], 0];
  if ((m = text.match(/^STOP ([\d.]+)s/))) return [+m[1] > 3.6 ? [F('stop_slow'), F(`on_${p.body.compound}`)] : [F('stop_good'), G(+m[1]), F(`on_${p.body.compound}`)], 0];
  if (/^PIT ENTRY MISSED/.test(text)) return [[F('missed')], 1];
  if (/^FALSE START/.test(text)) return [[F('jump')], 1];
  if (/^DISQUALIFIED/.test(text)) return [[F('dsq')], 1];
  if (/^CHEQUERED FLAG/.test(text)) return [p.pos === 1 ? [F('win')] : p.pos === 2 ? [F('p2')] : p.pos === 3 ? [F('p3')] : [F('flag'), P(p.pos), F(p.pos <= 10 ? 'points' : 'nopoints')], 1];
  return null;
}

export class Radio {
  // show(text | null): the on-screen callout
  constructor(audio, show) {
    this.audio = audio; this.show = show || (() => {}); this.voice = true; this.on = true;
    this.clips = new Map(); this.queue = []; this.busy = false; this.gen = 0;
    this.reset(null);
  }
  reset(race) {
    const p = race?.player;
    this.seen = race ? race.events.length : 0;
    this.st = { lap: p?.lap ?? 0, pos: p?.pos ?? 0, posT: 0, start: !!race && race.racing && race.time - race.raceStart > 8, check: !!race && race.state !== 'grid', gaps: null, wear: 0, wasPit: false, outT: 0, contact: p?.contact ?? 0, hunt: -99, hunted: -99, last: -99 };
    this.queue.length = 0; this.gen++; this.busy = false;
    for (const s of this.playing || []) { try { s.stop(); } catch (e) { /* not started */ } }
    this.playing = []; this.audio.radio?.(false); this.show(null);
  }

  clip(id) {
    if (!this.clips.has(id)) {
      this.clips.set(id, fetch(new URL(`${id}.mp3`, BASE)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(id))))
        .then((b) => this.audio.ctx.decodeAudioData(b)).catch(() => { this.clips.delete(id); return null; }));
    }
    return this.clips.get(id);
  }

  // a message: its clips, in order. Urgent ones go to the front; chatter that has waited too long is dropped
  say(segs, urgent) {
    if (!segs?.length || !this.on) return;
    if (!urgent && this.queue.length >= 2) return;
    const m = { segs, urgent, at: Date.now() };
    if (urgent) this.queue.unshift(m); else this.queue.push(m);
    this.pump();
  }
  async pump() {
    if (this.busy) return;
    let m;
    while ((m = this.queue.shift()) && !m.urgent && Date.now() - m.at > 7000) m = null;
    if (!m) return;
    this.busy = true;
    const gen = this.gen, text = m.segs.map((s) => s.text).join(' '), ctx = this.audio.ctx;
    const done = () => { if (gen !== this.gen) return; this.audio.radio?.(false); this.show(null); this.busy = false; this.playing = []; setTimeout(() => this.pump(), 350); };
    const bufs = this.voice && ctx && this.audio.volume !== 0 ? await Promise.all(m.segs.map((s) => this.clip(s.id))) : [];
    if (gen !== this.gen) return;
    this.show(text);
    if (!bufs.length || bufs.some((b) => !b)) { setTimeout(done, 1800 + text.length * 55); return; } // no voice: the callout alone
    const input = this.audio.radio(true);
    let t = ctx.currentTime + 0.2;
    this.playing = bufs.map((b) => { const s = ctx.createBufferSource(); s.buffer = b; s.connect(input); s.start(t); t += b.duration + 0.05; return s; });
    setTimeout(done, (t - ctx.currentTime + 0.1) * 1000);
  }

  update(race, p, dt, live) {
    const n = race.events.length;
    if (n < this.seen) this.seen = n;
    const talk = live && this.on && p && !p.autopilot;
    for (; this.seen < n; this.seen++) {
      const r = talk && onEvent(race.events[this.seen].text, race, p);
      if (r) this.say(r[0], r[1]);
    }
    if (!talk) return;
    const s = this.st;
    if (!s.check && race.mode === 'race') { s.check = true; if (race.state === 'grid') this.say([F('radio_check')]); }
    if (race.quali && p.lap !== s.lap) { if (p.lap === 1 && s.lap < 1) this.say([F('quali_go')]); s.lap = p.lap; }
    if (race.mode !== 'race' || !race.racing || p.finishedAt != null || p.dsq || !race.order) return;
    const T = race.time - race.raceStart, k = race.order.indexOf(p), ahead = race.order[k - 1], behind = race.order[k + 1];
    const left = race.laps - p.lap + 1, drs = race.drsEnabled && p.body.p.drsCd > 0;
    const line = (segs, urgent) => { this.say(segs, urgent); s.last = race.time; };

    // the start, once the field has sorted itself out
    if (!s.start && T > 8) {
      s.start = true; s.pos = p.pos;
      const d = p.startPos - p.pos;
      line([F(d >= 2 ? 'start_good' : d <= -2 ? 'start_bad' : 'start_ok'), P(p.pos)]);
    }
    if (!s.start) return;

    // out of the pits
    if (p.pit) { s.wasPit = true; s.pos = p.pos; s.posT = 0; return; }
    if (s.wasPit) { s.wasPit = false; s.outT = 2.5; s.wear = 0; s.gaps = null; }
    if (s.outT > 0 && (s.outT -= dt) <= 0) {
      s.pos = p.pos;
      line(ahead && p.interval < 20 ? [F('out'), P(p.pos), N('ahead', ahead), G(p.interval)] : [F('out'), P(p.pos), F('out_clear')]);
    }

    // places won and lost on track (a change has to hold for a moment before he mentions it)
    if (p.pos !== s.pos) {
      s.posT += dt;
      if (s.posT > 2.2) {
        const gained = p.pos < s.pos; s.pos = p.pos; s.posT = 0;
        if (gained && p.pos === 1) line([F('lead')]);
        else if (gained && behind && !behind.pit) line(ahead && p.interval < 15 ? [N('passed', behind), P(p.pos), N('ahead', ahead), G(p.interval)] : [N('passed', behind), P(p.pos)]);
        else if (gained) line([F('gain_pit'), P(p.pos)]);
        else if (ahead) line([N('lostto', ahead), P(p.pos)]);
        s.hunt = s.hunted = race.time;
      }
    } else s.posT = 0;

    // contact with another car
    if ((p.contact ?? 0) > s.contact) {
      if (p.contact - s.contact > 15 && T > 10) line([F('contact')]);
      s.contact = p.contact;
    }

    // a fight arriving
    if (ahead && p.interval > 0 && p.interval < 0.9 && race.time - s.hunt > 45 && race.time - s.last > 8) {
      s.hunt = race.time;
      line(drs ? [N('drs', ahead)] : [N('ahead', ahead), G(p.interval)]);
    }
    if (behind && behind.interval > 0 && behind.interval < 0.6 && race.time - s.hunted > 50 && race.time - s.last > 8) {
      s.hunted = race.time;
      line(drs ? [N('def', behind)] : [N('behind', behind), G(behind.interval), F('cover')]);
    }

    // tyre life, once per stint at each stage
    const wear = p.body.tyreWear;
    if (race.pitRule !== 'off' && left > 1) {
      if (wear > 0.5 && s.wear < 1) { s.wear = 1; line([F('tyres_half')]); }
      else if (wear > 0.8 && s.wear < 2) { s.wear = 2; line([F('tyres_low')]); }
    }

    // across the line: what matters this lap
    if (p.lap !== s.lap) {
      const first = s.lap < 1; s.lap = p.lap;
      if (first || p.lap < 2 || left < 1) return;
      const say = [];
      if (left === 1) say.push(F('last_lap'));
      else if (left === 2 || left === 3 || left === 5 || left === 10) say.push(F(`laps_${left}`));
      else if (p.lap === Math.ceil(race.laps / 2) + 1 && race.laps >= 6) say.push(F('half'));
      if (race.bestBy === p && p.lastLap != null && p.lastLap === p.bestLap) say.push(F('fastest'));
      else if (p.lastLap != null && p.lastLap === p.bestLap && p.lap > 2) say.push(F('pb'));
      const g = { a: ahead && p.interval < 25 ? p.interval : null, b: behind && behind.finishedAt == null && behind.interval < 25 ? behind.interval : null, an: ahead?.id, bn: behind?.id };
      const o = s.gaps, da = o && o.an === g.an && g.a != null && o.a != null ? g.a - o.a : null, db = o && o.bn === g.bn && g.b != null && o.b != null ? g.b - o.b : null;
      s.gaps = g;
      const near = g.a != null && (g.a < 4 || p.lap % 2 === 0 || left <= 3);
      if (near) { say.push(N('ahead', ahead), G(g.a)); if (da != null && da < -0.15) say.push(F('catching')); else if (da != null && da > 0.25 && g.a < 6) say.push(F('away')); }
      if (g.b != null && (g.b < 3 || g.a == null)) { say.push(N('behind', behind), G(g.b)); if (db != null && db < -0.15) say.push(F('closing')); else if (db != null && db > 0.25) say.push(F('pulling')); }
      if (!near && !(g.b != null && g.b < 3) && p.lap % 2 === 1 && left > 1) say.push(F('clear'));
      if (p.penalty > 0 && left <= 2 && behind) say.push(F('pen_carry'));
      if (say.length) line(say, left === 1);
    }
  }
}
