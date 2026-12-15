import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { carParams } from '../src/sim/vehicles.js';
import { voiceFor } from '../src/sound/voices.js';
import { decodeF2Bank } from '../src/sound/f2-bank.js';
import { meshHz } from '../src/sound/rig.js';

const file = readFileSync(new URL('../assets/sound/f2.bin', import.meta.url));
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const car = carParams('formB'), voice = voiceFor('formB', {});
let Processor;
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (name, cls) => {
  assert.equal(name, 'apex-f2');
  Processor = cls;
};
await import('../src/sound/f2-worklet.js');

function engine(rate, rpm, load, seed = 1304) {
  globalThis.sampleRate = rate;
  const node = new Processor({processorOptions: {
    bank: decodeF2Bank(buffer), start: { rpm, load }, seed,
  }});
  const p = Object.fromEntries(Processor.parameterDescriptors.map(d => [d.name, [d.defaultValue]]));
  const out = Array.from({length:5}, () => new Float32Array(128));
  function render(changes = {}) {
    for (const key in changes) p[key][0] = changes[key];
    for (const ch of out) ch.fill(0);
    assert.ok(node.process([], [out], p));
    return out;
  }
  render({rpm, load});
  return {render, send:data=>node.port.onmessage({data})};
}

test('F2 cycles are the race default and cannot contain recorded road-time clips', () => {
  assert.equal(voice.onboard.model, 'f2');
  assert.equal(voiceFor('formB', {formB:'fb-roll'}).id, 'fb-roll');
  const {layers, period} = decodeF2Bank(buffer);
  assert.deepEqual(layers.map(r=>r.length), [11, 8, 14]);
  for (const rows of layers) {
    for (const {rpm, pcm} of rows) {
      assert.ok(rpm >= car.rpmIdle && rpm <= car.rpmMax);
      assert.equal(pcm.length, 5 * period * 2);
      // No DC or half-order bass under the crank frequency.
      for (let k=0; k<5; k++) {
        let dc=0, a=0, b=0;
        for (let i=0; i<period; i++) {
          const x = pcm[2*(k*period+i)];
          dc += x; a += x*Math.cos(i*2*Math.PI/period); b += x*Math.sin(i*2*Math.PI/period);
        }
        assert.ok(Math.max(Math.abs(dc),Math.hypot(a,b)) < period*.2);
      }
    }
  }
  for (const len of [0, 2, buffer.byteLength-1, buffer.byteLength-2]) {
    assert.throws(() => decodeF2Bank(buffer.slice(0,len)), /Invalid/);
  }
  const duplicate = buffer.slice(0);
  new Uint16Array(duplicate)[6+10*period] = 3000;
  assert.throws(() => decodeF2Bank(duplicate), /Invalid/);
});

test('ten seconds at each F2 band and crossover without road, gearbox or other effects', t => {
  const rate = 48000, {layers} = decodeF2Bank(buffer);
  let holds = 0, worst = 0, peak = 0, jump = 0;
  const bands = layers.map(rows => rows.flatMap(({rpm},i)=>i ? [(rpm+rows[i-1].rpm)/2,rpm] : [rpm]));
  // Include all RPM seams in both of the cross-load blends as well.
  const union = (a,b) => [...new Set([...a,...b])];
  for (const [load,points] of [
    [0,bands[0]], [.38,bands[1]], [1,bands[2]],
    [.19,union(bands[0],bands[1])], [.69,union(bands[1],bands[2])],
  ]) {
    for (const rpm of points) {
      const {render} = engine(rate,rpm,load);
      const cycle = Math.round(3*rate*120/rpm);
      let high=0, low=Infinity, power=0, count=0, prev=0;
      let lp=0, bass=0, changes=0;
      const previousSecond=new Float32Array(rate);
      const k=1-Math.exp(-Math.PI*2*(rpm/20)/rate);
      for (let i=0; i<100; i++) render();
      for (let i=0; i<rate*10/128; i++) {
        const [l,r,,gear] = render();
        for (let q=0; q<128; q++) {
          const x=(l[q]+r[q])*.5;
          const slot=(128*i+q)%rate;
          if (i*128>=rate) changes+=(x-previousSecond[slot])**2;
          previousSecond[slot]=x;
          lp += (x-lp)*k;
          bass += (lp-bass)*k;
          power += bass*bass;
          if (++count===cycle) {
            high=Math.max(high,power);low=Math.min(low,power);
            count=power=0;
          }
          peak=Math.max(peak,Math.abs(l[q]),Math.abs(r[q]),Math.abs(gear[q])*1e4);
          if(i) jump=Math.max(jump,Math.abs(x-prev));
          prev=x;
        }
      }
      const spread=10*Math.log10(high/low);
      assert.ok(spread < 2.5, rpm+' rpm at '+load+' throttle, '+spread+' dB bass swing');
      assert.ok(low/cycle>.0002, 'missing engine band');
      assert.ok(changes/(9*rate)>1e-6, 'repeating pressure waveform');
      worst=Math.max(worst,spread);holds++;
    }
  }
  assert.ok(peak < .94 && jump < .26);
  t.diagnostic([holds+' holds',worst.toFixed(3)+' dB maximum bass range','peak '+peak.toFixed(3),'step '+jump.toFixed(3)].join(', '));
});

