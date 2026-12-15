import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { carParams } from '../src/sim/vehicles.js';
import { voiceFor } from '../src/sound/voices.js';
import { decodeAmgBank } from '../src/sound/amg-bank.js';
import { meshHz } from '../src/sound/rig.js';

const file = readFileSync(new URL('../assets/sound/mercedes.bin', import.meta.url));
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const bank = decodeAmgBank(bytes);
const car = carParams('mercedes'), voice = voiceFor('mercedes', {});
let Processor;
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (name, cls) => {
  assert.equal(name, 'apex-amg');
  Processor = cls;
};
await import('../src/sound/amg-worklet.js');

const bands = bank.rows.filter((_, i) => !(i % 2)).map(row => row.rpm);
test('GT3 Evo has matched pull and coast tables up to the limiter', () => {
  assert.equal(voice.onboard.engine, 'm159');
  assert.equal(bands[0], car.rpmIdle);
  assert.equal(bands.at(-1), car.rpmMax);
  assert.ok(bands.length >= 15);
  for (const corrupt of [bytes.slice(0, -1), bytes.slice(0, -2), new ArrayBuffer(8)]) {
    assert.throws(() => decodeAmgBank(corrupt), /Invalid/);
  }
  const mismatch = bytes.slice(0);
  new Uint16Array(mismatch)[7 + bank.rows[0].pcm.length]++;
  assert.throws(() => decodeAmgBank(mismatch), /Invalid/);
});

function setup(rate, rpm, load, gear) {
  globalThis.sampleRate = rate;
  const processor = new Processor({processorOptions: {bank, seed: 321, start: {rpm}}});
  const out = [Array.from({length: 5}, () => new Float32Array(128))];
  const wheel = gear ? car.gears[gear-1] * rpm / car.rpmMax / (Math.PI * .68) : 0;
  const p = {rpm: [rpm], load: [load], drive: [load || -.77], cut: [0], pitch: [1],
    gearHz: [meshHz(voice.trans, gear, rpm/60, wheel)], finalHz: [wheel * voice.trans.finalTeeth]};
  return {out: out[0], p, process: () => processor.process([], out, p),
    send: data => processor.port.onmessage({data})};
}

// Listen to the isolated worklet outputs. No surface, tyre, wind, room or
// limiter processing can hide a bump or smooth out a broken interpolation.
test('ten seconds per M159 band and blend at idle, part load and full load', () => {
  const points = bands.flatMap((rpm, i) => i ? [(rpm + bands[i-1]) / 2, rpm] : [rpm]);
  for (const rate of [44100, 48000]) for (const rpm of points) for (const load of [0, .45, 1]) {
    const {out, process} = setup(rate, rpm, load, 4);
    for (let i = 0; i < 114; i++) process();
    const n = rate / 10, alpha = 1 - Math.exp(-2 * Math.PI * 200 / rate);
    const meters = [0, 1].map(channel => ({channel, sum: 0, low: 0, a: 0, b: 0, levels: [], bass: []}));
    let peak = 0;
    for (let base = 0; base < rate * 10; base += 128) {
      process();
      for (const m of meters) {
        const samples = out[m.channel], trans = out[3];
        for (let i = 0; i < 128; i++) {
          const v = samples[i];
          peak = Math.max(peak, Math.abs(v), Math.abs(v + trans[i]));
          m.a += alpha * (v - m.a);
          m.b += alpha * (m.a - m.b);
          m.sum += v * v;
          m.low += m.b * m.b;
          if ((base + i + 1) % n === 0) {
            m.levels.push(m.sum);
            m.bass.push(m.low);
            m.sum = m.low = 0;
          }
        }
      }
    }
    const tag = [rate, rpm, load].join(' / ');
    assert.ok(peak < .95 && peak > .05, tag);
    for (const meter of meters) for (const power of [meter.levels, meter.bass]) {
      assert.equal(power.length, 100);
      const span = 10 * Math.log10(Math.max(...power) / Math.min(...power));
      assert.ok(span < 1.1, tag + ' varied by ' + span + ' dB');
    }
  }
});

test('transmission responds to motion and actual shifts, independently of engine orders', () => {
  const {out, process, send, p} = setup(48000, 6000, 1, 0);
  const power = ch => out[ch].reduce((a,x) => a + x*x, 0);
  for (let i = 0; i < 40; i++) process();
  assert.equal(power(3), 0);
  assert.notDeepEqual(out[0], out[1]);
  const before = power(0);
  p.cut[0] = 1;
  for (let i = 0; i < 24; i++) process();
  assert.ok(power(0) < before * .12);
  for (const direction of ['up', 'down']) {
    send(direction);
    process();
    assert.ok(power(3) > .01);
    for (let i = 0; i < 50; i++) process();
    assert.equal(power(3), 0);
  }
  p.finalHz[0] = 680;
  p.gearHz[0] = 1050;
  p.cut[0] = 0;
  for (let i = 0; i < 40; i++) process();
  assert.ok(power(3) > .001);
  send('stop');
  assert.equal(process(), false);
});
