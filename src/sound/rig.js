// One car's sound, as heard from one place.
//
//   const rig = await createRig(ctx, { voice, car: { rpmMax, rpmIdle, gears, closed }, out });
//   rig.set({ rpm, throttle, gear, speed, drive, cut, regen, drs, pitch, dist });   // every frame
//   rig.camera('COCKPIT' | 'TV POD' | 'CHASE' | 'FAR CHASE' | 'TRACKSIDE');
//   rig.shift(+1 | -1);   rig.dispose();
//
// The engine worklet hands over exhaust, intake, mechanical, transmission and turbo separately.
// Where the listener sits decides how much of each arrives and what is in the way: a helmet, a
// cabin, the car's own bodywork, or a hundred metres of air.
import { loadVantageBank, vantageRevision } from './vantage-bank.js';
import { loadAmgBank, amgRevision } from './amg-bank.js';
import { loadF2Bank, f2Revision } from './f2-bank.js';
import { loadOnboard, onboardRevision } from './falke-bank.js';
import { loadEvoBank, evoRevision } from './marlow-bank.js';
import { loadSF21, sf21Revision } from './sf21-bank.js';
import { loadGibsonBank, gibsonRevision } from './gibson-bank.js';
import { loadCadillacBank, cadillacRevision } from './cadillac-bank.js';

const WHEEL_R = 0.34;

// The straight-cut set is driven from the output shaft. During launch and a
// blipped downshift the engine can flare without the wheels speeding up.
export function meshHz(tr, gear, rps, wheel) {
  if (gear < 1) return 0;
  const teeth = tr.teeth[Math.min(gear, tr.teeth.length) - 1];
  return (tr.straight ? wheel * tr.straight.ratio : rps) * teeth;
}

