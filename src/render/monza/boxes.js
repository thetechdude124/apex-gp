// Local garage frame. +x points back to the Parabolica, +z towards the
// track. The working garages, team fascias and service booms are shared.
import * as THREE from 'three';
import { lin } from '../batch.js';
import { canvasTex, cnv } from '../scenery_textures.js';

const silver = lin('#b7c0c6'), white = lin('#eeeee8'), ink = lin('#19212c');
const green = lin('#008b52'), red = lin('#c8172c');

export function monzaSign(text, background = '#17212c') {
  const [canvas, g] = cnv(1024, 128);
  g.fillStyle = background;
  g.fillRect(0, 0, 1024, 128);
  g.font = 'italic 900 87px Arial';
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.fillText(text, 512, 89, 962);
  ['#008b52', '#ffffff', '#ce192e'].forEach((c, k) => {
    g.fillStyle = c;
    g.fillRect(k * 342, 112, 342, 16);
  });
  return new THREE.MeshStandardMaterial({ map: canvasTex(canvas), vertexColors: true, roughness: .65 });
}

// A circular rostrum cantilevered over the straight. Its walkway spans
// the entire fast lane, bearing on two feet in the pit wall refuge.
function podio(B, m, x, P, title) {
  const axis = P.garageD + 7.5, foot = axis - P.wallD - 1, z = axis - 4.5;
  const r = 5.5, base = 7.6;
  B.box(m.paint, 5.4, .84, z - 6, x, base - .66, (z + 6) / 2, { color: white });
  for (const side of [-1, 1]) {
    const u = x + side * 2.4;
    B.box(m.conc, .88, 8.4, .9, u, 3.2, foot, { color: silver, skip: 'b' });
    B.beam(m.steel, [u, 4.9, foot], [u, 6.59, z], .55, { color: silver });
    B.beam(m.steel, [u, 4.9, foot], [u, 6.59, foot - 5.8], .55, { color: silver });
    B.box(m.steel, .42, .75, z - 6, u, 6.6, (z + 6) / 2, { color: ink });
    B.box(m.glass, .13, 1.6, z - 10, u, 8.13, (z + 6) / 2, { uv: .18 });
    B.box(m.paint, .18, .18, z - 10, u, 8.98, (z + 6) / 2, { color: white });
    for (let v = 10; v < z - 4; v += 2) B.box(m.steel, .25, 1.7, .08, u, 8.14, v, { color: silver });
  }

  // Open front, curved skirt, light ring and the steps beneath three
  // flagpoles. The front of the stage faces the grandstands.
  const rim = (i, h, rad = r) => [x + rad * Math.sin(i * Math.PI / 16), h, z + rad * Math.cos(i * Math.PI / 16)];
  for (let i = -16; i < 16; i++) {
    const j = i + 1;
    B.quad(m.paint, rim(i, base), rim(j, base), [x, base, z], [x, base, z], { color: ink });
    B.quad(m.paint, rim(j, 6.09), rim(i, 6.09), [x, 6.09, z], [x, 6.09, z], { color: silver });
    B.quad(m.paint, rim(i, 6.09), rim(j, 6.09), rim(j, base), rim(i, base), { color: ink });
    B.beam(m.glow, rim(i, 6.2), rim(j, 6.2), .09, { color: [1.1, 1.1, 1.05] });
    if (i >= -12 && i < 12) {
      B.beam(m.steel, rim(i, base + 1), rim(j, base + 1), .065, { color: silver });
      if (i % 2 === 0) B.beam(m.steel, rim(i, base), rim(i, base + 1), .065, { color: silver });
    }
    const u = (i + 20) % 8 / 8;
    B.quad(title, rim(i, 6.37, r + .04), rim(j, 6.37, r + .04), rim(j, 7.55, r + .04), rim(i, 7.55, r + .04),
      { uv: [u, 0, u + .125, 1] });
  }
  B.box(m.paint, 8.2, 4.7, .4, x, base + 2.35, z - 2.5, { color: ink });
  B.quad(title, [x - 4, 10.8, z - 2.28], [x + 4, 10.8, z - 2.28],
    [x + 4, 12.15, z - 2.28], [x - 4, 12.15, z - 2.28]);
  for (const k of [-1, 0, 1]) {
    const h = [.38, .8, .52][k + 1], u = x + k * 1.9;
    B.box(m.paint, 1.88, h, 1.65, u, base + h / 2, z + .65, { color: [green, white, red][k + 1] });
    B.tube(m.steel, [u, 12.25, z - 2.5], [u, 17 + h * 3, z - 2.5], .056, 6, { color: silver });
  }
}

