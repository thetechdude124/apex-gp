import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { carParams } from '../src/sim/vehicles.js';
import { voiceFor } from '../src/sound/voices.js';
import { decodeFalkeBank } from '../src/sound/falke-bank.js';

const file = readFileSync(new URL('../assets/sound/falke.bin', import.meta.url));
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const car = carParams('falke');
const voice = { ...voiceFor('falke', {}), ...car };
let Processor;
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (id, cls) => {
  assert.equal(id, 'apex-falke');
  Processor = cls;
};
await import('../src/sound/falke-worklet.js');

test('911 RSR race default has a complete stereo bank and rejects incomplete downloads', () => {
  assert.ok(voice.onboard);
  const { pull, lift, period, up, down } = decodeFalkeBank(bytes);
  for (const rows of [pull, lift]) {
    assert.ok(rows.length >= 8);
    for (const [i, row] of rows.entries()) {
      assert.ok(row.hz > (rows[i-1]?.hz ?? 0));
      assert.equal(row.pcm.length, row.frames * 2);
      assert.equal(row.frames % period, 0);
    }
  }
  assert.ok(up.frames > 3500 && down.frames > 3500);
  assert.throws(() => decodeFalkeBank(bytes.slice(0, -2)), /Invalid/);
  assert.throws(() => decodeFalkeBank(bytes.slice(0, -1)), /Invalid/);
  assert.throws(() => decodeFalkeBank(new ArrayBuffer(12)), /Invalid/);
  const duplicate = bytes.slice(0), words = new Uint16Array(duplicate);
  words[6 + 2 * pull[0].frames] = words[4];
  assert.throws(() => decodeFalkeBank(duplicate), /Invalid/);
});

function rms(samples) {
  return Math.sqrt(samples.reduce((sum, x) => sum + x*x, 0) / samples.length);
}

function amplitude(samples, hz) {
  let re = 0, im = 0;
  for (let i = 0; i < samples.length; i++) {
    const angle = 2 * Math.PI * i * hz / sampleRate;
    re += Math.cos(angle) * samples[i];
    im += Math.sin(angle) * samples[i];
  }
  return 2 * Math.hypot(re, im) / samples.length;
}

function rig(rate) {
  globalThis.sampleRate = rate;
  const node = new Processor({ processorOptions: {
    bank: decodeFalkeBank(bytes), voice, seed: 12345, start: { rpm: car.rpmIdle },
  } });
  const params = Object.fromEntries(Processor.parameterDescriptors.map(p => [p.name, [p.defaultValue]]));
  function render(changes, blocks = 120) {
    for (const [key, value] of Object.entries(changes)) params[key][0] = value;
    const out = Array.from({ length: 5 }, () => new Float32Array(blocks * 128));
    for (let i = 0; i < blocks; i++) {
      const chunk = out.map(data => data.subarray(i * 128, (i + 1) * 128));
      assert.ok(node.process([], [chunk], params));
    }
    return out;
  }
  return { render, send: data => node.port.onmessage({ data }), node };
}

test('911 RSR engine alone has no kerb-like bass surges when holding any recorded RPM', () => {
  const { pull, lift } = decodeFalkeBank(bytes);
  const rate = 48000;
  for (const [load, rows] of [[1, pull], [0, lift]]) for (const { hz } of rows) {
    const rpm = hz * car.rpmMax / voice.onboard.cyclesAtLimit;
    const { render } = rig(rate);
    render({ rpm, load }, 100);
    // Cover several random read-head changes with no shifts or tyre audio.
    // Use whole engine cycles so the exhaust pulses don't look like impacts.
    const [left, right] = render({}, 1500);
    const window = Math.round(3 * rate / hz);
    const k = 1 - Math.exp(-2 * Math.PI * 6 * hz / rate);
    const levels = [];
    let smoothed = 0, bass = 0, power = 0;
    for (let i = 0; i < left.length; i++) {
      smoothed += k * ((left[i] + right[i]) * .5 - smoothed);
      bass += k * (smoothed - bass);
      power += bass * bass;
      if ((i + 1) % window === 0) {
        levels.push(10 * Math.log10(power / window));
        power = 0;
      }
    }
    const spread = Math.max(...levels) - Math.min(...levels);
    assert.ok(spread < 2.5, `${spread.toFixed(2)} dB swing at ${Math.round(rpm)} rpm, load ${load}`);
  }
});

