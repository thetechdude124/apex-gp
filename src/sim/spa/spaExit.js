import { CatmullRomCurve3, Vector3 } from '../../../vendor/three/build/three.module.js';

function fade(a, b, x) {
  const f = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
}

// The pit road turns right well BEFORE the racing surface at La Source. An
// offset to the lap would fold back through the island. Give the shortcut its
// own centre and cross-sections, parameterised by race progress for the queue,
// limiter and release logic. The speed controller already uses path metres.
export class SpaExit {
  join = 912;
  release = 1020;
  width = 2.8;

  constructor(t) {
    this.start = 740;
    const path = new CatmullRomCurve3([
      t.point(this.start, 13.7, 0.02),
      t.point(this.start + 9, 13.7, 0.02),
      new Vector3(-388.25, 3.69, -960.8),
      new Vector3(-390.15, 3.86, -965.7),
      new Vector3(-390.42, 3.95, -971.6),
      new Vector3(-388.9, 3.98, -977.4),
      new Vector3(-385.77, 3.93, -982.91),
      new Vector3(-381, 3.72, -987.23),
      new Vector3(-375.1, 3.39, -990.72),
      new Vector3(-368.38, 2.93, -992.56),
      new Vector3(-363.9, 2.53, -992.45),
      t.point(this.join, 12.5),
    ]);
    path.arcLengthDivisions = 800;
    const count = this.join - this.start;
    this.centres = path.getSpacedPoints(count);
    this.right = this.centres.map((p, i) => {
      const f = i / count;
      if (i === 0 || i === count) return t.right(this.start + i);
      const next = this.centres[i + 1],
        prev = this.centres[i - 1];
      const r = new Vector3(prev.z - next.z, 0, next.x - prev.x).normalize();
      r.y = (1 - f) * t.right(this.start).y + f * t.right(this.join).y;
      return r.normalize();
    });
    // Step from the divider to the outside wall at the merge. The normal
    // barrier renderer leaves the opening between the two faces clear.
    for (let i = this.start; i < this.join; i++) {
      t.barrierR[i] = 9.5 + 0.65 * fade(770, 810, i) - 0.65 * fade(855, 895, i);
    }
    const end = t.barrierR[1010];
    for (let i = this.join; i < 1010; i++) t.barrierR[i] = 12.5 + this.width + (end - 12.5 - this.width) * fade(this.join, 1010, i);
  }

  lateral(s) {
    // Progress proxy in the separated section, then the actual merge line.
    return 13.7 - 1.2 * fade(this.start, this.join, s) - 8.45 * fade(this.join, 1006, s);
  }

  point(s, offset = 0) {
    const d = s - this.start,
      i = Math.min(Math.floor(d), this.centres.length - 2),
      f = d - i;
    return this.centres[i]
      .clone()
      .lerp(this.centres[i + 1], f)
      .addScaledVector(this.right[i], offset * (1 - f))
      .addScaledVector(this.right[i + 1], offset * f);
  }
}
