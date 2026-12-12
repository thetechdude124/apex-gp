// Stereo tyre and suspension model shared by the AudioWorklet, fallback and tests.
// Spacing is in metres. Loose surfaces use irregular patches instead of ribs.
// Impact drives the chassis on entry. Subsequent strikes excite tyre and wheel modes.
const surfaces = {
  kerbFlat:  { impact: .070, spacing: .55, strike: .030, scatter: .10, rumble: .010, brush: .008, hz: 1400 },
  kerb:      { impact: .155, spacing: .73, strike: .080, scatter: .07, rumble: .019, brush: .012, hz: 1900 },
  kerbHigh:  { impact: .230, spacing: .64, strike: .115, scatter: .05, rumble: .024, brush: .015, hz: 2350 },
  kerbExit:  { impact: .120, spacing: .49, strike: .056, scatter: .08, rumble: .014, brush: .011, hz: 1600 },
  sausage:   { impact: .385, spacing: 2.0, strike: .070, scatter: .02, rumble: .027, brush: .008, hz: 1100 },
  astroturf: { impact: .032, spacing: .34, strike: .009, scatter: .56, rumble: .009, brush: .016, hz: 3250 },
  runoff:    { impact: .015, spacing: 3.6, strike: .009, scatter: .19, rumble: .006, brush: .006, hz: 1450 },
  grass:     { impact: .085, spacing: .83, strike: .066, scatter: .81, rumble: .036, brush: .025, hz: 820 },
  sand:      { impact: .060, spacing: .54, strike: .025, scatter: .78, rumble: .019, brush: .032, hz: 3050 },
  gravel:    { impact: .125, spacing: .39, strike: .080, scatter: .79, rumble: .044, brush: .035, hz: 1980 },
};

// Damped resonator. Precompute coefficients once, outside the sample loop.
class Mode {
  constructor(rate, hz, decay) {
    const angle = 2 * Math.PI * hz / rate, r = Math.exp(-1 / (rate * decay));
    this.a = 2 * r * Math.cos(angle);
    this.b = r * r;
    this.drive = Math.sin(angle);
    this.last = this.prev = 0;
  }
  tick(impulse) {
    const y = this.a * this.last - this.b * this.prev + impulse * this.drive;
    this.prev = this.last;
    return this.last = y;
  }
}

class Wheel {
  constructor(rate, index) {
    this.rate = rate;
    this.seed = (index + 1) * 73543;
    this.chassis = new Mode(rate, index < 2 ? 77 : 64, .034);
    this.tyre = new Mode(rate, index < 2 ? 197 : 168, .012);
    this.rim = new Mode(rate, 515 + 21 * index, .0045);
    this.ramp = 1 - Math.exp(-1 / (.008 * rate));
    this.lf = 1 - Math.exp(-2 * Math.PI * 135 / rate);
    this.hp = 1 - Math.exp(-2 * Math.PI * 24 / rate);
    this.stoneDecay = Math.exp(-1 / (.0019 * rate));
    this.surface = null;
    this.level = this.left = this.right = this.tail = 0;
    this.low = this.band = this.dc = this.stone = this.snap = 0;
    this.hit = 0;
  }

