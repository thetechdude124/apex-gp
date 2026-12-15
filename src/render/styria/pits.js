import * as THREE from 'three';
import { lin } from '../batch.js';
import { addPerson } from '../figures.js';
import { banner } from './perimeter.js';

// Keep the team's working garage, pit booms, flags and pit wall underneath.
// In the local garage frame +x is towards Turn 10 and +z faces the track.
export function styriaPits(B, m, end) {
  const zinc = lin('#a6adb2'), white = lin('#f5f4ec'), steel = lin('#474f57');
  const title = new THREE.MeshStandardMaterial({ map: banner('LARCH LANTERN RING', '#142347', '#ffffff') });
  const box = (mat, color, w, h, d, x, y, z) => B.box(mat, w, h, d, x, y, z, { color });
  // Paddock Club terrace, with separate peaks on the tensile roofs.
  const guests = ['#345494', '#eceaea', '#db2543', '#808e96', '#262739'];
  for (const [start, count] of [[-end + 2, 9], [-40, 7], [56, 6]]) {
    const width = count * 11;
    const centre = start + width / 2;
    B.box(m.glass, width, 3.3, 11, centre, 11.36, -0.1, { uv: 0.125 });
    box(m.paint, white, width, 0.44, 15, centre, 13, 0.8);
    for (let i = 0; i < count; i++) {
      const x = start + i * 11;
      const corners = [[x, 13.2, 8.3], [x + 11, 13.2, 8.3], [x + 11, 13.2, -6.7], [x, 13.2, -6.7]];
      const ridge = corners.map(([u, , v]) => [x + 5.5 + (u - x - 5.5) * 0.06, 15.7, 0.8 + (v - 0.8) * 0.14]);
      for (let k = 0; k < 4; k++) {
        const n = (k + 1) % 4;
        B.quad(m.paint, corners[k], corners[n], ridge[n], ridge[k], { color: white });
        B.beam(m.paint, corners[k], ridge[k], 0.095, { color: zinc });
      }
      B.quad(m.paint, ...ridge, { color: white });
      for (const dx of [0, 5.5]) box(m.steel, zinc, 0.19, 3.2, 0.19, x + dx, 11.3, 8.1);
      addPerson(B, m.paint, i % 3 ? 'idle' : 'hips', x + 2.5, 9.75, 9.43, 0.1 * (i - 4),
        { suit: guests[i % 5], lid: guests[(i + 2) % 5] });
    }
  }
  for (const y of [10.4, 10.88]) box(m.steel, zinc, end * 2, 0.07, 0.07, 0, y, 10.9);
  for (let x = -end; x <= end; x += 3) box(m.steel, zinc, 0.08, 1.03, 0.08, x, 10.45, 10.9);

  // Squat race-control block with cantilevered wraparound viewing floors.
  const x = end + 13;
  box(m.clad, zinc, 25, 10.7, 15, x, 4.1, 0);
  box(m.paint, steel, 24, 3.9, 0.16, x, 2, 7.53);
  for (const y of [5.36, 9.62, 13.88]) {
    const w = y < 9 ? 26 : 29;
    box(m.paint, white, w + 1, 0.65, 20, x, y, 1.45);
    if (y > 13) break;
    B.box(m.glass, w, 3.8, 18, x, y + 2, 2, { uv: 0.13 });
    for (let j = -12; j <= 12; j += 2) box(m.steel, steel, 0.12, 3.6, 0.12, x + j, y + 2.1, 11.04);
    for (const z of [-5, -2, 1, 4, 7, 10]) box(m.steel, steel, 0.12, 3.6, 0.12, x + w / 2, y + 2.1, z);
    for (let k = 0; k < 4; k++) box(m.steel, zinc, w, 0.09, 0.45, x, y + 3.05 + k * 0.25, 11.15);
  }
  B.quad(title, [x + 14.65, 10.24, 10], [x + 14.65, 10.24, -6],
    [x + 14.65, 12.45, -6], [x + 14.65, 12.45, 10]);
  box(m.clad, zinc, 7, 2, 8, x - 6, 15, -2);
  for (let j = 0; j < 3; j++) {
    const u = x + j * 2, h = 23 - j * 2;
    B.tube(m.steel, [u, 14, 2], [u, h, 2], 0.1, 6, { color: steel, r1: 0.035 });
    box(m.steel, zinc, 0.08, 0.08, 1.85, u, h - 0.55, 2);
  }
}
