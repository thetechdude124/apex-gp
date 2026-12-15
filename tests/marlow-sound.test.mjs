import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {voiceFor} from '../src/sound/voices.js';
import {carParams} from '../src/sim/vehicles.js';
import {decodeEvoBank} from '../src/sound/marlow-bank.js';

const raw=readFileSync(new URL('../assets/sound/marlow.bin',import.meta.url));
const bytes=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
const bank=decodeEvoBank(bytes);
const voice=voiceFor('marlow',{});
const {rpmIdle,rpmMax}=carParams('marlow');
let Engine;
globalThis.AudioWorkletProcessor=class {port={};};
globalThis.registerProcessor=(name,processor)=>{
  assert.equal(name,'apex-marlow');
  Engine=processor;
};
await import('../src/sound/marlow-worklet.js');

test('the 720S GT3 EVO uses the stereo V8 bank and retains previous selections',()=>{
  assert.equal(voice.onboard.bank,'marlow');
  assert.equal(voiceFor('marlow',{marlow:'long-edge'}).id,'long-edge');
  assert.equal(bank.pull.length,10);
  assert.equal(bank.lift.length,10);
  assert.throws(()=>decodeEvoBank(bytes.slice(0,-2)),/Invalid/);
  assert.throws(()=>decodeEvoBank(bytes.slice(0,-1)),/Invalid/);
  const corrupt=bytes.slice(0);
  const words=new Uint16Array(corrupt);
  words[5+6*bank.period]=words[4];
  assert.throws(()=>decodeEvoBank(corrupt),/Invalid/);
});

function rig(rate) {
  globalThis.sampleRate=rate;
  const node=new Engine({processorOptions:{bank,voice,start:{rpm:rpmIdle},seed:724}});
  const out=Array.from({length:5},()=>new Float32Array(128));
  const p=Object.fromEntries(Engine.parameterDescriptors.map(({name,defaultValue})=>[name,[defaultValue]]));
  return {
    p,
    send: data=>node.port.onmessage({data}),
    block() {
      for(const channel of out) channel.fill(0);
      return node.process([],[out],p) && out;
    },
  };
}

function hold(rpm,load) {
  const {p,block}=rig(48000);
  p.rpm[0]=rpm;
  p.load[0]=load;
  for(let j=0;j<135;j++) block();
  // Isolated engine channels, ten seconds after settling. Measure bass
  // across complete cycles so firing pulses don't count as kerb strikes.
  const hz=rpm/120, width=Math.round(4*sampleRate/hz);
  const k=1-Math.exp(-2*Math.PI*hz*6/sampleRate);
  let low=0,bass=0,energy=0,hi=0,lo=Infinity,peak=0,diff=0,previous=0;
  const texture=new Float64Array(1000);
  for(let i=0;i<480000;i+=128) {
    const [left,right,,gears]=block();
    for(let j=0;j<128;j++) {
      const x=.5*(left[j]+right[j]);
      if(gears[j]!==0) assert.fail("transmission leaked into an isolated hold");
      peak=Math.max(peak,Math.abs(left[j]),Math.abs(right[j]));
      diff+=Math.abs(left[j]-right[j]);
      low+=k*(x-low);
      bass+=k*(low-bass);
      energy+=bass*bass;
      texture[Math.floor((i+j)/480)]+=(x-previous)**2;
      previous=x;
      if((i+j+1)%width===0) {
        hi=Math.max(hi,energy);
        lo=Math.min(lo,energy);
        energy=0;
      }
    }
  }
  const spread=10*Math.log10(hi/lo);
  const mean=texture.reduce((s,x)=>s+Math.sqrt(x),0)/texture.length;
  const env=texture.map(x=>Math.sqrt(x)-mean);
  const power=env.reduce((s,x)=>s+x*x,0);
  let echo=0;
  for(let lag=14;lag<151;lag++) {
    let dot=0;
    for(let j=lag;j<env.length;j++) dot+=env[j]*env[j-lag];
    echo=Math.max(echo,dot/power);
  }
  const note=Math.round(rpm)+' RPM, '+load+' load';
  assert.ok(peak>.02 && peak<1 && diff>50,note);
  assert.ok(spread<1.8,note+' bass spread '+spread);
  assert.ok(echo<.43,note+' repeating texture '+echo);
  return {spread,peak,echo};
}