// [exhaust, intake, mechanical, transmission, turbo, wind, wing, floor, tyres] gains, exhaust low-pass (Hz),
// everything low-pass (Hz), cabin boom (dB at ~115 Hz), reverb send
const MIX = {
  open: {
    // helmet, engine behind the driver's back, airbox directly overhead
    'COCKPIT':   { g: [0.5, 0.95, 0.75, 0.9, 0.8, 1.0, 0.5, 0.9, 0.35], exLp: 1900, lp: 5200, boom: 3, wet: 0.14, windHz: 520 },
    // camera on top of the airbox: intake roar and exhaust both clear, wind on the microphone
    'TV POD':    { g: [0.85, 1.0, 0.35, 0.5, 1.0, 0.7, 0.9, 0.3, 0.2], exLp: 7000, lp: 13000, boom: 0, wet: 0.15, windHz: 1500 },
    // behind the car: you are in the exhaust
    'CHASE':     { g: [1.0, 0.22, 0.08, 0.16, 0.5, 0.22, 0.35, 0.5, 0.5], exLp: 11000, lp: 15000, boom: 1, wet: 0.18, windHz: 900 },
    'FAR CHASE': { g: [0.85, 0.15, 0.04, 0.1, 0.35, 0.15, 0.2, 0.35, 0.4], exLp: 7000, lp: 9000, boom: 1, wet: 0.2, windHz: 800 },
    'TRACKSIDE': { g: [1.0, 0.3, 0.05, 0.12, 0.45, 0.0, 0.45, 0.3, 0.5], exLp: 12000, lp: 14000, boom: 0, wet: 0.32, windHz: 800 },
  },
  closed: {
    // inside the shell: the gearbox is bolted to it, the exhaust is outside and behind
    'COCKPIT':   { g: [0.5, 0.8, 0.85, 1.0, 0.7, 0.22, 0.1, 0.5, 0.55], exLp: 1500, lp: 6500, boom: 7, wet: 0.2, windHz: 380 },
    // roof or bonnet camera
    'TV POD':    { g: [0.75, 0.6, 0.3, 0.5, 0.8, 0.75, 0.7, 0.3, 0.3], exLp: 5500, lp: 12000, boom: 1, wet: 0.15, windHz: 1400 },
    'CHASE':     { g: [1.0, 0.2, 0.06, 0.2, 0.5, 0.22, 0.4, 0.4, 0.5], exLp: 11000, lp: 15000, boom: 2, wet: 0.18, windHz: 900 },
    'FAR CHASE': { g: [0.85, 0.14, 0.03, 0.12, 0.35, 0.15, 0.25, 0.3, 0.4], exLp: 7000, lp: 9000, boom: 2, wet: 0.2, windHz: 800 },
    'TRACKSIDE': { g: [1.0, 0.25, 0.04, 0.14, 0.45, 0.0, 0.45, 0.25, 0.5], exLp: 12000, lp: 14000, boom: 0, wet: 0.32, windHz: 800 },
  },
};
// Voices measured inside a real car already contain the cabin: the cockpit is played as measured,
// and the other positions keep the same character (the whine and the machinery are what make it this car)
// with a little less of the cabin and a little more of the engine itself.
const MIX_MEASURED = {
  'COCKPIT':   { g: [1.0, 0, 1.0, 1.0, 0, 0, 0, 0, 0], exLp: 20000, lp: 18000, boom: 0, wet: 0.02, windHz: 500 },
  'TV POD':    { g: [1.0, 0, 0.85, 0.8, 0, 0.3, 0, 0, 0], exLp: 20000, lp: 16000, boom: 0, wet: 0.03, windHz: 1400 },
  'CHASE':     { g: [1.1, 0, 0.65, 0.6, 0, 0.1, 0, 0.2, 0.2], exLp: 14000, lp: 15000, boom: 2, wet: 0.07, windHz: 900 },
  'FAR CHASE': { g: [1.0, 0, 0.5, 0.5, 0, 0.1, 0, 0.2, 0.2], exLp: 12000, lp: 10000, boom: 2, wet: 0.15, windHz: 800 },
  'TRACKSIDE': { g: [1.15, 0, 0.4, 0.45, 0, 0, 0, 0.2, 0.3], exLp: 12000, lp: 14000, boom: 2, wet: 0.3, windHz: 800 },
};
// A separate close-exhaust mic is available on the LMC55R.
const MIX_CADILLAC = Object.fromEntries(Object.entries(MIX_MEASURED).map(([cam, mix]) => {
  const [inside, outside] = {
    'COCKPIT': [1, 0], 'TV POD': [.79, .26], 'CHASE': [.23, .92],
    'FAR CHASE': [.15, .88], 'TRACKSIDE': [.07, 1.08],
  }[cam];
  return [cam, { ...mix, g: [inside, 0, outside, ...mix.g.slice(3)], boom: 0 }];
}));
// Flat-six camera placement: warm cabin/trackside reflections, clear sequential transaxle inside
// the shell, and fuller open-air twin-exit exhaust behind the car.
const MIX_FLATSIX = {
  'COCKPIT':   { g: [1.0, 0, 0, 0.68, 0, 0.14, 0.05, 0.25, 0.25], exLp: 15000, lp: 14500, boom: 2.0, wet: 0.12, windHz: 420 },
  'TV POD':    { g: [1.02, 0, 0, 0.52, 0, 0.28, 0.08, 0.12, 0.15], exLp: 16500, lp: 15500, boom: 0.8, wet: 0.10, windHz: 1300 },
  'CHASE':     { g: [1.14, 0, 0, 0.30, 0, 0.12, 0.04, 0.16, 0.18], exLp: 17000, lp: 16000, boom: 2.2, wet: 0.16, windHz: 900 },
  'FAR CHASE': { g: [1.02, 0, 0, 0.22, 0, 0.08, 0.02, 0.12, 0.14], exLp: 11500, lp: 10500, boom: 1.5, wet: 0.20, windHz: 800 },
  'TRACKSIDE': { g: [1.16, 0, 0, 0.22, 0, 0, 0, 0.12, 0.18], exLp: 14000, lp: 14500, boom: 0, wet: 0.28, windHz: 800 },
};
// A race voice with a tone map is one microphone's worth of engine: exhaust, intake, block and turbo are summed in
// these proportions (the roof camera's balance), corrected by the map, and then placed by MIX_MEASURED.
const PREMIX = { open: [0.85, 1.0, 0.35, 1.0], closed: [0.75, 0.6, 0.3, 0.8] };
// The tone map: for each band, the correction in dB at three engine speeds, with the throttle open and shut.
// The level of the engine against revs and load is in it too. Values were fitted so that the octave levels of the
// synthesized engine sit where an onboard microphone hears them; they are settings of eight ordinary filters.
export const TONE_HZ = [63, 125, 250, 500, 1000, 2000, 4000, 8000], TONE_RF = [0.5, 0.72, 0.93];
export function toneGains(tone, rf, load, out = []) {
  const x = rf <= TONE_RF[0] ? 0 : rf >= TONE_RF[2] ? 2 : rf < TONE_RF[1] ? (rf - TONE_RF[0]) / (TONE_RF[1] - TONE_RF[0]) : 1 + (rf - TONE_RF[1]) / (TONE_RF[2] - TONE_RF[1]);
  const i = Math.min(1, Math.floor(x)), f = x - i, w = Math.max(0, Math.min(1, load)) ** (tone.curve ?? 0.6);
  for (let b = 0; b < TONE_HZ.length; b++) {
    const pull = tone.pull[i][b] + (tone.pull[i + 1][b] - tone.pull[i][b]) * f, coast = tone.coast[i][b] + (tone.coast[i + 1][b] - tone.coast[i][b]) * f;
    out[b] = Math.round((coast + (pull - coast) * w) * 10) / 10;
  }
  return out;
}
export const CAMS = ['TV POD', 'COCKPIT', 'CHASE', 'FAR CHASE', 'TRACKSIDE'];

