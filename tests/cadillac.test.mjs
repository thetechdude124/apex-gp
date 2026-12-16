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
import { measure, holdGrid, holdFails, LOADS } from '../sound/tools/check-cadillac.mjs';

const bytes = Uint8Array.from(readFileSync(new URL('../assets/sound/cadillac.bin', import.meta.url)));
const bank = decodeCadillacBank(bytes.buffer);
const params = carParams('proto1');
let Cadillac;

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
    Processor = Cadillac = type;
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

// One processor held at a speed, with the parameters under the test's control. (Registered by the test above.)
function voice(rpm, set = {}) {
  globalThis.sampleRate = 48000;
  const node = new Cadillac({processorOptions:{bank, seed:117, start:{rpm}}});
  const p = Object.fromEntries(Cadillac.parameterDescriptors.map(d => [d.name,[d.defaultValue]]));
  p.rpm[0] = rpm;
  for (const k in set) p[k][0] = set[k];
  const out = Array.from({length:5}, () => new Float32Array(128));
  return { p, send: data => node.port.onmessage({data}), render(seconds) {
    const n = Math.round(seconds*48000/128), ch = out.map(() => new Float32Array(n*128));
    for (let b=0; b<n; b++) {
      for (const c of out) c.fill(0);
      assert.ok(node.process([], [out], p));
      out.forEach((c,i) => ch[i].set(c, b*128));
    }
    for (const c of ch) assert.ok(c.every(Number.isFinite));
    return ch;
  } };
}
const rms = x => Math.sqrt(x.reduce((s,v) => s+v*v, 0)/x.length);
const tone = (x, hz) => {
  let re = 0, im = 0;
  for (let i=0; i<x.length; i++) { const a = 2*Math.PI*i*hz/48000; re += Math.cos(a)*x[i]; im += Math.sin(a)*x[i]; }
  return 2*Math.hypot(re,im)/x.length;
};
// how alike the signal is to itself one 720 degree cycle later, for a cycle of that many per second
const cycle = (x, hz) => {
  const lag = Math.round(48000/hz);
  let ab = 0, aa = 0, bb = 0;
  for (let i=lag; i<x.length; i++) { ab += x[i]*x[i-lag]; aa += x[i]*x[i]; bb += x[i-lag]*x[i-lag]; }
  return ab/Math.sqrt(aa*bb);
};

test('load: the cabin and the close exhaust both grow from lift through part throttle to full', () => {
  for (const rpm of [3000, 6000, 8000]) {
    const levels = [0, .4, 1].map(load => { const v = voice(rpm, {load}); v.render(.3); const c = v.render(1); return [rms(c[0]), rms(c[1]), rms(c[2])]; });
    for (let ch=0; ch<3; ch++) {
      assert.ok(levels[1][ch] > levels[0][ch]*1.15 && levels[2][ch] > levels[1][ch]*1.15, rpm + ' rpm, channel ' + ch + ': ' + levels.map(l => l[ch].toFixed(4)));
      assert.ok(levels[2][ch] < levels[0][ch]*2.6, 'full load is not a different, far louder car');
    }
  }
  // and the engine is louder at speed than at tickover on the same throttle
  const at = rpm => { const v = voice(rpm, {load:1}); v.render(.3); return rms(v.render(1)[0]); };
  assert.ok(at(8000) > at(6000) && at(6000) > at(3000));
});

test('gear changes: each bark is heard at once in the cabin and outside, the downshift the louder, and is gone half a second later', () => {
  const heard = {};
  for (const dir of ['up','down']) for (const load of [1,0]) {
    const plain = voice(7000, {load}), shifted = voice(7000, {load});
    plain.render(.5); shifted.render(.5);
    shifted.send(dir);
    const a = plain.render(.06), b = shifted.render(.06);
    const cabin = rms(b[0])/rms(a[0]), exhaust = rms(b[2])/rms(a[2]);
    assert.ok(cabin > 1.03 && cabin < 1.4, dir + ' cabin ' + cabin);
    assert.ok(exhaust > 1.08 && exhaust < 1.6, dir + ' exhaust ' + exhaust);
    assert.ok(exhaust > cabin, 'the bark is an exhaust sound');
    plain.render(.25); shifted.render(.25);
    const later = rms(shifted.render(.5)[0])/rms(plain.render(.5)[0]);
    assert.ok(Math.abs(later-1) < .06, dir + ' still audible: ' + later);
    heard[dir+load] = cabin;
  }
  assert.ok(heard.down1 > heard.up1 && heard.down0 > heard.up0);
});

