// Menu music, made here: a short synthesized loop (drums, bass, a plucked arpeggio and a pad), written
// for this game and played with the Web Audio API. There is no recording and no sample in it, so
// there is nothing to license. It plays on the menu only and fades out when a session starts.
//
//   music.arm()            start at the first click or key press (browsers allow sound only then)
//   music.play() / music.stop()
//   music.enabled = false  (remembered by the caller)
const BPM = 122, STEP = 60 / BPM / 4;          // sixteenth notes
const hz = (n) => 440 * 2 ** ((n - 69) / 12);  // MIDI note number to frequency
// Eight bars: A minor, F, C, G, twice, the second time with the arpeggio an octave up at the end.
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 1, 2, 1, 0, 2];
const BASS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];

let ctx = null, out = null, noise = null, timer = 0, step = 0, nextT = 0, playing = false, armed = false;

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  out = ctx.createGain(); out.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
  out.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
const env = (t, peak, attack, decay) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); g.connect(out); return g; };

function kick(t) {
  const o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
  o.connect(env(t, 0.9, 0.002, 0.22)); o.start(t); o.stop(t + 0.26);
}
function hat(t, level) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
  s.connect(f).connect(env(t, level, 0.001, 0.04)); s.start(t); s.stop(t + 0.06);
}
function clap(t) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.9;
  s.connect(f).connect(env(t, 0.32, 0.002, 0.13)); s.start(t); s.stop(t + 0.16);
}
function tone(t, note, type, peak, attack, decay, cutoff, detune = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(note); o.detune.value = detune;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3;
  f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.25), t + attack + decay);
  o.connect(f).connect(env(t, peak, attack, decay)); o.start(t); o.stop(t + attack + decay + 0.05);
}

function schedule(t, s) {
  const bar = Math.floor(s / 16) % 8, k = s % 16, chord = CHORDS[bar % 4];
  const lift = bar >= 6;                                   // the last two bars open up before the loop turns over
  if (k % 4 === 0) kick(t);
  if (k % 8 === 4) clap(t);
  hat(t, k % 4 === 2 ? 0.16 : 0.06);
  if (BASS[k]) tone(t, chord[0] - 24 + (k === 13 ? 12 : 0), 'sawtooth', 0.42, 0.004, 0.2, 520);
  tone(t, chord[ARP[k]] + (lift && k >= 8 ? 24 : 12), 'square', 0.11, 0.003, 0.16, lift ? 3600 : 2300);
  if (k === 0) for (const [i, n] of chord.entries()) { tone(t, n, 'sawtooth', 0.085, 0.5, STEP * 15, 1100, i * 7 - 7); tone(t, n + 12, 'sawtooth', 0.04, 0.7, STEP * 14, 1500, 6 - i * 5); }
}
function tick() {
  if (!playing) return;
  while (nextT < ctx.currentTime + 0.2) { schedule(nextT, step++); nextT += STEP; }
}

export const music = {
  enabled: true,
  volume: 0.4,
  get playing() { return playing; },
  play() {
    if (!this.enabled || playing) return;
    try {
      if (!ctx) build();
      ctx.resume();
      playing = true; step = 0; nextT = ctx.currentTime + 0.08;
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
      out.gain.linearRampToValueAtTime(this.volume, ctx.currentTime + 1.2);
      clearInterval(timer); timer = setInterval(tick, 60); tick();
    } catch (e) { playing = false; } // (no audio device: the menu is simply silent)
  },
  stop(fade = 0.6) {
    armed = false;
    if (!playing) return;
    playing = false; clearInterval(timer);
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { if (!playing) ctx.suspend(); }, fade * 1000 + 300);
  },
  // start at the next click or key press on the page (a page may not make sound before one)
  arm() {
    if (!this.enabled || playing || armed) return;
    armed = true;
    const go = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); if (armed) { armed = false; this.play(); } };
    addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
  },
  setMuted(on) { if (out && playing) out.gain.setTargetAtTime(on ? 0 : this.volume, ctx.currentTime, 0.05); },
};

// Test hook: render the loop without playing it and report its level (peak and average), so a
// change to the mix can be checked for clipping without listening. Not used by the game.
export async function measureMusic(seconds = 16) {
  const live = [ctx, out, noise];
  const off = new OfflineAudioContext(1, 44100 * seconds, 44100);
  ctx = off; out = off.createGain(); out.gain.value = music.volume; out.connect(off.destination);
  noise = off.createBuffer(1, 11025, 44100);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  for (let s = 0, t = 0.05; t < seconds - 0.5; s++, t += STEP) schedule(t, s);
  [ctx, out, noise] = live;
  const data = (await off.startRendering()).getChannelData(0);
  let peak = 0, sum = 0; for (const v of data) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / data.length).toFixed(3) };
}