test('F2 shifts, light throttle and neutral keep the V6 and gearbox independent', () => {
  for (const rate of [44100,48000]) {
    const {render,send} = engine(rate,8000,1);
    let re=0, im=0, sides=0, energy=0;
    for(let i=0;i<rate/128;i++) {
      const [l,r,,gear]=render();
      for(let j=0;j<128;j++) {
        const a=2*Math.PI*400*(i*128+j)/rate;
        re+=l[j]*Math.cos(a); im+=l[j]*Math.sin(a);
        sides+=(l[j]-r[j])**2;
        energy+=l[j]*l[j];
        assert.equal(gear[j],0);
      }
    }
    assert.ok(2*Math.hypot(re,im)/rate>.08);
    assert.ok(sides>0 && Math.sqrt(energy/rate)>.12);
    const wheel=73/(2*Math.PI*.34);
    assert.equal(meshHz(voice.trans,0,140,wheel),0);
    assert.equal(meshHz(voice.trans,4,140,wheel),meshHz(voice.trans,4,99,wheel));
    for (const dir of ['up','down']) {
      send(dir);
      const [, , , gears]=render({gearHz:1210,finalHz:905,drive:1,cut:dir==='up'?1:0});
      assert.ok(gears.some(x=>Math.abs(x)>.005));
      for (let i=0;i<150;i++) {
        const [l,r]=render({rpm:7000+i*10,load:i/150,cut:0});
        assert.ok(l.every(Number.isFinite) && r.every(Number.isFinite));
      }
    }
    send('sleep');
    assert.ok(render().every(ch=>ch.every(x=>x===0)));
    send('wake');
    assert.ok(render()[0].some(x=>x!==0));
  }
});

test('F2 stays continuous through ten-second load sweeps, cuts and blips at fixed RPM', () => {
  const rate=48000;
  for (const rpm of [3000,4750,6200,7500,8750]) {
    const {render,send}=engine(rate,rpm,0);
    let prev=0, peak=0, step=0, cut=0, engaged=0;
    for(let i=0; i<10*rate/128; i++) {
      const phase=(128*i/rate)%2, shifting=phase>=.8 && phase<.87;
      if (i%750===300) send('up');
      if (i%750===525) send('down');
      const load=Math.min(1,phase*2,Math.max(0,(1.19-phase)*5));
      const [l,r]=render({cut:+shifting,load});
      for (let j=0; j<128; j++) {
        const x=(l[j]+r[j])/2;
        if(phase>.81 && phase<.86) cut+=x*x;
        if(phase>.71 && phase<.76) engaged+=x*x;
        peak=Math.max(peak,Math.abs(x));
        if(i) step=Math.max(step,Math.abs(prev-x));
        prev=x;
      }
    }
    assert.ok(cut<engaged*.34 && cut>engaged*.01,'partial ignition cut');
    assert.ok(peak<.94 && step<.26,'load or ignition click at '+rpm);
  }
});
