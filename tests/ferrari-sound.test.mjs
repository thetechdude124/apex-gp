import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { carParams } from '../src/sim/vehicles.js';
import { CarBody, SURF, SURF_WET } from '../src/sim/physics.js';
import { voiceFor } from '../src/sound/voices.js';
import { decodeFalkeBank } from '../src/sound/falke-bank.js';

const car = carParams('volante');
const voice = { ...voiceFor('volante', {}), ...car };
const file = readFileSync(new URL('../assets/sound/296.bin', import.meta.url));
const bank = decodeFalkeBank(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
let Processor;
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (_, cls) => { Processor = cls; };
await import('../src/sound/falke-worklet.js');

function host(rate) {
  globalThis.sampleRate = rate;
  const node = new Processor({processorOptions:{bank, voice, seed:296, start:{rpm:car.rpmIdle}}});
  const params = Object.fromEntries(Processor.parameterDescriptors.map(p => [p.name, [p.defaultValue]]));
  const output = Array.from({length:5}, () => new Float32Array(128));
  function render(values, blocks, sample) {
    for (const [name, v] of Object.entries(values)) params[name][0] = v;
    for (let b=0; b<blocks; b++) {
      for (const channel of output) channel.fill(0);
      assert.ok(node.process([], [output], params));
      if (sample) sample(...output);
    }
  }
  return {render, send:data=>node.port.onmessage({data})};
}

test('296 GT3 tachometer calibration preserves the previous gear changes and motion', () => {
  for (const table of [SURF, SURF_WET]) {
    const old = new CarBody({...car, rpmMax:7400, rpmIdle:2900, spinRpm:1800});
    const now = new CarBody(car);
    const env = {front:table.track, rear:table.track, tc:false, abs:true};
    for (let i=0; i<3600; i++) {
      const input = {throttle:i<2460 ? 1 : i>3000 ? .62 : 0, brake:i>=2460 && i<=3000 ? .54 : 0, steer:0};
      old.step(1/120,input,env);
      now.step(1/120,input,env);
      assert.equal(now.gear,old.gear);
      assert.ok(Math.abs(now.speed()-old.speed())<1e-6);
      assert.ok(Math.abs(now.rpm/car.rpmMax-old.rpm/7400)<1e-6);
    }
  }
});

test('296 GT3 engine in isolation, ten seconds per recorded band and every crossover', t => {
  assert.equal(voice.onboard.model, '296');
  assert.equal(voice.onboard.cyclesAtLimit / car.rpmMax, 1/120);
  const rate = 48000, {render} = host(rate);
  const notes = new Set([car.rpmIdle/120, car.rpmMax/120]);
  for (const rows of [bank.pull, bank.lift]) {
    assert.ok(rows.length >= 12);
    rows.forEach(({hz}, i) => {
      notes.add(hz);
      if (i) notes.add((rows[i-1].hz + hz)/2);
    });
  }
  for (let rpm=2000; rpm<=4500; rpm+=500) notes.add(rpm/120);
  let maxBass=0, maxLevel=0, peak=0, holds=0, maxEcho=0;
  for (const hz of [...notes].sort((a,b)=>a-b)) for (const load of [0, .5, 1]) {
    render({rpm:120*hz,load}, 110);
    // Look for repeated high-frequency texture independently of the
    // crank-synchronous fundamentals. One energy value per 10 ms.
    const envelope=new Float64Array(1000);
    let a=0, b=0, pos=0;
    let n=0, low=0, bass=0, power=0, total=0;
    let min=Infinity, max=0, quiet=Infinity, loud=0;
    const window = Math.round(4*rate/hz), k = 1-Math.exp(-2*Math.PI*6*hz/rate);
    render({}, Math.ceil(rate*10/128), (l,r,_,gear)=>{
      for (let i=0; i<l.length; i++) {
        peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
        if(pos>1) envelope[Math.floor(pos/480)]+=(l[i]-2*a+b)**2;
        b=a; a=l[i]; pos++;
        if (gear[i]) assert.fail('Transmission audible in neutral');
        low += k*((l[i]+r[i])*.5-low);
        bass += k*(low-bass);
        power += bass*bass;
        total += l[i]*l[i]+r[i]*r[i];
        if (++n === window) {
          min=Math.min(min,power); max=Math.max(max,power);
          quiet=Math.min(quiet,total); loud=Math.max(loud,total);
          power=total=n=0;
        }
      }
    });
    const mean=envelope.reduce((sum,v)=>sum+Math.sqrt(v),0)/envelope.length;
    const ac=envelope.map(v=>Math.sqrt(v)-mean);
    const sq=ac.reduce((sum,v)=>sum+v*v,0);
    for(let lag=13;lag<=150;lag++) {
      let cross=0;
      for(let i=lag;i<ac.length;i++) cross+=ac[i]*ac[i-lag];
      maxEcho=Math.max(maxEcho,cross/sq);
    }
    const spread = 10*Math.log10(max/min), level = 10*Math.log10(loud/quiet);
    maxBass=Math.max(maxBass,spread); maxLevel=Math.max(maxLevel,level);
    holds++;
    assert.ok(spread<2.5 && level<2.5, `${hz} Hz at ${load} load, ${spread} dB bass and ${level} dB overall`);
  }
  assert.ok(peak < 1 && peak > .4);
  t.diagnostic(`${holds} holds, worst bass ${maxBass.toFixed(2)} dB, overall ${maxLevel.toFixed(2)} dB, peak ${peak.toFixed(3)}, strongest texture echo ${maxEcho.toFixed(3)}`);
  assert.ok(maxEcho<.45);
});

for (const rate of [44100,48000]) test('296 GT3 load, shift, pass and gearbox at '+rate+' Hz', () => {
  const {render,send} = host(rate);
  let peak=0, stereo=0, mesh=0, x=0, y=0, n=0;
  const inspect=(l,r,_,g)=>{
    for(let i=0;i<l.length;i++) {
      peak=Math.max(peak,Math.abs(l[i]+g[i]),Math.abs(r[i]+g[i]));
      stereo+=(r[i]-l[i])**2;
      mesh+=g[i]*g[i];
      x+=l[i]*Math.cos(n*2*Math.PI*15*58.56/rate);
      y+=l[i]*Math.sin(n++*2*Math.PI*15*58.56/rate);
    }
  };
  render({rpm:58.56*120, load:1}, 80);
  render({}, 400, inspect);
  assert.ok(2*Math.hypot(x,y)/n>.065, '875 Hz casing resonance');
  assert.ok(Math.sqrt(stereo/n)>.02);
  for (let i=0;i<300;i++) {
    const a=i/300;
    if (i===100) send('up');
    if (i===200) send('down');
    render({rpm:car.rpmIdle+(car.rpmMax-car.rpmIdle)*Math.sin(Math.PI*a)**2,
      load:Math.cos(a*9)**2, pitch:1.2-.4*a, drive:1-2*a, finalHz:1362, gearHz:2650,
      cut:i>=100 && i<107?1:0},4,inspect);
  }
  assert.ok(peak<1 && mesh>1);
  send('sleep');
  render({},2,l=>assert.ok(l.every(v=>!v)));
  send('wake');
  render({},2,l=>assert.ok(l.some(Boolean)));
});
