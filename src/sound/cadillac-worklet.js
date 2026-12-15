// LMC55R. Stereo cockpit (0/1), close exhaust (2), driveline (3).
// Frequencies are cycles of 720 degrees per second, not firing pulses.
const clamp = v => Math.min(1, Math.max(0, v));
const tau = 2 * Math.PI;
const scale = 1.92 / 32768;

class Cadillac extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 2800], ['load', 0], ['pitch', 1], ['cut', 0], ['gearHz', 0],
      ['finalHz', 0], ['drive', 0], ['regen', 0]].map(([name, defaultValue]) =>
      ({ name, defaultValue, automationRate: 'k-rate' }));
  }
  constructor({ processorOptions: { bank, start, seed } }) {
    super();
    this.bank = bank;
    this.seed = seed;
    this.weights = new Float32Array(3 * bank.hz.length);
    this.targets = new Float32Array(this.weights.length);
    this.hz = start.rpm / 120;
    this.pitch = start.pitch ?? 1;
    this.position = this.jitter = this.cut = this.recover = this.age = this.mix = 0;
    this.shiftTime = 1;
    this.a = this.b = this.mesh = this.shaft = this.motor = 0;
    this.gear = this.final = this.whine = this.grain = 0;
    this.mod = this.velocity = 0;
    this.breath = this.flare = this.high = this.low = this.crackle = 0;
    this.valve = 1 - Math.exp(-tau * 5200 / sampleRate);
    this.case = 1 - Math.exp(-tau * 2700 / sampleRate);
    this.offset = Math.floor(this.random() * bank.texture.length / 4);
    this.next = 0;
    this.slew = 1 - Math.exp(-1 / (.009 * sampleRate));
    this.release = Math.exp(-1 / (.051 * sampleRate));
    this.port.onmessage = ({data}) => {
      if (data === 'stop') this.dead = true;
      if (data === 'sleep') { this.asleep = true; this.shiftTime = 1; }
      if (data === 'wake') this.asleep = false;
      if (data === 'up' || data === 'down') {
        this.up = data === 'up';
        this.flare = .73+.48*this.random();
        this.shiftTime = 0;
      }
    };
  }
  random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  interpolate(hz, load) {
    const { targets, bank } = this;
    const grid = bank.hz;
    let i = 0;
    while (i < grid.length - 2 && hz > grid[i + 1]) ++i;
    const u = clamp((hz - grid[i]) / (grid[i+1] - grid[i]));
    const j = load > .4 ? 1 : 0;
    const v = j ? (load - .4) / .6 : load / .4;
    const k = 3*i + j;
    targets.fill(0);
    // The phase-locked orders add nearly linearly, unlike unrelated clips.
    const gain = 1 / Math.sqrt(1 - .12*u*(1-u) - .28*v*(1-v));
    targets[k]   = gain*(1-u)*(1-v);
    targets[k+1] = gain*(1-u)*v;
    targets[k+3] = gain*u*(1-v);
    targets[k+4] = gain*u*v;
  }

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const [l,r,ex,box] = outputs[0], n = l.length;
    const { weights, targets, bank } = this;
    const { waves, texture, period } = bank;
    const size = period*3, len = texture.length/4;
    const pitch = Math.max(.3, Math.min(1.8, p.pitch[0]));
    const hz = Math.max(15, Math.min(76, p.rpm[0]/120));
    const load = clamp(p.load[0]), idle = clamp((47-hz)/22)*(1-load);
    this.interpolate(hz, load);
    // Aperiodic timing and a smooth random walk through the measured
    // quadrature components. Both microphones track one crank.
    this.jitter += (2*this.random()-1-this.jitter)*.105;
    this.velocity += (2*this.random()-1-this.velocity)*.19;
    // The idle hunts gently over several revolutions. High-load
    // transients have less flywheel drift but a sharper firing edge.
    this.breath += (.031+.029*idle)*(this.random()*2-1-this.breath);
    const step = period / sampleRate * (1 + (.013+.064*idle)*this.jitter + .059*idle*this.breath);
    const initial = this.hz*this.pitch*step, delta = (hz*pitch*step-initial)/n;
    const low = clamp((49-hz)/13);
    this.mod += n/sampleRate*(6+(117+233*low)*this.velocity+29*idle);
    const a = Math.cos(this.mod), b = Math.sin(this.mod);
    const da = (a-this.a)/n, db = (b-this.b)/n;
    for (let row=0; row<weights.length; row++) {
      if (!weights[row] && !targets[row]) continue;
      let w = weights[row], pos = this.position, x = this.a, y = this.b;
      const dw = (targets[row]-w)/n, base = row*3*size;
      for (let i=0; i<n; i++) {
        if (pos >= period) pos -= period;
        const m = Math.floor(pos), f = pos-m;
        const ix = base + 3*m, j = m===period-1 ? base : ix+3;
        x += da; y += db; w += dw;
        const s = (1-f)*w, t = f*w;
        for (let ch=0; ch<3; ch++) {
          const u = ix+ch, v = j+ch;
          const value = s*(waves[u]+x*waves[u+size]+y*waves[u+2*size])
            + t*(waves[v]+x*waves[v+size]+y*waves[v+2*size]);
          if (!ch) l[i] += value;
          else if (ch===1) r[i] += value;
          else ex[i] += value;
        }
        pos += initial + i*delta;
      }
      weights[row] = targets[row];
    }
    this.a = a; this.b = b;
    const dg = (pitch*p.gearHz[0]-this.gear)/n;
    const df = (pitch*p.finalHz[0]-this.final)/n;
    const moving = clamp(p.finalHz[0]/280)*clamp(p.gearHz[0]/200);
    const whine = moving*(.006 + .009*Math.abs(p.drive[0]) + .015*p.regen[0]);
    const dw = (whine-this.whine)/n;
    const grain = (.266+.136*load+.022*idle)*(.47+.53*clamp((hz-29)/31));
    const dr = (grain-this.grain)/n;
    // At tickover the order table stops near 4 kHz. Excite the fixed
    // mechanical band above it with a separately filtered residual.
    const dc = (.0145*low-this.crackle)/n;
    for (let i=0; i<n; i++) {
      const advance = initial+i*delta;
      this.position += advance;
      if (this.position >= period) this.position -= period;
      // Crossfade only independent, statistically generated texture. Neither
      // the bass nor the firing pulses ever pass through the read-head fade.
      if (this.age <= 0 && !this.mix) {
        this.next = (this.offset+len*(.24+.52*this.random()))%len;
        this.mix = .0001;
      }
      const a = Math.floor(this.offset), b = Math.floor(this.next);
      const k = a*2, j = b*2;
      const kn = a+1===len ? 0 : k+2, jn = b+1===len ? 0 : j+2;
      const alpha = this.mix, gain = this.grain / Math.sqrt(1-2*alpha*(1-alpha));
      const one = gain*(1-alpha), two = gain*alpha;
      const c = one*(this.offset-a), d = two*(this.next-b);
      const tl = (one-c)*texture[k]+c*texture[kn]+(two-d)*texture[j]+d*texture[jn];
      const tr = (one-c)*texture[k+1]+c*texture[kn+1]+(two-d)*texture[j+1]+d*texture[jn+1];
      const tx = (one-c)*texture[k+2*len]+c*texture[kn+2*len]+(two-d)*texture[j+2*len]+d*texture[jn+2*len];
      this.grain += dr;
      this.offset += advance; this.next += advance;
      if (this.offset>=len) this.offset-=len;
      if (this.next>=len) this.next-=len;
      this.age -= advance;
      if (this.mix && (this.mix += 1/(sampleRate*.051)) >= 1) {
        this.offset = this.next;
        this.age = len*(.17+.35*this.random());
        this.mix = 0;
      }
      // A torque interruption unloads the gears. A downshift opens the
      // throttles briefly. Excite the same exhaust, never replay a fixed
      // pitch recording of somebody else's shift, road or brake squeal.
      // The onboard retains substantial energy during ignition cuts.
      // The exhaust rings briefly when the shafts take up torque again.
      const loss = (clamp(p.cut[0])-this.cut)*this.slew;
      this.cut += loss;
      this.recover = this.recover*this.release + Math.max(0,-loss);
      let bark = 0;
      if (this.shiftTime < .15) {
        const t = this.shiftTime;
        bark = this.flare*Math.min(1, t/.003)*Math.exp(-t/(this.up ? .022 : .029));
        this.shiftTime += pitch/sampleRate;
      }
      const body = scale*(1-.45*this.cut + .18*this.recover + bark*(this.up ? .08 : .2));
      const rasp = scale*(1-.17*this.cut+bark*(this.up ? .77 : .55));
      l[i] = body*l[i] + rasp*(.83*tl+.53*tr);
      r[i] = body*r[i] + rasp*(.83*tl-.53*tr);
      ex[i] = body*ex[i] + (rasp*1.42 + scale*.93*bark)*tx;
      this.crackle += dc;
      if (this.crackle > .00001) {
        this.high += this.valve*(this.random()*2-1-this.high);
        this.low += this.case*(this.high-this.low);
        const tick = this.crackle*(this.high-this.low);
        l[i] += tick;
        r[i] += tick;
        ex[i] += .76*tick;
      }
      // The weak 20.2 half-order line follows the input. The output shaft
      // keeps turning through the cut, and regen brightens it under braking.
      this.gear += dg; this.final += df; this.whine += dw;
      this.mesh = (this.mesh + this.gear/sampleRate)%1;
      this.shaft = (this.shaft + this.final/sampleRate)%1;
      this.motor = (this.motor + advance/period*20.2)%1;
      box[i] = this.whine*(1-.65*this.cut)*(.61*Math.sin(tau*this.shaft)
        + .37*Math.sin(tau*this.mesh)+(.74+.35*p.regen[0])*Math.sin(tau*this.motor));
    }
    this.hz = hz; this.pitch = pitch;
    return true;
  }
}
registerProcessor('apex-cadillac', Cadillac);
