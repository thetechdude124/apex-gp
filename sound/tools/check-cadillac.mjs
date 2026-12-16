// Run from the repository root with node sound/tools/check-cadillac.mjs > holds.csv.
// No surface, wind, or other sound effects. Render all knots and all
// intervals, including both load crossovers, for ten seconds apiece.
// tests/cadillac.test.mjs runs the same holds and limits under node --test.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decodeCadillacBank } from '../../src/sound/cadillac-bank.js';

export const LOADS = [0,.2,.4,.7,1];
export const LIMITS = {peak:1, bassDb:3, echo:.4};
export const holdGrid = bank => [...bank.hz].flatMap((v,i,a) => i ? [(v+a[i-1])/2,v] : [v]);

// Look for a repeating amplitude envelope in the upper harmonics at
// delays of 140 ms to 2.14 s. Exclude the normal engine-cycle peak.
function repetition(energy) {
  const e = energy.map(Math.sqrt);
  const mean = e.reduce((a,b) => a+b,0) / e.length;
  const env = e.map(x => x-mean), power = env.reduce((a,x) => a+x*x,0);
  let peak = 0;
  for (let d=14; d<215; d++) {
    let sum = 0;
    for (let j=d; j<env.length; j++) sum += env[j]*env[j-d];
    peak = Math.max(peak, sum/power);
  }
  return peak;
}

// One ten-second hold at 48 kHz: [rpm, load, cabinBassDb, exteriorBassDb, cabinPeak, exteriorPeak, maxEnvelopeCorrelation].
export function measure(Processor,bank,hz,load) {
  const rpm = hz*120;
  const node = new Processor({processorOptions:{bank,seed:7822,start:{rpm}}});
  const params = Object.fromEntries(Processor.parameterDescriptors.map(d => [d.name, [d.defaultValue]]));
  const out = Array.from({length:5}, () => new Float32Array(128));
  params.rpm[0] = rpm;
  params.load[0] = load;
  // Use whole four-cycle windows so the V8 firing pattern doesn't
  // register as a bass-level change. Roll off above the sixth order.
  const window = Math.round(4*sampleRate/hz), k = 1-Math.exp(-2*Math.PI*6*hz/sampleRate);
  const stats = [0,1].map(() => ({a:0,b:0,w:0,min:1,max:0,peak:0,xx:0,x:0,env:new Float64Array(1000)}));
  let offset = 0;
  for (let block=-50; block<3750; block++) {
    for (const c of out) c.fill(0);
    if (!node.process([],[out],params)) throw Error('Processor stopped');
    if (block<0) continue;
    for (let i=0; i<128; i++,offset++) for (let ch=0; ch<2; ch++) {
      const a=out[0][i], b=out[1][i], ex=out[2][i];
      const y = ch ? ex : (a+b)*.5, s = stats[ch];
      s.a += k*(y-s.a);
      s.b += k*(s.a-s.b);
      s.w += s.b*s.b;
      s.peak = ch ? Math.max(s.peak,Math.abs(ex)) : Math.max(s.peak,Math.abs(a),Math.abs(b));
      if ((offset+1)%window===0) {
        s.min = Math.min(s.min,s.w/window);
        s.max = Math.max(s.max,s.w/window);
        s.w = 0;
      }
      s.env[Math.floor(offset/480)] += (y-2*s.x+s.xx)**2;
      s.xx = s.x;
      s.x = y;
    }
  }
  const bass = stats.map(s => 10*Math.log10(s.max/s.min));
  const peak = stats.map(s => s.peak);
  const echo = Math.max(...stats.map(s => repetition(s.env)));
  return [Math.round(rpm),load,...bass,...peak,echo];
}
export const holdFails = row => !row.every(Number.isFinite) || Math.max(row[4],row[5])>=LIMITS.peak
  || Math.max(row[2],row[3])>LIMITS.bassDb || row[6]>LIMITS.echo;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bank = decodeCadillacBank(Uint8Array.from(readFileSync(new URL('../../assets/sound/cadillac.bin', import.meta.url))).buffer);
  let Processor;
  globalThis.AudioWorkletProcessor = class { port = {}; };
  globalThis.sampleRate = 48000;
  globalThis.registerProcessor = (_, processor) => { Processor = processor; };
  await import('../../src/sound/cadillac-worklet.js');
  console.log('rpm,load,cabinBassDb,exteriorBassDb,cabinPeak,exteriorPeak,maxEnvelopeCorrelation');
  for (const load of LOADS) for (const hz of holdGrid(bank)) {
    const row = measure(Processor,bank,hz,load);
    console.log(row.join(','));
    if (holdFails(row)) process.exitCode=1;
  }
}
