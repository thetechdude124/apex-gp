// Race audio: an engine per car (player + nearest rivals), tyre squeal, wind, gear-shift
// cracks, impacts. The game and the sound lab use the same voices. Browsers without
// AudioWorklet get a simpler periodic waveform built from the same cylinder timings.
import { createRig } from './sound/rig.js?v=56';
import { voiceFor, CLOSED } from './sound/voices.js?v=56';
import { carParams } from './sim/vehicles.js';
import { tyreContacts } from './sound/contacts.js';
import { SurfaceSynth } from './sound/surface.js';
const PARKED = 4;  // voices kept ready for a car that comes back into earshot
const REST = 0.8;  // seconds of silence before the audio thread is stopped (longer than any fade or one-off sound here)
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.7;
  }
  init() {
    if (this.ctx) { if (!this.resting && this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    // made outside a click or key press (an online start, a link that starts the session) it is not allowed to run: the next one starts it
    if (typeof addEventListener === 'function') {
      const go = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); if (!this.resting && ctx.state === 'suspended') ctx.resume(); };
      addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
    }
    this.master = ctx.createGain(); this.master.gain.value = this.volume;
    // everything the game plays leaves through here, so the hosting site's sound switch and advert breaks can silence it
    this.out = ctx.createGain(); this.out.gain.value = this.siteMuted ? 0 : 1; this.out.connect(ctx.destination);
    const comp = (this.comp = ctx.createDynamicsCompressor());
    comp.threshold.value = -14; comp.ratio.value = 6;
    const makeup = ctx.createGain(); makeup.gain.value = 1.4; // the compressor holds peaks near 0.6: use the headroom
    const limit = (this.limit = ctx.createDynamicsCompressor()); limit.threshold.value = -5; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.05; // engine + radio together never clip
    this.master.connect(comp).connect(makeup).connect(limit).connect(this.out);
    // noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.player = this.makeEngine(1.0);
    this.rivals = [this.makeEngine(0.5), this.makeEngine(0.5), this.makeEngine(0.5)];
    this.rigOut = ctx.createGain(); this.rigOut.gain.value = 1.0;
    this.rigOut.connect(this.master);
    this.camera = 'TV POD';
    // tyre squeal
    this.squeal = this.makeNoise('bandpass', 1500, 6);
    this.wind = this.makeNoise('lowpass', 700, 0.7);
    this.initSurfaces();
    // front tyres scrubbing (understeer): a higher, hissier note than the rear squeal
    this.scrub = this.makeNoise('bandpass', 2600, 2.2);
    this.spool = 0; this.lastThr = 0; this.popT = 0; this.blipUntil = 0;
    this.turboAir = null; // (the oscillator engine's turbo: made with it, see fallback())
    this.idle = [];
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
  makeEngine(level) { return { level, out: null }; }
  // The oscillator engine of one slot, for browsers that cannot run the modelled voices. Built the first time
  // it has to sound: where the voices do run, four oscillators and a noise loop no longer turn over at zero gain.
  fallback(e) {
    const ctx = this.ctx;
    const out = (e.out = ctx.createGain()); out.gain.value = 0;
    const pan = (e.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null);
    const lp = (e.lp = ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.Q.value = 0;
    const oscillator = (e.oscillator = ctx.createOscillator());
    oscillator.connect(lp);
    if (pan) lp.connect(pan).connect(out);
    else lp.connect(out);
    out.connect(this.master);
    oscillator.start();
  }
  // Fourier series of one 720° cycle. The pressure of each bank and runner
  // travel time are audible even in this fallback.
  fallbackWave(voice, maxRpm) {
    const re = new Float32Array(65), im = new Float32Array(65);
    for (const [i, [angle, bank, p, ms]] of voice.cyl.entries()) {
      const pressure = voice.press?.[i] ?? p;
      const delay = angle / 720 + ms * .001 * maxRpm * .75 / 120;
      for (let k = 1; k < re.length; k++) {
        const a = voice.ex.bal[bank] * pressure / (1 + (k / voice.pulse.decay) ** 1.5);
        re[k] += a * Math.cos(2 * Math.PI * k * delay);
        im[k] += a * Math.sin(2 * Math.PI * k * delay);
      }
    }
    return this.ctx.createPeriodicWave(re, im);
  }
  // The modelled voice for one engine slot. Built (and rebuilt when the slot is handed to a different
  // kind of car) in the background; returns it once it is ready.
  rigFor(e, vehicle) {
    if (!this.ctx.audioWorklet || this.noRigs) return null;
    if (e.rigCar !== vehicle) {
      // the voice this slot had is parked, not thrown away: the next slot that needs that car takes it over at once
      const was = e.rig, wasCar = e.rigCar;
      e.rigCar = vehicle; e.rig = null; e.rigCam = '';
      const my = (e.rigGen = (e.rigGen || 0) + 1), at = this.idle.findLastIndex((o) => o.car === vehicle);
      if (at >= 0) { const [{ rig }] = this.idle.splice(at, 1); rig.wake(); e.rig = rig; }
      if (was) this.park(wasCar, was);
      if (at < 0) {
        const p = carParams(vehicle);
        createRig(this.ctx, { voice: voiceFor(vehicle), car: { rpmMax: p.rpmMax, rpmIdle: p.rpmIdle, gears: p.gears, closed: !!CLOSED[vehicle] }, out: this.rigOut })
          .then((r) => { if (this.noRigs) { r.dispose(); return; } if (e.rigGen !== my) { this.park(vehicle, r); return; } e.rig = r; e.rigCam = ''; })
          .catch(() => {
            this.noRigs = true;
            for (const slot of [this.player, ...this.rivals]) { slot.rig?.dispose(); slot.rig = null; }
            for (const o of this.idle.splice(0)) o.rig.dispose();
          });
      }
    }
    return e.rig;
  }
  // Only the last few parked voices are kept. Each is a processor with its own copy of the car's recording, four
  // noise loops and four echo lines, and over a long multi-class race they used to pile up for good.
  park(car, rig) {
    rig.sleep(); this.idle.push({ car, rig });
    while (this.idle.length > PARKED) this.idle.shift().rig.dispose();
  }
  // x (optional): { gear, speed, brake, drs, hybrid, dist } for the modelled voice
  setEngine(e, rpm, throttle, gain, panv = 0, doppler = 1, vehicle = 'formA', x = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.quiet && gain > 0) this.live();
    const can = !!this.ctx.audioWorklet && !this.noRigs;
    const rig = can ? (gain > 0 ? this.rigFor(e, vehicle) : e.rig) : null;
    // (while a voice is still being built its slot stays quiet: the oscillator engine below is only for browsers that cannot run the new one)
    if (can && !rig) return;
    if (rig) {
      const mine = e === this.player, cam = mine ? this.camera : 'CHASE';
      if (e.rigCam !== cam) { rig.camera(cam); e.rigCam = cam; }
      if (mine && t < this.blipUntil) throttle = Math.max(throttle, 0.75);
      const speed = x?.speed ?? 0, gear = x?.gear ?? 3, brake = x?.brake ?? 0, rf = rpm / (rig.voice.rpmMax / (rig.voice.rpmScale || 1));
      rig.set({ rpm, throttle, gear: gear >= 1 ? gear : 0, speed, drive: throttle > 0.05 ? throttle : speed > 2 ? -(0.3 + 0.45 * rf + 0.25 * brake) : 0,
        cut: mine && t < (this.cutUntil || 0), regen: x?.hybrid ? (brake > 0.1 ? Math.min(1, 0.4 + brake) : throttle < 0.05 && speed > 20 ? 0.3 : 0) : 0,
        drs: !!x?.drs, pitch: doppler, dist: x?.dist, pan: panv, gain: mine ? 1 : gain * e.level * 0.7 });
      return;
    }
    if (!e.out) { if (!gain) return; this.fallback(e); }
    if (gain && e.fallbackCar !== vehicle) {
      e.fallbackCar = vehicle;
      e.voice = voiceFor(vehicle);
      e.rpmMax = carParams(vehicle).rpmMax;
      e.oscillator.setPeriodicWave(this.fallbackWave(e.voice, e.rpmMax));
    }
    if (e === this.player && t < this.blipUntil) throttle = Math.max(throttle, .75);
    const cut = e === this.player && t < this.cutUntil;
    e.oscillator.frequency.setTargetAtTime(rpm * doppler / 120, t, .012);
    e.lp.frequency.setTargetAtTime(610 + 3200 * throttle + rpm * .1, t, .025);
    e.out.gain.setTargetAtTime(gain * e.level * (cut ? .06 : .21 + .7 * throttle), t, .008);
    if (e.pan) e.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, panv)), t, 0.05);
  }
  setSqueal(a) { if (this.ctx) this.squeal.g.gain.setTargetAtTime(a * 0.18, this.ctx.currentTime, 0.04); }
  setScrub(a) { if (this.ctx) this.scrub.g.gain.setTargetAtTime(a * 0.11, this.ctx.currentTime, 0.05); }
  setRain(a) { if (this.ctx) this.rain.g.gain.setTargetAtTime(a * 0.05, this.ctx.currentTime, 0.3); }
  async initSurfaces() {
    const ctx = this.ctx;
    if (ctx.audioWorklet) {
      try {
        await ctx.audioWorklet.addModule(new URL('./sound/surface-worklet.js?v=48', import.meta.url));
        const node = new AudioWorkletNode(ctx, 'apex-tyres', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
        });
        node.connect(this.master);
        this.sendSurface = frame => node.port.postMessage(frame);
        return;
      } catch (err) {
        console.warn('Using main-thread tyre audio', err);
      }
    }
    // Fall back to the same synth on the main thread, e.g. on a plain HTTP LAN.
    if (!ctx.createScriptProcessor) return;
    const synth = new SurfaceSynth(ctx.sampleRate);
    const node = ctx.createScriptProcessor(512, 0, 2);
    node.onaudioprocess = ({ outputBuffer }) => {
      synth.render(outputBuffer.getChannelData(0), outputBuffer.getChannelData(1));
    };
    node.connect(this.master);
    this.sendSurface = frame => synth.set(frame);
  }
  setSurface(race, car, distance, pan) {
    if (!this.sendSurface) return;
    const frame = tyreContacts(race, car, this.camera, distance, pan);
    if (frame || this.surfaceActive) this.sendSurface(frame);
    this.surfaceActive = !!frame;
  }
  setScrape(a) { if (this.ctx) this.scrape.g.gain.setTargetAtTime(a * 0.16, this.ctx.currentTime, 0.03); }
  // Turbo and exhaust character for the player's engine. Call every frame.
  setTurbo(rpm, throttle, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const { voice, rpmMax } = this.player;
    if (!this.noRigs && this.ctx.audioWorklet) return;
    if (!voice) return;
    const revs = Math.min(1, rpm / rpmMax);
    const want = voice.turbo ? throttle * revs : 0;
    this.spool += (want - this.spool) * Math.min(1, dt * (want > this.spool ? 3 : 4.5));
    this.turboAir ||= this.makeNoise('bandpass', 900, 1.1);
    this.turboAir.f.frequency.setTargetAtTime(800 + this.spool * 1400, t, .06);
    this.turboAir.g.gain.setTargetAtTime(this.spool ** 2 * .045, t, .06);
    if (this.lastThr > .7 && throttle < .25 && this.spool > .45) this.blowOff(this.spool);
    this.popT -= dt;
    if (throttle < .08 && revs > .72 && this.popT <= 0) {
      this.pop(.07 * voice.overrun.level);
      this.popT = .09 + Math.random() * .22;
    }
    this.lastThr = throttle;
  }
  blowOff(level) {
    if (!this.ctx) return;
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
    if (!this.noRigs && this.player.rig) { this.player.rig.shift(-1); return; }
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
    this.cutUntil = t + ((this.player.rigCar || this.player.fallbackCar) === 'formA' ? .03 : .07);
    if (!this.noRigs && this.player.rig) { this.player.rig.shift(1); return; }
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1000; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    src.connect(f).connect(g).connect(this.master); src.start(t, Math.random()); src.stop(t + 0.05);
  }
  // (with a modelled engine voice the wind is kept well under it: the voices were chosen without a wall of air noise over them)
  setWind(v) { if (this.ctx) { this.wind.g.gain.setTargetAtTime(Math.min(0.25, (v / 90) ** 2 * 0.25) * (this.player.rig ? 0.2 : 1), this.ctx.currentTime, 0.1); } }
  // a hard impact: the bang, the crunch of bodywork, and the low thud of the car stopping
  crash(level = 0.6) {
    if (!this.ctx) return;
    this.stir();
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
    this.stir();
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1;
    const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t + 0.1);
  }
  thump(level) {
    if (!this.ctx) return;
    this.stir();
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.min(1, level), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.35);
    this.crack(Math.min(0.8, level));
  }
  beep(freq = 880, dur = 0.12, level = 0.25) {
    if (!this.ctx) return;
    this.stir();
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  setSiteMuted(on) { this.siteMuted = !!on; if (this.out) this.out.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.02); }
  setMaster(v) {
    this.volume = v;
    if (!this.master) return;
    const t = this.ctx.currentTime, k = v / 0.7;
    this.master.gain.setTargetAtTime(v * (this.radioOn ? 0.6 : 1), t, 0.02);
    // the engineer and his static do not pass through the master: the volume (and the mute key) reaches them here
    if (this.radioOut) { this.radioOut.gain.setTargetAtTime(1.3 * k, t, 0.02); this.hiss.gain.setTargetAtTime(this.radioOn ? 0.02 * k : 0, t, 0.02); }
  }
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
      src.connect(f).connect(am).connect(g).connect(this.out); src.start();
    }
    if (!!this.radioOn === !!on) return this.radioIn;
    this.radioOn = !!on;
    this.stir();
    const v = this.volume / 0.7;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.volume * (on ? 0.6 : 1), t, on ? 0.04 : 0.2);
    this.radioOut.gain.setTargetAtTime(1.3 * v, t, 0.01);
    this.hiss.gain.setTargetAtTime(on ? 0.02 * v : 0, t, 0.02);
    // the beep that opens the channel (two rising notes) and closes it (one falling)
    const g = ctx.createGain(); g.connect(this.out);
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
    for (const e of [this.player, ...this.rivals]) { e.out?.gain.setTargetAtTime(0, t, 0.05); e.rig?.mute(); }
    this.setSqueal(0); this.setWind(0); this.setScrub(0);
    this.sendSurface?.({ mute: true });
    this.surfaceActive = false;
    this.turboAir?.g.gain.setTargetAtTime(0, t, 0.05);
    this.setScrape(0); this.setRain(0); this.spool = 0;
    if (!this.quiet) { this.quiet = true; this.nap(); }
  }
  // Nothing left to hear (the menu, a pause, the results): once the fades have run out the audio thread itself is
  // stopped, voices, noise loops and all, and the next engine frame starts it again.
  nap() {
    clearTimeout(this.napT);
    this.napT = setTimeout(() => { this.napT = 0; if (this.quiet && !this.radioOn) { this.resting = true; this.ctx.suspend(); } }, REST * 1000);
  }
  live() {
    this.quiet = false; clearTimeout(this.napT); this.napT = 0;
    if (this.resting) { this.resting = false; this.ctx.resume(); }
  }
  // a sound of its own while the rest is silent (a beep over the results, a late radio call): the thread runs for it, then stops again
  stir() {
    if (!this.quiet) return;
    if (this.resting) { this.resting = false; this.ctx.resume(); }
    this.nap();
  }
}
