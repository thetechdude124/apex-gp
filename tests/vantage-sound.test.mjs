import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { carParams } from '../src/sim/vehicles.js';
import { voiceFor } from '../src/sound/voices.js';
import { decodeVantageBank } from '../src/sound/vantage-bank.js';

const car = carParams('ashford');
const voice = voiceFor('ashford', {});
const file = readFileSync(new URL('../assets/sound/vantage.bin', import.meta.url));
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const bank = decodeVantageBank(bytes);

let Vantage;
globalThis.AudioWorkletProcessor = class { port = {}; };
globalThis.registerProcessor = (id, cls) => {
  assert.equal(id, 'apex-vantage');
  Vantage = cls;
};
await import('../src/sound/vantage-worklet.js');

test('Vantage bank covers the playable rev range and preserves sound picks', () => {
  assert.equal(voice.onboard.model, 'vantage');
  assert.equal(voice.id, 'vanguard-bank');
  assert.equal(voiceFor('ashford', {ashford:'vanguard-roll'}).id, 'vanguard-roll');
  assert.equal(bank.rows.length, 3 * bank.bands.length);
  assert.ok(bank.bands[0] * 120 <= car.rpmIdle);
  assert.equal(voice.onboard.cyclesAtLimit * 120, car.rpmMax);
  for (const end of [0, 7, 12, -1, -2, -bank.period]) {
    assert.throws(() => decodeVantageBank(bytes.slice(0, end)), /Invalid/);
  }
  const bad = bytes.slice(0);
  new Uint16Array(bad)[5] = bank.bands[0];
  assert.throws(() => decodeVantageBank(bad), /Invalid/);
});

function motor(rpm, load, rate = 48000) {
  globalThis.sampleRate = rate;
  const node = new Vantage({processorOptions: {bank, seed: 8319, start: {rpm}}});
  const p = Object.fromEntries(Vantage.parameterDescriptors.map(d => [d.name, [d.defaultValue]]));
  p.rpm[0] = rpm;
  p.load[0] = load;
  const channels = Array.from({length:5}, () => new Float32Array(128));
  const outputs = [channels];
  function run() {
    for (const c of channels) c.fill(0);
    return node.process([], outputs, p);
  }
  return {p, channels, run, send: data => node.port.onmessage({data})};
}

const db = power => 10*Math.log10(power);
const speeds = [...bank.bands].flatMap((f,i,b) => i ? [(f+b[i-1])*60, f*120] : [f*120]);
speeds.push(car.rpmIdle, car.rpmMax);
speeds.sort((a,b) => a-b);

test('ten isolated seconds per band and every midpoint at five loads', t => {
  // Measure stereo energy in whole crank cycles so the V8 firing pattern
  // itself cannot register as a thump at low RPM.
  let maxRange = 0, maxBass = 0, peak = 0, largestStep = 0, worst = '';
  for (const load of [0, .21, .42, .71, 1]) {
    let previous;
    for (const rpm of speeds) {
      const {run, channels:[l,r,,gears]} = motor(rpm, load);
      for (let j=0;j<60;j++) run();
      const window = Math.round(48000*120*4/rpm);
      let count=0, power=0, low=Infinity, high=0, total=0, side=0;
      // Same two-pole bass check as the RSR. Use the sum of the two
      // microphones to catch cancellations that are only audible in mono.
      const k=1-Math.exp(-2*Math.PI*6*rpm/(120*48000));
      let pre=0, bass=0, energy=0, minBass=Infinity, highBass=0;
      for (let block=0;block<3750;block++) {
        run();
        for (let i=0;i<l.length;i++) {
          peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
          side += (l[i]-r[i])**2;
          if (gears[i] !== 0) assert.fail('whine while stationary');
          pre+=k*(.5*(l[i]+r[i])-pre);
          bass+=k*(pre-bass);
          energy+=bass*bass;
          power += l[i]**2 + r[i]**2;
          if (++count === window) {
            high = Math.max(high,power);
            low = Math.min(low,power);
            minBass=Math.min(minBass,energy);
            highBass=Math.max(highBass,energy);
            energy=0;
            total += power;
            count = power = 0;
          }
        }
      }
      const level = db(total/960000), range = db(high/low);
      maxBass=Math.max(maxBass,db(highBass/minBass));
      if (range>maxRange) { maxRange=range; worst=rpm+' rpm, load '+load; }
      if (previous && rpm>previous.rpm) largestStep=Math.max(largestStep,Math.abs(level-previous.level));
      previous={level,rpm};
      assert.ok(level>-33 && level<-7 && side>.08*total, rpm+' rpm, load '+load+' at '+level+' dB');
    }
  }
  t.diagnostic('125 holds, peak '+peak.toFixed(3)+', widest 4-cycle range '+maxRange.toFixed(2)+' dB at '+worst+
    ', widest mono bass range '+maxBass.toFixed(2)+' dB, largest anchor to midpoint change '+largestStep.toFixed(2)+' dB');
  assert.ok(peak<1 && maxRange<1.6 && maxBass<2.5 && largestStep<3);
});

