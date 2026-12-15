// One angle for both banks, both ears and every throttle position. The
// angular average contains no lap timeline. Its two quadrature components
// move the upper partials without modulating the bass or looping road noise.
const TAU = Math.PI * 2;
const clamp = t => Math.max(0, Math.min(1, t));
const mix = (a,b,t) => a + t*(b-a);
const smoother = seconds => 1 - Math.exp(-1 / (seconds * sampleRate));

function target(rows, hz, weight) {
  let i = 0;
  while (i < rows.length-2 && rows[i+1].hz < hz) i++;
  const lo = rows[i], hi = rows[i+1];
  const t = clamp((hz-lo.hz)/(hi.hz-lo.hz));
  // The partials were phase aligned offline. Equal-power fades would add
  // 3 dB at every crossover and another 3 dB at half throttle.
  lo.to = weight*(1-t);
  hi.to = weight*t;
}

// Filter only synthesized turbulence. There is no recorded ambience in
// the processor. The upper filter follows the measured intake roll-off.
class Intake {
  constructor() {
    this.low = this.mid = this.high = this.roll = this.body = 0;
    this.a = smoother(1/(TAU*6300));
    this.b = smoother(1/(TAU*1740));
    this.c = smoother(1/(TAU*490));
    // The onboard rolls off sharply above 12 kHz. A two-pole Butterworth
    // here leaves the firing orders and the transmission untouched.
    const k = Math.tan(Math.PI*Math.min(.42,11400/sampleRate));
    const scale = 1/(1+Math.SQRT2*k+k*k);
    this.b0 = k*k*scale;
    this.a1 = 2*(k*k-1)*scale;
    this.a2 = (1-Math.SQRT2*k+k*k)*scale;
    this.z1 = this.z2 = 0;
  }
  sample(x,load) {
    this.high += this.a*(x-this.high);
    this.roll += this.a*(this.high-this.roll);
    this.body += this.a*(this.roll-this.body);
    this.mid += this.b*(this.body-this.mid);
    this.low += this.c*(this.mid-this.low);
    const drive = this.b0*((.76+.57*load)*(this.body-this.mid) + (1.98+1.83*(1-load))*(this.mid-this.low));
    const y = drive+this.z1;
    this.z1 = 2*drive-this.a1*y+this.z2;
    this.z2 = drive-this.a2*y;
    return y;
  }
}

