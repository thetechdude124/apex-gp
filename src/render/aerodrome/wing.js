// The Wing sits on the garage and hospitality floors shared with the other
// circuits. Local x increases towards Abbey, z goes back from the garage doors.
import * as THREE from 'three';
import { lin } from '../batch.js';

const pearl = lin('#e7e7e4'), silver = lin('#aab2b7'), slate = lin('#29313d');
const graphite = lin('#171d26'), lip = lin('#bf1029'), blue = lin('#a2bbc9');

// x, height of trackside fold, overhang, height at rear of exhibition hall.
// The largest blade projects over the black race control block at Club.
const folds = [
  [-168, 29, -6.8, 16.5], [-143, 15.7, -4.5, 14.5],
  [-107, 16.8, -5, 16], [-96, 14.9, -5, 15], [-58, 20.7, -6.5, 15.5],
  [-31, 13.9, -5, 15], [9, 14.8, -4.5, 15.7], [17, 16.8, -5, 15],
  [49, 13.9, -5, 15.4], [78, 16, -5.7, 15.2], [102, 15.5, -5, 15.5],
  [131, 20.1, -6.5, 15.8], [158, 14, -4.6, 14.4],
];

export function buildWing(B, m) {
  B.setFrame(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, 7.5));
  B.box(m.clad, 304, 1.6, 24, 0, 9.95, 8.3, { color: silver });
  B.box(m.steel, 304, 0.14, 0.22, 0, 10.86, -3.64, { color: graphite });
  B.box(m.clad, 304, 11.8, 6, 0, 4.5, 17.7, { color: silver });
  B.box(m.clad, 12, 12.1, 19, -157, 4.9, 9, { color: slate });
  B.box(m.glass, 13, 3, 14.8, -158, 8.4, 5.8, { color: blue, uv: 0.17 });
  B.box(m.paint, 16, 0.5, 17, -158, 10.1, 6, { color: pearl });
  for (let i = 1; i < folds.length; i++) {
    const [a, h, z, back] = folds[i - 1], [b, k, w, end] = folds[i];
    const c = [a, h, z], d = [b, k, w];
    const e = [a, back, 22], f = [b, end, 22];
    const span = b - a, uv = [0, 0, span / 4, 6];
    // Fold at the ridge behind the glass. Short exposed ribs carry the
    // projecting soffit. The three narrow fascia strips turn with the folds.
    const u = [a, back + 2.2, 12], v = [b, end + 2.2, 12];
    B.quad(m.sheet, d, c, [a, h, 0], [b, k, 0], { color: pearl, uv });
    B.quad(m.sheet, [b, k, 0], [a, h, 0], u, v, { color: pearl, uv });
    B.quad(m.sheet, v, u, e, f, { color: silver, uv });
    B.quad(m.sheet, [a, h - 1.12, z], [b, k - 1.12, w], [b, k - 1.12, 1], [a, h - 1.12, 1],
      { color: slate, uv: [0, 0, span / 3, 1.5] });
    for (const [offset, size, color] of [[0, 0.47, pearl], [0.47, 0.37, graphite], [0.84, 0.28, lip]]) {
      B.quad(m.paint, [a, h - offset, z], [b, k - offset, w],
        [b, k - offset - size, w], [a, h - offset - size, z], { color });
    }
    B.quad(m.glass, [b, 10.65, 0], [a, 10.65, 0], [a, h - 1, 0], [b, k - 1, 0],
      { uv: [0, 0, span / 7.5, Math.max(1, (h + k - 23) / 7)], color: blue });
    B.quad(m.clad, [a, 10, 21], [b, 10, 21], f, e, { color: silver, uv });
    for (let j = 0, n = Math.ceil(span / 2); j < n; j++) {
      const t = j / n, x = a + t * span, y = h + t * (k - h) - 1.15;
      B.box(m.steel, 0.11, y - 10.6, 0.16, x, (y + 10.6) / 2, -0.09, { color: graphite });
      if (j % 2 === 0) B.beam(m.steel, [x, y, 0], [x, y, z + t * (w - z)], 0.16, { color: slate });
    }
    if (i > 1 && h > 18) {
      for (const delta of [-2.7, 2.7]) {
        B.beam(m.steel, [a, 10.7, -1.1], [a + delta, h - 1.4, z + 0.4], 0.31, { color: silver });
      }
    }
  }
  // Oblique end elevation and the two forward-leaning podium fins.
  for (const [x, h, z, back] of [folds[0], folds.at(-1)]) {
    const rim = [[x, h, z], [x, h, 0], [x, back + 2.2, 12], [x, back, 22]];
    for (let j = 1; j < rim.length; j++) {
      const a = rim[j - 1], b = rim[j];
      B.quad(m.sheet, a, b, [x, 10, b[2]], [x, j === 1 ? h - 1.1 : 10, a[2]], { color: pearl });
      B.beam(m.steel, a, b, 0.65, { color: graphite });
      B.beam(m.paint, [x, a[1] - 0.5, a[2]], [x, b[1] - 0.5, b[2]], 0.25, { color: lip });
    }
  }
  B.quad(m.sheet, [-164, 0, -1], [-150, 0, -1], [-156, 16, -2], [-170, 21, -3.6], { color: slate });
  B.quad(m.sheet, [-164, 0, -1], [-170, 21, -3.6], [-170, 17, 6], [-164, 0, 9], { color: graphite });
  B.box(m.steel, 4, 0.8, 1.6, -158, 13, -2.8, { color: slate });
  B.setFrame(null);
}
