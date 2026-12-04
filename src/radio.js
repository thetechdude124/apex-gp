// The race engineer's voice. Every message the race raises for the player (race.events) is read
// out by the browser's own speech voice, between two radio clicks, with the engine held down
// while he talks. An event's `say` is what is spoken; without one the banner text is tidied up.
const SKIP = /^(REACTION|PIT LANE: LIMITER)/;

export function spoken(ev) {
  if (ev.say) return ev.say;
  if (ev.type === 'go' && !/^STOP/.test(ev.text) || SKIP.test(ev.text)) return '';
  return ev.text
    .replace(/^\+(\d+)s PENALTY: (.*)$/, '$1 second penalty. $2')
    .replace(/WARNING (\d)\/(\d)/, 'warning $1 of $2')
    .replace(/STOP ([\d.]+)s/, '$1 second stop')
    .replace(/\+(\d+)s/g, 'plus $1 seconds')
    .replace(/DRS/g, 'D R S')
    .replace(/–/g, ' to ').replace(/[·:]/g, '.')
    .toLowerCase().replace(/d r s/g, 'D R S');
}

export class Radio {
  constructor(audio) {
    this.audio = audio; this.seen = 0; this.queued = 0; this.on = true; this.voice = null;
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (this.synth) { this.pick(); this.synth.addEventListener?.('voiceschanged', () => this.pick()); }
  }
  // a calm British male voice where the machine has one, otherwise any English voice
  pick() {
    const vs = this.synth.getVoices().filter((v) => /^en/i.test(v.lang));
    const want = [/^Daniel/, /UK English Male/, /^Arthur/, /^Oliver/, /Ryan|George/, /en-GB/i, /en-AU|en-IE/i];
    for (const w of want) { const v = vs.find((x) => w.test(x.name) || w.test(x.lang)); if (v) { this.voice = v; return; } }
    this.voice = vs[0] || null;
  }
  reset(race) { this.seen = race ? race.events.length : 0; this.queued = 0; this.synth?.cancel(); this.audio.duck?.(false); }
  update(race, live) {
    const n = race.events.length;
    if (n < this.seen) this.seen = n;
    for (; this.seen < n; this.seen++) if (live && this.on) this.speak(race.events[this.seen]);
  }
  speak(ev) {
    const text = spoken(ev);
    if (!text || !this.synth) return;
    const urgent = ev.type === 'pen' || ev.type === 'warn' || ev.type === 'finish';
    if (this.queued >= 2) { if (!urgent) return; this.synth.cancel(); this.queued = 0; } // never fall behind the race
    const u = new SpeechSynthesisUtterance(text);
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang || 'en-GB'; u.rate = 1.12; u.pitch = 0.9; u.volume = 1;
    let done = false;
    const end = () => { if (done) return; done = true; this.queued = Math.max(0, this.queued - 1); if (!this.queued) { this.audio.chirp?.(false); this.audio.duck?.(false); } };
    u.onstart = () => { this.audio.duck?.(true); this.audio.chirp?.(true); };
    u.onend = end; u.onerror = end;
    this.queued++;
    this.synth.speak(u);
  }
}
