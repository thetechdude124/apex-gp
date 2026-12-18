// Menu music, made here: a hard rock loop (two rhythm guitars left and right, a lead, bass and drums),
// written for this game and synthesized with the Web Audio API. There is no recording and no sample
// in it, so there is nothing to license. It plays on the menu only and fades out when a session starts.
//
// The guitars are plucked strings (a Karplus-Strong delay line per note, computed once and cached),
// not oscillators: a string's pick attack and its decaying overtones are what a distortion stage needs
// to sound like a guitar. Each goes through a boost, a clipping stage and a speaker-cabinet filter.
//
//   music.arm()            start at the first click or key press (browsers allow sound only then)
//   music.play() / music.stop()
//   music.enabled = false  (remembered by the caller)
const BPM = 158, STEP = 60 / BPM / 4;          // sixteenth notes
const hz = (n) => 440 * 2 ** ((n - 69) / 12);  // MIDI note number to frequency
const E = 40;                                  // the low E string
// Sixteen bars: an eight-bar riff on the low string, then eight bars of open chords under the lead.
// Riff bars: one entry per sixteenth. A number is semitones above low E, palm-muted; 'x' rests;
// an array [n] is an accented open power chord on that root, ringing until the next note.
const R1 = [[0], 'x', 0, 0, [3], 'x', 0, 0, [5], 'x', 0, 0, [3], 0, [5], 0];
const R2 = [[0], 'x', 0, 0, [3], 'x', 0, 0, [5], 'x', 0, [6], [5], 'x', [3], 'x'];
const R3 = [[0], 'x', 0, 0, [3], 'x', 0, 0, [5], 'x', 0, 0, [7], 0, [5], 0];
const R4 = [[8], 'x', 'x', [8], 'x', 'x', [10], 'x', 'x', [10], 'x', 'x', 12, 10, 7, 5];
const RIFF = [R1, R2, R3, R4, R1, R2, R3, R4];
const CHORDS = [0, 0, 8, 10, 0, 0, 3, 10];                         // E5 E5 C5 D5 | E5 E5 G5 D5 (above low E)
const STRUM = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0];    // where the chorus chords are struck
const KICK_A = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0];
const KICK_B = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0];
// the lead over the chorus: [step in the bar, note, length in steps, slide up from n semitones below]
const LEAD = [
  [[0, 76, 6, 2], [6, 79, 2], [8, 83, 4], [12, 81, 2], [14, 79, 2]],
  [[0, 76, 4], [4, 74, 2], [6, 76, 2], [8, 71, 8]],
  [[0, 72, 4, 2], [4, 76, 2], [6, 79, 2], [8, 84, 6], [14, 83, 2]],
  [[0, 81, 4], [4, 78, 4], [8, 74, 2], [10, 78, 2], [12, 81, 4]],
  [[0, 83, 6, 2], [6, 81, 2], [8, 79, 4], [12, 76, 2], [14, 79, 2]],
  [[0, 81, 2], [2, 79, 2], [4, 76, 4], [8, 88, 8, 3]],
  [[0, 86, 2], [2, 83, 2], [4, 79, 2], [6, 83, 2], [8, 86, 2], [10, 83, 2], [12, 79, 2], [14, 74, 2]],
  [[0, 78, 2], [2, 81, 2], [4, 86, 2], [6, 81, 2], [8, 90, 8, 2]],
];

let drums = null, bus = null, ctx = null, out = null, noise = null, amps = null, timer = 0, step = 0, nextT = 0, playing = false, armed = false;
const strings = new Map(), POWER = [0, 7, 12];

