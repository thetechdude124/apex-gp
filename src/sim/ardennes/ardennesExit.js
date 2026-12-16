import { CubicBezierCurve3, Vector3 } from '../../../vendor/three/build/three.module.js';

function fade(a, b, x) {
  const f = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
}

// The pit road goes straight across the inside of the Eau Rouge left.
// Intersect its own plan curves with the lap's survey rows once at build
// time, so paint, grass, wheel contact and AI all use the same cross-sections.
function climbRoad(t, start, end, laneD, width) {
  const crest = 1700;
  const a = t.point(start, laneD), b = t.point(crest, 19), c = t.point(end, 24);
  const tangent = s => t.point(s + 2, 0).sub(t.point(s - 2, 0)).setY(0).normalize();
  const up = new CubicBezierCurve3(a, a.clone().addScaledVector(tangent(start), 110),
    b.clone().addScaledVector(tangent(crest), -58), b);
  const over = new CubicBezierCurve3(b, b.clone().addScaledVector(tangent(crest), 51),
    c.clone().addScaledVector(tangent(end), -62), c);
  const centre = new Float64Array(end - start + 1), half = centre.slice(), grass = centre.slice();
  const q = new Vector3();
  for (let s = start; s <= end; s++) {
    const curve = s <= crest ? up : over, origin = t.point(s, 0);
    const right = t.point(s, 1).sub(origin).setY(0).normalize();
    const forward = new Vector3(right.z, 0, -right.x);
    let lo = 0, hi = 1;
    for (let k = 0; k < 24; k++) {
      const u = (lo + hi) / 2;
      if (curve.getPoint(u, q).sub(origin).dot(forward) < 0) lo = u;
      else hi = u;
    }
    const i = s - start, d = curve.getPoint(hi, q).sub(origin).dot(right);
    centre[i] = d;
    // Correct for the oblique cut through the lane at the bottom of the hill.
    const scale = curve.getTangent(hi, q).setY(0).normalize().dot(forward);
    half[i] = (width + (3.35 - width) * fade(start, 1496, s)) / scale;
    const inner = d - half[i], edge = t.halfWidth[s] + t.kerbR[s] + .16;
    grass[i] = inner - (inner - edge) * fade(start, 1482, s) * (1 - fade(1668, 1760, s));
  }
  return { centre, half, grass };
}

// One shortcut around La Source for the whole field. At the end of the
// bend the divider follows either the inside or the outside of the lane.
// This closes one exit and opens the other without a fork in the fast lane.
export class ArdennesExit {
  start = 740;
  join = 912;
  gpEnd = 1020;
  width = 3.75;
  gpD = 13.25;
  enduranceWidth = 4.6;
  enduranceGate = 1460;
  merge = 1840;
  end = 2010;

  constructor(t, long, climb) {
    this.long = long;
    this.halfWidth = t.halfWidth;
    // An offset to the lap would fold through the hairpin. Use a separate
    // centre tangent to both straights, parameterised by race progress.
    const a = t.point(this.start, 13.7), b = t.point(this.join, this.gpD);
    const path = new CubicBezierCurve3(a, a.clone().lerp(t.point(this.start + 2, 13.7), 21),
      b.clone().lerp(t.point(this.join - 2, this.gpD), 14), b);
    path.arcLengthDivisions = 800;
    const count = this.join - this.start;
    this.centres = path.getSpacedPoints(count);
    this.right = this.centres.map((_, i) => {
      if (i === 0 || i === count) return t.right(this.start + i).setY(0);
      const next = this.centres[i + 1], prev = this.centres[i - 1];
      return new Vector3(prev.z - next.z, 0, next.x - prev.x).normalize();
    });
    for (let i = this.start; i < this.join; i++) {
      t.barrierR[i] = 9.5 + .65 * fade(770, 810, i) - .65 * fade(855, 895, i);
    }
    for (let i = this.join; i < this.enduranceGate; i++) t.barrierR[i] = this.divider(i);
    const gateD = this.halfWidth[this.enduranceGate] + .55 + this.enduranceWidth;
    this.climb = climb ?? climbRoad(t, this.enduranceGate, this.merge, gateD, this.enduranceWidth);
    // The concrete divider ends at the limiter. From there the only barrier
    // is the guardrail beyond the narrow strip of grass on the driver's right.
    for (let i = this.enduranceGate; i <= this.merge; i++) {
      const verge = 1.65 * fade(this.enduranceGate, 1496, i) * (1 - fade(1790, this.merge, i));
      t.barrierR[i] = this.outer(i) + verge;
    }
    const outside = t.barrierR[this.merge];
    for (let i = this.merge; i < this.end; i++) {
      t.barrierR[i] = outside + (t.barrierR[this.end] - outside) * fade(this.merge, this.end, i);
    }
  }

  sample(values, s) {
    const u = Math.max(0, Math.min(s, this.merge) - this.enduranceGate);
    const i = Math.max(0, Math.min(Math.floor(u), values.length - 2));
    return values[i] + (values[i + 1] - values[i]) * (u - i);
  }

  // Inside edge of the pit road. Below the gate this is also the wall face.
  divider(s) {
    if (s >= this.enduranceGate) return this.sample(this.climb.centre, s) - this.downhillWidth(s);
    const i = Math.floor(s), f = s - i;
    const edge = this.halfWidth[i] * (1 - f) + this.halfWidth[i + 1] * f + .55;
    const gate = this.gpD + (this.long ? -this.width : this.width);
    return gate + (edge - gate) * fade(this.join, this.gpEnd, s);
  }

  downhillWidth(s) {
    if (s >= this.enduranceGate) return this.sample(this.climb.half, s);
    return this.width + (this.enduranceWidth - this.width) * fade(this.join, 980, s);
  }

  inset(s) {
    return .55 - .39 * fade(this.enduranceGate, 1496, s);
  }

  grassStart(s) {
    return this.sample(this.climb.grass, s);
  }

  outer(s) {
    if (s >= this.enduranceGate) return this.sample(this.climb.centre, s) + this.downhillWidth(s);
    // Service apron in front of the old downhill garages.
    return this.divider(s) + 2 * this.downhillWidth(s) + 6 * (fade(1050, 1110, s) - fade(1440, this.enduranceGate, s));
  }

  lateral(s) {
    if (s < this.join) return 13.7 + (this.gpD - 13.7) * fade(this.start, this.join, s);
    if (!this.long) return this.gpD - (this.gpD - 4.05) * fade(this.join, 1006, s);
    const d = s < this.enduranceGate ? this.divider(s) + this.downhillWidth(s) : this.sample(this.climb.centre, s);
    return d + (3.6 - d) * fade(this.merge, this.end, s);
  }

  point(s, offset = 0) {
    const d = Math.max(0, s - this.start),
      i = Math.max(0, Math.min(Math.floor(d), this.centres.length - 2)),
      f = Math.max(0, Math.min(1, d - i));
    return this.centres[i]
      .clone()
      .lerp(this.centres[i + 1], f)
      .addScaledVector(this.right[i], offset * (1 - f))
      .addScaledVector(this.right[i + 1], offset * f);
  }
}