test('ten-second holds at all band centres and transitions with surface and gearbox channels silent',t=>{
  const results=[];
  for(const [rows,load] of [[bank.pull,1],[bank.lift,0]]) {
    const rpms=[rpmIdle,...rows.map(row=>row.hz*120),rpmMax];
    for(const [i,rpm] of rpms.entries()) {
      results.push(hold(rpm,load));
      if(i) results.push(hold(.5*(rpms[i-1]+rpm),load));
    }
  }
  // Exercise every crossover between the two maps at partial throttle too.
  const knots=[rpmIdle,...[...bank.pull,...bank.lift].map(r=>120*r.hz).sort((a,b)=>a-b),rpmMax];
  for(const [i,rpm] of knots.entries()) {
    results.push(hold(rpm,.45));
    if(i) results.push(hold(.5*(knots[i-1]+rpm),.45));
  }
  const worst=key=>Math.max(...results.map(r=>r[key])).toFixed(3);
  t.diagnostic(results.length+' holds, maximum bass spread '+worst('spread')+' dB, echo '+worst('echo')+', peak '+worst('peak'));
});

for(const rate of [44100,48000]) test('720S clock, shifts, wheel speed and parked voices at '+rate,()=>{
  const {p,block,send}=rig(rate);
  p.rpm[0]=6900;p.load[0]=1;
  for(let j=0;j<140;j++) block();
  const spectrum=(hz,channel)=>{
    let a=0,b=0;
    for(let i=0;i<rate;i+=128) {
      const samples=block()[channel];
      for(let j=0;j<128;j++) {
        const phase=2*Math.PI*(i+j)*hz/rate;
        a+=samples[j]*Math.sin(phase);
        b+=samples[j]*Math.cos(phase);
      }
    }
    return 2*Math.hypot(a,b)/rate;
  };
  assert.ok(spectrum(230,0)>.07);
  assert.ok(spectrum(460,0)>.014);
  assert.equal(spectrum(3500,3),0);
  p.finalHz[0]=3500;p.gearHz[0]=1070;p.drive[0]=1;
  assert.ok(spectrum(3500,3)>.003);
  p.rpm[0]=4800;p.gearHz[0]=745;
  assert.ok(spectrum(3500,3)>.003);
  for(const dir of ['up','down']) {
    p.cut[0]=+(dir==='up');
    p.load[0]=dir==='up'?0:.82;
    p.rpm[0]=dir==='up'?5300:6700;
    send(dir);
    for(let j=0;j<55;j++) assert.ok(block().every(c=>c.every(Number.isFinite)));
  }
  send('sleep');
  assert.ok(block().every(c=>c.every(v=>v===0)));
  send('wake');
  assert.ok(block()[0].some(Boolean));
  send('stop');
  assert.equal(block(),false);
});

test('shift engagements occur once and only in the transmission channel',()=>{
  for (const dir of ['up','down']) {
    const a=rig(48000), b=rig(48000);
    for(const r of [a,b]) {
      r.p.rpm[0]=6200;
      r.p.load[0]=.55;
      for(let i=0;i<50;i++) r.block();
    }
    a.send(dir);
    let heard=false;
    for(let i=0;i<210;i++) {
      const [l,r,,gears]=a.block(), other=b.block();
      assert.deepEqual(l,other[0]);
      assert.deepEqual(r,other[1]);
      if(i<48) heard ||= gears.some(x=>Math.abs(x)>.01);
      if(i>=50) assert.ok(gears.every(x=>x===0));
    }
    assert.ok(heard);
  }
});

test('a continuous sweep across both maps keeps the engine running through a cut and a blip',()=>{
  const {p,block}=rig(48000);
  let last=0,peak=0,lowest=Infinity,boundary=0,inner=0;
  for(let j=0;j<4500;j++) {
    const u=j/4500;
    p.rpm[0]=rpmIdle+(rpmMax-rpmIdle)*(1-Math.abs(2*u-1));
    p.load[0]=u<.45?1:u<.6?.42:u>.75 && u<.78?.86:0;
    p.cut[0]=+(j>=1900 && j<1927);
    const [x,y,,gears]=block();
    let sum=0;
    for(let i=0;i<128;i++) {
      if(gears[i]!==0) assert.fail('uncommanded shift');
      sum+=x[i]**2+y[i]**2;
      peak=Math.max(peak,Math.abs(x[i]),Math.abs(y[i]));
      if(i) inner+=(x[i]-last)**2;
      else boundary+=(x[i]-last)**2;
      last=x[i];
    }
    if(j>20) lowest=Math.min(lowest,Math.sqrt(sum/256));
  }
  assert.ok(lowest>.012 && peak<1);
  assert.ok(boundary*127 < 1.2*inner,'steps between worklet blocks');
});
