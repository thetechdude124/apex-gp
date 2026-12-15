import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {voiceFor} from '../src/sound/voices.js';
import {decodeSF21} from '../src/sound/sf21-bank.js';

const bytes=readFileSync(new URL('../assets/sound/sf21.bin',import.meta.url));
const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const bank=decodeSF21(data);
let Engine;
globalThis.AudioWorkletProcessor=class {port={}};
globalThis.registerProcessor=(id,ctor)=>{assert.equal(id,'apex-sf21');Engine=ctor;};
await import('../src/sound/sf21-worklet.js');

function engine(rpm,load,rate=48000) {
  globalThis.sampleRate=rate;
  const node=new Engine({processorOptions:{bank,seed:7243,start:{rpm,load,pitch:1}}});
  const out=[Array.from({length:5},()=>new Float32Array(128))];
  const p=Object.fromEntries(Engine.parameterDescriptors.map(d=>[d.name,[d.defaultValue]]));
  p.rpm[0]=rpm; p.load[0]=load;
  return {node,p,out:out[0],tick:()=>node.process([],out,p),send:data=>node.port.onmessage({data})};
}

test('SF21 bank, profile selection and previous saved sound',()=>{
  assert.equal(voiceFor('formA',{}).id,'sf21-onboard');
  assert.equal(voiceFor('formA',{formA:'cu-sweep'}).name,'Customer V6 · Long sweep');
  assert.equal(bank.centres.length,15);
  assert.throws(()=>decodeSF21(data.slice(0,-1)),/Invalid/);
  const broken=data.slice(0);
  new Float32Array(broken,8)[4]=0;
  assert.throws(()=>decodeSF21(broken),/Invalid/);
});

for(const rate of [44100,48000]) test('SF21 keeps the 6 kHz whistle below the V6 at '+rate+' Hz',()=>{
  for(const [rpm,load] of [[4000,0],[7500,1],[11760,1],[10000,0]]) {
    const {tick,out:[wave]}=engine(rpm,load,rate);
    // Let the turbo reach full speed. Average short spectra so a drifting
    // whistle or continuous hiss cannot cancel out over the whole hold.
    for(let b=0;b<9*rate/wave.length;b++) tick();
    let total=0,air=0;
    for(let b=0;b<300;b++) {
      tick();
      let re=0,im=0;
      for(let i=0;i<wave.length;i++) {
        const x=wave[i]*(.5-.5*Math.cos(2*Math.PI*i/wave.length));
        const angle=2*Math.PI*6000*i/rate;
        re+=x*Math.cos(angle);
        im+=x*Math.sin(angle);
        total+=x*x;
      }
      air+=2*(re*re+im*im)/wave.length;
    }
    const db=10*Math.log10(air/total);
    assert.ok(db < -30, rpm+' rpm, '+db.toFixed(1)+' dB near 6 kHz relative to the engine');
  }
});

const rpm=[4000,5000,...bank.centres.map(hz=>Math.min(12500,120*hz))];
test('SF21 engine alone, ten seconds at every band, boundary midpoint and load blend',t=>{
  const points=rpm.flatMap((v,i)=>i?[.5*(rpm[i-1]+v),v]:[v]);
  let worst=0, spread=0, peak=0;
  for(const load of [0,.225,.45,.725,1]) for(const speed of points) {
    const {tick,out:[wave,, ,gears]}=engine(speed,load);
    const window=Math.round(4*sampleRate*120/speed);
    let count=0,fast=0,bass=0,sq=0,low=0;
    const levels=[], weight=[], k=1-Math.exp(-2*Math.PI*5*speed/120/sampleRate);
    for(let block=0;block<3750;block++) {
      tick();
      for(let i=0;i<128;i++) {
        const x=wave[i];
        fast+=k*(x-fast);bass+=k*(fast-bass);
        peak=Math.max(peak,Math.abs(x));
        sq+=x*x;low+=bass*bass;
        if(++count===window){
          levels.push(10*Math.log10(sq/window)); weight.push(10*Math.log10(low/window));
          sq=low=count=0;
        }
      }
    }
    assert.ok(gears.every(x=>x===0));
    const range=values=>Math.max(...values)-Math.min(...values);
    worst=Math.max(worst,range(weight));
    spread=Math.max(spread,range(levels));
    assert.ok(Math.min(...levels)>-35 && range(levels)<2.5 && range(weight)<3,
      speed+' rpm, '+load+' load, level '+range(levels)+' dB, bass '+range(weight)+' dB');
  }
  assert.ok(peak<1);
  t.diagnostic(JSON.stringify({holds:points.length*5,seconds:10,worstBassDb:worst,worstLevelDb:spread,peak}));
});

test('SF21 sweeps every adjacent RPM pair under load and on overrun without resetting phase',t=>{
  let peak=0, jump=0;
  for(let i=1;i<rpm.length;i++) {
    const {node,p,tick,out:[wave,,,gears]}=engine(rpm[i-1],0);
    let last;
    // Ten seconds per pair, accelerating and lifting through the middle
    // load map. Compare the integrated crank phase across render blocks.
    for(let j=0;j<3750;j++) {
      const u=j/3749, weight=1-Math.abs(2*u-1);
      p.rpm[0]=rpm[i-1]+(rpm[i]-rpm[i-1])*weight;
      p.load[0]=Math.max(0,Math.min(1,8*u,5-8*u));
      const start=node.phase;
      tick();
      const turns=p.rpm[0]*wave.length/(120*sampleRate);
      const advance=(node.phase-start+1)%1;
      assert.ok(Math.abs(advance-turns)<.04*turns, `${p.rpm[0]} rpm, ${advance} cycles for ${turns} expected`);
      assert.ok(gears.every(x=>x===0));
      for(const x of wave) {
        peak=Math.max(peak,Math.abs(x));
        if(last!==undefined) jump=Math.max(jump,Math.abs(x-last));
        last=x;
      }
    }
  }
  t.diagnostic(JSON.stringify({sweeps:rpm.length-1,seconds:10,peak,jump}));
  assert.ok(peak<1 && jump<.32);
});

for(const rate of [44100,48000]) test('SF21 cut, blip, road-speed whine and parked rivals at '+rate+' Hz',()=>{
  const {node,out,tick,p,send}=engine(11000,1,rate);
  p.finalHz[0]=263; p.gearHz[0]=1820; p.drive[0]=1;
  let last=0,steps=0,whine=0;
  for(let i=0;i<700;i++){
    if(i===110) {send('up');p.cut[0]=1;p.rpm[0]=9240;}
    if(i===122) p.cut[0]=0;
    if(i===245) {p.load[0]=0;p.drive[0]=-.6;p.regen[0]=1;}
    if(i===288) {send('down');p.rpm[0]=11200;}
    if(i===500) {p.pitch[0]=1.33;p.rpm[0]=12500;}
    if(i===600) {p.finalHz[0]=0;p.gearHz[0]=0;}
    assert.ok(tick());
    for(let j=0;j<128;j++) {
      const x=out[0][j]+out[3][j];
      assert.ok(Number.isFinite(x) && Math.abs(x)<1);
      steps=Math.max(steps,Math.abs(x-last));last=x;
      whine+=out[3][j]**2;
    }
  }
  assert.ok(steps<.6 && whine>3);
  assert.ok(out[3].every(v=>v===0));
  send('sleep'); const phase=node.phase; tick();assert.equal(node.phase,phase);
  send('wake');tick();assert.notEqual(node.phase,phase);
  send('stop');assert.equal(tick(),false);
});