function amplitude(x,hz) {
  let re=0, im=0;
  for(let i=0;i<x.length;i++) {
    const a=2*Math.PI*hz*i/sampleRate;
    re+=x[i]*Math.cos(a);
    im+=x[i]*Math.sin(a);
  }
  return 2*Math.hypot(re,im)/x.length;
}

test('the 150, 400 and 550 Hz lines at 6000 rpm are coherent, the texture does not loop', () => {
  const {run,channels:[l]}=motor(6000,1);
  const x=new Float32Array(48000);
  for(let j=0;j<x.length;j+=128) { run(); x.set(l,j); }
  for (const hz of [150,400,550]) assert.ok(amplitude(x,hz) > .02, hz+' Hz');
  let diff=0, total=0;
  const period=bank.turns*960;
  for(let i=period;i<x.length;i++) {
    total+=x[i]**2;
    diff+=(x[i]-x[i-period])**2;
  }
  assert.ok(diff/total>.04);
});

test('the transaxle follows wheel speed through blips and cuts, and parks between cars', () => {
  const {p, run, send, channels:[l,,,whine]}=motor(5100,0,44100);
  p.gearHz[0]=1860;
  p.finalHz[0]=465;
  p.drive[0]=-.72;
  const x=new Float32Array(128*370);
  for (let i=0;i<370;i++) {
    if(i===40) { send('down'); p.rpm[0]=6300; }
    if(i===209) { send('up'); p.rpm[0]=4900; }
    assert.ok(run() && l.every(Number.isFinite));
    x.set(whine,i*128);
  }
  assert.ok(amplitude(x,930)>.02);
  assert.ok(amplitude(x,465)>amplitude(x,410)*10);
  send('sleep'); run();
  assert.ok(l.every(a=>a===0) && whine.every(a=>a===0));
  send('wake'); run();
  assert.ok(l.some(a=>a!==0));
  send('stop');
  assert.equal(run(),false);
});

test('ten-second sweeps cross every RPM boundary and every throttle blend', t => {
  // Cross each knot in both directions at a fixed load. Repeat the
  // load sweep with the crank held still at every anchor and midpoint.
  const runs = [0,.42,1].map(load => f => [car.rpmIdle + (car.rpmMax-car.rpmIdle)*f,load]);
  for (const rpm of speeds) runs.push(f => [rpm,f]);
  let change = 0;
  for (const sweep of runs) {
    const {p,run,channels:[l,r]} = motor(...sweep(0));
    for(let i=0;i<60;i++) run();
    let last, power=0;
    for(let i=0;i<3750;i++) {
      [p.rpm[0],p.load[0]]=sweep(.5-.5*Math.cos(2*Math.PI*i/3750));
      run();
      for(let j=0;j<128;j++) power+=l[j]**2+r[j]**2;
      if(i%30===29) {
        if(last) change=Math.max(change,Math.abs(db(power/last)));
        assert.ok(Number.isFinite(power) && power>0);
        last=power; power=0;
      }
    }
  }
  t.diagnostic('Largest change between adjacent 80 ms windows '+change.toFixed(2)+' dB');
  assert.ok(change<2);
});
