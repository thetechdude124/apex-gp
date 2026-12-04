// The race engineer. He watches the race the way a pit wall does (who is ahead and behind and by
// how much, whether a gap is growing or shrinking, tyre life, pit calls, the weather) and talks to
// the driver about it in his own words. He does not read the screen out: the banners the race
// raises are only his cue to say something.
//
// The voice is the browser's speech voice (the best English one the machine has), played between
// two radio clicks over a little channel hiss, with the rest of the sound held down.
const pick = (list, memo) => { let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === memo.i) i = (i + 1) % list.length; memo.i = i; return list[i]; };
const surname = (e) => (e?.name || 'the car').trim().split(/\s+/).pop();
// gaps the way they are said on the radio: "four tenths", "one point two", "twelve seconds"
export const gapWords = (x) => (x < 0.95 ? `${Math.max(1, Math.round(x * 10))} tenths` : x < 10 ? x.toFixed(1) : `${Math.round(x)} seconds`);
export const lapWords = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m} ${s < 10 ? 'oh ' : ''}${s.toFixed(1)}`; };
const TYRE = { S: 'softs', M: 'mediums', H: 'hards', W: 'wets' };

// what he says when the race raises one of its banners (null: nothing, it speaks for itself)
function onEvent(text, race, p) {
  let m;
  if (/^DRS ENABLED/.test(text)) return [['D R S is enabled.', 'Okay, D R S is live now.'], 0];
  if ((m = text.match(/TRACK LIMITS WARNING (\d)/))) return [[
    ['Track limits. That is one strike, keep it inside the white lines.', 'Careful with track limits, they have noted that one.'],
    ['Track limits again. That is two strikes now.', 'That is a second strike for track limits. Tidy it up.'],
    ['That is three strikes. One more and it is a time penalty, so keep it clean.'],
  ][Math.min(2, +m[1] - 1)], 1];
  if (/PENALTY: TRACK LIMITS/.test(text)) return [['We have a three second penalty for track limits. Head down, we need to build a gap behind.', 'Three seconds added for track limits. Nothing we can do, just clean laps from here.'], 1];
  if (/^LAP INVALIDATED/.test(text)) return [['That lap is gone, track limits.', 'They have deleted that one. Track limits.'], 0];
  if (/^RAIN IS ON THE WAY/.test(text)) return [['Heads up, we have rain on the radar. It should be with us in a few minutes. Stay out for now.', 'We are expecting rain shortly. Tell us when the grip starts to go.'], 1];
  if (/^THE RAIN IS EASING/.test(text)) return [['The rain is easing off. Track will start to dry, keep the tyres cool on the wet patches.'], 1];
  if (/^RAIN: PIT FOR WET/.test(text)) return [['It is properly raining now. Box this lap for wets. Box, box.', 'Box, box. Box this lap. We are going on to the wets.'], 1];
  if (/^TRACK IS DRYING/.test(text)) return [['It is ready for slicks. Box this lap, box, box.', 'Okay, the crossover is here. Box this lap for slicks.'], 1];
  if (/^NO PIT STOP MADE/.test(text)) return [['We have not stopped, so that will be twenty seconds at the flag. Just bring it home.'], 1];
  if (/^LAST CHANCE/.test(text)) return [['Box this lap. Box, box. We have to stop now, there is no later.', 'Box, box, box. This is the last lap we can do it.'], 1];
  if (/^PIT WINDOW OPEN:/.test(text)) return [['Okay, the pit window is open. Box when you are ready, the tyres are waiting.', 'Pit window is open. Your call on the lap, just tell us when you are coming in.'], 0];
  if ((m = text.match(/^PIT WINDOW OPENS ON LAP (\d+)/))) return [[`It is early for a stop. The window opens on lap ${m[1]}.`], 0];
  if (/^TYRES ARE GOING OFF/.test(text)) return [['These tyres will not make the end. Box this lap, box, box.', 'We think the tyres are finished. Box at the end of this lap.'], 1];
  if (/^PIT LANE: LIMITER/.test(text)) return [['Limiter on. Hit your marks.', 'Okay, limiter. Watch for the crew.'], 0];
  if ((m = text.match(/^STOP ([\d.]+)s · (\w)/))) {
    const t = +m[1], tyres = TYRE[p.body.compound] || 'new tyres';
    return [t > 3.6 ? [`Sorry, that was a slow one, ${m[1]}. ${tyres} on. Let us get it back on track.`] : [`Good stop, ${m[1]}. You are on the ${tyres}. They are cold, so easy on the out lap.`, `${m[1]} seconds, nice work from the crew. ${tyres} on, build the temperature gently.`], 0];
  }
  if (/^PIT ENTRY MISSED/.test(text)) return [['You have missed the entry. Okay, stay out, we go again next lap.'], 1];
  if (/^FALSE START/.test(text)) return [['That was a jump start. We have a drive-through for it. Serve it in the next three laps.'], 1];
  if (/^DISQUALIFIED/.test(text)) return [['They have disqualified us. Sorry. Bring the car back.'], 1];
  if (/^CHEQUERED FLAG/.test(text)) {
    const n = p.pos;
    return [n === 1 ? ['Yes! P 1! You have won the race! Brilliant drive, absolutely brilliant.', 'That is the win! Get in there! What a drive.']
      : n <= 3 ? [`Chequered flag. P ${n}, that is a podium! Great job today.`, `P ${n}. On the podium. Really well driven.`]
      : n <= 10 ? [`Chequered flag. P ${n}. Good points today, well done.`, `P ${n} at the flag. Solid race, thank you.`]
      : [`Chequered flag. P ${n}. Tough one today. We will look at it and come back stronger.`], 1];
  }
  return null;
}

export class Radio {
  constructor(audio) {
    this.audio = audio; this.on = true; this.voice = null; this.queue = 0; this.keep = []; this.idle = 0; this.memo = {};
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (this.synth) { this.pick(); this.synth.addEventListener?.('voiceschanged', () => this.pick()); }
    this.reset(null);
  }
  // the most natural English voice on the machine: a downloaded high-quality one first, then
  // Chrome's own British voice, then the plain system ones
  pick() {
    const vs = this.synth.getVoices().filter((v) => /^en/i.test(v.lang));
    const score = (v) => (/premium/i.test(v.name) ? 60 : /enhanced/i.test(v.name) ? 50 : 0) + (/Google UK English Male/.test(v.name) ? 40 : 0)
      + (/en[-_]GB/i.test(v.lang) ? 20 : /en[-_](AU|IE|ZA)/i.test(v.lang) ? 10 : 0) + (/Daniel|Oliver|Jamie|Arthur|Malcolm|Male|Ryan|George/.test(v.name) ? 8 : 0)
      - (/Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley/.test(v.name) ? 100 : 0);
    this.voice = vs.sort((a, b) => score(b) - score(a))[0] || null;
  }
  reset(race) {
    this.seen = race ? race.events.length : 0;
    this.st = { lap: race?.player?.lap ?? 0, pos: race?.player?.pos ?? 0, posT: 0, start: !!race && race.racing && race.time - race.raceStart > 8, gaps: null, wear: 0, stops: race?.player?.stops ?? 0, wasPit: false, outT: 0, contact: race?.player?.contact ?? 0, hunt: -99, hunted: -99, last: -99 };
    this.synth?.cancel(); this.queue = 0; this.keep.length = 0; this.audio.radio?.(false);
  }

  update(race, p, dt, live) {
    // a voice that was cut off never reports that it ended: do not leave the channel open
    if (this.queue > 0 && this.synth && !this.synth.speaking && !this.synth.pending) { this.idle += dt; if (this.idle > 1.2) { this.queue = 0; this.keep.length = 0; this.audio.radio?.(false); } } else this.idle = 0;
    const n = race.events.length;
    if (n < this.seen) this.seen = n;
    const talk = live && this.on && p && !p.autopilot && this.audio.volume !== 0; // (muted: he is muted too)
    for (; this.seen < n; this.seen++) {
      const r = talk && onEvent(race.events[this.seen].text, race, p);
      if (r) this.say(pick(r[0], this.memo), r[1]);
    }
    if (!talk || race.mode !== 'race' || !race.racing || p.finishedAt != null || p.dsq || !race.order) return;
    const s = this.st, T = race.time - race.raceStart, k = race.order.indexOf(p), ahead = race.order[k - 1], behind = race.order[k + 1];
    const left = race.laps - p.lap + 1;
    const line = (list, urgent) => { this.say(pick(list, this.memo), urgent); s.last = race.time; };

    // the start, once the field has sorted itself out
    if (!s.start && T > 8) {
      s.start = true; s.pos = p.pos;
      const d = p.startPos - p.pos;
      line(d >= 2 ? [`Great start! Up to P ${p.pos}. Keep it clean through here.`, `Mega launch, you have made up ${d} places. P ${p.pos}.`]
        : d <= -2 ? [`Okay, P ${p.pos}. We lost a few off the line. Long race, settle into it.`]
        : [`Good start. P ${p.pos}. Settle in, look after the tyres.`, `Clean getaway. You are P ${p.pos}. Head down.`]);
    }
    if (!s.start) return;

    // out of the pits
    if (p.pit) { s.wasPit = true; s.pos = p.pos; s.posT = 0; return; }
    if (s.wasPit) { s.wasPit = false; s.outT = 2.5; s.stops = p.stops; s.wear = 0; s.gaps = null; }
    if (s.outT > 0 && (s.outT -= dt) <= 0) {
      s.pos = p.pos;
      line(ahead && p.interval < 20 ? [`Okay, you are out in P ${p.pos}. ${surname(ahead)} is ${gapWords(p.interval)} up the road.`, `P ${p.pos} on exit. ${surname(ahead)} ahead, ${gapWords(p.interval)}. Push now.`]
        : [`You are out in P ${p.pos}, clear track ahead. Use it.`]);
    }

    // places won and lost on track (a change has to hold for a moment before he mentions it)
    if (p.pos !== s.pos) {
      s.posT += dt;
      if (s.posT > 2.2) {
        const gained = p.pos < s.pos; s.pos = p.pos; s.posT = 0;
        if (gained && behind && !behind.pit && p.pos === 1) line(['That is the lead! P 1. Now pull the gap.', `You are leading the race. ${surname(behind)} behind, do not look back.`]);
        else if (gained && behind && !behind.pit) line(ahead ? [`Nice move. P ${p.pos}. ${surname(ahead)} is next, ${gapWords(p.interval)} ahead.`, `Great job, that is P ${p.pos}. Next car is ${surname(ahead)}, ${gapWords(p.interval)}.`, `Good overtake on ${surname(behind)}. P ${p.pos} now.`] : [`P ${p.pos}.`]);
        else if (gained) line([`${surname(behind)} has pitted, so that is P ${p.pos}.`, `You gain a place in the stops. P ${p.pos}.`]);
        else if (ahead && !p.pit) line([`Okay, ${surname(ahead)} got through. P ${p.pos}. Stay with him, we can get that back.`, `Lost one to ${surname(ahead)}. Do not let him go, stay in the tow.`, `P ${p.pos}. Regroup, he will be within D R S next lap.`]);
        s.hunt = s.hunted = race.time;
      }
    } else s.posT = 0;

    // contact with another car
    if ((p.contact ?? 0) > s.contact) {
      if (p.contact - s.contact > 15 && T > 10) line(['Are you okay? The car looks fine on the data. Keep going.', 'We saw the contact. No damage from what we can see. Carry on.', 'That was close. Everything looks all right from here.']);
      s.contact = p.contact;
    }

    // a fight arriving
    if (ahead && p.interval > 0 && p.interval < 0.9 && race.time - s.hunt > 45 && race.time - s.last > 8) {
      s.hunt = race.time;
      line(race.drsEnabled && p.body.p.drsCd > 0 ? [`You are within D R S of ${surname(ahead)}. Go and get him.`, `${gapWords(p.interval)} to ${surname(ahead)}. You have D R S, use it.`] : [`You are right with ${surname(ahead)} now. Pressure him into a mistake.`, `${surname(ahead)} is just ahead, ${gapWords(p.interval)}. Pick your moment.`]);
    }
    if (behind && behind.interval > 0 && behind.interval < 0.6 && race.time - s.hunted > 50 && race.time - s.last > 8) {
      s.hunted = race.time;
      line([`${surname(behind)} is right behind you, ${gapWords(behind.interval)}. Cover the inside.`, `Car behind is ${surname(behind)}, and he is close. Good exits, that is all you need.`, `${surname(behind)} is in your mirrors. Do not defend too early, just hit your marks.`]);
    }

    // tyre life, once per stint at each stage
    const wear = p.body.tyreWear;
    if (race.pitRule !== 'off' && left > 1) {
      if (wear > 0.5 && s.wear < 1) { s.wear = 1; line(['Tyres are about half gone. Look after the rears on the way out of the slow corners.', 'We are at half tyre life now. The pace is fine, just manage the traction.']); }
      else if (wear > 0.8 && s.wear < 2) { s.wear = 2; line(['These tyres are nearly finished. You will feel the rear going. Think about boxing.', 'Tyre life is getting critical. Bring it in when you can.']); }
    }

    // across the line: what matters this lap
    if (p.lap !== s.lap) {
      const first = s.lap < 1; s.lap = p.lap;
      if (first || p.lap < 2 || left < 1) return;
      const say = [];
      if (left === 1) say.push(pick(['Last lap. Last lap. Bring it home.', 'This is the final lap. Nice and clean.'], this.memo));
      else if (left === 3 || left === 5 || left === 10) say.push(`${left} laps to go.`);
      else if (p.lap === Math.ceil(race.laps / 2) + 1 && race.laps >= 6) say.push('That is half distance.');
      if (race.bestBy === p && p.lastLap != null && p.lastLap === p.bestLap) say.push(pick([`That is the fastest lap of the race, ${lapWords(p.lastLap)}.`, `Purple lap! ${lapWords(p.lastLap)}. Lovely.`], this.memo));
      else if (p.lastLap != null && p.lastLap === p.bestLap && p.lap > 2) say.push(pick([`Good lap, your best so far. ${lapWords(p.lastLap)}.`, `${lapWords(p.lastLap)}, that is a personal best. More of that.`], this.memo));
      const g = { a: ahead && p.interval < 25 ? p.interval : null, b: behind && behind.finishedAt == null && behind.interval < 25 ? behind.interval : null, an: ahead?.id, bn: behind?.id };
      const o = s.gaps, da = o && o.an === g.an && g.a != null && o.a != null ? g.a - o.a : null, db = o && o.bn === g.bn && g.b != null && o.b != null ? g.b - o.b : null;
      s.gaps = g;
      if (g.a != null && g.a < 4) {
        say.push(da != null && da < -0.15 ? pick([`You took ${gapWords(-da)} out of ${surname(ahead)} on that lap. Gap is ${gapWords(g.a)}.`, `${surname(ahead)} is ${gapWords(g.a)} ahead and you are catching him.`], this.memo)
          : da != null && da > 0.25 ? `${surname(ahead)} is pulling away, ${gapWords(g.a)} now. We need a bit more.`
          : `Gap to ${surname(ahead)} ahead is ${gapWords(g.a)}.`);
      } else if (g.a != null && (p.lap % 2 === 0 || left <= 3)) say.push(`${surname(ahead)} is ${gapWords(g.a)} up the road.`);
      if (g.b != null && g.b < 3) {
        say.push(db != null && db < -0.15 ? `${surname(behind)} is closing, ${gapWords(g.b)} behind.` : db != null && db > 0.25 ? pick([`You are pulling away from ${surname(behind)}. ${gapWords(g.b)} now.`, `Gap behind is growing, ${gapWords(g.b)}. Good work.`], this.memo) : `${gapWords(g.b)} behind to ${surname(behind)}.`);
      } else if (g.a == null && g.b != null) say.push(`You have ${gapWords(g.b)} in hand over ${surname(behind)}. Manage it.`);
      if (!say.length && p.lap % 2 === 0) say.push(pick(['Pace is good. Keep it coming.', 'You are in clear air. Just keep the rhythm.', 'All good on the car. Keep doing what you are doing.'], this.memo));
      if (p.penalty > 0 && left <= 2 && behind) say.push(`Remember we have ${p.penalty} seconds of penalty to cover.`);
      if (say.length) { this.say(say.join(' '), left === 1); s.last = race.time; }
    }
  }

  say(text, urgent) {
    if (!text || !this.synth) return;
    if (this.queue >= 2) { if (!urgent) return; this.synth.cancel(); this.queue = 0; this.keep.length = 0; } // never fall behind the race
    const u = new SpeechSynthesisUtterance(text);
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang || 'en-GB'; u.rate = 1.08; u.pitch = 0.92; u.volume = 1;
    let done = false;
    const end = () => { if (done) return; done = true; this.keep.splice(this.keep.indexOf(u), 1); this.queue = Math.max(0, this.queue - 1); if (!this.queue) this.audio.radio?.(false); };
    u.onstart = () => this.audio.radio?.(true);
    u.onend = end; u.onerror = end;
    this.queue++; this.keep.push(u); // (held on to: a collected utterance never reports its end)
    this.synth.speak(u);
  }
}