  clear() {
    this.surface = null;
    this.tail = this.level = this.hit = this.snap = this.stone = this.dc = 0;
    for (const mode of [this.chassis, this.tyre, this.rim]) mode.last = mode.prev = 0;
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  set(contact, speed, gain, pan, wet) {
    const s = surfaces[contact?.material] ?? null;
    if (!s && !this.surface) return;
    const volume = s ? gain * contact.load : 0;
    if (s) this.spacing = contact.pitch ?? s.spacing;
    if (s !== this.surface) {
      // A drop off the edge unloads the suspension in the opposite direction.
      if (this.surface) this.hit -= this.surface.impact * this.target * .48;
      if (s) {
        this.remaining = this.spacing * (.55 + this.random() * .45);
        this.hf = 1 - Math.exp(-2 * Math.PI * s.hz / this.rate);
        this.roughness = s.rumble * Math.sqrt((2 - this.lf) / this.lf);
        this.bristles = s.brush * Math.sqrt((2 - this.hf) / this.hf);
        this.hit += s.impact * volume;
        this.texture = s;
        if (!this.tail) {
          this.left = Math.sqrt((1 - pan) / 2);
          this.right = Math.sqrt((1 + pan) / 2);
        }
      }
      this.surface = s;
    } else if (s === surfaces.sausage) {
      // A wheel can arrive via the tapered nose or climb a shoulder partway along.
      this.hit += s.impact * (volume - this.target);
    }
    this.tail = Math.ceil(this.rate * .18);
    this.target = volume;
    this.step = speed / this.rate;
    this.brightness = 1 - wet * .35;
    this.spray = wet * .012;
    if (s) {
      this.l = Math.sqrt((1 - pan) / 2);
      this.r = Math.sqrt((1 + pan) / 2);
    }
  }

  render(left, right) {
    if (!this.tail) return;
    const p = this.texture, gravel = this.surface === surfaces.gravel;
    for (let j = 0; j < left.length; j++) {
      this.level += (this.target - this.level) * this.ramp;
      this.left += (this.l - this.left) * this.ramp;
      this.right += (this.r - this.right) * this.ramp;
      const noise = 2 * this.random() - 1;
      this.low += this.lf * (noise - this.low);
      this.band += this.hf * (noise - this.band);

      let strike = 0;
      if (this.surface && (this.remaining -= this.step) <= 0) {
        this.remaining += this.spacing * (1 + p.scatter * noise);
        strike = p.strike * (.55 + this.random() * .85) * this.level;
        this.snap = strike * 1.1;
      }
      // Individual stones ping the floor in clusters, with a short gritty tail.
      if (gravel && this.random() < this.step * 5.2) {
        this.stone = (.05 + this.random() ** 3 * .32) * this.level;
      }
      const body = this.chassis.tick(this.hit + .58 * strike);
      const tyre = this.tyre.tick(.43 * this.hit + strike);
      const rim = this.rim.tick(.2 * this.hit + .48 * strike + this.stone * noise * .09);
      const hiss = (this.band - this.low) * this.bristles + (noise - this.band) * this.spray;
      const bed = this.level * (this.low * this.roughness + hiss);
      const attack = this.stone * (noise - this.low) + this.snap * (this.band - this.low);
      const sample = body + bed + this.brightness * (tyre + rim + attack);
      this.dc += this.hp * (sample - this.dc);
      left[j] += (sample - this.dc) * this.left;
      right[j] += (sample - this.dc) * this.right;
      this.hit = 0;
      this.stone *= this.stoneDecay;
      this.snap *= this.stoneDecay;
    }
    if (!this.surface) this.tail = Math.max(0, this.tail - left.length);
  }
}

// Receiving null means the tyres are back on track. Keep the suspension
// ringing briefly. On pause, or when frames stop arriving, fade out quickly.
export class SurfaceSynth {
  constructor(rate) {
    this.rate = rate;
    this.wheels = [0, 1, 2, 3].map(i => new Wheel(rate, i));
    this.fade = 1 / (.012 * rate);
    this.timeout = this.mix = 0;
  }

  set(frame) {
    if (frame?.mute) {
      this.timeout = 0;
      if (!this.mix) for (const wheel of this.wheels) wheel.clear();
      return;
    }
    const { wheels, speed, wet, gain, pan, spread } = frame ?? {};
    const active = speed > 1;
    const volume = active ? gain * Math.min(1, Math.sqrt((speed - 1) / 60)) : 0;
    for (let i = 0; i < 4; i++) {
      const side = active ? Math.max(-1, Math.min(1, pan + (i % 2 ? spread : -spread))) : 0;
      this.wheels[i].set(active ? wheels[i] : null, speed || 0, volume, side, wet || 0);
    }
    this.timeout = this.rate * (active ? .35 : .18);
  }

  render(left, right) {
    left.fill(0);
    right.fill(0);
    if (this.timeout <= 0 && this.mix === 0) return;
    for (const wheel of this.wheels) wheel.render(left, right);
    for (let i = 0; i < left.length; i++) {
      this.mix = Math.max(0, Math.min(1, this.mix + (this.timeout > 0 ? this.fade * 6 : -this.fade)));
      // Round off coincident hits before the engine and radio are mixed in.
      const l = left[i] * this.mix, r = right[i] * this.mix;
      left[i] = l / Math.sqrt(1 + l * l);
      right[i] = r / Math.sqrt(1 + r * r);
    }
    this.timeout -= left.length;
    if (this.timeout <= 0 && this.mix === 0) {
      for (const w of this.wheels) w.clear();
    }
  }
}
