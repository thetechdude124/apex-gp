import * as THREE from 'three';
import { STRIP, halfSpan, mouldingHeight } from '../sim/kerbs.js';

// Sweep each moulding at finer resolution than the two-metre road samples.
// Extra rows at the ends of each panel preserve the bevel under grazing light.
export function antiCutGeometry(T, k) {
  const positions = [], uv = [], indices = [], p = {};
  const centre = T.width / 2 + STRIP + k.profile.width / 2;
  const cols = 20;
  function row(s) {
    const span = halfSpan(k, s);
    for (let c = 0; c <= cols; c++) {
      const u = c / cols, offset = (2 * u - 1) * span;
      T.pit.pos(s, k.side * (centre + offset), p);
      const h = mouldingHeight(k, s, offset);
      positions.push(p.x, p.h + h + 0.004, -p.y);
      uv.push(u, (s - k.start) / 2);
      const a = positions.length / 3 - 1 - (cols + 1);
      if (a < 0 || c === cols) continue;
      const b = a + 1, next = a + cols + 1;
      if (k.side > 0) indices.push(a, next, b, b, next, next + 1);
      else indices.push(a, b, next, b, next + 1, next);
    }
  }
  for (let s = k.start; s < k.end; s += 2) {
    row(s);
    row(s + 0.04);
    for (let j = 1; j < 16; j++) row(s + j / 8);
    row(s + 1.96);
  }
  row(k.end);
  // Return the rim below the local grass or paving. The duplicated vertices
  // keep a crisp lip and prevent daylight showing under a kerb at tyre height.
  const last = positions.length / 3 - cols - 1;
  const rim = [];
  for (let i = 0; i < last; i += cols + 1) rim.push(i);
  for (let i = last; i < last + cols; i++) rim.push(i);
  for (let i = last + cols; i > cols; i -= cols + 1) rim.push(i);
  for (let i = cols; i >= 0; i--) rim.push(i);
  if (k.side < 0) rim.reverse();
  for (let j = 0; j < rim.length; j++) {
    const i = rim[j], n = positions.length / 3;
    const x = positions[3 * i], y = positions[3 * i + 1], z = positions[3 * i + 2];
    positions.push(x, y, z, x, y - 0.07, z);
    uv.push(0.04, uv[2 * i + 1], 0, uv[2 * i + 1]);
    if (j) indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