let noiseBuf = null;
const loaded = new WeakMap();
function noise(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (noiseBuf = b);
}

// A mixed grid can request four engines before the first module finishes.
function loadWorklet(ctx, url) {
  if (!loaded.has(ctx)) loaded.set(ctx, new Map());
  const modules = loaded.get(ctx);
  if (!modules.has(String(url))) {
    modules.set(String(url), ctx.audioWorklet.addModule(url).catch(err => {
      modules.delete(String(url));
      throw err;
    }));
  }
  return modules.get(String(url));
}

// Select the bank and its processor together. The 296 and 911 use the
// same processor with independent banks.
function onboardSource({ model, bank, engine }) {
  if (model === 'sf21') return { name:'sf21', load:loadSF21, revision:sf21Revision };
  if (model === 'vantage') return { name:'vantage', load:loadVantageBank, revision:vantageRevision };
  if (model === 'f2') return { name:'f2', load:loadF2Bank, revision:f2Revision };
  if (engine === 'm159') return { name:'amg', load:loadAmgBank, revision:amgRevision };
  if (bank === 'cadillac') return { name:'cadillac', load:loadCadillacBank, revision:cadillacRevision };
  if (bank === 'marlow') return { name:'marlow', load:loadEvoBank, revision:evoRevision };
  if (model === 'gibson') return { name:'gibson', load:loadGibsonBank, revision:gibsonRevision };
  return { name:'falke', load:() => loadOnboard(model), revision:onboardRevision };
}

// Share the decode across the player and rivals. decodeAudioData resamples to
// the context rate, so the worklet can read the loops at its own sample rate.
const recordings = new WeakMap();
function loadRecording(ctx, name) {
  if (!recordings.has(ctx)) recordings.set(ctx, new Map());
  const cache = recordings.get(ctx);
  if (!cache.has(name)) {
    const signal = globalThis.AbortSignal?.timeout?.(4000);
    const request = Promise.all([140, 180, 204, 228, 252, 280].map(async hz => {
      const url = new URL(`../../sound/recordings/loops/${name}-${hz}hz.flac`, import.meta.url);
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`${url.pathname} returned ${response.status}`);
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      return { hz, samples: buffer.getChannelData(0) };
    })).catch(error => {
      cache.delete(name);
      console.warn(name + ' unavailable, using synthesized engine', error);
      return null;
    });
    cache.set(name, request);
  }
  return cache.get(name);
}

