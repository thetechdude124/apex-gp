// The race sound's plumbing (src/audio.js, src/sound/rig.js) against a stand-in AudioContext: what is built,
// what is left running, and what the mute key reaches. No sound is rendered here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Audio } from '../src/audio.js';
import { createRig } from '../src/sound/rig.js';
import { voiceFor } from '../src/sound/voices.js';
import { carParams, VEHICLES } from '../src/sim/vehicles.js';
import { decodeF2Bank } from '../src/sound/f2-bank.js';

// timers by hand: the tests decide when 0.8 s has passed
let clock = 0, timers = [], timerId = 0;
globalThis.setTimeout = (fn, ms = 0) => { timers.push({ id: ++timerId, at: clock + ms, fn }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
const pass = (ms) => { clock += ms; for (;;) { const due = timers.filter((t) => t.at <= clock).sort((a, b) => a.at - b.at)[0]; if (!due) break; timers = timers.filter((t) => t !== due); due.fn(); } };
const settle = () => new Promise((r) => setImmediate(r));
// the banks come off the disk
globalThis.fetch = async (url) => ({ ok: true, arrayBuffer: async () => { const b = readFileSync(new URL(String(url).replace(/\?.*$/, ''))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });

function fakeContext({ worklets = true, state = 'running' } = {}) {
  const made = [];
  const param = (name) => ({
    name, value: 0,
    setValueAtTime(v) { assert.ok(Number.isFinite(v), name); this.value = v; return this; },
    linearRampToValueAtTime(v) { assert.ok(Number.isFinite(v), name); this.value = v; return this; },
    // (a real context throws RangeError here)
    exponentialRampToValueAtTime(v) { if (!Number.isFinite(v) || v === 0) throw new RangeError(name + ': exponential ramp to ' + v); this.value = v; return this; },
    setTargetAtTime(v) { assert.ok(Number.isFinite(v), name); this.value = v; return this; },
    cancelScheduledValues() { return this; },
  });
  const node = (kind, own = {}) => {
    const n = new Proxy({ kind, to: [], started: false, stopped: false, cut: false, wave: false, connect(dest) { n.to.push(dest); return dest; }, disconnect() { n.to.length = 0; n.cut = true; },
      start() { n.started = true; }, stop() { n.stopped = true; }, setPeriodicWave() { n.wave = true; }, ...own },
    { get: (o, k) => (k in o || typeof k !== 'string' ? o[k] : (o[k] = param(kind + '.' + k))) });
    made.push(n); return n;
  };
  const ctx = {
    made, sampleRate: 48000, currentTime: 0, state, destination: { kind: 'destination' }, suspends: 0, resumes: 0,
    suspend() { ctx.state = 'suspended'; ctx.suspends++; return Promise.resolve(); },
    resume() { ctx.state = 'running'; ctx.resumes++; return Promise.resolve(); },
    createBuffer: (ch, len) => ({ sampleRate: 48000, duration: len / 48000, getChannelData: () => new Float32Array(len) }),
    createPeriodicWave: () => ({}),
    count: (kind, live = (n) => !n.stopped) => made.filter((n) => n.kind === kind && live(n)).length,
  };
  for (const kind of ['Gain', 'BiquadFilter', 'Oscillator', 'BufferSource', 'DynamicsCompressor', 'StereoPanner', 'WaveShaper', 'Delay', 'ChannelSplitter', 'ChannelMerger']) ctx['create' + kind] = () => node(kind);
  if (worklets) ctx.audioWorklet = { addModule: async () => {} };
  globalThis.AudioWorkletNode = class {
    constructor(c, name, options) {
      const params = new Map();
      const said = [];
      return node('Worklet', { name, options, said, port: { postMessage(m) { said.push(m); } }, parameters: { get: (k) => { if (!params.has(k)) params.set(k, param(k)); return params.get(k); } } });
    }
  };
  globalThis.window = { AudioContext: function () { return ctx; } };
  return ctx;
}
const worklets = (ctx) => ctx.made.filter((n) => n.kind === 'Worklet' && n.name !== 'apex-tyres'); // (the engines: not the tyre and kerb synth)
const quietLog = async (fn) => { const warn = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = warn; } };

test('every call is safe before the first click has made an AudioContext', () => {
  const audio = new Audio();
  audio.blowOff(0.9); audio.pop(); audio.upshift(); audio.downshift(); audio.crash(); audio.crack(); audio.thump(1); audio.beep();
  audio.setMaster(0.5); audio.setWind(50); audio.setSqueal(1); audio.setScrub(1); audio.setRain(1); audio.setScrape(1); audio.setTurbo(9000, 1, 1 / 60);
  audio.setEngine(audio.player, 9000, 1, 1); audio.silence();
  assert.equal(audio.radio(true), null);
});

test('init starts a context the browser left suspended, at once when it may and at the next click when it may not', () => {
  const heard = {};
  globalThis.addEventListener = (type, fn) => { heard[type] = fn; };
  globalThis.removeEventListener = (type) => { delete heard[type]; };
  try {
    const ctx = fakeContext({ state: 'suspended' }), audio = new Audio();
    audio.init();
    assert.ok(heard.pointerdown && heard.keydown);
    heard.keydown();
    assert.equal(ctx.state, 'running');
    assert.deepEqual(Object.keys(heard), []);
    ctx.state = 'suspended'; // (the browser stopped it again: a phone call, another tab taking the device)
    audio.init();
    assert.equal(ctx.state, 'running');
  } finally { delete globalThis.addEventListener; delete globalThis.removeEventListener; }
});

test('with the modelled voices running, no oscillator engine or turbo noise loop is built or left turning', async () => {
  const ctx = fakeContext(), audio = new Audio();
  audio.init();
  const loops = ctx.count('BufferSource');
  assert.equal(ctx.count('Oscillator'), 0);
  for (let f = 0; f < 3; f++) {
    audio.setEngine(audio.player, 9000, 1, 0.85, 0, 1, 'formB', { gear: 3, speed: 50, brake: 0 });
    audio.rivals.forEach((e, k) => audio.setEngine(e, 7000, 0.5, 0.4, 0, 1, k ? 'mercedes' : 'formB', { gear: 3, speed: 50, brake: 0 }));
    audio.setTurbo(9000, 1, 1 / 60);
    await settle();
  }
  assert.ok(audio.player.rig && audio.rivals.every((e) => e.rig));
  assert.equal(ctx.count('Oscillator'), 0);
  assert.equal(audio.turboAir, null);
  assert.equal(ctx.count('BufferSource'), loops + 4 * 4); // four air and road loops a voice, nothing else
  // Without decodeAudioData the same processor runs the synthesized fallback.
  assert.ok(worklets(ctx).length >= 3 && worklets(ctx).every(n =>
    n.name === 'apex-engine' && !n.options.processorOptions.bank && !n.options.processorOptions.recording));
  audio.silence();
});

test('only the two formula defaults decode loops and rivals reuse the same six files', async t => {
  const ctx = fakeContext(), urls = [];
  const fileFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', url => { urls.push(url.pathname); return fileFetch(url); });
  ctx.decodeAudioData = async bytes => {
    assert.equal(Buffer.from(bytes, 0, 4).toString(), 'fLaC');
    return { getChannelData: () => new Float32Array(32) };
  };
  const rig = (id, picks = {}) => createRig(ctx, { voice: voiceFor(id, picks), car: carParams(id), out: ctx.createGain() });
  await rig('formA', { formA: 'cu-sync' });
  await rig('formB', { formB: 'fb-drum' });
  await rig('falke');
  assert.equal(urls.length, 0);
  for (const [id, name] of [['formA', 'grand-formula'], ['formB', 'formula-b']]) {
    const [a, b] = await Promise.all([rig(id), rig(id)]);
    const loops = a.node.options.processorOptions.recording;
    assert.equal(a.voice.recording, name);
    assert.equal(b.node.options.processorOptions.recording, loops);
    assert.deepEqual(loops.map(loop => loop.hz), [140, 180, 204, 228, 252, 280]);
    assert.equal(urls.length, 6);
    assert.ok(urls.every(path => path.includes('/recordings/loops/' + name + '-')));
    urls.length = 0;
  }
});

test('a missing loop falls back to the car’s synth and the next request can retry', async t => {
  const ctx = fakeContext();
  const fileFetch = globalThis.fetch;
  let missing = true;
  t.mock.method(globalThis, 'fetch', url =>
    missing && url.pathname.endsWith('-204hz.flac') ? { ok: false, status: 404 } : fileFetch(url));
  ctx.decodeAudioData = async () => ({ getChannelData: () => new Float32Array(32) });
  const options = { voice: voiceFor('formA', {}), car: carParams('formA'), out: ctx.createGain() };
  const fallback = await quietLog(() => createRig(ctx, options));
  assert.equal(fallback.node.options.processorOptions.recording, null);
  assert.ok(fallback.voice.tone);
  missing = false;
  const retry = await createRig(ctx, options);
  assert.equal(retry.node.options.processorOptions.recording.length, 6);
});

test('a browser without AudioWorklet builds the oscillator engine only for a slot that has to sound', () => {
  const ctx = fakeContext({ worklets: false }), audio = new Audio();
  audio.init();
  assert.equal(ctx.count('Oscillator'), 0);
  audio.rivals.forEach((e) => audio.setEngine(e, 4000, 0, 0));
  assert.equal(ctx.count('Oscillator'), 0);
  audio.setEngine(audio.player, 9000, 1, 0.85, 0.2, 1, 'formA');
  assert.equal(ctx.count('Oscillator'), 1);
  assert.ok(audio.player.oscillator.started && audio.player.oscillator.wave);
  assert.ok(audio.player.out.gain.value > 0.5);
  assert.equal(audio.player.oscillator.frequency.value, 75);
  audio.setTurbo(11000, 1, 1 / 60); audio.setTurbo(11000, 1, 1 / 60);
  assert.ok(audio.turboAir.g.gain.value > 0);
  audio.silence();
  assert.equal(audio.player.out.gain.value, 0);
  assert.equal(audio.turboAir.g.gain.value, 0);
});

test('parked voices are capped: the oldest is disposed of, and one that is still parked is taken over without a rebuild', async () => {
  const ctx = fakeContext(), audio = new Audio();
  audio.init();
  const slot = audio.rivals[0], cars = Object.keys(VEHICLES), loops = ctx.count('BufferSource');
  assert.equal(cars.length, 9);
  const hear = async (car) => { audio.setEngine(slot, 7000, 0.5, 0.4, 0, 1, car, { gear: 3, speed: 50 }); await settle(); assert.ok(slot.rig, car); };
  for (const car of cars) await hear(car);
  pass(1000);
  const nodes = worklets(ctx);
  assert.equal(nodes.length, 9);
  assert.equal(audio.idle.length, 4);
  assert.deepEqual(audio.idle.map((o) => o.car), cars.slice(4, 8));
  // the four oldest have been stopped and unplugged, their noise loops with them
  assert.equal(nodes.filter((n) => n.said.includes('stop') && n.cut).length, 4);
  assert.equal(ctx.count('BufferSource'), loops + 5 * 4);
  assert.equal(nodes.filter((n) => n.said.at(-1) === 'sleep').length, 4);
  // back to a car that is still parked: the same processor, woken
  await hear(cars[7]);
  assert.equal(worklets(ctx).length, 9);
  assert.equal(slot.rig.node.said.at(-1), 'wake');
  assert.equal(audio.idle.length, 4);
  // a long multi-class race: the count stays where it is
  for (let lap = 0; lap < 5; lap++) for (const car of cars) await hear(car);
  pass(1000);
  assert.equal(audio.idle.length, 4);
  assert.equal(worklets(ctx).filter((n) => !n.said.includes('stop')).length, 5);
  audio.silence();
});

test('silence stops the audio thread once the fades are over, and the next engine frame, beep or radio call starts it', async () => {
  const ctx = fakeContext(), audio = new Audio();
  audio.init();
  const drive = () => audio.setEngine(audio.player, 9000, 1, 0.85, 0, 1, 'formB', { gear: 3, speed: 50 });
  drive(); await settle(); drive();
  pass(5000);
  assert.equal(ctx.suspends, 0);
  audio.silence();
  pass(500);
  assert.equal(ctx.state, 'running'); // (the fades are still running out)
  // a paused replay calls silence() every frame: that must not keep pushing the stop back
  for (let f = 0; f < 30; f++) { audio.silence(); pass(16); }
  assert.equal(ctx.state, 'suspended');
  assert.equal(ctx.suspends, 1);
  audio.setEngine(audio.rivals[0], 4000, 0, 0); // (an empty rival slot is no reason to start)
  assert.equal(ctx.state, 'suspended');
  // the fanfare over the results: runs for it, then stops again
  audio.beep(523, 0.16, 0.16);
  assert.equal(ctx.state, 'running');
  pass(400); audio.beep(659, 0.16, 0.16); pass(700);
  assert.equal(ctx.state, 'running');
  pass(200);
  assert.equal(ctx.state, 'suspended');
  // the engineer is never cut off mid-sentence
  audio.radio(true);
  assert.equal(ctx.state, 'running');
  pass(6000);
  assert.equal(ctx.state, 'running');
  audio.radio(false);
  pass(900);
  assert.equal(ctx.state, 'suspended');
  // unpaused
  drive();
  assert.equal(ctx.state, 'running');
  pass(5000);
  assert.equal(ctx.state, 'running');
  // silence, then straight back to driving: no stop in between
  const n = ctx.suspends;
  audio.silence(); pass(100); drive(); pass(5000);
  assert.equal(ctx.suspends, n);
  // a context put to rest is left alone by init() (a new session is about to drive it anyway)
  audio.silence(); pass(900); audio.init();
  assert.equal(ctx.state, 'suspended');
  drive();
  assert.equal(ctx.state, 'running');
  audio.silence(); pass(900);
});

test('the mute key reaches the radio voice and its static, which do not pass through the master', () => {
  const ctx = fakeContext(), audio = new Audio();
  audio.init();
  audio.radio(true);
  assert.ok(Math.abs(audio.radioOut.gain.value - 1.3) < 1e-9 && Math.abs(audio.hiss.gain.value - 0.02) < 1e-9);
  assert.ok(Math.abs(audio.master.gain.value - 0.42) < 1e-9); // ducked under the voice
  audio.setMaster(0);
  assert.equal(audio.radioOut.gain.value, 0);
  assert.equal(audio.hiss.gain.value, 0);
  assert.equal(audio.master.gain.value, 0);
  audio.setMaster(0.7);
  assert.ok(Math.abs(audio.radioOut.gain.value - 1.3) < 1e-9 && Math.abs(audio.hiss.gain.value - 0.02) < 1e-9);
  audio.radio(false);
  audio.setMaster(0.35);
  assert.equal(audio.hiss.gain.value, 0); // (no static with the channel closed)
  assert.ok(Math.abs(audio.radioOut.gain.value - 0.65) < 1e-9);
  assert.ok(Math.abs(audio.master.gain.value - 0.35) < 1e-9);
});

test('gear changes with any part of the mix at zero (Engine Lab "Gears only", "No gears") never ramp exponentially to zero', async () => {
  const ctx = fakeContext();
  for (const car of ['formA', 'falke']) {
    const p = carParams(car), synth = voiceFor(car, { [car]: Object.values({ formA: 'cu25', falke: 'touring' })[car === 'formA' ? 0 : 1] });
    assert.ok(!synth.onboard, synth.id);
    const rig = await quietLog(() => createRig(ctx, { voice: synth, car: { rpmMax: p.rpmMax, rpmIdle: p.rpmIdle, gears: p.gears, closed: car !== 'formA' }, out: ctx.createGain() }));
    for (const cam of ['COCKPIT', 'TV POD', 'CHASE', 'FAR CHASE', 'TRACKSIDE']) for (const gearbox of ['mix', 'only', 'off']) {
      rig.camera(cam, gearbox);
      rig.set({ rpm: 8000, throttle: 1, gear: 3, speed: 60, drive: 1, dist: 40 });
      rig.shift(1); rig.shift(-1);
    }
    for (let i = 0; i < 9; i++) { rig.solo(i % 5); rig.shift(1); rig.shift(-1); }
    rig.dispose();
  }
  pass(1000);
});
