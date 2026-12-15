// M159. The tonal part is a stereo pressure cycle aligned across all
// tables. The incoherent upper orders have a common set of randomised
// phase seeds. Refresh only that texture, never the low engine orders.
const TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const GAIN = 1.26;
const mix = (a,b,t) => a + (b-a)*t;

function read(pcm, i, j, f, a, b, x, y) {
  return mix(pcm[i], pcm[j], f) + x * mix(pcm[i+a], pcm[j+a], f) + y * mix(pcm[i+b], pcm[j+b], f);
}

class AMG extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 2400], ['load', 0], ['cut', 0], ['gearHz', 0], ['finalHz', 0],
      ['drive', 0], ['pitch', 1], ['regen', 0]]
      .map(([name, defaultValue]) => ({name, defaultValue, automationRate:'k-rate'}));
  }
  constructor({processorOptions:{bank, start, seed}}) {
    super();
    this.bank = bank;
    this.seed = seed;
    this.rpm = start.rpm;
    this.angle = this.final = this.mesh = this.ripple = this.cut = this.torque = 0;
    this.finalHz = this.gearHz = this.whine = this.octave = 0;
    this.from = 0;
    this.to = 1;
    this.kCut = 1 - Math.exp(-1 / (.003 * sampleRate));
    this.kRipple = 1 - Math.exp(-128 / (.014 * sampleRate));
    this.kLoad = 1 - Math.exp(-1 / (.018 * sampleRate));
    this.rows = bank.rows.map(row => ({...row, weight:0, target:0}));
    this.active = new Array(8);
    this.shiftTime = 1;
    this.port.onmessage = ({data}) => {
      if (data === 'stop') this.dead = true;
      if (data === 'sleep') { this.asleep = true; this.shiftTime = 1; }
      if (data === 'wake') this.asleep = false;
      if (data === 'up' || data === 'down') {
        this.up = data === 'up';
        this.shiftTime = 0;
        this.strike = .91 + .18 * this.random();
      }
    };
  }
  random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const [left,right,,gears] = outputs[0], n = left.length;
    const rows = this.rows, {period,textures} = this.bank;
    const rpm = Math.max(1200, Math.min(8000, p.rpm[0]));
    const load = clamp(p.load[0]), pitch = p.pitch[0];
    const gearHz = p.gearHz[0] * pitch, finalHz = p.finalHz[0] * pitch;
    const torque = clamp(Math.abs(p.drive[0])) * clamp(gearHz/450) * clamp(finalHz/225);
    let k = 0;
    while (k < rows.length-4 && rows[k+2].rpm < rpm) k += 2;
    const t = clamp((rpm-rows[k].rpm)/(rows[k+2].rpm-rows[k].rpm));
    const throttle = load*(1.47-.47*load);
    // The cycles are phase coherent. Bilinear amplitude interpolation
    // gives unity gain even at a simultaneous RPM and load crossing.
    for (const row of rows) row.target = 0;
    rows[k].target = (1-t)*(1-throttle);
    rows[k+1].target = (1-t)*throttle;
    rows[k+2].target = t*(1-throttle);
    rows[k+3].target = t*throttle;
    let whine = 0, octave = 0, count = 0;
    for (const row of rows) {
      if (!row.weight && !row.target) continue;
      this.active[count++] = row;
      row.delta = (row.target-row.weight)/n;
      whine += row.mesh*row.target;
      octave += row.octave*row.target;
    }
    // Small fluctuations in instantaneous crank speed spread the
    // upper harmonics. Never modulate playback gain or restart a loop.
    this.ripple += (this.random()*2-1-this.ripple)*this.kRipple;
    const idle = clamp((4800-rpm)/2400)*(1-load);
    const rate = pitch*(1+this.ripple*(.018+.025*idle))/(sampleRate*120);
    const dr = (rpm-this.rpm)/n;
    for (let i=0;i<n;i++) {
      const u = (i+1)/n;
      const pos = this.angle*period, index = Math.floor(pos);
      const a = index*2, b = index+1 === period ? 0 : a+2, f = pos-index;
      const from = (this.from+1)*2*period, to = (this.to+1)*2*period;
      const phase = this.angle*Math.PI*.5;
      const x = Math.cos(phase), y = Math.sin(phase);
      let l = 0, r = 0;
      for (let j=0;j<count;j++) {
        const row = this.active[j];
        const weight = row.weight + row.delta*(i+1);
        l += weight*read(row.pcm,a,b,f,from,to,x,y);
        r += weight*read(row.pcm,a+1,b+1,f,from,to,x,y);
      }
      this.cut += (p.cut[0]-this.cut)*this.kCut;
      this.torque += (torque-this.torque)*this.kLoad;
      const gain = GAIN*(1-.79*this.cut)/32768;
      left[i] = l*gain;
      right[i] = r*gain;
      // The narrow 21st and 42nd half orders track the input shaft.
      // The quieter output lines follow the wheel speed through a blip.
      const carrier = TAU*21*this.angle;
      const whirr = mix(this.whine,whine,u)*Math.sin(carrier)
        + mix(this.octave,octave,u)*Math.sin(2*carrier+.41);
      const casing = .009*Math.sin(TAU*this.final) + .005*Math.sin(TAU*this.mesh);
      let gear = this.torque*(whirr+casing)*(1-.86*this.cut);
      // Short, damped dog engagement. No raw audio from the cut or
      // the following braking zone ever plays at the player's shift.
      if (this.shiftTime < .105) {
        const time = this.shiftTime;
        const attack = clamp(time/.002);
        const ring = this.up ? 1180 : 870;
        gear += this.strike*attack*(.095*Math.exp(-time*79)*Math.sin(TAU*ring*time)
          + .13*Math.exp(-time*123)*(2*this.random()-1)
          + .064*Math.exp(-time*47)*Math.sin(TAU*(this.up ? 327:252)*time));
        this.shiftTime += pitch/sampleRate;
      }
      gears[i] = GAIN*gear;
      this.final = (this.final+mix(this.finalHz,finalHz,u)/sampleRate)%1;
      this.mesh = (this.mesh+mix(this.gearHz,gearHz,u)/sampleRate)%1;
      this.angle += (this.rpm+dr*i)*rate;
      if (this.angle >= 1) {
        this.angle -= 1;
        const next = (this.to + 1 + Math.floor(this.random()*(textures-1))) % textures;
        this.from = this.to;
        this.to = next;
      }
    }
    this.rpm = rpm;
    this.finalHz = finalHz;
    this.gearHz = gearHz;
    this.whine = whine;
    this.octave = octave;
    for (const row of rows) row.weight = row.target;
    return true;
  }
}
registerProcessor('apex-amg',AMG);