// One plucked string as a buffer. take: which guitarist (a different pick noise, so two takes do not phase).
function pluck(c, note, muted, take) {
  const key = `${c.sampleRate}:${note}:${muted ? 1 : 0}:${take}`;
  if (strings.has(key)) return strings.get(key);
  // (as long as the longest note in the score is held, 0.75 s, and a margin: the rest of a 2.2 s ring was memory nobody heard; tests/audio-music.test.mjs checks every note fits)
  const sr = c.sampleRate, f = hz(note), N = Math.max(2, Math.round(sr / f)), secs = muted ? 0.28 : 0.9, len = Math.round(sr * secs);
  const buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0);
  let seed = note * 977 + take * 7919 + (muted ? 31 : 0) + 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
  // the pick: a burst of noise, darkened, with the comb of a pick placed a fifth of the way along the string
  let lp = 0; const pick = Math.max(1, Math.round(N * 0.21));
  for (let i = 0; i < N; i++) { lp += (rnd() - lp) * 0.55; d[i] = lp; }
  for (let i = N - 1; i >= pick; i--) d[i] -= d[i - pick] * 0.7;
  // the string: each pass round it loses a little and its top end faster (much faster under the palm)
  const loss = muted ? 0.955 : 0.9965, bright = muted ? 0.32 : 0.62;
  for (let i = N; i < len; i++) d[i] = loss * (bright * d[i - N] + (1 - bright) * d[i - N - 1 < 0 ? 0 : i - N - 1]);
  for (let i = 0, n = Math.round(sr * 0.012); i < n; i++) d[len - 1 - i] *= i / n;
  const v = { buf, rate: f * N / sr }; // (the whole-sample period is a hair off pitch: played back at the corrected rate)
  strings.set(key, v); return v;
}
// A guitar amplifier and its speaker: tighten the lows, boost the mids, clip twice, then the cabinet
// (nothing below 85 Hz, a presence peak, and a steep roll-off above 4.5 kHz where a cone stops).
function amp(c, dest, drive, level, pan, echo) {
  const pre = c.createGain(); pre.gain.value = drive;
  const tight = c.createBiquadFilter(); tight.type = 'highpass'; tight.frequency.value = 140;
  const push = c.createBiquadFilter(); push.type = 'peaking'; push.frequency.value = 800; push.Q.value = 0.7; push.gain.value = 7;
  const curve = (k, bias) => { const a = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = i / 1023.5 - 1; a[i] = Math.tanh(k * (x + bias)) - Math.tanh(k * bias); } return a; };
  const s1 = c.createWaveShaper(); s1.curve = curve(4, 0.08); s1.oversample = '4x';
  const mid = c.createGain(); mid.gain.value = 2.2;
  const s2 = c.createWaveShaper(); s2.curve = curve(2.5, 0); s2.oversample = '4x';
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 85;
  const body = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 420; body.Q.value = 1.2; body.gain.value = -4;
  const pres = c.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2600; pres.Q.value = 1.1; pres.gain.value = 5;
  const lp1 = c.createBiquadFilter(); lp1.type = 'lowpass'; lp1.frequency.value = 4600; lp1.Q.value = 0.8;
  const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 5200; lp2.Q.value = 0.6;
  const g = c.createGain(); g.gain.value = level;
  const p = c.createStereoPanner(); p.pan.value = pan;
  pre.connect(tight).connect(push).connect(s1).connect(mid).connect(s2).connect(hp).connect(body).connect(pres).connect(lp1).connect(lp2).connect(g).connect(p).connect(dest);
  if (echo) { // the lead answers itself from the other side
    const d = c.createDelay(1); d.delayTime.value = STEP * 3; const fb = c.createGain(); fb.gain.value = 0.32; const wet = c.createGain(); wet.gain.value = 0.3;
    const far = c.createStereoPanner(); far.pan.value = -0.5;
    g.connect(d); d.connect(fb).connect(d); d.connect(wet).connect(far).connect(dest);
  }
  return pre;
}
function wire(c, dest) {
  out = dest;
  noise = c.createBuffer(1, Math.round(c.sampleRate * 1.2), c.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  amps = { left: amp(c, dest, 9, 0.14, -0.75, false), right: amp(c, dest, 9, 0.14, 0.75, false), lead: amp(c, dest, 14, 0.13, 0.2, true) };
  // the kit gets its own channel, up front: a little saturation for weight, and a short room behind it
  drums = c.createGain(); drums.gain.value = 1.9;
  const sat = c.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) cv[i] = Math.tanh(1.6 * (i / 511.5 - 1)) / Math.tanh(1.6); sat.curve = cv;
  const kit = c.createGain(); kit.gain.value = 0.62;
  drums.connect(sat).connect(kit).connect(dest);
  const room = c.createConvolver(), ir = c.createBuffer(2, Math.round(c.sampleRate * 0.5), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d2 = ir.getChannelData(ch); for (let i = 0; i < d2.length; i++) d2[i] = (Math.random() * 2 - 1) * (1 - i / d2.length) ** 3; }
  room.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.16; kit.connect(room).connect(wet).connect(dest);
}
function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = (bus = ctx.createGain()); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.12;
  master.connect(comp).connect(ctx.destination);
  wire(ctx, master);
  // a hidden tab's timers run once a second or less: the clock is stopped with the page, so the loop picks up where it was
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (playing) run(); });
}
const env = (t, peak, attack, decay, dest = out) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); g.connect(dest); return g; };