export async function createRig(ctx, { voice, car, out, initial, workletUrl = new URL('./engine-worklet.js?v=56', import.meta.url) }) {
  let bank = null;
  // The legacy onboard banks are not distributed. The two new formula
  // recordings use the regular engine processor and its existing driveline.
  const LEGACY_BANKS = false;
  if (!LEGACY_BANKS && voice.onboard) voice = { ...voice, onboard: false };
  const source = voice.onboard && onboardSource(voice.onboard);
  if (source) {
    try {
      [bank] = await Promise.all([
        source.load(),
        loadWorklet(ctx, new URL(`./${source.name}-worklet.js?v=${source.revision}`, workletUrl)),
      ]);
    } catch (error) {
      // A missing recording or processor must not silence the entire grid.
      console.warn(voice.name + ' unavailable, using synthesized engine', error);
      voice = { ...voice, onboard: false };
    }
  }
  let recording = null;
  if (!bank) {
    [recording] = await Promise.all([
      voice.recording && ctx.decodeAudioData ? loadRecording(ctx, voice.recording) : null,
      loadWorklet(ctx, workletUrl),
    ]);
    if (voice.recording && !recording) voice = { ...voice, recording: null };
  }
  const tone = !bank && !recording && voice.tone;
  const flatSix = !bank && voice.flatSix;
  const TABLE = bank && source.name === 'cadillac' ? MIX_CADILLAC : flatSix ? MIX_FLATSIX : bank || recording || tone ? MIX_MEASURED : MIX[car.closed ? 'closed' : 'open'];
  const scale = voice.rpmScale || 1;
  const v = { ...voice, rpmMax: car.rpmMax * scale, rpmIdle: car.rpmIdle * scale };
  if (bank && voice.onboard.finalTeeth) v.trans = { ...v.trans, finalTeeth: voice.onboard.finalTeeth };
  // A mid-lap comparison starts at the running engine's speed and load.
  const start = { rpm: initial ? initial.rpm * scale : v.rpmIdle, load: initial?.throttle ?? 0, pitch: initial?.pitch ?? 1 };
  const node = new AudioWorkletNode(ctx, bank ? 'apex-' + source.name : 'apex-engine', {
    numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [5], parameterData: start,
    processorOptions: { voice: v, bank, recording, seed: Math.floor(Math.random() * 2 ** 32), start },
  });
  const P = (n) => node.parameters.get(n);
  const split = ctx.createChannelSplitter(5);
  node.connect(split);
  const G = (val = 0) => { const g = ctx.createGain(); g.gain.value = val; return g; };
  // (filter settings here move every frame, with the speed, the revs and the distance: they are worked out once per block, not once per sample)
  const F = (type, f, q = 0.7, gain = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; b.frequency.automationRate = b.gain.automationRate = 'k-rate'; return b; };
  const bus = G(1), master = G(0);
  // engine channels
  const ch = [0, 1, 2, 3, 4].map(() => G(0));
  const exLp = F('lowpass', 8000, 0.5), boom = F('peaking', 115, 1.1, 0), eq = [], eqDb = [], lean = G(1);
  if (bank) {
    // Route both onboard microphones through the same camera filters.
    const stereo = ctx.createChannelMerger(2);
    split.connect(stereo, 0, 0);
    split.connect(stereo, 1, 1);
    stereo.connect(exLp);
  } else if (tone) {
    const pre = tone.mix || PREMIX[car.closed ? 'closed' : 'open'];
    for (const hz of TONE_HZ) { const f = F('peaking', hz, 1.41, 0); eq.at(-1)?.connect(f); eq.push(f); }
    [0, 1, 2, 4].forEach((c, i) => { const g = G(pre[i]); split.connect(g, c); g.connect(eq[0]); });
    eq.at(-1).connect(lean).connect(exLp);
  } else {
    split.connect(exLp, 0);
    split.connect(ch[1], 1);
  }
  exLp.connect(boom).connect(ch[0]);
  if (flatSix) {
    // Subtle phase-safe mid/side decorrelation above ~280 Hz so the flat-six wraps around the
    // driver instead of sitting as a dead-center mono buzz, while summing cleanly to mono.
    const apL = F('allpass', 520, 0.7), apR = F('allpass', 1180, 0.7), sideHp = F('highpass', 280, 0.6);
    const sideL = G(0.18), sideR = G(-0.18), panL = ctx.createStereoPanner(), panR = ctx.createStereoPanner();
    panL.pan.value = -0.85; panR.pan.value = 0.85;
    ch[0].connect(sideHp);
    sideHp.connect(apL).connect(sideL).connect(panL).connect(bus);
    sideHp.connect(apR).connect(sideR).connect(panR).connect(bus);
  }
  for (let i = tone ? 3 : 2; i < (tone ? 4 : 5); i++) split.connect(ch[i], i);
  for (const c of ch) c.connect(bus);
  // air and road
  const srcs = [], src = (offset) => { const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true; s.start(0, offset); srcs.push(s); return s; };
  const wind = { f: F('lowpass', 700, 0.6), g: G(0) }; src(0.1).connect(wind.f).connect(wind.g).connect(bus);
  // the wing and its endplates shed vortices at a rate set by the speed: a breathy tone that climbs
  const wing = { f: F('bandpass', 700, 1.2), g: G(0) }; src(0.9).connect(wing.f).connect(wing.g).connect(bus);
  // the floor and diffuser: a low roar that swells as the car is sucked down
  const floor = { f: F('lowpass', 130, 1.2), g: G(0) }; src(1.7).connect(floor.f).connect(floor.g).connect(bus);
  const tyre = { f: F('bandpass', 420, 0.8), g: G(0) }; src(2.3).connect(tyre.f).connect(tyre.g).connect(bus);
  // what is between the car and the ear
  const allLp = F('lowpass', 14000, 0.5), pan = ctx.createStereoPanner();
  const dry = G(0), wet = G(0);
  bus.connect(allLp).connect(pan);
  pan.connect(dry).connect(master);
  // a place around the car: walls, barriers, a grandstand
  {
    const taps = [[.013, .39, -.65], [.027, .33, .66], [.071, .24, -.48], [.127, .19, .56]];
    const mixIn = G(1), damp = F('lowpass', 3100, 0.5);
    pan.connect(mixIn);
    for (const [t, fb, side] of taps) {
      const d = ctx.createDelay(.2), reflect = ctx.createStereoPanner(), g = G(fb);
      d.delayTime.value = t;
      reflect.pan.value = side;
      mixIn.connect(d).connect(g).connect(reflect).connect(damp);
      g.connect(d);
    }
    damp.connect(wet).connect(master);
  }
  master.connect(out);
  master.gain.setTargetAtTime(1, ctx.currentTime, initial ? 0.018 : 0.04);

  let mix = TABLE['TV POD'], cam = 'TV POD', gone = false, asleep = false;
  // (a parameter is only written when its value has moved: four cars times thirty parameters, sixty times a second, is otherwise a queue of thousands of events)
  const lastV = new Map();
  const T = (param, val, tc = 0.03) => {
    const was = lastV.get(param);
    if (was !== undefined && Math.abs(val - was) <= 1e-4 * Math.max(1, Math.abs(val))) return;
    lastV.set(param, val);
    if (initial && was === undefined) param.setValueAtTime(val, ctx.currentTime);
    else param.setTargetAtTime(val, ctx.currentTime, tc);
  };
  const burst = (type, f0, formA, q, level, dur, attack = 0.004) => {
    const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise(ctx);
    const f = F(type, f0, q); if (formA) f.frequency.exponentialRampToValueAtTime(formA, t + dur);
    const g = G(0); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  };
  const thud = (f0, formA, level, dur) => {
    const t = ctx.currentTime, o = ctx.createOscillator(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(formA, t + dur);
    const g = G(0); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.02);
  };

  return {
    node, voice: v,
    camera(name, gearbox = 'mix') {
      cam = name; mix = TABLE[name] || mix;
      if (gearbox === 'only') mix = { ...mix, g: mix.g.map((g, i) => i === 3 ? g : 0) };
      if (gearbox === 'off') mix = { ...mix, g: mix.g.map((g, i) => i === 3 ? 0 : g) };
      T(exLp.frequency, mix.exLp, 0.05); T(allLp.frequency, mix.lp, 0.05); T(boom.gain, mix.boom, 0.05);
      for (let i = 0; i < 5; i++) T(ch[i].gain, mix.g[i], 0.05);
    },
    // s: { rpm, throttle, gear (0 = neutral), speed (m/s), drive (-1..1), cut, regen, drs, pitch, dist (m, trackside), pan }
    set(s) {
      if (gone) return;
      const rpm = s.rpm * scale, rps = rpm / 60, wheel = s.speed / (2 * Math.PI * WHEEL_R), tr = v.trans;
      T(P('rpm'), rpm, 0.012); T(P('load'), s.throttle, 0.012); T(P('cut'), s.cut ? 1 : 0, 0.002);
      if (tone) {
        toneGains(tone, rpm / v.rpmMax, s.throttle, eqDb); for (let b = 0; b < eq.length; b++) T(eq[b].gain, eqDb[b], 0.02);
        // (how much of the engine is still heard through the ignition cut of an upshift is the car's)
        if (tone.fill) T(lean.gain, s.cut ? 10 ** (tone.fill / 20) : 1, 0.01);
      }
      T(P('drive'), s.drive ?? 0, 0.02); T(P('regen'), s.regen ?? 0, 0.03); T(P('pitch'), s.pitch ?? 1, 0.03);
      if (bank && source.name === 'marlow') {
        // Input shaft and crown wheel tracks measured independently.
        T(P('gearHz'), s.gear > 0 ? rps * 9.31 : 0, .008);
        T(P('finalHz'), wheel * 135, .012);
      } else if (tr) {
        T(P('gearHz'), meshHz(tr, s.gear, rps, wheel), tr.straight ? .003 : .008);
        T(P('finalHz'), wheel * tr.finalTeeth, 0.02);
      }
      // air: grows with the square of the speed; an open DRS flap sheds less and at a lower pitch
      const q = Math.min(1.3, (s.speed / 85) ** 2), drs = s.drs ? 1 : 0, g = mix.g;
      T(wind.f.frequency, mix.windHz + s.speed * 9, 0.1); T(wind.g.gain, q * 0.035 * g[5] * (1 - 0.22 * drs), 0.1);
      T(wing.f.frequency, (260 + s.speed * 11) * (1 - 0.3 * drs), 0.08); T(wing.g.gain, q * 0.006 * g[6] * (1 - 0.45 * drs), 0.1);
      T(floor.f.frequency, 90 + s.speed * 0.9, 0.1); T(floor.g.gain, q * 0.1 * g[7], 0.1);
      T(tyre.f.frequency, 300 + s.speed * 4, 0.1); T(tyre.g.gain, Math.min(1, s.speed / 60) * 0.012 * g[8], 0.1);
      // distance (trackside): quieter, duller, and somewhere to the left or right
      const d = cam === 'TRACKSIDE' ? Math.max(6, s.dist ?? 12) : 12;
      // Reserve headroom for the V8's shift crest during a close pass.
      const limit = cam === 'TRACKSIDE' && bank && source.name === 'vantage' ? .89 : 1.2;
      const distanceGain = Math.min(limit, 14 / d);
      T(wet.gain, mix.wet * Math.min(1, Math.sqrt(distanceGain)) * (s.gain ?? 1), 0.05);
      T(dry.gain, (cam === 'TRACKSIDE' ? distanceGain : 1) * (s.gain ?? 1), 0.03);
      if (cam === 'TRACKSIDE') T(allLp.frequency, Math.max(1800, 14000 / (1 + d / 90)), 0.05);
      T(pan.pan, Math.max(-0.9, Math.min(0.9, s.pan ?? 0)), 0.05);
    },
    // test hook: hear one engine channel alone, at unit gain and unfiltered
    solo(i) { mix = { ...mix, g: mix.g.map((_, k) => (k === i ? 1 : 0)), exLp: 20000, lp: 20000, boom: 0, wet: 0 }; this.camera('solo'); },
    // the gearbox itself: dogs slamming home, and the driveline taking up the slack
    shift(dir) {
      if (gone) return;
      if (bank) {
        node.port.postMessage(dir > 0 ? 'up' : 'down');
        return;
      }
      // The dogs going home: a tick and a knock, kept well under the engine. Nothing here stands in for the engine:
      // the gap of an upshift is its ignition cut, and the blip of a downshift is the engine itself, revs and
      // throttle rising together (the game opens the throttle for it).
      const k = mix.g[3] * (v.shift?.clack ?? 0.6), body = (tone ? 0.5 : mix.g[2] + 0.2) * (v.shift?.thud ?? 0.6);
      if (k > 0.001) burst('bandpass', dir > 0 ? 2100 : 1700, 0, 1.4, 0.25 * k, 0.03, 0.002);
      if (k && body > 0.001) thud(dir > 0 ? 150 : 120, 55, 0.21 * body, 0.06);
      // how far the blip stands out of the overrun differs from car to car: the engine's own level is leaned on for a moment
      if (dir < 0 && tone && v.shift?.blip) {
        const t = ctx.currentTime;
        lean.gain.cancelScheduledValues(t); lean.gain.setTargetAtTime(10 ** (v.shift.blip / 20), t, 0.012); lean.gain.setTargetAtTime(1, t + 0.1, 0.035);
      }
    },
    // parked: silent and not computing, but ready to be handed to another car at once
    sleep() { if (gone) return; master.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => { if (asleep) node.port.postMessage('sleep'); }, 200); asleep = true; },
    wake() { if (gone) return; asleep = false; node.port.postMessage('wake'); master.gain.setTargetAtTime(1, ctx.currentTime, 0.03); },
    mute() { if (!gone) { T(dry.gain, 0, 0.04); T(wet.gain, 0, 0.04); } },
    dispose() {
      if (gone) return; gone = true;
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      setTimeout(() => { try { node.port.postMessage('stop'); for (const s of srcs) s.stop(); node.disconnect(); master.disconnect(); } catch (e) { /* already gone */ } }, 300);
    },
  };
}