export function monzaPits(B, m, end, P) {
  const title = monzaSign('P O P L A R');
  // Second hospitality tier. An open gallery separates the recessed
  // blue glazing from the thin white canopy and its paired steel ribs.
  const n = 30, pitch = end * 2 / n;
  B.box(m.glass, end * 2, 3.82, 13.2, 0, 11.6, -.86, { uv: .135 });
  B.box(m.clad, end * 2, .71, 15.5, 0, 10.06, .04, { color: silver });
  B.box(m.sheet, end * 2 + 3, .41, 21, 0, 13.92, 1.9, { color: white, rx: -.058 });
  B.box(m.paint, end * 2 + 3, .64, .24, 0, 14.39, 12.42, { color: white });
  B.box(m.glass, end * 2, .84, .09, 0, 10.51, 11, { uv: .16 });
  for (const h of [10.99, 13.48]) B.box(m.steel, end * 2 + .4, .11, .12, 0, h, 11.05, { color: silver });
  for (let k = 0; k <= n; k++) {
    const x = k * pitch - end;
    B.box(m.paint, .28, 4.68, .29, x, 11.91, 10, { color: white });
    B.beam(m.steel, [x, 13.05, 10], [x, 14.4, 12.35], .16, { color: silver });
    B.beam(m.steel, [x, 13.05, 10], [x, 13.71, -7], .18, { color: silver });
    if (k === n) break;
    for (let j = 0; j < 4; j++) {
      const u = x + j * pitch / 4;
      B.box(m.steel, .08, 3.45, .12, u, 11.89, 5.77, { color: ink });
      B.box(m.steel, .056, 1.26, .11, u, 10.43, 11.05, { color: silver });
    }
    if (k % 3 !== 1) {
      const u = x + pitch * .5, v = ((k % 4) + .02) / 4;
      B.quad(m.crowd, [u - 3.9, 9.79, 9.55], [u + 3.9, 9.79, 9.55], [u + 3.9, 11.49, 9.55], [u - 3.9, 11.49, 9.55],
        { uv: [0, v, .48, v + .24], normal: [0, .4, .92] });
    }
    B.box(m.glow, 3.6, .09, .18, x + pitch / 2, 13.95, 11.84, { color: [1.2, 1.14, 1.01] });
  }

  // A taller media suite rises out of the long low roofline. External
  // louvres shade the press windows. Race control anchors the entry end.
  B.box(m.glass, 94, 3.8, 15, 0, 15.91, .8, { uv: .125 });
  B.box(m.sheet, 97, .5, 17.6, 0, 17.92, .7, { color: white });
  for (let i = -46; i <= 46; i += 4) B.box(m.paint, .16, 3.4, .32, i, 16.05, 8.4, { color: white });
  for (let i = 0; i < 3; i++) B.box(m.steel, 94, .09, .7, 0, 17.5 - i * .28, 8.75, { color: silver });
  const x = end + 14;
  B.box(m.clad, 27.96, 18, 16, x, 6, -.5, { color: silver, skip: 'b' });
  for (let i = 0; i < 4; i++) {
    const h = 5.58 + i * 3.96, width = i < 2 ? 27.8 : 30.5;
    B.box(m.paint, width + 1, .52, 19.7, x, h, 1.1, { color: white });
    B.box(m.glass, width, 3.56, 18.9, x, h + 1.98, 1.1, { uv: .14 });
    for (let z = -8; z <= 10; z += 2) B.box(m.steel, .1, 3.56, .12, x + width / 2, h + 1.98, z, { color: ink });
  }
  B.box(m.paint, 32, .59, 21, x, 21.43, 1.1, { color: white });
  B.box(m.clad, 16, 1.56, 10, x, 22.5, -.5, { color: silver });
  for (const dx of [0, 2, 4]) B.tube(m.steel, [x + dx, 23, 0], [x + dx, 31 - dx, 0], .1, 6, { color: silver, r1: .033 });
  B.quad(title, [x + 15.34, 18, 10.54], [x + 15.34, 18, -8.3],
    [x + 15.34, 20.98, -8.3], [x + 15.34, 20.98, 10.54]);
  podio(B, m, x, P, title);
}
