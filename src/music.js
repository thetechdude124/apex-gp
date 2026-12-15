// Menu music, made here: a driving rock loop (distorted rhythm guitar, a lead line, bass and drums),
// written for this game and synthesized with the Web Audio API. There is no recording and no sample
// in it, so there is nothing to license. It plays on the menu only and fades out when a session starts.
//
//   music.arm()            start at the first click or key press (browsers allow sound only then)
//   music.play() / music.stop()
//   music.enabled = false  (remembered by the caller)
const BPM = 152, STEP = 60 / BPM / 4;          // sixteenth notes
const hz = (n) => 440 * 2 ** ((n - 69) / 12);  // MIDI note number to frequency
// Eight bars in E minor, played twice: the second time the lead guitar comes in over the riff.
const ROOTS = [40, 40, 48, 50, 40, 40, 43, 50];                 // E E C D | E E G D
const CHUG = [2, 0, 1, 1, 0, 1, 1, 0, 1, 0, 2, 1, 0, 1, 1, 0];  // 2 = open chord, 1 = palm-muted
const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0];
// the lead: [step in the bar, note, length in steps], four bars, over E E C D and again over E E G D
const LEAD = [
  [[0, 76, 3], [3, 74, 1], [4, 71, 4], [8, 74, 2], [10, 71, 2], [12, 69, 4]],
  [[0, 71, 2], [2, 74, 2], [4, 76, 6], [10, 79, 2], [12, 76, 4]],
  [[0, 72, 3], [3, 76, 1], [4, 79, 4], [8, 76, 2], [10, 74, 2], [12, 72, 4]],
  [[0, 74, 4], [4, 78, 4], [8, 81, 6], [14, 78, 2]],
];

let bus = null, ctx = null, out = null, noise = null, rhythm = null, lead = null, timer = 0, step = 0, nextT = 0, playing = false, armed = false;

// A guitar amplifier: hard clipping, then a speaker's band (nothing much below 90 Hz or above 4 kHz).
function amp(c, dest, drive, level, echo) {
  const pre = c.createGain(); pre.gain.value = drive;
  const shape = c.createWaveShaper(); const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(3 * x) * 0.9 + 0.1 * Math.sign(x) * (1 - Math.exp(-6 * Math.abs(x))); }
  shape.curve = curve; shape.oversample = '2x';
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
  const mid = c.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1400; mid.Q.value = 0.8; mid.gain.value = 5;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200; lp.Q.value = 0.7;
  const g = c.createGain(); g.gain.value = level;
  pre.connect(shape).connect(hp).connect(mid).connect(lp).connect(g).connect(dest);
  if (echo) { // a slap of delay on the lead
    const d = c.createDelay(1); d.delayTime.value = STEP * 3; const fb = c.createGain(); fb.gain.value = 0.3; const wet = c.createGain(); wet.gain.value = 0.28;
    g.connect(d); d.connect(fb).connect(d); d.connect(wet).connect(dest);
  }
  return pre;
}
function wire(c, dest) {
  out = dest;
  noise = c.createBuffer(1, Math.round(c.sampleRate * 0.5), c.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  rhythm = amp(c, dest, 7, 0.2, false);
  lead = amp(c, dest, 5, 0.17, true);
}
function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = (bus = ctx.createGain()); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
  master.connect(comp).connect(ctx.destination);
  wire(ctx, master);
}
const env = (t, peak, attack, decay, dest = out) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); g.connect(dest); return g; };

function kick(t) {
  const o = ctx.createOscillator(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.09);
  o.connect(env(t, 0.95, 0.002, 0.18)); o.start(t); o.stop(t + 0.22);
}
function snare(t, level = 0.5) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2100; f.Q.value = 0.6;
  s.connect(f).connect(env(t, level, 0.001, 0.15)); s.start(t); s.stop(t + 0.2);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
  o.connect(env(t, level * 0.55, 0.001, 0.1)); o.start(t); o.stop(t + 0.13);
}
function hat(t, level, decay = 0.035) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 8000;
  s.connect(f).connect(env(t, level, 0.001, decay)); s.start(t); s.stop(t + decay + 0.03);
}
// one guitar string into an amplifier: a sawtooth, damped by the palm when muted
function string(t, note, dur, dest, muted, level = 0.5, bend = 0) {
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(note);
  if (bend) { // vibrato on held lead notes
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.6; const depth = ctx.createGain(); depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(bend, t + Math.min(dur, 0.3));
    lfo.connect(depth).connect(o.detune); lfo.start(t); lfo.stop(t + dur + 0.1);
  }
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1;
  f.frequency.setValueAtTime(muted ? 1500 : 5200, t); f.frequency.exponentialRampToValueAtTime(muted ? 320 : 2200, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.004);
  g.gain.setValueAtTime(level, t + dur * (muted ? 0.3 : 0.8)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02);
}
function bass(t, note, dur) {
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(note);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 2;
  o.connect(f).connect(env(t, 0.42, 0.004, dur)); o.start(t); o.stop(t + dur + 0.05);
}

