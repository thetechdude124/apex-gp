import { Color } from 'three';

// Distances increase down the pit lane. A positive offset here is to the
// driver's right. Follow the narrowing circuit rather than a fixed width.
export function markSanternoLane(T, line, bar, yellow) {
  const P = T.pit, half = P.laneHalf;
  const width = r => {
    const u = ((r + T.length) % T.length) / T.ds, i = Math.floor(u);
    return T.halfWidth[i] + (T.halfWidth[(i + 1) % T.N] - T.halfWidth[i]) * (u - i);
  };
  const outer = r => P.outerLine(r, width(r));
  const inner = r => Math.max(width(r) - .1, P.lat(r) - half);
  line(P.e0, P.lim0, outer, .21);
  line(P.lim0, P.lim1, P.laneD + half, .19, yellow);
  line(P.lim1, P.x1, outer, .21);
  line(P.e0 + 61, P.x1 - 40, inner, .21);
  bar(P.lim0, P.laneD - half, P.laneD + half, .55);
  bar(P.lim1, P.laneD - half, P.laneD + half, 1.05, new Color(0x14d975));

  // Stripe only the triangular islands. Reverse the diagonals on exit
  // and shorten the strokes as the two white edges converge.
  for (const [nose, direction] of [[P.nose0, -1], [P.nose1, 1]]) {
    for (let n = 6; n < 80; n += 5) {
      const r = nose + direction * n;
      const span = inner(r) - width(r) - .72;
      if (span < .6) break;
      const end = r + direction * span * .66;
      line(Math.min(r, end), Math.max(r, end), s => {
        const f = (s - r) / (end - r);
        return (width(s) + .33) * (1 - f) + (inner(s) - .39) * f;
      }, .56);
    }
  }

  // Direction arrows remain visible without a pit request. Trace their
  // shafts and heads along the same curve used by the driving assist.
  for (const r of [P.nose0 - 62, P.nose0 - 23, P.lim0 - 33, P.lim1 + 19, P.nose1 - 22, P.x0 + 34]) {
    line(r - 5, r, P.lat, .34);
    for (const side of [-1, 1]) line(r - 2.15, r, s => P.lat(s) + side * (r - s) * .43, .34);
  }

  // Stencil PIT before the first arrow, stretched down the road to read
  // from a low cockpit. All three letters turn with the entry curve.
  const start = P.nose0 - 75;
  const stroke = (x, a, b) => line(start + a, start + b, r => P.lat(r) + x, .32);
  const cross = (s, a, b) => {
    const d = P.lat(start + s + .21);
    bar(start + s, d + a, d + b, .42);
  };
  stroke(-1.48, 0, 4.5);
  stroke(-.66, 2.2, 4.5);
  cross(4.08, -1.61, -.54);
  cross(2.2, -1.61, -.54);
  stroke(.04, 0, 4.5);
  stroke(1.1, 0, 4.5);
  cross(4.08, .51, 1.69);

  // Painted service refuges by race control, the museum and the tower.
  const near = P.laneD + half + .64;
  for (const [a, b, far] of [[-281, -241, 21.6], [49, 161, 21.1], [167, 200, 22.5]]) {
    line(a, b, near, .12);
    line(a, b, far, .12);
    for (const r of [a, b]) bar(r, near, far, .12);
    for (let r = a + .5; r + 1.9 < b; r += 3.2) {
      line(r, r + 1.8, s => near + .15 + (far - near - .3) * (s - r) / 1.8, .27);
    }
  }
}
