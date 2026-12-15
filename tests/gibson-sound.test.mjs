import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { carParams } from '../src/sim/vehicles.js';
import { voiceFor } from '../src/sound/voices.js';
import { meshHz } from '../src/sound/rig.js';
import { decodeGibsonBank } from '../src/sound/gibson-bank.js';

const file = readFileSync(new URL('../assets/sound/gibson.bin', import.meta.url));
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const bank = decodeGibsonBank(bytes);
const car = carParams('proto2'), voice = voiceFor('proto2', {});
let Processor;
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (id, cls) => {
  assert.equal(id, 'apex-gibson');
  Processor = cls;
};
await import('../src/sound/gibson-worklet.js');

test('GK428 bank retains complete stereo orders and rejects truncated or unordered bands', () => {
  assert.equal(voice.onboard.model, 'gibson');
  assert.equal(voiceFor('proto2', { proto2: 'v8-sprint' }).id, 'v8-sprint');
  assert.equal(voiceFor('proto2', { proto2: 'proto8-stint' }).id, 'proto8-stint');
  for (const rows of [bank.lift, bank.part, bank.pull]) {
    assert.ok(rows.length >= 6);
    for (const row of rows) {
      assert.equal(row.core.length, bank.period * 2);
      assert.equal(row.grain.length, bank.cycles * bank.period * 2);
    }
  }
  for (const n of [5, 12, bytes.byteLength-1, bytes.byteLength-2]) {
    assert.throws(() => decodeGibsonBank(bytes.slice(0, n)), /Invalid/);
  }
  const duplicate = bytes.slice(0), words = new Uint16Array(duplicate);
  words[7 + 2 * bank.period * (bank.cycles + 1)] = words[6];
  assert.throws(() => decodeGibsonBank(duplicate), /Invalid/);
});

function rig(rate, rpm, load) {
  globalThis.sampleRate = rate;
  const start = { rpm, load, pitch: 1 };
  const node = new Processor({ processorOptions: { bank, voice, seed: 428, start } });
  const params = Object.fromEntries(Processor.parameterDescriptors.map(p => [p.name, [p.defaultValue]]));
  const channels = Array.from({ length: 5 }, () => new Float32Array(128));
  function render(values, seconds) {
    for (const [key, value] of Object.entries(values)) params[key][0] = value;
    const count = 128 * Math.ceil(rate * seconds / 128);
    const out = channels.map(() => new Float32Array(count));
    for (let i = 0; i < count; i += 128) {
      for (const c of channels) c.fill(0);
      assert.ok(node.process([], [channels], params));
      for (let j = 0; j < channels.length; j++) out[j].set(channels[j], i);
    }
    return out;
  }
  render(start, .18);
  return { render, send: data => node.port.onmessage({ data }), node };
}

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

test('GK428 engine alone holds every band and midpoint for ten seconds without bass surges', () => {
  const rate = 48000;
  const groups = [[0, bank.lift], [.42, bank.part], [1, bank.pull]];
  // Extended listening checks include the two load crossfades on the
  // union of both adjacent RPM grids.
  if (process.env.GIBSON_REPORT) groups.push([.21, [...bank.lift, ...bank.part]],
    [.71, [...bank.part, ...bank.pull]]);
  for (const [load, rows] of groups) {
    const stops = [car.rpmIdle, ...new Set(rows.map(r => r.rpm).sort((a,b) => a-b)), car.rpmMax];
    for (const rpm of [...stops, ...stops.slice(1).map((v, i) => (v + stops[i])/2)]) {
      const { render } = rig(rate, rpm, load);
      const [left, right, , gear] = render({}, 10);
      const window = Math.round(rate * 5 * 120 / rpm);
      const bass = [], full = [];
      let lo = 0, power = 0, total = 0, peak = 0;
      for (let i = 0; i < left.length; i++) {
        const x = (left[i] + right[i]) * .5;
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]), Math.abs(gear[i]));
        lo += .045 * (x - lo);
        power += lo * lo;
        total += x * x;
        if ((i + 1) % window === 0) {
          bass.push(10*Math.log10(power / window));
          full.push(10*Math.log10(total / window));
          power = total = 0;
        }
      }
      const spread = levels => Math.max(...levels) - Math.min(...levels);
      if (process.env.GIBSON_REPORT) console.log('HOLD', load, rpm, peak, spread(bass), spread(full));
      assert.ok(peak > .04 && peak < 1 && spread(bass) < 1.8 && spread(full) < 2.1, 'load ' + load + ' at ' + rpm);
      assert.equal(rms(gear), 0);
    }
  }
});