test('holding a note does not repeat the same engine texture each loop', () => {
  for (const [rpm, load] of [[car.rpmIdle, 0], [7000, 0], [8263, 1]]) {
    const { render } = rig(48000);
    render({ rpm, load }, 100);
    const [samples] = render({}, 2250);
    // Use 10 ms of high-frequency energy at a time. The engine note itself
    // should repeat, but the noise over it should have no strong echo.
    const env = new Float64Array(600);
    for (let i = 2; i < samples.length; i++) {
      const high = samples[i] - 2 * samples[i-1] + samples[i-2];
      env[Math.floor(i / 480)] += high * high;
    }
    const mean = env.reduce((sum, e) => sum + Math.sqrt(e), 0) / env.length;
    const x = env.map(e => Math.sqrt(e) - mean);
    const power = x.reduce((sum, a) => sum + a*a, 0);
    for (let lag = 13; lag < 140; lag++) {
      let echo = 0;
      for (let i = lag; i < x.length; i++) echo += x[i] * x[i-lag];
      assert.ok(echo / power < .45, 'repeating texture at ' + rpm + ' rpm after ' + lag * 10 + ' ms');
    }
  }
});

for (const rate of [44100, 48000]) {
  test('911 RSR stereo, engine orders and independent final drive at ' + rate + ' Hz', () => {
    const { render } = rig(rate);
    const [idle] = render({});
    const rpm = car.rpmMax * .95;
    const [left, right, , neutral] = render({ rpm, load: 1, drive: 1 }, 350);
    const fundamental = 76; // half order at 95% of the measured range
    assert.ok(rms(idle) > .02 && rms(idle) < rms(left) * .6);
    assert.ok(rms(left) > .12 && rms(left) < .25);
    assert.ok(rms(right.map((x, i) => x - left[i])) > .025);
    assert.equal(rms(neutral), 0);
    for (const order of [1, 3, 6]) {
      const hz = fundamental * order;
      assert.ok(amplitude(left, hz) > 5 * amplitude(left, hz + 29), 'lost order ' + order);
    }
    const [, , , underLoad] = render({ gearHz: 2100, finalHz: 875 });
    const [cut, , , unload] = render({ cut: 1, rpm: 6620 });
    const [coast, , , after] = render({ cut: 0, load: 0, drive: -.8, gearHz: 1880 });
    assert.ok(rms(cut) < rms(left) * .45);
    assert.ok(rms(unload) < rms(underLoad) * .4);
    assert.ok(rms(coast) > rms(cut));
    for (const teeth of [underLoad, after]) {
      assert.ok(amplitude(teeth, 875) > 10 * amplitude(teeth, 800));
    }
    const [pass, , , doppler] = render({ rpm, load: 1, pitch: .85 });
    assert.ok(amplitude(pass, 3 * fundamental * .85) > 4 * amplitude(pass, 3 * fundamental));
    assert.ok(amplitude(doppler, 875 * .85) > 6 * amplitude(doppler, 875));
  });

  test('911 RSR tracks fast throttle changes, shift transients and parked rivals at ' + rate + ' Hz', () => {
    const { render, send, node } = rig(rate);
    for (let i = 0; i < 140; i++) {
      const t = Math.sin(i / 22) ** 2;
      if (i === 44) send('up');
      if (i === 93) send('down');
      const [l, r] = render({ rpm: car.rpmIdle + (car.rpmMax - car.rpmIdle) * t,
        load: Math.sin(i / 13) ** 2, pitch: .8 + .4*t, cut: i >= 44 && i < 50 ? 1 : 0 }, 4);
      for (const channel of [l, r]) assert.ok(channel.every(x => Number.isFinite(x) && Math.abs(x) < 1));
    }
    send('sleep');
    assert.equal(rms(render({}, 4)[0]), 0);
    send('wake');
    assert.ok(rms(render({}, 4)[0]) > 0);
    send('stop');
    assert.equal(node.process([], [], {}), false);
  });
}