class Evo extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return Object.entries({rpm:2900, load:0, cut:0, gearHz:0, finalHz:0, drive:0, pitch:1, regen:0})
      .map(([name, defaultValue]) => ({name, defaultValue, automationRate:'k-rate'}));
  }
  constructor({processorOptions:{bank, start, seed}}) {
    super();
    this.seed = seed;
    const prepare = row => ({...row, from:0, to:0});
    this.pull = bank.pull.map(prepare);
    this.lift = bank.lift.map(prepare);
    this.rows = [...this.pull, ...this.lift];
    this.period = bank.period;
    this.hz = start.rpm/120;
    this.phase = this.random()*this.period;
    this.motion = this.jitter = this.roughness = this.cut = this.load = this.boost = 0;
    this.pin = this.axle = this.mesh = this.finalHz = this.gearHz = this.drive = 0;
    this.breath = this.volume = 0;
    this.left = new Intake();
    this.right = new Intake();
    this.shiftTime = 1;
    this.kCut = smoother(.004);
    this.kBoost = smoother(.092);
    this.kLoad = smoother(.015);
    this.port.onmessage = ({data}) => {
      if (data==='stop') this.dead = true;
      if (data==='sleep') { this.asleep = true; this.shiftTime = 1; }
      if (data==='wake') this.asleep = false;
      if (data==='up' || data==='down') {
        this.up = data==='up';
        this.shiftTime = 0;
      }
    };
  }
  random() {
    this.seed = (Math.imul(this.seed,1664525)+1013904223) >>> 0;
    return this.seed/4294967296;
  }
  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const [left,right,,gears] = outputs[0], n = left.length;
    const pitch = p.pitch[0], hz = Math.max(15,Math.min(71,p.rpm[0]/120));
    // The 2E line continues through the cut at 9.9 s while the higher
    // orders recede. Close the throttle into the coast map during a cut.
    const cut = clamp(p.cut[0]), load = clamp(p.load[0])*(1-cut);
    const gear = p.gearHz[0]*pitch, final = p.finalHz[0]*pitch;
    const moving = clamp(final/1100)*clamp(gear/320);
    const drive = moving*(.23+.77*clamp(Math.abs(p.drive[0])));
    this.roughness += (.5-this.random()-this.roughness)*.117;
    this.jitter += (.5-this.random()-this.jitter)*.083;
    const idle = clamp((36-hz)/12)*(1-load);
    const speed = this.period*pitch*(1+this.jitter*(.013+idle*.085))/sampleRate;
    const dh = (hz-this.hz)/n;
    const step = speed*this.hz;
    const advance = n*(step + .5*(n-1)*dh*speed);
    const end = this.motion + TAU*n*(2.9 + 37*this.roughness)/sampleRate;
    const c = Math.cos(this.motion), s = Math.sin(this.motion);
    const dc = (Math.cos(end)-c)/n, ds = (Math.sin(end)-s)/n;
    this.motion = end%TAU;
    for (const row of this.rows) row.to = 0;
    target(this.pull,hz,load);
    target(this.lift,hz,1-load);
    const period = this.period, stride = period*2;
    for (const row of this.rows) {
      if (!(row.from || row.to)) continue;
      const data = row.pcm;
      let pos = this.phase, gain = row.from;
      const delta = (row.to-row.from)/n;
      for (let j=0; j<n; j++) {
        const i = Math.floor(pos), a = i*2, b = (a+2)%stride, f = pos-i;
        const u = c+j*dc, v = s+j*ds;
        gain += delta;
        left[j] += gain*(mix(data[a],data[b],f) + u*mix(data[a+stride],data[b+stride],f)
          + v*mix(data[a+2*stride],data[b+2*stride],f));
        right[j] += gain*(mix(data[a+1],data[b+1],f) + u*mix(data[a+stride+1],data[b+stride+1],f)
          + v*mix(data[a+2*stride+1],data[b+2*stride+1],f));
        pos += step + j*dh*speed;
        if (pos>=period) pos-=period;
      }
      row.from = row.to;
    }
    this.phase = (this.phase+advance)%period;
    this.hz = hz;
    const high = clamp((hz-33)/29);
    const volume = (1.45-.39*high)*(.76+.24*load);
    const breath = (.072+.076*high)*(.52+.48*load);
    for (let j=0; j<n; j++) {
      const t = (j+1)/n;
      this.cut += this.kCut*(cut-this.cut);
      this.load += this.kLoad*(load-this.load);
      this.boost += this.kBoost*(this.load-this.boost);
      const air = mix(this.breath,breath,t)+.078*Math.max(0,this.boost-this.load);
      const noise = this.random()-.5;
      const l = this.left.sample(noise + .94*(this.random()-.5),this.load);
      const r = this.right.sample(noise + .94*(this.random()-.5),this.load);
      const gain = mix(this.volume,volume,t)*(1-.31*this.cut);
      left[j] = gain*(left[j]/32768 + l*air);
      right[j] = gain*(right[j]/32768 + r*air);

      // 18.62 half-orders follows the crank. The higher line rises
      // through the shift (~3.8 to 4.4 kHz during the pull at 5–10 s).
      this.mesh = (this.mesh + mix(this.gearHz,gear,t)/sampleRate)%1;
      this.axle = (this.axle + mix(this.finalHz,final,t)/sampleRate)%1;
      this.pin = (this.pin + mix(this.finalHz,final,t)/(7*sampleRate))%1;
      const w = this.axle*TAU;
      const ring = .0032+.005*clamp((3300-final)/440)+.008*clamp(1-Math.abs(final-3420)/675);
      const coast = .005+.018*(1-this.load)*clamp((final-2600)/1700);
      gears[j] = mix(this.drive,drive,t)*(1-.77*this.cut)*(
        .012*Math.sin(this.mesh*TAU) + ring*Math.sin(w) + coast*Math.sin(this.pin*TAU));
      // Fire once on a shift message. The engine itself blips/cuts via
      // the live throttle and RPM, so no second fixed-pitch engine plays.
      if (this.shiftTime < .13) {
        const x = this.shiftTime;
        const tick = Math.min(1,x/.002)*Math.exp(-x/(this.up ? .018 : .029));
        gears[j] += tick*(.081*(l+r) + .048*Math.sin(TAU*(this.up?1370:921)*x));
        // A short clutch engagement resonance follows the dogs. It only
        // exists in the transmission channel during a commanded shift.
        const hit = x-(this.up ? .055 : .014);
        if(hit>0) gears[j] += .095*Math.min(1,hit/.006)*Math.exp(-hit/.018)*Math.sin(TAU*hit*(211-351*hit));
        this.shiftTime += 1/sampleRate;
      }
    }
    this.volume = volume;
    this.breath = breath;
    this.gearHz = gear;
    this.finalHz = final;
    this.drive = drive;
    return true;
  }
}
registerProcessor('apex-marlow',Evo);