test('ignition cut: the engine drops but does not vanish, and comes back within 20 ms', () => {
  const plain = voice(7000, {load:1}), cut = voice(7000, {load:1, cut:1});
  plain.render(.3); cut.render(.3);
  const a = plain.render(.5), b = cut.render(.5);
  for (const ch of [0,2]) { const k = rms(b[ch])/rms(a[ch]); assert.ok(k > .45 && k < .75, 'channel ' + ch + ': ' + k); }
  cut.p.cut[0] = 0;
  const back = rms(cut.render(.02)[0])/rms(plain.render(.02)[0]);
  assert.ok(back > .8 && back < 1.25, String(back));
});

test('driveline: silent in neutral and at rest, louder under torque either way, and regen brightens it', () => {
  const box = set => { const v = voice(6000, {gearHz:900, finalHz:600, ...set}); v.render(.3); return rms(v.render(1)[3]); };
  assert.equal(box({gearHz:0, drive:1, regen:1}), 0);
  assert.equal(box({finalHz:0, drive:1, regen:1}), 0);
  const coast = box({}), pull = box({drive:1}), push = box({drive:-1}), regen = box({regen:1}), braking = box({drive:-1, regen:1});
  assert.ok(coast > .002);
  assert.ok(pull > coast*2 && Math.abs(pull-push) < 1e-6, [coast,pull,push].join(', '));
  assert.ok(regen > pull*1.4 && braking > regen*1.2, [pull,regen,braking].join(', '));
  // the engine itself does not change with regen
  const engine = regen => { const v = voice(6000, {load:0, regen}); v.render(.3); return v.render(.5)[0]; };
  assert.deepEqual(engine(1), engine(0));
});

test('Doppler: the pitch parameter moves the firing cycle and both gear tones together, and nothing else', () => {
  for (const pitch of [.8, 1, 1.2]) {
    const v = voice(6000, {load:1, pitch, gearHz:900, finalHz:600, drive:1});
    v.render(.3);
    const c = v.render(1), others = [.8, 1, 1.2].filter(k => k !== pitch);
    // 6,000 rpm is 50 cycles of 720 degrees a second
    for (const ch of [0,2]) for (const k of others) assert.ok(cycle(c[ch], 50*pitch) > cycle(c[ch], 50*k) + .15, 'engine at ' + pitch + ' against ' + k + ': ' + cycle(c[ch], 50*pitch) + ', ' + cycle(c[ch], 50*k));
    for (const hz of [900, 600]) {
      assert.ok(tone(c[3], hz*pitch) > .004, 'gear tone ' + hz + ' at ' + pitch);
      // (at a ratio of 1.5 the final drive heard at 0.8 lands on the mesh tone heard at 1.2: skip that pair)
      for (const k of others) if (Math.abs(hz*k - 900*pitch) > 1 && Math.abs(hz*k - 600*pitch) > 1) assert.ok(tone(c[3], hz*k) < tone(c[3], hz*pitch)*.05, 'gear tone ' + hz + ' at ' + pitch + ' also heard at ' + k);
    }
  }
  // level is the camera's business: a receding car is lower, not quieter
  const level = pitch => { const v = voice(6000, {load:1, pitch}); v.render(.3); return rms(v.render(1)[0]); };
  assert.ok(Math.abs(level(.8)/level(1.2) - 1) < .12, level(.8) + ', ' + level(1.2));
});

// The ten-second holds of sound/tools/check-cadillac.mjs, with its limits: every measured speed and every midpoint,
// at lift, both load crossovers, part and full throttle. They used to run only when somebody ran that script by hand.
test('LMC55R engine alone holds every speed and midpoint for ten seconds: no clipping, bass surge or repeating texture', () => {
  globalThis.sampleRate = 48000;
  const grid = holdGrid(bank);
  assert.equal(grid.length, 2*bank.hz.length - 1);
  let worst = {bass:0, peak:0, echo:0};
  for (const load of LOADS) for (const hz of grid) {
    const row = measure(Cadillac, bank, hz, load);
    assert.ok(!holdFails(row), 'rpm,load,cabinBassDb,exteriorBassDb,cabinPeak,exteriorPeak,echo = ' + row.join(','));
    assert.ok(Math.min(row[4], row[5]) > .02, 'silent at ' + row[0]);
    worst = {bass:Math.max(worst.bass,row[2],row[3]), peak:Math.max(worst.peak,row[4],row[5]), echo:Math.max(worst.echo,row[6])};
  }
  if (process.env.CADILLAC_REPORT) console.log('HOLDS', worst);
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
  const ctx = new Proxy({ measureText:s=>({width:7*String(s).length}), createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4)}; } },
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