test('GK428 upper-order texture changes independently of the firing cycle', () => {
  for (const [rpm, load] of [[2800, 0], [5300, .42], [7200, 0], [7980, 1], [8890, 1]]) {
    const { render } = rig(48000, rpm, load);
    const [channel] = render({}, 10);
    // Compare the energy above the exhaust pulse over 10 ms intervals.
    const env = new Float64Array(1000);
    for (let i = 2; i < channel.length; i++) {
      const hp = channel[i] - 2 * channel[i-1] + channel[i-2];
      env[Math.floor(i/480)] += hp * hp;
    }
    const mean = env.reduce((s,x) => s + Math.sqrt(x), 0) / env.length;
    const x = env.map(e => Math.sqrt(e) - mean);
    const power = x.reduce((s,v) => s + v*v, 0);
    for (let lag = 13; lag <= 150; lag++) {
      let echo = 0;
      for (let i = lag; i < x.length; i++) echo += x[i] * x[i-lag];
      assert.ok(echo / power < .45, rpm + ' rpm repeats after ' + lag*10 + ' ms');
    }
  }
});

for (const rate of [44100, 48000]) {
  test('GK428 pulse, load, gearbox, cuts, Doppler and sleep at ' + rate + ' Hz', () => {
    const { render, send, node } = rig(rate, 7800, 1);
    const [left, right, , neutral] = render({}, .5);
    assert.ok(rms(left) > .14 && rms(left) < .24);
    assert.ok(rms(right.map((x, i) => x - left[i])) > .022);
    assert.equal(rms(neutral), 0);
    for (const order of [2, 4, 7, 8, 10, 16, 20, 28]) {
      assert.ok(amplitude(left, order*65) > 3 * amplitude(left, order*65 + 26), 'lost order ' + order);
    }
    const tr = voice.trans, wheel = 29;
    const gearHz = meshHz(tr, 5, 130, wheel), finalHz = tr.finalTeeth * wheel;
    assert.equal(gearHz, meshHz(tr, 5, 95, wheel));
    assert.notEqual(gearHz, meshHz(tr, 4, 130, wheel));
    const gears = render({ gearHz, finalHz, drive: 1 }, .42)[3];
    for (const freq of [gearHz, finalHz]) assert.ok(amplitude(gears, freq) > .006);
    send('up');
    const [cut] = render({ cut: 1 }, .07);
    assert.ok(rms(cut) < rms(left) * .4);
    const [part] = render({ cut: 0, load: .42 }, .4);
    const [lift] = render({ load: 0, drive: -.8 }, .4);
    assert.ok(rms(left) > rms(part) && rms(part) > rms(lift));
    send('down');
    const [blip, , , dogs] = render({ rpm: 8250, load: .75 }, .12);
    assert.ok(rms(blip) > rms(lift) && rms(dogs) > rms(gears));
    const [pass, , , whine] = render({ rpm: 7800, load: 1, pitch: .85 }, .4);
    assert.ok(amplitude(pass, 260*.85) > 5*amplitude(pass, 260));
    assert.ok(amplitude(whine, gearHz*.85) > 5*amplitude(whine, gearHz));
    send('sleep');
    assert.equal(rms(render({}, .02)[0]), 0);
    send('wake');
    assert.ok(rms(render({}, .02)[0]) > 0);
    send('stop');
    assert.equal(node.process([], [], {}), false);
  });
}
