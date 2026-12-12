import test from 'node:test';
import assert from 'node:assert/strict';
import { Audio } from '../src/audio.js';
import { tyreContacts } from '../src/sound/contacts.js';
import { SurfaceSynth } from '../src/sound/surface.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { hallbergVariants } from '../src/sim/track_hallberg.js';
import { Race } from '../src/sim/race.js';

const T = buildTrack(hallbergVariants[2]);
const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle: 'f1' }] });
const car = race.entries[0];
const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
const frame = (material, speed = 48) => ({
  speed, gain: 1, wet: 0, pan: 0, spread: .5,
  wheels: [{ material, load: 1 }, null, null, null],
});

test('Hallberg tyres read different surfaces on each side and across an axle transition', () => {
  race.place(car, 1749, 6.15, 40);
  const names = () => tyreContacts(race, car, 'COCKPIT').wheels.map(w => w?.material);
  assert.deepEqual(names(), ['kerb', undefined, 'kerb', undefined]);
  race.place(car, 2190, -5.9, 40);
  assert.deepEqual(names(), [undefined, 'kerbFlat', undefined, 'kerbFlat']);
  race.place(car, 1782, 6.1, 40);
  assert.deepEqual(names(), ['runoff', undefined, 'kerb', undefined]);
  race.place(car, 4110, -7.1, 40);
  assert.deepEqual(names(), ['kerb', 'sausage', 'kerb', 'sausage']);
  const wide = tyreContacts(race, car, 'TV POD').wheels[1];
  race.place(car, 4377, 7.15, 40);
  const low = tyreContacts(race, car, 'TV POD').wheels[0];
  assert.equal(low.material, 'sausage');
  assert.ok(wide.load > low.load * 1.5);
  assert.ok(tyreContacts(race, car, 'TRACKSIDE', 120, -.5).gain < .2);
  assert.equal(tyreContacts(race, { ...car, pit: {} }, 'TV POD'), null);
  assert.equal(tyreContacts(race, { ...car, hallbergRun: { waiting: true } }, 'TV POD'), null);
  race.place(car, 4110, 0, 40);
  assert.equal(tyreContacts(race, car, 'TV POD'), null);
  race.place(car, 4110, -7.1, 0);
  assert.equal(tyreContacts(race, car, 'TV POD'), null);
});

test('wet and dry materials pass through to the stereo renderer, including front-only contact', () => {
  race.place(car, 15, 0, 50);
  for (const table of [SURF, SURF_WET]) {
    for (const material of Object.keys(table).filter(name => name !== 'track')) {
      const testRace = {
        T, surf: table, wetness: Number(table === SURF_WET),
        surfaceAt: (i, d, f) => (i + f) * T.ds > car.s && d > 0 ? table[material] : table.track,
      };
      const state = tyreContacts(testRace, car, 'COCKPIT');
      assert.deepEqual(state.wheels.map(w => w?.material), [material, undefined, undefined, undefined]);
      for (const rate of [44100, 48000]) {
        const synth = new SurfaceSynth(rate);
        const l = new Float32Array(8192), r = l.slice();
        synth.set(state);
        synth.render(l, r);
        assert.ok(l.every(x => Math.abs(x) < 1) && r.every(x => Math.abs(x) < 1));
        assert.ok(rms(l) > .001 && rms(l) > rms(r) * 1.5, material);
      }
    }
  }
});

function render(state) {
  const synth = new SurfaceSynth(48000);
  const l = new Float32Array(48000), r = l.slice();
  for (let i = 0; i < l.length; i += 128) {
    if (i % 768 === 0) synth.set(state);
    synth.render(l.subarray(i, i + 128), r.subarray(i, i + 128));
  }
  return l;
}

test('distance between strikes follows car speed and the actual kerb tooth pitch', () => {
  function tone(samples, hz) {
    let a = 0, b = 0;
    for (let i = 9600; i < 43700; i++) {
      const phase = i * hz * 2 * Math.PI / 48000;
      a += samples[i] * Math.sin(phase);
      b += samples[i] * Math.cos(phase);
    }
    return Math.hypot(a, b);
  }
  const slow = render(frame('kerb', 36.5)), fast = render(frame('kerb', 73));
  assert.ok(tone(slow, 50) > tone(fast, 50) * 2);
  assert.ok(tone(fast, 100) > tone(fast, 50) * 2);
  const short = frame('kerb', 36.5);
  short.wheels[0].pitch = .365;
  const frequent = render(short);
  assert.ok(tone(frequent, 100) > tone(frequent, 50) * 2);
  assert.ok(rms(render(frame('kerbFlat'))) < rms(render(frame('kerbHigh'))) / 2);
  const roughness = a => rms(a.map((v, i) => v - (a[i - 1] || 0))) / rms(a);
  assert.ok(roughness(render(frame('gravel'))) > 2 * roughness(render(frame('grass'))));
});

test('worklet and fallback agree, fade on pause and stop on stale telemetry', async () => {
  let Processor, fallback;
  globalThis.sampleRate = 48000;
  globalThis.AudioWorkletProcessor = class { port = {}; };
  globalThis.registerProcessor = (name, cls) => { assert.equal(name, 'apex-tyres'); Processor = cls; };
  await import('../src/sound/surface-worklet.js');
  const processor = new Processor(), audio = new Audio();
  audio.ctx = { sampleRate, createScriptProcessor: () => fallback = { connect() {} } };
  await audio.initSurfaces();
  const l = new Float32Array(512), r = l.slice(), samples = [l.slice(), r.slice()];
  const outputBuffer = { getChannelData: i => samples[i] };
  for (const [state, blocks, audible] of [
    [frame('gravel'), 5, true], [{ mute: true }, 3, false],
    [frame('kerbHigh'), 5, true], [null, 40, false], [frame('grass'), 40, false],
  ]) {
    processor.port.onmessage({ data: state });
    audio.sendSurface(state);
    for (let i = 0; i < blocks; i++) {
      assert.equal(processor.process([], [[l, r]]), true);
      fallback.onaudioprocess({ outputBuffer });
      assert.deepEqual(samples, [l, r]);
    }
    if (audible) assert.ok(rms(l) > .01);
    else assert.equal(rms(l) + rms(r), 0);
  }
});
