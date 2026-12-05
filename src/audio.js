// Synthesised audio: an engine per car (player + nearest rivals), tyre squeal, wind, gear-shift
// cracks, impacts. No samples. The engines themselves are the voices in src/sound/ (one rig per
// car heard); the oscillator engines below only sound until those have loaded, or where the
// browser has no AudioWorklet.
import { createRig } from './sound/rig.js';
import { voiceFor, CLOSED } from './sound/voices.js';
import { carParams } from './sim/vehicles.js';
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.7;
  }
  init() {
    if (this.ctx) return;
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = ctx.createGain(); this.master.gain.value = this.volume;
    const comp = (this.comp = ctx.createDynamicsCompressor());
    comp.threshold.value = -14; comp.ratio.value = 6;
    const makeup = ctx.createGain(); makeup.gain.value = 1.4; // the compressor holds peaks near 0.6: use the headroom
    const limit = (this.limit = ctx.createDynamicsCompressor()); limit.threshold.value = -5; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.05; // engine + radio together never clip
    this.master.connect(comp).connect(makeup).connect(limit).connect(ctx.destination);
    // noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // Sum alternating three-cylinder banks. The bank pulse repeats at 1.5 times crank
    // speed, with the strongest harmonics at the combined six-cylinder firing rate.
    const harmonics = Float32Array.from([0, .22, 1, .12, .58, .09, .41, .06, .26, .04, .16, .03, .09]);
    this.boxerWave = ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
    // High-revving naturally aspirated flat-six race engine (the F2 car's voice): a hard-edged
    // howl. The firing order and its multiples carry the note, and the half orders between them
    // stay strong all the way up, which is what gives the rasp instead of a smooth whine.
    const howl = Float32Array.from([0, .34, 1, .40, .84, .30, .66, .22, .50, .15, .36, .11, .26, .07, .17, .05, .11, .03, .07]);
    this.howlWave = ctx.createPeriodicWave(new Float32Array(howl.length), howl);
    this.player = this.makeEngine(1.0);
    this.rivals = [this.makeEngine(0.5), this.makeEngine(0.5), this.makeEngine(0.5)];
    this.rigOut = ctx.createGain(); this.rigOut.gain.value = 1.0;
    this.rigOut.connect(this.master);
    this.camera = 'TV POD';
    // tyre squeal
    this.squeal = this.makeNoise('bandpass', 1500, 6);
    this.wind = this.makeNoise('lowpass', 700, 0.7);
    this.gravel = this.makeNoise('lowpass', 350, 0.8);
    // front tyres scrubbing (understeer): a higher, hissier note than the rear squeal
    this.scrub = this.makeNoise('bandpass', 2600, 2.2);
    // kerb rumble: low noise chopped at the rate the ridges pass under the tyre
    this.kerb = this.makeNoise('lowpass', 190, 2);
    this.kerbLfo = ctx.createOscillator(); this.kerbLfo.type = 'square'; this.kerbLfo.frequency.value = 30;
    this.kerbDepth = ctx.createGain(); this.kerbDepth.gain.value = 0;
    this.kerbLfo.connect(this.kerbDepth).connect(this.kerb.g.gain); this.kerbLfo.start();
    // turbo: an airy spool whoosh (filtered noise, nothing shrill) with a soft low whistle under it,
    // and the blow-off sigh when the throttle closes
    this.spool = 0; this.lastThr = 0; this.popT = 0; this.blipUntil = 0;
    this.turboAir = this.makeNoise('bandpass', 900, 1.1);
    this.whistle = ctx.createOscillator(); this.whistle.type = 'sine'; this.whistle.frequency.value = 900;
    this.whistleG = ctx.createGain(); this.whistleG.gain.value = 0;
    this.whistle.connect(this.whistleG).connect(this.master); this.whistle.start();
    // blown diffuser: with the throttle shut the exhaust keeps firing under the floor, a rough
    // stuttering drone that follows the revs
    {
      const g = (this.blownG = ctx.createGain()); g.gain.value = 0;
      const sh = ctx.createWaveShaper(); const cv = new Float32Array(512);
      for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; cv[i] = Math.tanh(x * 5); }
      sh.curve = cv;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.7;
      this.blownF = bp;
      this.blownOsc = [[0.5, 'sawtooth', 0.6], [0.25, 'square', 0.5], [0.752, 'sawtooth', 0.3]].map(([m, type, lv]) => { const o = ctx.createOscillator(); o.type = type; const og = ctx.createGain(); og.gain.value = lv; o.connect(og).connect(sh); o.start(); return { o, m }; });
      const trem = ctx.createGain(); trem.gain.value = 0.55;
      this.blownLfo = ctx.createOscillator(); this.blownLfo.type = 'sawtooth'; this.blownLfo.frequency.value = 31;
      const depth = ctx.createGain(); depth.gain.value = 0.45;
      this.blownLfo.connect(depth).connect(trem.gain); this.blownLfo.start();
      sh.connect(bp).connect(trem).connect(g).connect(this.master);
    }
    // floor scraping the road when the car bottoms out
    this.scrape = this.makeNoise('bandpass', 1500, 1.3);
    this.rain = this.makeNoise('highpass', 2400, 0.3);
  }
  makeNoise(type, freq, Q) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = Q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return { src, f, g };
  }
  makeEngine(level) {
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.6); }
    shaper.curve = curve;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 60;
    const mix = ctx.createGain(); mix.gain.value = 0.3;
    const oscs = [];
    const defs = [['sawtooth', 1, 0.5], ['square', 0.5, 0.35], ['sawtooth', 2, 0.22], ['triangle', 3, 0.12], ['sawtooth', 1.005, 0.3]];
    for (const [type, mult, gain] of defs) {
      const o = ctx.createOscillator(); o.type = type;
      const g = ctx.createGain(); g.gain.value = gain;
      o.connect(g).connect(mix); o.start();
      oscs.push({ o, mult, type, g, gain });
    }
    // turbo whistle
    const turbo = ctx.createOscillator(); turbo.type = 'sine';
    const tg = ctx.createGain(); tg.gain.value = 0;
    turbo.connect(tg).connect(out); turbo.start();
    mix.connect(shaper).connect(lp).connect(hp);
    if (pan) { hp.connect(pan).connect(out); } else hp.connect(out);
    out.connect(this.master);
    return { out, oscs, lp, pan, level, turbo, tg, mix };
  }
  // The modelled voice for one engine slot. Built (and rebuilt when the slot is handed to a different
  // kind of car) in the background; returns it once it is ready.
  rigFor(e, vehicle) {
    if (!this.ctx.audioWorklet || this.noRigs) return null;
    if (e.rigCar !== vehicle) {
      // the voice this slot had is parked, not thrown away: the next slot that needs that car takes it over at once
      const idle = (this.idle ||= {});
      if (e.rig) { e.rig.sleep(); (idle[e.rigCar] ||= []).push(e.rig); }
      e.rigCar = vehicle; e.rig = null; e.rigCam = '';
      const my = (e.rigGen = (e.rigGen || 0) + 1), parked = idle[vehicle]?.pop();
      if (parked) { parked.wake(); e.rig = parked; }
      else {
        const p = carParams(vehicle);
        createRig(this.ctx, { voice: voiceFor(vehicle), car: { rpmMax: p.rpmMax, rpmIdle: p.rpmIdle, gears: p.gears, closed: !!CLOSED[vehicle] }, out: this.rigOut })
          .then((r) => { if (e.rigGen !== my) { r.sleep(); (idle[vehicle] ||= []).push(r); return; } e.rig = r; e.rigCam = ''; })
          .catch(() => { this.noRigs = true; });
      }
    }
    return e.rig;
  }
  // x (optional): { gear, speed, brake, drs, hybrid, dist } for the modelled voice
  setEngine(e, rpm, throttle, gain, panv = 0, doppler = 1, vehicle = 'f1', x = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const can = !!this.ctx.audioWorklet && !this.noRigs;
    const rig = can ? (gain > 0 ? this.rigFor(e, vehicle) : e.rig) : null;
    // (while a voice is still being built its slot stays quiet: the oscillator engine below is only for browsers that cannot run the new one)
    if (can && !rig) { e.out.gain.setTargetAtTime(0, t, 0.03); e.tg.gain.setTargetAtTime(0, t, 0.03); return; }
    if (rig) {
      const mine = e === this.player, cam = mine ? this.camera : 'CHASE';
      if (e.rigCam !== cam) { rig.camera(cam); e.rigCam = cam; }
      if (mine && t < this.blipUntil) throttle = Math.max(throttle, 0.75);
      const speed = x?.speed ?? 0, gear = x?.gear ?? 3, brake = x?.brake ?? 0, rf = rpm / (rig.voice.rpmMax / (rig.voice.rpmScale || 1));
      rig.set({ rpm, throttle, gear: gear >= 1 ? gear : 0, speed, drive: throttle > 0.05 ? throttle : speed > 2 ? -(0.3 + 0.45 * rf + 0.25 * brake) : 0,
        cut: mine && t < (this.cutUntil || 0), regen: x?.hybrid ? (brake > 0.1 ? Math.min(1, 0.4 + brake) : throttle < 0.05 && speed > 20 ? 0.3 : 0) : 0,
        drs: !!x?.drs, pitch: doppler, dist: x?.dist, pan: panv, gain: mine ? 1 : gain * e.level * 0.7 });
      e.out.gain.setTargetAtTime(0, t, 0.03); e.tg.gain.setTargetAtTime(0, t, 0.03);
      return;
    }
    const f = (rpm / 60) * 3 * doppler; // 6 cylinders, 4-stroke -> 3 firings/rev
    // voice: the default V6 turbo, the Porsche's flat-six burble, or the F2 car's flat-six howl
    const voice = vehicle === 'porsche' ? 'boxer' : vehicle === 'f2' ? 'howl' : 'v6', boxer = voice === 'boxer', howl = voice === 'howl';
    if (e.voice !== voice) {
      e.voice = voice;
      for (const [i, v] of e.oscs.entries()) {
        if (boxer && i === 0) v.o.setPeriodicWave(this.boxerWave);
        else if (howl && (i === 0 || i === 4)) v.o.setPeriodicWave(this.howlWave);
        else v.o.type = v.type;
        // howl: the main voice plus a slightly detuned copy that beats against it
        v.g.gain.setTargetAtTime(boxer ? (i === 0 ? 1.12 : 0) : howl ? (i === 0 ? 1.15 : i === 4 ? 0.5 : 0) : v.gain, t, 0.015);
      }
      e.lp.Q.value = boxer ? 0.8 : howl ? 1.5 : 3;
    }
    for (const { o, mult } of e.oscs) o.frequency.setTargetAtTime(f * mult * 0.5, t, 0.015);
    if (e === this.player && t < this.blipUntil) throttle = Math.max(throttle, 0.95); // downshift blip
    // the howl opens up with revs far more than the turbo engines do: muffled off throttle, bright and raw near the limiter
    const cutoff = boxer ? 450 + throttle * 2350 + rpm * 0.21 : howl ? 380 + throttle * 1500 + rpm * (0.16 + 0.2 * throttle) : 500 + throttle * 3500 + rpm * 0.15;
    e.lp.frequency.setTargetAtTime(cutoff, t, 0.03);
    e.out.gain.setTargetAtTime(gain * e.level * (howl ? 0.3 + throttle * 0.8 : 0.35 + throttle * 0.65), t, 0.03);
    // straight-cut gear whine on the howl voice instead of a turbo whistle: quiet, and well below the shrill range
    e.turbo.frequency.setTargetAtTime(howl ? 260 + rpm * 0.115 : 700 + rpm * 0.08, t, 0.05);
    e.tg.gain.setTargetAtTime(boxer ? 0 : howl ? gain * 0.004 * (0.4 + 0.6 * throttle) : gain * 0.006 * throttle, t, 0.05);
    if (e.pan) e.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, panv)), t, 0.05);
  }
  setSqueal(a) { if (this.ctx) this.squeal.g.gain.setTargetAtTime(a * 0.18, this.ctx.currentTime, 0.04); }
  setScrub(a) { if (this.ctx) this.scrub.g.gain.setTargetAtTime(a * 0.11, this.ctx.currentTime, 0.05); }
  setRain(a) { if (this.ctx) this.rain.g.gain.setTargetAtTime(a * 0.05, this.ctx.currentTime, 0.3); }
  // v: speed (m/s) while a wheel is on a kerb, 0 otherwise
  setKerb(v) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, a = v > 3 ? Math.min(1, 0.35 + v / 80) : 0;
    this.kerbLfo.frequency.setTargetAtTime(Math.max(8, Math.min(90, v / 0.9)), t, 0.03);
    this.kerb.g.gain.setTargetAtTime(a * 0.22, t, 0.02);
    this.kerbDepth.gain.setTargetAtTime(a * 0.22, t, 0.02);
  }
  setScrape(a) { if (this.ctx) this.scrape.g.gain.setTargetAtTime(a * 0.16, this.ctx.currentTime, 0.03); }
  // Turbo and exhaust character for the player's engine. Call every frame.
  setTurbo(rpm, throttle, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.player.rig || this.player.voice !== 'v6') { // the modelled voices carry their own turbo and overrun; naturally aspirated ones have none
      this.spool = 0;
      this.lastThr = throttle;
      this.turboAir.g.gain.setTargetAtTime(0, t, 0.03);
      this.whistleG.gain.setTargetAtTime(0, t, 0.03);
      this.blownG.gain.setTargetAtTime(0, t, 0.03);
      return;
    }
    const revs = Math.min(1, Math.max(0, (rpm - 5000) / 6500));
    const want = throttle * revs;
    this.spool += (want - this.spool) * Math.min(1, dt * (want > this.spool ? 2.2 : 4.5));
    // spool: whoosh rises from ~800 Hz to ~2.2 kHz, whistle stays under 2 kHz
    this.turboAir.f.frequency.setTargetAtTime(800 + this.spool * 1400, t, 0.06);
    this.turboAir.g.gain.setTargetAtTime(this.spool * this.spool * 0.085, t, 0.06);
    this.whistle.frequency.setTargetAtTime(950 + this.spool * 900, t, 0.08);
    this.whistleG.gain.setTargetAtTime(this.spool * this.spool * 0.011, t, 0.08);
    // blown diffuser drone: loudest with the throttle shut at high revs
    const f = (rpm / 60) * 3;
    for (const { o, m } of this.blownOsc) o.frequency.setTargetAtTime(f * m, t, 0.02);
    this.blownF.frequency.setTargetAtTime(380 + revs * 520, t, 0.05);
    this.blownLfo.frequency.setTargetAtTime(22 + revs * 22, t, 0.05);
    const off = Math.max(0, 1 - throttle * 2.2);
    this.blownG.gain.setTargetAtTime(off * off * revs * 0.34 * (this.muted ? 0 : 1), t, 0.04);
    // blow-off: throttle snapped shut with the turbo spooled
    if (this.lastThr > 0.7 && throttle < 0.25 && this.spool > 0.45) this.blowOff(this.spool);
    // overrun burble while coasting at high revs: soft, low pops
    this.popT -= dt;
    if (throttle < 0.08 && rpm > 8800 && this.popT <= 0) { this.pop(0.05 + Math.random() * 0.05); this.popT = 0.09 + Math.random() * 0.22; }
    this.lastThr = throttle;
  }
  blowOff(level) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.22);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.11 * level, t + 0.025); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    src.connect(f).connect(g).connect(this.master); src.start(t, Math.random()); src.stop(t + 0.3);
  }
  // one overrun pop: a short, low, round thud from the exhaust (no ring, no metal)
  pop(level = 0.08, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650 + Math.random() * 350; f.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(f).connect(g).connect(this.master); src.start(t, Math.random()); src.stop(t + 0.07);
  }
  // downshift, as heard on an onboard: the engine itself blips (a brief bright surge of the engine
  // note as the revs jump) with a soft low bark from the exhaust underneath
  downshift(level = 0.3) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    this.blipUntil = t + 0.12;
    if (this.player.rig) { this.player.rig.shift(-1); return; }
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level * 0.5, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    src.connect(f).connect(g).connect(this.master); src.start(t, Math.random()); src.stop(t + 0.12);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(72, t + 0.08);
    const og = ctx.createGain(); og.gain.setValueAtTime(level * 0.22, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(og).connect(this.master); o.start(t); o.stop(t + 0.1);
  }
  // upshift: the ignition cut, a brief soft gap-and-tick rather than a crack
  upshift(level = 0.12) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    if (this.player.rig) { this.cutUntil = t + (this.player.rigCar === 'f1' ? 0.03 : 0.07); this.player.rig.shift(1); return; }
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1000; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    src.connect(f).connect(g).connect(this.master); src.start(t, Math.random()); src.stop(t + 0.05);
  }
  // (with a modelled engine voice the wind is kept well under it: the voices were chosen without a wall of air noise over them)
  setWind(v) { if (this.ctx) { this.wind.g.gain.setTargetAtTime(Math.min(0.25, (v / 90) ** 2 * 0.25) * (this.player.rig ? 0.2 : 1), this.ctx.currentTime, 0.1); } }
  setGravel(a) { if (this.ctx) this.gravel.g.gain.setTargetAtTime(a * 0.5, this.ctx.currentTime, 0.05); }
  // short dry noise burst (impacts, wheel guns)
  // a hard impact: the bang, the crunch of bodywork, and the low thud of the car stopping
  crash(level = 0.6) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const [hz, q, dur, g0] of [[2400, 0.7, 0.35, 0.9], [700, 0.8, 0.5, 1.1], [140, 0.9, 0.6, 1.4]]) {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q;
      const g = ctx.createGain(); g.gain.setValueAtTime(level * g0, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f).connect(g).connect(this.master); src.start(t, Math.random()); src.stop(t + dur + 0.05);
    }
  }
  crack(level = 0.4) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1;
    const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t + 0.1);
  }
  thump(level) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.min(1, level), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.35);
    this.crack(Math.min(0.8, level));
  }
  beep(freq = 880, dur = 0.12, level = 0.25) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  setMaster(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v * (this.radioOn ? 0.6 : 1), this.ctx.currentTime, 0.02); }
  // Pit radio. radio(true) opens the channel and returns the node to play the engineer's clips
  // into: a narrow telephone band with some grit, squeezed hard, the way a team radio sounds. A
  // beep and a slight static sit either side of and under the voice, and the rest of the sound
  // is held down a little while he talks. radio(false) closes it.
  radio(on) {
    if (!this.ctx) return null;
    const ctx = this.ctx, t = ctx.currentTime;
    if (!this.radioIn) {
      const hp = (this.radioIn = ctx.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = 280; hp.Q.value = 0.8;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3100; lp.Q.value = 0.9;
      const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1700; mid.Q.value = 1.0; mid.gain.value = 3.5;
      const grit = ctx.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * 3.2; curve[i] = Math.tanh(x) * 0.8; }
      grit.curve = curve; grit.oversample = '2x';
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 10; comp.attack.value = 0.002; comp.release.value = 0.08;
      const out = (this.radioOut = ctx.createGain()); out.gain.value = 0;
      hp.connect(lp).connect(mid).connect(grit).connect(comp).connect(out).connect(this.limit);
      // static: band noise with a slow uneven crackle on it
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = 0.6;
      const g = (this.hiss = ctx.createGain()); g.gain.value = 0;
      const wob = ctx.createOscillator(); wob.type = 'sawtooth'; wob.frequency.value = 23; const wobG = ctx.createGain(); wobG.gain.value = 0.35;
      const am = ctx.createGain(); am.gain.value = 0.65; wob.connect(wobG).connect(am.gain); wob.start();
      src.connect(f).connect(am).connect(g).connect(ctx.destination); src.start();
    }
    if (!!this.radioOn === !!on) return this.radioIn;
    this.radioOn = !!on;
    const v = this.volume / 0.7;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.volume * (on ? 0.6 : 1), t, on ? 0.04 : 0.2);
    this.radioOut.gain.setTargetAtTime(1.3 * v, t, 0.01);
    this.hiss.gain.setTargetAtTime(on ? 0.02 * v : 0, t, 0.02);
    // the beep that opens the channel (two rising notes) and closes it (one falling)
    const g = ctx.createGain(); g.connect(ctx.destination);
    for (const [k, f] of (on ? [1320, 1760] : [1480, 1100]).entries()) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const t0 = t + k * 0.07; o.connect(g); o.start(t0); o.stop(t0 + 0.055);
    }
    const lv = 0.05 * v;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + 0.006); g.gain.setValueAtTime(lv, t + 0.12); g.gain.linearRampToValueAtTime(0, t + 0.14);
    return this.radioIn;
  }
  silence() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const e of [this.player, ...this.rivals]) { e.out.gain.setTargetAtTime(0, t, 0.05); e.rig?.mute(); }
    this.setSqueal(0); this.setWind(0); this.setGravel(0); this.setScrub(0); this.setKerb(0);
    this.turboAir.g.gain.setTargetAtTime(0, t, 0.05); this.whistleG.gain.setTargetAtTime(0, t, 0.05); this.blownG.gain.setTargetAtTime(0, t, 0.05);
    this.setScrape(0); this.setRain(0); this.spool = 0;
  }
}
