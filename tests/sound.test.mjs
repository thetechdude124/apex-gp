import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICES, ORIGINALS, REFERENCES, PICKS, voiceFor } from '../src/sound/voices.js';
import { carParams, VEHICLES } from '../src/sim/vehicles.js';
import { createDrive } from '../sound/drive.js';

// Run the actual processor with the small part of the worklet host it consumes.
let Engine;
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (name, processor) => {
  assert.equal(name, 'apex-engine');
  Engine = processor;
};
await import('../src/sound/engine-worklet.js');

test('ranked originals stay selectable, with each winner as the race default', () => {
  const expected = {
    f1: ['amr25', 'amr24'], f2: ['intake24', 'deep24'], hybrid: ['v6-boost', 'v8-boost'],
    porsche: ['touring', 'trumpets'], mclaren: ['bass'], ferrari: ['bank'], aston: ['low', 'vantage'],
  };
  for (const [car, ids] of Object.entries(expected)) {
    assert.deepEqual(REFERENCES[car].map(v => v.id), ids);
    assert.equal(voiceFor(car, {}).id, ids[0]);
    assert.deepEqual(new Set(VOICES[car].map(v => v.sourceId)), new Set(ids));
    for (const v of VOICES[car]) {
      const source = REFERENCES[car].find(o => o.id === v.sourceId);
      assert.deepEqual(v.cyl, source.cyl);
      assert.ok(v.intake.returnMs > 0);
    }
  }
});

test('four profiles per round per vehicle, with distinct save IDs and the same rev range', () => {
  assert.deepEqual(Object.keys(VOICES).sort(), Object.keys(VEHICLES).sort());
  for (const [car, voices] of Object.entries(VOICES)) {
    assert.equal(voices.length, 4);
    assert.equal(ORIGINALS[car].length, 4);
    const all = [...ORIGINALS[car], ...voices];
    assert.equal(new Set(all.map(v => v.id)).size, 8);
    assert.equal(voiceFor(car, { [car]: 'obsolete' }).id, PICKS[car]);
    for (const v of all) {
      assert.equal(voiceFor(car, { [car]: v.id }), v);
      assert.equal(v.trans.teeth.length, carParams(car).gears.length);
      assert.equal(v.rpmScale, 1);
      if (car === 'f1' || car === 'f2') {
        assert.equal(v.cyl.length, 6);
        assert.ok(v.turbo);
        assert.equal(!!v.elec, car === 'f1');
      }
    }
  }
  assert.equal(carParams('f2').rpmMax, 8750);
});

function render(car, voice, rate) {
  globalThis.sampleRate = rate;
  const { rpmMax, rpmIdle } = carParams(car);
  const engine = new Engine({ processorOptions: { voice: { ...voice, rpmMax, rpmIdle }, seed: 12345 } });
  const channels = Array.from({ length: 5 }, () => new Float32Array(128));
  const param = Object.fromEntries(Engine.parameterDescriptors.map(p => [p.name, [p.defaultValue]]));
  const signal = [], power = [0, 0, 0, 0, 0];
  for (let block = 0; block < 320; block++) {
    const rpm = block < 40 ? rpmIdle : .9 * rpmMax;
    const load = block < 40 ? 0 : Math.min(1, Math.max(0, (245 - block) / 20));
    param.rpm[0] = rpm;
    param.load[0] = load;
    param.drive[0] = load || -.65;
    param.cut[0] = block >= 190 && block < 204 ? 1 : 0;
    param.gearHz[0] = rpm / 60 * voice.trans.teeth[3];
    param.finalHz[0] = rpm / 10;
    param.regen[0] = block > 245 ? .7 : 0;
    param.pitch[0] = block > 255 ? .8 : 1;
    assert.equal(engine.process([], [channels], param), true);
    for (let j = 0; j < channels.length; j++) {
      let square = 0;
      for (const x of channels[j]) square += x * x;
      assert.ok(Number.isFinite(square), voice.id);
      if (block >= 100 && block < 190) power[j] += square;
    }
    signal.push(...channels[0]);
  }
  const level = (from, to) => Math.sqrt(signal.slice(from * 128, to * 128).reduce((s, x) => s + x*x, 0) / ((to - from) * 128));
  const pull = level(100, 190);
  assert.ok(pull > .12 && pull < .5, voice.id + ' exhaust level ' + pull);
  assert.ok(level(15, 40) > .018 && level(15, 40) < pull, voice.id + ' idle');
  assert.ok(level(198, 204) < pull * .56, voice.id + ' ignition cut');
  assert.ok(level(265, 320) < pull * .8, voice.id + ' lift');
  assert.ok(power[0] > 15 * (power[3] + power[4]), voice.id + ' transmission or boost dominates');
  assert.equal(power[4] > 0, !!voice.turbo);
  assert.equal(engine.process([], [channels], param), true);
  engine.port.onmessage({ data: 'stop' });
  assert.equal(engine.process([], [channels], param), false);
  return signal.slice(100 * 128, 190 * 128);
}

for (const rate of [44100, 48000]) {
  test('all engines render distinct, finite audio through idle, load, cut and lift at ' + rate + ' Hz', () => {
    for (const [car, voices] of Object.entries(VOICES)) {
      const signals = [...ORIGINALS[car], ...voices].map(v => render(car, v, rate));
      for (let i = 1; i < signals.length; i++) {
        for (let j = 0; j < i; j++) {
          const delta = signals[i].reduce((sum, x, k) => sum + (x - signals[j][k]) ** 2, 0);
          assert.ok(Math.sqrt(delta / signals[i].length) > .04, car + ' profiles too similar');
        }
      }
    }
  });
}

test('each auto lap starts with idle, upshifts and blips, and restart reproduces the launch', () => {
  for (const id of Object.keys(VEHICLES)) {
    const p = carParams(id);
    const d = createDrive(p, { hybrid: p.ersP > 0, drs: p.drsCd > 0, seamless: id === 'f1' });
    const shifts = new Set();
    d.onShift = dir => shifts.add(dir);
    const start = Array.from({ length: 120 }, () => d.auto(1/60));
    assert.equal(start[0].rpm, p.rpmIdle);
    assert.equal(start[0].throttle, 0);
    for (let i = 0; i < 850; i++) d.auto(1/60);
    assert.ok(shifts.has(1) && shifts.has(-1), id);
    d.reset();
    assert.deepEqual(Array.from({ length: 120 }, () => d.auto(1/60)), start);
  }
});
