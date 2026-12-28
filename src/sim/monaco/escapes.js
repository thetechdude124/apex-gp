// Street junctions in the circuit's east, north, height coordinates (metres).
// These roads keep going when the circuit turns. They cannot be represented
// by adding width along a track normal, especially at the Nouvelle Chicane.
// Endpoints snap to the regular barrier. A fourth value denotes a padded
// face from that control to the next. Heights and offsets are estimates.
import { initEscapeContact } from '../escapeContact.js';

const junctions = [
  // Sainte Dévote, up the ravine towards the chapel. The angled return
  // begins beside the exit kerb and leaves a clear route straight ahead.
  [1, 1, 184, 216, [
    [108.5, 768, 3.93], [108.7, 775, 4.08], [107, 782, 4.26],
    [102.2, 792, 4.61], [93, 806, 5.23, true], [93.2, 808, 5.29, true],
    [101.5, 813.7, 5.55, true], [104, 813.2, 5.51], [115.4, 799, 4.95],
    [121, 790, 4.54, true], [124.1, 785, 4.34, true], [127.7, 782.9, 4.23, true],
  ]],
  // Mirabeau Haute. Avenue des Citronniers runs north between the two
  // apartment blocks while the course drops south towards the hairpin.
  [5, 1, 1104, 1138, [
    [701.4, 1241.9, 34.9], [706.3, 1248.5, 34.68], [709.5, 1255.5, 34.49],
    [711.3, 1273, 34.32], [712, 1287.5, 34.48, true], [713.2, 1289, 34.5, true],
    [722.6, 1288.7, 34.5, true], [724, 1287, 34.48], [723.2, 1273, 34.32],
    [720.6, 1251.2, 34.24, true], [721.2, 1246.8, 34.2, true],
    [723.7, 1244.5, 34.14, true], [730, 1239, 33.94, true],
  ]],
  // Portier. Squared apron on the outside, then a long straight wall
  // on the way to the hotel, well before the tunnel mouth.
  [8, 1, 1410, 1458, [
    [825, 1244, 15.92], [839, 1244.7, 15.69, true], [845.6, 1243.4, 15.49, true],
    [847.8, 1240.1, 15.35, true], [848.1, 1231, 15.04, true], [847, 1219, 14.68],
  ]],
  // Boulevard Louis II continues past both apexes. Keep the wall at
  // the foot of the buildings all the way to the return to the quay.
  [10, -1, 2074, 2176, [
    [444, 809.4, 3.26], [436, 806.1, 3.19], [420, 803, 3.1],
    [385, 799, 3.01], [379, 797.7, 3.01, true], [372, 792.2, 2.99, true],
    [369.8, 790, 2.98],
  ]],
  // The Piscine has a single open paved apron behind the yellow kerb,
  // bordered by the quay and spectator enclosure.
  [15, 1, 2682, 2750, [
    [204.7, 451.1, 2.66], [205, 443.6, 2.66, true], [203, 432.6, 2.66, true],
    [197, 419.2, 2.65, true], [190.4, 409.8, 2.64],
  ]],
];

const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

// Clip convex ears, penalizing long, skinny triangles. Retain even the vertices
// on straight segments so grade changes always match the shoulder mesh.
function triangulate(vertices) {
  const triangles = [], ring = vertices.map((_, i) => i);
  while (ring.length > 2) {
    let best = Infinity, next = -1;
    for (let k = 0; k < ring.length; k++) {
      const i = ring.at(k - 1), j = ring[k], l = ring[(k + 1) % ring.length];
      const a = vertices[i], b = vertices[j], c = vertices[l];
      const area = cross(a, b, c);
      if (area < 1e-8) continue;
      const d = ((a.x - c.x) ** 2 + (a.y - c.y) ** 2) ** 2 / area;
      if (d >= best) continue;
      if (ring.some(r => {
        if (r === i || r === j || r === l) return false;
        const p = vertices[r];
        return cross(a, b, p) >= -1e-8 && cross(b, c, p) >= -1e-8 && cross(c, a, p) >= -1e-8;
      })) continue;
      best = d;
      next = k;
    }
    if (next < 0) throw new Error('Overlapping Monaco junction boundary');
    triangles.push([ring.at(next - 1), ring[next], ring[(next + 1) % ring.length]]);
    ring.splice(next, 1);
  }
  return triangles;
}

export function buildEscapes(T) {
  for (const edge of Object.values(T.edges)) edge.escape = new Uint8Array(T.N);
  T.escapes = junctions.map(([turn, side, from, to, path]) => {
    const start = Math.round(from / T.ds), end = Math.round(to / T.ds);
    const e = T.edges[side];
    e.escape.fill(turn, start, end);
    const seam = [];
    for (let i = start; i <= end; i++) {
      const d = side * e.paved[i];
      const bank = side * Math.min(e.paved[i], T.halfWidth[i] + 2.5);
      seam.push({ i, x: T.x[i] + d * T.nx[i], y: T.y[i] + d * T.ny[i],
        h: T.h[i] + bank * Math.sin(T.camber[i]) });
    }
    const controls = [seam[0], ...path.map(([x, y, h, pad]) => ({ x, y, h, pad })), seam.at(-1)];
    const points = [];
    for (let i = 1; i < controls.length; i++) {
      const a = controls[i - 1], b = controls[i];
      const count = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
      for (let j = 0; j < count; j++) {
        const mix = k => a[k] + (b[k] - a[k]) * j / count;
        points.push({ x: mix('x'), y: mix('y'), h: mix('h'), pad: !!a.pad });
      }
    }
    points.push(seam.at(-1));
    const vertices = seam.concat(controls.slice(1, -1).reverse());
    if (side < 0) vertices.reverse();
    return { turn, side, start, end, points, vertices, triangles: triangulate(vertices) };
  });
  initEscapeContact(T, T.escapes);
}
