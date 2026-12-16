// The synthesized race voices (src/sound/voices.js RACE, src/sound/rig.js tone map and gear changes) against a
// stand-in AudioContext that keeps what was scheduled: no recording is fetched, a downshift is the engine's own
// blip and not a puff of noise, and the tone map stays inside what eight ordinary filters should be asked to do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Audio } from '../src/audio.js';
import { createRig, toneGains, TONE_HZ, TONE_RF } from '../src/sound/rig.js';
import { voiceFor, PICKS, VOICES } from '../src/sound/voices.js';
import { carParams } from '../src/sim/vehicles.js';

globalThis.setTimeout = () => 0;
globalThis.clearTimeout = () => {};
let fetched = 0;
globalThis.fetch = async () => { fetched++; throw new Error('nothing is fetched for an engine'); };

function fakeContext() {
  const made = [];
  const param = (name) => ({
    name, value: 0, events: [],
    setValueAtTime(v, t) { assert.ok(Number.isFinite(v), name); this.value = v; this.events.push(['set', v, t]); return this; },
    linearRampToValueAtTime(v, t) { assert.ok(Number.isFinite(v), name); this.value = v; this.events.push(['lin', v, t]); return this; },
    exponentialRampToValueAtTime(v, t) { assert.ok(Number.isFinite(v) && v !== 0, name); this.value = v; this.events.push(['exp', v, t]); return this; },
    setTargetAtTime(v, t) { assert.ok(Number.isFinite(v), name); this.value = v; this.events.push(['target', v, t]); return this; },
    cancelScheduledValues() { return this; },
  });
  const node = (kind, own = {}) => {
    const n = new Proxy({ kind, to: [], connect(dest) { n.to.push(dest); return dest; }, disconnect() {},
      start(t = 0) { n.startAt = t; }, stop(t = 0) { n.stopAt = t; }, setPeriodicWave() {}, ...own },
    { get: (o, k) => (k in o || typeof k !== 'string' ? o[k] : (o[k] = param(kind + '.' + k))) });
    made.push(n); return n;
  };
  const ctx = {
    made, sampleRate: 48000, currentTime: 10, state: 'running', destination: { kind: 'destination' },
    suspend: () => Promise.resolve(), resume: () => Promise.resolve(),
    createBuffer: (ch, len) => ({ sampleRate: 48000, duration: len / 48000, getChannelData: () => new Float32Array(len) }),
    createPeriodicWave: () => ({}),
    audioWorklet: { addModule: async () => {} },
  };
  for (const kind of ['Gain', 'BiquadFilter', 'Oscillator', 'BufferSource', 'DynamicsCompressor', 'StereoPanner', 'WaveShaper', 'Delay', 'ChannelSplitter', 'ChannelMerger']) ctx['create' + kind] = () => node(kind);
  globalThis.AudioWorkletNode = class {
    constructor(c, name, options) {
      const params = new Map();
      return node('Worklet', { name, options, said: [], port: { postMessage() {} }, parameters: { get: (k) => { if (!params.has(k)) params.set(k, param(k)); return params.get(k); } } });
    }
  };
  globalThis.window = { AudioContext: function () { return ctx; } };
  return ctx;
}
const rigFor = (ctx, car) => {
  const p = carParams(car);
  return createRig(ctx, { voice: voiceFor(car, {}), car: { rpmMax: p.rpmMax, rpmIdle: p.rpmIdle, gears: p.gears, closed: car !== 'formA' && car !== 'formB' }, out: ctx.createGain() });
};

test('without audio decoding, every race voice has a synthesized engine with a tone map and no fetch', async () => {
  for (const car of Object.keys(PICKS)) {
    const ctx = fakeContext(), rig = await rigFor(ctx, car);
    assert.equal(rig.node.name, 'apex-engine', car);
    assert.equal(rig.node.options.processorOptions.bank, null, car);
    const v = rig.voice, n = v.cyl.length;
    assert.ok(v.tone, car + ' has no tone map');
    assert.equal(v.press.length, n, car);
    assert.ok(Math.abs(v.press.reduce((s, x) => s + x, 0) / n - 1) < 0.02, car + ' cylinder pressures average 1');
    for (const x of v.press) assert.ok(x >= 0.2 && x <= 3, car + ' cylinder pressure ' + x);
    for (const rows of [v.tone.pull, v.tone.coast]) {
      assert.equal(rows.length, TONE_RF.length, car);
      for (const row of rows) { assert.equal(row.length, TONE_HZ.length, car); for (const dB of row) assert.ok(Math.abs(dB) <= 21, car + ' tone ' + dB); }
    }
    assert.ok((v.tone.fill ?? 0) <= 8 && Math.abs(v.shift.blip) <= 7 && v.shift.clack <= 2, car + ' shift settings');
    // (the ignition cut must still be a cut: tests/sound.test.mjs measures it on the exhaust itself)
    assert.ok(v.pulse.cut <= 0.4, car);
  }
  assert.equal(fetched, 0);
  // the profiles the Engine Lab offers beside them are untouched
  assert.equal(VOICES.falke[0].tone, undefined);
});