function schedule(t, s) {
  const bar = Math.floor(s / 16) % 16, k = s % 16, root = ROOTS[bar % 8];
  const lastBar = bar % 8 === 7;
  // drums: kick and snare backbeat, eighth-note hats, a crash where a section starts, a snare run into the turnaround
  if (KICK[k]) kick(t);
  if (k === 4 || k === 12) snare(t);
  if (lastBar && k >= 12) snare(t, 0.3 + 0.07 * (k - 12));
  if (k % 2 === 0) hat(t, k % 4 === 0 ? 0.11 : 0.07);
  if (k === 0 && bar % 8 === 0) hat(t, 0.22, 0.9);
  // rhythm guitar: a power chord (root, fifth, octave), palm-muted chugs between the open hits
  const hit = CHUG[k];
  if (hit) for (const n of hit === 2 ? [0, 7, 12] : [0, 7]) string(t, root + n, hit === 2 ? STEP * 2.6 : STEP * 0.95, rhythm, hit === 1, hit === 2 ? 0.5 : 0.6);
  if (hit) bass(t, root - 12, hit === 2 ? STEP * 2.4 : STEP * 0.9);
  // lead guitar on the second time round
  if (bar >= 8) for (const [at, note, len] of LEAD[bar % 4]) if (at === k) string(t, note, STEP * len * 0.96, lead, false, 0.5, len >= 4 ? 28 : 0);
}
function tick() {
  if (!playing) return;
  while (nextT < ctx.currentTime + 0.2) { schedule(nextT, step++); nextT += STEP; }
}

export const music = {
  enabled: true,
  volume: 0.42,
  get playing() { return playing; },
  play() {
    if (!this.enabled || playing) return;
    try {
      if (!ctx) build();
      ctx.resume();
      playing = true; step = 0; nextT = ctx.currentTime + 0.08;
      bus.gain.cancelScheduledValues(ctx.currentTime);
      bus.gain.setValueAtTime(bus.gain.value, ctx.currentTime);
      bus.gain.linearRampToValueAtTime(this.volume, ctx.currentTime + 1.2);
      clearInterval(timer); timer = setInterval(tick, 60); tick();
    } catch (e) { playing = false; } // (no audio device: the menu is simply silent)
  },
  stop(fade = 0.6) {
    armed = false;
    if (!playing) return;
    playing = false; clearInterval(timer);
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { if (!playing) ctx.suspend(); }, fade * 1000 + 300);
  },
  // start at the next click or key press on the page (a page may not make sound before one)
  arm() {
    if (!this.enabled || playing || armed) return;
    armed = true;
    const go = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); if (armed) { armed = false; this.play(); } };
    addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
  },
  setMuted(on) { if (bus && playing) bus.gain.setTargetAtTime(on ? 0 : this.volume, ctx.currentTime, 0.05); },
};

// Test hook: render the loop without playing it and report its level (peak and average), so a
// change to the mix can be checked for clipping without listening. Not used by the game.
export async function measureMusic(seconds = 26) {
  const live = [ctx, out, noise, rhythm, lead];
  const off = new OfflineAudioContext(1, 44100 * seconds, 44100);
  ctx = off; const master = off.createGain(); master.gain.value = music.volume; master.connect(off.destination);
  wire(off, master);
  for (let s = 0, t = 0.05; t < seconds - 0.5; s++, t += STEP) schedule(t, s);
  [ctx, out, noise, rhythm, lead] = live;
  const data = (await off.startRendering()).getChannelData(0);
  const level = (from, to) => { let peak = 0, sum = 0; for (let i = from; i < to; i++) { peak = Math.max(peak, Math.abs(data[i])); sum += data[i] * data[i]; } return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / (to - from)).toFixed(3) }; };
  const half = Math.round(44100 * STEP * 128); // the riff alone, then with the lead
  return { riff: level(0, Math.min(half, data.length)), withLead: level(Math.min(half, data.length), data.length) };
}