function kick(t) {
  const sub = ctx.createOscillator(); sub.frequency.setValueAtTime(70, t); sub.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  sub.connect(env(t, 0.7, 0.003, 0.24, drums)); sub.start(t); sub.stop(t + 0.3);
  const o = ctx.createOscillator(); o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.07);
  o.connect(env(t, 1, 0.002, 0.2, drums)); o.start(t); o.stop(t + 0.24);
  const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 1;
  s.connect(f).connect(env(t, 0.22, 0.001, 0.012, drums)); s.start(t); s.stop(t + 0.03); // the beater's click
}
function snare(t, level = 0.55) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = 0.5;
  s.connect(f).connect(env(t, level, 0.001, 0.19, drums)); s.start(t); s.stop(t + 0.24);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(165, t + 0.07);
  o.connect(env(t, level * 0.7, 0.001, 0.11, drums)); o.start(t); o.stop(t + 0.14);
}
function tom(t, f0, level = 0.5) {
  const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.16);
  o.connect(env(t, level, 0.002, 0.2, drums)); o.start(t); o.stop(t + 0.25);
}
function cymbal(t, level, decay, cut = 7500) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = cut;
  s.connect(f).connect(env(t, level, 0.001, decay, drums)); s.start(t); s.stop(t + Math.min(1.15, decay + 0.05));
}
// the hand on the strings: full level for the length of the note, then stopped
function hold(t, dur, level, dest) {
  const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.setValueAtTime(level, t + Math.max(0.01, dur - 0.025)); g.gain.linearRampToValueAtTime(0, t + dur);
  g.connect(dest); return g;
}
// strike one string: into which amplifier (or a hand already on the strings), held for how long (a hand stops it there)
function strike(t, note, dur, dest, muted, take, level = 0.5, slide = 0, vibrato = 0, hand = null) {
  const { buf, rate } = pluck(ctx, note, muted, take);
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
  if (slide) { s.playbackRate.setValueAtTime(rate * 2 ** (-slide / 12), t); s.playbackRate.exponentialRampToValueAtTime(rate, t + 0.09); }
  if (vibrato) { // held lead notes: the finger rocks the string
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.8; const depth = ctx.createGain(); depth.gain.setValueAtTime(0, t + 0.12); depth.gain.linearRampToValueAtTime(vibrato, t + 0.3);
    lfo.connect(depth).connect(s.detune); lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  s.connect(hand || hold(t, dur, level, dest)); s.start(t); s.stop(t + dur + 0.01);
}
// both rhythm guitarists play it: different strings, a few cents and milliseconds apart
function rhythm(t, root, dur, muted, chord) {
  for (const [dest, take, late, cents] of [[amps.left, 0, 0, -5], [amps.right, 1, 0.011, 6]]) {
    // (the three strings of a chord are stopped by one hand: one gain for them, not three)
    if (chord) { const hand = hold(t + late, dur, 0.42, dest); for (const n of POWER) strike(t + late, root + n, dur, dest, muted, take, 0.42, 0, 0, hand); }
    else strike(t + late, root, dur, dest, muted, take, 0.6);
    void cents;
  }
}
function bass(t, note, dur) {
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(note);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(260, t + Math.min(dur, 0.18));
  o.connect(f).connect(env(t, 0.5, 0.004, dur)); o.start(t); o.stop(t + dur + 0.05);
}
// how long a riff note rings: until the next thing the hand plays
const ring = (bar, k) => { let n = 1; while (k + n < 16 && bar[k + n] === 'x') n++; return n; };

function schedule(t, s) {
  const bar = Math.floor(s / 16) % 16, k = s % 16, chorus = bar >= 8, b = bar % 8;
  const fill = (b === 7 && k >= 12) || (b === 3 && k >= 14);
  // drums
  if (!fill && (chorus ? KICK_B : KICK_A)[k]) kick(t);
  if (!fill && (k === 4 || k === 12)) snare(t);
  if (fill) { [() => snare(t, 0.5), () => tom(t, 190), () => tom(t, 150), () => tom(t, 110)][b === 3 ? k - 14 : k - 12](); if (k % 2 === 0) kick(t); }
  if (!fill && !chorus && (k === 7 || k === 9)) snare(t, 0.14);               // ghost notes
  if (!chorus && b === 7 && k >= 8 && k < 12) snare(t, 0.2 + 0.08 * (k - 8));  // the roll into the chorus
  if (k === 0 && (b === 0 || b === 4)) cymbal(t, 0.26, 1.1, 5200);           // crash
  if (chorus) { if (k % 4 === 0) cymbal(t, 0.14, 0.3, 6500); else if (k % 2 === 0) cymbal(t, 0.07, 0.05); }               // open hat on the beat
  else if (k % 2 === 0) cymbal(t, k % 4 === 0 ? 0.1 : 0.06, 0.04);           // closed hats in eighths
  // rhythm guitars and bass
  if (!chorus) {
    const at = RIFF[b][k];
    if (at !== 'x') {
      const chord = Array.isArray(at), n = chord ? at[0] : at, len = chord ? ring(RIFF[b], k) : 1;
      rhythm(t, E + n, STEP * (chord ? len * 0.94 : 0.9), !chord, chord);
      bass(t, E - 12 + n, STEP * (chord ? len * 0.9 : 0.85));
    }
  } else {
    if (STRUM[k]) { let len = 1; while (k + len < 16 && !STRUM[k + len]) len++; rhythm(t, E + CHORDS[b], STEP * len * 0.96, false, true); }
    if (k % 2 === 0) bass(t, E - 12 + CHORDS[b], STEP * 1.7);
    for (const [at, note, len, slide] of LEAD[b]) if (at === k) strike(t, note, STEP * len * 0.97, amps.lead, false, 2, 0.5, slide || 0, len >= 4 ? 26 : 0);
  }
}
function tick() {
  if (!playing) return;
  // a timer that fell behind (a throttled or frozen page) does not play the notes it missed all at once: it rejoins the loop in time
  const now = ctx.currentTime;
  if (nextT < now - STEP) { const missed = Math.ceil((now - nextT) / STEP); step += missed; nextT += missed * STEP; }
  while (nextT < now + 0.25) { schedule(nextT, step++); nextT += STEP; }
}
// start or stop the clock and the timer to match the page: nothing is scheduled, and nothing computed, while it cannot be seen
function run() {
  clearInterval(timer); timer = 0;
  if (typeof document !== 'undefined' && document.hidden) { ctx.suspend(); return; }
  ctx.resume(); timer = setInterval(tick, 60); tick();
}

export const music = {
  enabled: true,
  volume: 0.36,
  get playing() { return playing; },
  play() {
    if (!this.enabled || playing) return;
    try {
      if (!ctx) build();
      playing = true; step = 0; nextT = ctx.currentTime + 0.08;
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setValueAtTime(bus.gain.value, ctx.currentTime);
      bus.gain.linearRampToValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime + 1.2);
      run();
    } catch (e) { playing = false; } // (no audio device: the menu is simply silent)
  },
  stop(fade = 0.6) {
    armed = false;
    if (!playing) return;
    playing = false; clearInterval(timer);
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + fade);
    // (the strings are let go with it: a few megabytes a note that a race has no use for, and each is a fraction of a millisecond to pluck again)
    setTimeout(() => { if (!playing) { ctx.suspend(); strings.clear(); } }, fade * 1000 + 300);
  },
  // start at the next click or key press on the page (a page may not make sound before one)
  arm() {
    if (!this.enabled || playing || armed) return;
    armed = true;
    const go = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); if (armed) { armed = false; this.play(); } };
    addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
  },
  muted: false, // the hosting site's sound switch, or an advert break
  setMuted(on) {
    this.muted = !!on;
    if (bus && playing) {
      const t = ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.setTargetAtTime(on ? 0 : this.volume, t, 0.05);
    }
  },
};

// Test hook: render the loop without playing it and report its level (peak and average), so a
// change to the mix can be checked for clipping without listening. Not used by the game.
export async function measureMusic(seconds = 52, wav = false) {
  const live = [ctx, out, noise, amps, drums];
  const off = new OfflineAudioContext(2, 44100 * seconds, 44100);
  ctx = off; const master = off.createGain(); master.gain.value = music.volume; master.connect(off.destination);
  wire(off, master);
  for (let s = 0, t = 0.05; t < seconds - 0.5; s++, t += STEP) schedule(t, s);
  [ctx, out, noise, amps, drums] = live;
  const buf = await off.startRendering(), data = buf.getChannelData(0), R = buf.getChannelData(1);
  if (wav) return [data, R];
  const level = (from, to) => { let peak = 0, sum = 0; for (let i = from; i < to; i++) { peak = Math.max(peak, Math.abs(data[i]), Math.abs(R[i])); sum += data[i] * data[i]; } return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / (to - from)).toFixed(3) }; };
  const half = Math.min(data.length, Math.round(44100 * STEP * 128)); // the riff, then the chorus with the lead
  return { riff: level(0, half), chorus: level(half, data.length) };
}