test('the tone map returns its own rows at the measured points, holds them outside, and moves between them without a step', () => {
  const tone = voiceFor('falke', {}).tone;
  for (const [i, rf] of TONE_RF.entries()) {
    assert.deepEqual(toneGains(tone, rf, 1), tone.pull[i]);
    assert.deepEqual(toneGains(tone, rf, 0), tone.coast[i]);
  }
  assert.deepEqual(toneGains(tone, 0.2, 1), tone.pull[0]);
  assert.deepEqual(toneGains(tone, 1.3, 0), tone.coast[2]);
  let last = toneGains(tone, 0.3, 0);
  for (let k = 1; k <= 400; k++) {
    const rf = 0.3 + 0.7 * k / 400, load = (k % 80) / 80, now = toneGains(tone, rf, load);
    for (const dB of now) assert.ok(Number.isFinite(dB));
    if (k % 80) for (let b = 0; b < now.length; b++) assert.ok(Math.abs(now[b] - last[b]) < 4, 'step at ' + rf);
    last = now;
  }
});

test('a downshift is the engine blip: load and revs go up, and only a short tick and knock are scheduled beside them', async () => {
  for (const car of Object.keys(PICKS)) {
    const ctx = fakeContext(), rig = await rigFor(ctx, car), p = carParams(car);
    for (const cam of ['TV POD', 'COCKPIT', 'CHASE']) {
      rig.camera(cam);
      rig.set({ rpm: 0.7 * p.rpmMax, throttle: 0, gear: 4, speed: 50, drive: -0.6 });
      for (const dir of [-1, 1]) {
        const before = ctx.made.length;
        rig.shift(dir);
        const added = ctx.made.slice(before), sources = added.filter((n) => n.kind === 'BufferSource' || n.kind === 'Oscillator');
        assert.ok(sources.length <= 2, car + ' ' + cam + ': ' + sources.length + ' one-off sources for a gear change');
        for (const s of sources) {
          assert.ok(s.stopAt - s.startAt <= 0.09, car + ' ' + cam + ': a ' + s.kind + ' of ' + (s.stopAt - s.startAt).toFixed(3) + ' s');
          // its envelope is over well inside the blip, and it is not a low-passed rush of noise
          const gain = added.find((n) => n.kind === 'Gain' && n.gain.events.some((e) => e[0] === 'exp'));
          assert.ok(gain.gain.events.at(-1)[2] - ctx.currentTime <= 0.065, car);
        }
        for (const f of added.filter((n) => n.kind === 'BiquadFilter')) assert.notEqual(f.type, 'lowpass', car + ': a low-passed noise burst');
      }
    }
  }
});

test('the game blips the throttle of the synthesized engine for 120 ms on a downshift and cuts its ignition on an upshift', async () => {
  const ctx = fakeContext(), audio = new Audio();
  audio.init();
  const drive = (thr) => audio.setEngine(audio.player, 6000, thr, 0.85, 0, 1, 'falke', { gear: 3, speed: 50, brake: 1 });
  drive(0);
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  drive(0);
  const engine = ctx.made.find((n) => n.kind === 'Worklet' && n.name === 'apex-engine');
  assert.ok(engine, 'the synthesized engine is running');
  const load = engine.parameters.get('load'), cut = engine.parameters.get('cut');
  assert.equal(load.value, 0);
  const sources = () => ctx.made.filter((n) => n.kind === 'BufferSource' && n.stopAt !== undefined);
  const before = sources().length;
  audio.downshift();
  drive(0);
  assert.ok(load.value >= 0.75, 'load during the blip ' + load.value);
  for (const s of sources().slice(before)) assert.ok(s.stopAt - s.startAt <= 0.09, 'noise of ' + (s.stopAt - s.startAt) + ' s on a downshift');
  ctx.currentTime += 0.13;
  drive(0);
  assert.equal(load.value, 0);
  drive(1);
  audio.upshift();
  drive(1);
  assert.equal(cut.value, 1);
  ctx.currentTime += 0.08;
  drive(1);
  assert.equal(cut.value, 0);
});
