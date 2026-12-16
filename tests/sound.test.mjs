import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICES, ROUNDS, REFERENCES, PICKS, PICK_KEY, readPicks, voiceFor } from '../src/sound/voices.js';
import { carParams, VEHICLES } from '../src/sim/vehicles.js';
import { meshHz } from '../src/sound/rig.js';
import { createDrive } from '../sound/drive.js';

// Run the actual processor with the small part of the worklet host it consumes.
let Engine;
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (name, processor) => {
  assert.equal(name, 'apex-engine');
  Engine = processor;
};
await import('../src/sound/engine-worklet.js');

test('each round builds on the correct pair of ranked references', () => {
  const expected = [{
    formA: ['cu25', 'cu24'], formB: ['intake24', 'deep24'],
    proto1: ['v6-boost', 'v8-boost'], proto2: ['v6-boost', 'v8-boost'],
    falke: ['touring', 'trumpets'], marlow: ['bass'], volante: ['bank'], ashford: ['low', 'vanguard'],
    mercedes: ['m159-banks', 'm159-short'],
  }, {
    formA: ['cu-flow', 'cu-paired'], formB: ['fb-long', 'fb-roll'],
    proto1: ['proto6-distance', 'proto8-pull'], proto2: ['proto6-distance', 'proto8-pull'],
    falke: ['boxer-resonance', 'boxer-road'], marlow: ['long-pulse', 'long-depth'],
    volante: ['split-pulse', 'split-depth'], ashford: ['low-cruise', 'low-bark'], mercedes: ['m159-pulse', 'm159-hard'],
  }];
  for (const [i, picks] of expected.entries()) {
    for (const [car, ids] of Object.entries(picks)) {
      // The LMC55R uses its own naturally aspirated cross-plane fallback.
      const sources = REFERENCES[i + 1][car], children = ROUNDS[i + 2][car].filter(v => v.id !== 'lmc55r');
      assert.deepEqual(sources.map(v => v.id), ids);
      assert.deepEqual(new Set(children.map(v => v.sourceId)), new Set(ids));
      for (const v of children) {
        const source = sources.find(o => o.id === v.sourceId);
        assert.deepEqual(v.cyl, source.cyl);
        assert.ok(v.intake.returnMs > 0);
      }
    }
  }
});

test('races use the selected profiles unless the player saved another sound', () => {
  const selected = { formA: [3, 1], formB: [3, 2], proto1: [3, 5], proto2: [3, 5], falke: [3, 4], marlow: [3, 1], volante: [3, 4], ashford: [3, 2], mercedes: [3, 4] };
  assert.deepEqual(Object.keys(selected).sort(), Object.keys(VOICES).sort()); // (every car on the grid, so a new one cannot be left out)
  for (const [car, [round, number]] of Object.entries(selected)) {
    const choice = ROUNDS[round][car][number - 1];
    assert.equal(voiceFor(car, {}), choice);
    assert.equal(voiceFor(car, { [car]: 'obsolete' }), choice);
    const override = ROUNDS[2][car][0];
    assert.equal(voiceFor(car, { [car]: override.id }), override);
  }
});

test('sounds saved under the cars\' and engines\' earlier names are carried over, every one of them', () => {
  // every id a player could have saved before the internal names changed (commit 2e8e6ed), by the car key of the time
  const before = {
    f1: 'rb20 amr24 rb19 amr25 am-plenum am-paired am-flow am-torque am-sweep am-swell am-sync am-trail',
    f2: 'race24 bark24 deep24 intake24 meca-pulse meca-pull meca-long meca-roll meca-valley meca-punch meca-drum meca-blip',
    lmp1: 'v8-race v6-boost v8-boost v8-sprint proto6-charge proto6-distance proto8-pull proto8-inlet proto6-stint proto6-exit proto8-bank proto8-stint',
    lmp2: 'v8-race v6-boost v8-boost v8-sprint proto6-charge proto6-distance proto8-pull proto8-inlet proto6-stint proto6-exit proto8-bank proto8-stint',
    porsche: 'rsr trumpets unequal touring boxer-road boxer-pipes boxer-six boxer-resonance boxer-sequential boxer-sprint boxer-coast boxer-crown',
    mclaren: 'gt gate bass plenum long-pulse long-depth long-air long-snap long-beat long-edge low-cylinder low-inlet',
    ferrari: 'rosso corsa bank boosted split-pulse split-depth split-inlet split-braking split-beat split-torque split-resonance split-lift',
    aston: 'vantage sides linked low low-roll low-cruise low-crossover low-bark vantage-roll vantage-bank vantage-thump vantage-lift',
  };
  const now = { f1: 'formA', f2: 'formB', lmp1: 'proto1', lmp2: 'proto2', porsche: 'falke', mclaren: 'marlow', ferrari: 'volante', aston: 'ashford' };
  let saved = null;
  globalThis.localStorage = { getItem: (key) => (key === PICK_KEY ? saved : null) };
  try {
    for (const [old, ids] of Object.entries(before)) for (const [k, id] of ids.split(' ').entries()) {
      saved = JSON.stringify({ [old]: id });
      const picks = readPicks(), car = now[old];
      assert.deepEqual(Object.keys(picks), [car], old + ' ' + id + ' was dropped');
      // the same place in the same round as before
      const all = [...Object.values(ROUNDS).flatMap(set => set[car].slice(0, 4))];
      assert.equal(voiceFor(car, picks).id, id === 'am-sweep' ? 'cu-sweep' : all[k].id === 'sf21-onboard' ? 'cu-sweep' : all[k].id, old + ' ' + id);
    }
    // a pick saved since then wins over an old one, and rubbish is ignored
    saved = JSON.stringify({ aston: 'vantage-roll', ashford: 'low-bark', f1: 'nonsense', hybrid: 'v8-boost' });
    assert.deepEqual(readPicks(), { proto1: 'v8-boost', ashford: 'low-bark' });
    saved = '{';
    assert.deepEqual(readPicks(), {});
  } finally { delete globalThis.localStorage; }
});

