import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeCadillacBank } from '../src/sound/cadillac-bank.js';
import { voiceFor } from '../src/sound/voices.js';
import { carParams, vehicleId, vehicleSlug } from '../src/sim/vehicles.js';
import { Race } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { hallberg } from '../src/sim/track_hallberg.js';
import { SurfaceSynth } from '../src/sound/surface.js';
import { Audio } from '../src/audio.js';

const bytes = Uint8Array.from(readFileSync(new URL('../assets/sound/cadillac.bin', import.meta.url)));
const bank = decodeCadillacBank(bytes.buffer);
const params = carParams('proto1');

test('V-Series.R keeps the P1 grid identity, old links and saved profiles', () => {
  for (const slug of ['hybrid', 'lmp1', 'cadillac', 'proto1']) assert.equal(vehicleId(slug), 'proto1');
  assert.equal(vehicleSlug('proto1'), 'cadillac');
  const voice = voiceFor('proto1', {});
  assert.equal(voice.onboard.bank, 'cadillac');
  assert.equal(voice.sourceId, 'v8-race');
  assert.equal(voice.turbo, undefined);
  assert.deepEqual(voice.cyl, voiceFor('proto1', {proto1:'v8-race'}).cyl);
  assert.ok(voice.intake.returnMs > 0);
  assert.equal(voiceFor('proto1', {proto1:'proto6-stint'}).id, 'proto6-stint');
  assert.equal(params.rpmMax, 8770);
  assert.ok(Math.abs(params.spinRpm / params.rpmMax - 1800 / 9400) < 1e-8);
  assert.equal(params.gears.length, 7);
});

test('LMC55R bank spans idle to limit and rejects stale or damaged data', () => {
  assert.equal(bank.hz.length, 22);
  assert.ok(Math.abs(bank.hz[0]*120 - params.rpmIdle) < 2);
  assert.ok(Math.abs(bank.hz.at(-1)*120 - params.rpmMax) < 1);
  assert.equal(bank.waves.length, 27*bank.hz.length*bank.period);
  for (const size of [0, 7, 8, bytes.length-2, bytes.length-1]) {
    assert.throws(() => decodeCadillacBank(bytes.slice(0,size).buffer), /Invalid Cadillac/);
  }
  const broken = bytes.slice();
  broken[10] = broken[11] = 0;
  assert.throws(() => decodeCadillacBank(broken.buffer), /Invalid Cadillac/);
});

test('engine and driveline respond to load, gear changes, regen, sleep and Doppler', async () => {
  let Processor;
  globalThis.AudioWorkletProcessor = class { port = {}; };
  globalThis.registerProcessor = (name, type) => {
    assert.equal(name, 'apex-cadillac');
    Processor = type;
  };
  await import('../src/sound/cadillac-worklet.js');
  for (const rate of [44100,48000]) {
    globalThis.sampleRate = rate;
    const node = new Processor({processorOptions:{bank, seed:117, start:{rpm:params.rpmIdle}}});
    const send = data => node.port.onmessage({data});
    const p = Object.fromEntries(Processor.parameterDescriptors.map(d => [d.name,[d.defaultValue]]));
    const out = Array.from({length:5}, () => new Float32Array(128));
    const render = () => {
      for (const ch of out) ch.fill(0);
      return node.process([], [out], p);
    };
    let peak = 0, box = 0, stereo = 0;
    for (let b=0; b<1200; b++) {
      const t = b/1200;
      p.rpm[0] = params.rpmIdle + (params.rpmMax-params.rpmIdle)*Math.sin(Math.PI*t);
      p.load[0] = t<.32 ? 1 : t<.62 ? .4 : 0;
      p.drive[0] = 2*p.load[0]-1;
      p.pitch[0] = 1.3-.56*t;
      p.gearHz[0] = b<120 ? 0 : p.rpm[0]*.2;
      p.finalHz[0] = 1360*Math.sin(Math.PI*t);
      p.cut[0] = +(b>=330 && b<350);
      p.regen[0] = +(t>.65);
      if (b===330 || b===861) send(b===330?'up':'down');
      assert.ok(render());
      for (let i=0; i<128; i++) {
        peak=Math.max(peak,Math.abs(out[0][i]),Math.abs(out[1][i]),Math.abs(out[2][i]));
        stereo+=Math.abs(out[1][i]-out[0][i]);
        box+=Math.abs(out[3][i]);
      }
      if (b===119) assert.equal(box,0);
    }
    assert.ok(peak>.1 && peak<1 && stereo>1 && box>1, [peak,stereo,box].join(', '));
    send('sleep'); assert.ok(render()); assert.ok(out.every(ch=>ch.every(v=>v===0)));
    send('wake'); assert.ok(render()); assert.ok(out[0].some(v=>v!==0));
    send('stop'); assert.equal(render(),false);
  }
});

test('Cadillac kerb audio starts on two Hallberg contacts and decays on asphalt', () => {
  const race = new Race(buildTrack(hallberg), {mode:'trial',grid:[{isPlayer:true,vehicle:'proto1',team:'Apex'}]});
  const synth = new SurfaceSynth(48000);
  const sent=[];
  const audio={camera:'COCKPIT', sendSurface:state=>{sent.push(state);synth.set(state);}};
  const render = d => {
    race.place(race.player,1749,d,40);
    const l=new Float32Array(48000), r=l.slice();
    for(let i=0;i<l.length;i+=128) {
      if(i%768===0) Audio.prototype.setSurface.call(audio,race,race.player,0,0);
      synth.render(l.subarray(i,i+128),r.subarray(i,i+128));
    }
    return l;
  };
  assert.ok(render(0).every(x=>x===0));
  assert.equal(sent.length,0);
  const kerb=render(6.15);
  assert.deepEqual(sent[0].wheels.map(w=>w?.material),['kerb',undefined,'kerb',undefined]);
  assert.ok(kerb.some(v=>Math.abs(v)>.01));
  const exit=render(0);
  assert.equal(sent.at(-1),null);
  assert.ok(exit.slice(-4800).every(x=>Math.abs(x)<1e-5));
});

test('V-Series.R rain clears the curved glass and the blade returns to centre', async () => {
  const { register } = await import('node:module');
  register('./three-loader.mjs', import.meta.url);
  const { DynamicDrawUsage } = await import('three');
  const { buildCar } = await import('../src/render/carmodel.js');
  const { TEAMS } = await import('../src/teams.js');
  const ctx = new Proxy({ createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4)}; } },
    { get:(o,k) => k in o ? o[k] : () => ctx });
  globalThis.document = {createElement:()=>({getContext:()=>ctx})};
  const car = buildCar(TEAMS[0], 2, '#fff', 'proto1', false, 1, .5);
  try {
    assert.equal(car.userData.numberBoards.length, 2);
    assert.ok(car.userData.numberBoards.every(m => m.map && !m.emissiveMap));
    const blade = car.children.find(c => c.geometry?.attributes.position.usage === DynamicDrawUsage);
    const pos = blade.geometry.attributes.position, parked = pos.array.slice();
    const water = car.children.find(c => c.material?.uniforms?.phase && c.material.uniforms.amount);
    car.userData.wiper(.17, 1, true);
    assert.equal(water.material.visible, true);
    assert.ok(pos.array.every(Number.isFinite));
    assert.notDeepEqual(pos.array, parked);
    car.userData.wiper(.17, 1, false);
    assert.equal(water.material.visible, false);
    for (let i=0; i<40; i++) car.userData.wiper(.05, 0, true);
    assert.deepEqual(pos.array, parked);
  } finally {
    car.userData.dispose();
    delete globalThis.document;
  }
});
