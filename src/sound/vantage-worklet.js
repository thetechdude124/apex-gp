// 4.0-litre cross-plane V8. Channels 0/1 are the stereo engine and
// channel 3 carries the transaxle, separately audible in the Engine Lab.
const TAU = 2 * Math.PI;
const clamp = x => Math.min(1, Math.max(0, x));
const scale = 1.47 / 32768;

function cubic(data, i, start, end, t) {
  const a = data[i < start + 2 ? end - 2 + i - start : i - 2];
  const b = data[i];
  const next = i + 2 < end ? i + 2 : i + 2 - end + start;
  const c = data[next], d = data[next + 2 < end ? next + 2 : next + 2 - end + start];
  return b + .5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
}

// Crossfade between offsets in the synthesized variation only. The
// coherent crank signal keeps advancing through a single cycle.
function sample(pcm, j, a, b, t, boundary, from, to) {
  return cubic(pcm, j, 0, boundary, t)
    + from*cubic(pcm, a, boundary, pcm.length, t)
    + to*cubic(pcm, b, boundary, pcm.length, t);
}

class Vantage extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm', 2900], ['load', 0], ['cut', 0], ['gearHz', 0], ['finalHz', 0],
      ['drive', 0], ['pitch', 1], ['regen', 0]]
      .map(([name, defaultValue]) => ({ name, defaultValue, automationRate: 'k-rate' }));
  }

  constructor({ processorOptions: { bank, start, seed } }) {
    super();
    this.bank = bank;
    this.seed = seed;
    this.gain = new Float32Array(bank.rows.length);
    this.target = new Float32Array(bank.rows.length);
    this.hz = start.rpm / 120;
    this.phase = this.gear = this.final = this.cut = this.ripple = 0;
    this.whine = this.gearHz = this.finalHz = this.shift = this.bark = 0;
    this.cursor = Math.floor(this.random()*bank.turns);
    this.jump = 6;
    this.fade = 0;
    this.duration = .086;
    this.cutRate = 1 - Math.exp(-1 / (.0035 * sampleRate));
    this.port.onmessage = ({data}) => {
      if (data === 'stop') this.dead = true;
      if (data === 'sleep') { this.asleep = true; this.shift = this.bark = 0; }
      if (data === 'wake') this.asleep = false;
      if (data === 'up') this.shift = .069;
      if (data === 'down') this.bark = .12;
    };
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  weights(hz, throttle) {
    const { bands } = this.bank, n = bands.length;
    let j = 0;
    while (j < n-2 && hz > bands[j+1]) j++;
    const f = clamp((hz-bands[j])/(bands[j+1]-bands[j]));
    // Phase-aligned anchors share their coherent signal and their noise
    // seed. Linear weights sum to unity even at a four-way intersection.
    const i = throttle < .42 ? j : n+j;
    const load = throttle < .42 ? throttle/.42 : (throttle-.42)/.58;
    this.target.fill(0);
    this.target[i] = (1-load)*(1-f);
    this.target[i+1] = (1-load)*f;
    this.target[i+n] = load*(1-f);
    this.target[i+n+1] = load*f;
  }

  process(inputs, outputs, p) {
    if (this.dead) return false;
    if (this.asleep) return true;
    const [left, right, , gears] = outputs[0], n = left.length;
    const { period, turns, rows } = this.bank;
    const hz = Math.min(61, Math.max(18, p.rpm[0]/120));
    const load = clamp(p.load[0]), pitch = p.pitch[0];
    const gear = p.gearHz[0]*pitch, final = p.finalHz[0]*pitch;
    const blip = this.bark > 0 ? Math.sin(Math.PI*this.bark/.12) : 0;
    this.weights(hz, Math.max(load, .85*blip));
    this.ripple += (this.random()*2-1-this.ripple)*.104;
    const idle = clamp((35-hz)/11)*(1-load);
    const rate = pitch*period/sampleRate*(1+this.ripple*(.006+.046*idle));
    const dh = (hz-this.hz)/n;
    const delta = n/sampleRate;
    const fade = Math.min(1, this.fade + delta/this.duration);
    const a = Math.cos(this.fade*Math.PI/2), b = Math.sin(this.fade*Math.PI/2);
    const da = (Math.cos(fade*Math.PI/2)-a)/n, db = (Math.sin(fade*Math.PI/2)-b)/n;
    const frames = turns*period;
    for (let r=0; r<rows.length; r++) {
      let gain = this.gain[r];
      const target = this.target[r];
      if (!gain && !target) continue;
      const dg = (target-gain)/n, pcm = rows[r];
      let pos = this.phase;
      for (let i=0; i<n; i++) {
        const frame = Math.floor(pos), t = pos-frame;
        const j = 2*(frame%period);
        const x = 2*(period+(frame+this.cursor*period)%frames);
        const y = 2*(period+(frame+(this.cursor+this.jump)*period)%frames);
        const from = a+i*da, to = b+i*db;
        gain += dg;
        left[i] += gain*sample(pcm, j, x, y, t, 2*period, from, to);
        right[i] += gain*sample(pcm, j+1, x+1, y+1, t, 2*period, from, to);
        pos += rate*(this.hz+i*dh);
      }
      this.gain[r] = target;
    }
    this.phase = (this.phase + n*rate*(this.hz+.5*(n-1)*dh)) % frames;
    this.fade = fade;
    if (fade === 1) {
      this.cursor = (this.cursor + this.jump) % turns;
      this.jump = 3 + Math.floor((turns-6)*this.random());
      this.fade = 0;
      this.duration = .056 + .082*this.random();
    }
    this.hz = hz;
    // The 11.25/22.5 and 13.7/27.4 order pairs on deceleration move
    // with the wheels. The second line is particularly strong near 930 Hz.
    const moving = clamp(gear/200)*clamp(final/300);
    const torque = moving*(.21+.79*clamp(Math.abs(p.drive[0])));
    const resonance = 1/(1+((2*p.finalHz[0]-930)/159)**2);
    const level = torque*(.014+.026*(1-load)+.023*resonance);
    const second = .53+.21*(1-load);
    const dw = (level-this.whine)/n, df = (final-this.finalHz)/n, dg = (gear-this.gearHz)/n;
    for (let i=0; i<n; i++) {
      // A short ignition interruption and the torque take-up pulse follow
      // the player's actual shift. No fixed-pitch blip pasted on the RPM.
      // The onboard has one last short pressure crest before the
      // ignition cut. Let the same firing lines carry that transient.
      const onset = this.shift > .051 ? Math.sin(Math.PI*(this.shift-.051)/.018) : 0;
      const cut = this.shift > .051 ? 0 : Math.max(p.cut[0], this.shift > .008 ? 1 : 0);
      this.cut += (cut-this.cut)*this.cutRate;
      const gain = scale*(1-.43*this.cut)*(1+.30*blip+.26*onset);
      left[i] *= gain;
      right[i] *= gain;
      this.gearHz += dg;
      this.finalHz += df;
      this.whine += dw;
      this.gear = (this.gear+this.gearHz/sampleRate) % 1;
      this.final = (this.final+this.finalHz*(1+.002*this.ripple)/sampleRate) % 1;
      const f = TAU*this.final;
      const engage = this.shift || this.bark;
      const bite = engage > 0 ? Math.sin(Math.PI*clamp(engage/.034))**2 : 0;
      gears[i] = this.whine*((.55+.16*load)*Math.sin(f)+second*Math.sin(2*f+.41)+.19*Math.sin(TAU*this.gear)
        +.13*Math.sin(3*f))*(1-.68*this.cut) + bite*.035*Math.sin(5*f);
      this.shift = Math.max(0, this.shift-1/sampleRate);
      this.bark = Math.max(0, this.bark-1/sampleRate);
    }
    return true;
  }
}
registerProcessor('apex-vantage', Vantage);