test('original four profiles per round plus both prototype onboards retain distinct save IDs and rev ranges', () => {
  assert.deepEqual(Object.keys(VOICES).sort(), Object.keys(VEHICLES).sort());
  for (const car of Object.keys(VOICES)) {
    for (const set of Object.values(ROUNDS)) assert.equal(set[car].length, ['proto1', 'proto2'].includes(car) && set === VOICES ? 5 : 4);
    const all = Object.values(ROUNDS).flatMap(set => set[car]);
    assert.equal(new Set(all.map(v => v.id)).size, ['proto1', 'proto2'].includes(car) ? 13 : 12);
    assert.equal(voiceFor(car, { [car]: 'obsolete' }).id, PICKS[car]);
    for (const v of all) {
      assert.equal(voiceFor(car, { [car]: v.id }), v);
      assert.equal(v.trans.teeth.length, carParams(car).gears.length);
      assert.equal(v.rpmScale, 1);
      if (car === 'formA' || car === 'formB') {
        assert.equal(v.cyl.length, 6);
        assert.ok(v.turbo);
        assert.equal(!!v.elec, car === 'formA');
      } else if (car === 'proto1') {
        assert.ok(v.elec);
        assert.equal(v.trans.teeth.length, 7);
      } else if (car === 'proto2') {
        assert.equal(v.cyl.length, 8);
        assert.equal(v.trans.teeth.length, 6);
        assert.ok(!v.turbo && !v.elec);
      }
    }
  }
  assert.equal(carParams('formB').rpmMax, 8750);
});

function render(car, voice, rate) {
  globalThis.sampleRate = rate;
  const { rpmMax, rpmIdle, gears } = carParams(car);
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
    const wheel = block < 40 ? 0 : gears[3] * .9 / (2 * Math.PI * .34);
    param.gearHz[0] = meshHz(voice.trans, 4, rpm / 60, wheel);
    param.finalHz[0] = wheel * voice.trans.finalTeeth;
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
  test('recorded loops follow RPM, Doppler, load and cuts at ' + rate + ' Hz', () => {
    globalThis.sampleRate = rate;
    // Two short reference tones with distinct upper harmonics exercise both
    // sides of the crossfade and wrap many times during each hold.
    const recording = [140, 280].map((hz, index) => ({
      hz, samples: Float32Array.from({ length: rate / 10 }, (_, i) => {
        const angle = 2 * Math.PI * hz * i / rate;
        return .2 * Math.sin(angle) + .1 * Math.sin((2 + index) * angle);
      }),
    }));
    for (const id of ['formA', 'formB']) {
      const { rpmMax, rpmIdle } = carParams(id);
      const voice = { ...voiceFor(id, {}), rpmMax, rpmIdle };
      const engine = new Engine({ processorOptions: { voice, recording } });
      const channels = Array.from({ length: 5 }, () => new Float32Array(128));
      const params = Object.fromEntries(Engine.parameterDescriptors.map(p => [p.name, [p.defaultValue]]));
      function hold(rf, pitch = 1, load = 1, cut = 0) {
        params.rpm[0] = rpmMax * rf;
        params.pitch[0] = pitch;
        params.load[0] = params.drive[0] = load;
        params.cut[0] = cut;
        params.gearHz[0] = 950;
        params.finalHz[0] = 450;
        const x = [];
        for (let i = 0; i < 124; i++) {
          assert.equal(engine.process([], [channels], params), true);
          if (i >= 40) x.push(...channels[0]);
        }
        assert.ok(channels[3].some(x => Math.abs(x) > 1e-5));
        const power = x.reduce((sum, s) => sum + s * s, 0) / x.length;
        const amplitude = hz => {
          let re = 0, im = 0;
          for (let i = 0; i < x.length; i++) {
            const a = 2 * Math.PI * i * hz / rate;
            re += x[i] * Math.cos(a);
            im += x[i] * Math.sin(a);
          }
          return 2 * Math.hypot(re, im) / x.length;
        };
        return { power, amplitude };
      }
      assert.ok(hold(.5).amplitude(280) > .08);
      const blend = hold(.75);
      assert.ok(blend.amplitude(420) > .05 && blend.amplitude(630) > .05);
      const pull = hold(1, .8);
      assert.ok(pull.amplitude(224) > .18 && pull.amplitude(672) > .1);
      assert.ok(hold(1, .8, 1, 1).power < .05 * pull.power);
      assert.ok(hold(1, .8, 0).power < .25 * pull.power);
    }
  });

  test('911 gear mesh follows wheel speed, shifts and torque at ' + rate + ' Hz', () => {
    globalThis.sampleRate = rate;
    const { rpmMax, rpmIdle } = carParams('falke');
    const wheel = 20; // wheel rotations per second at about 154 km/h
    const rms = samples => Math.sqrt(samples.reduce((s, y) => s + y*y, 0) / samples.length);
    const amplitude = (samples, hz) => {
      let re = 0, im = 0;
      for (const [i, y] of samples.entries()) {
        const phase = 2 * Math.PI * i * hz / rate;
        re += y * Math.cos(phase);
        im += y * Math.sin(phase);
      }
      return 2 * Math.hypot(re, im) / samples.length;
    };
    for (const voice of VOICES.falke) {
      const tr = voice.trans;
      const engine = new Engine({ processorOptions: { voice: { ...voice, rpmMax, rpmIdle }, seed: 721 } });
      const channels = Array.from({ length: 5 }, () => new Float32Array(128));
      const params = Object.fromEntries(Engine.parameterDescriptors.map(p => [p.name, [p.defaultValue]]));
      function play(gear, drive, cut = 0) {
        const rpm = gear === 3 ? 7750 : 6180;
        params.rpm[0] = rpm;
        params.drive[0] = drive;
        params.load[0] = Math.max(0, drive);
        params.cut[0] = cut;
        params.gearHz[0] = meshHz(tr, gear, rpm / 60, gear ? wheel : 0);
        params.finalHz[0] = gear ? wheel * tr.finalTeeth : 0;
        const samples = [];
        for (let i = 0; i < 80; i++) {
          engine.process([], [channels], params);
          if (i >= 32) samples.push(...channels[3]);
        }
        return samples;
      }
      const thirdHz = meshHz(tr, 3, 120, wheel), fourthHz = meshHz(tr, 4, 120, wheel);
      assert.ok(thirdHz > fourthHz && fourthHz > 1000);
      assert.equal(thirdHz, meshHz(tr, 3, 100, wheel));
      assert.equal(meshHz(tr, 0, 120, wheel), 0);
      assert.equal(rms(play(0, 1)), 0);
      const third = play(3, 1), cut = play(4, 1, 1), fourth = play(4, 1), coast = play(4, -.8);
      assert.ok(rms(fourth) > .035 && rms(fourth) < .12, voice.id);
      assert.ok(rms(cut) < .25 * rms(fourth), voice.id + ' unload on cut');
      assert.ok(rms(coast) > .5 * rms(fourth), voice.id + ' engine braking');
      assert.ok(amplitude(third, thirdHz) > 5 * amplitude(third, fourthHz));
      assert.ok(amplitude(fourth, fourthHz) > 5 * amplitude(fourth, thirdHz));
      for (const samples of [third, fourth, coast]) {
        assert.ok(amplitude(samples, wheel * tr.finalTeeth) > .01, voice.id + ' final drive');
      }
    }
  });

  test('all engines render distinct, finite audio through idle, load, cut and lift at ' + rate + ' Hz', () => {
    for (const car of Object.keys(VOICES)) {
      const signals = Object.values(ROUNDS).flatMap(set => set[car]).map(v => render(car, v, rate));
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
    const d = createDrive(p, { hybrid: p.ersP > 0, drs: p.drsCd > 0, seamless: id === 'formA' });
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
