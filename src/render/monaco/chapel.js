// Sainte Dévote, in the ravine above Turn 1. The nave follows the long
// axis of OSM way 94399398. Local +Z faces downhill towards the harbour.
import * as THREE from 'three';
import { lin } from '../batch.js';

export function chapel(B, trim, ground) {
  const site = new THREE.Matrix4().makeRotationY(Math.atan2(11, 9))
    .setPosition(85.5, ground.height(85.5, 827.5) + 1.1, -827.5);
  B.setFrame(site);
  const plaster = lin(0xf2d4a5), cream = lin(0xffefd2), stone = lin(0xc8ae92);
  const clay = lin(0xad573d), ridge = lin(0xcc7752), wood = lin(0x59342b);
  const bronze = lin(0xb88b54), glass = lin(0x284253), iron = lin(0x3b3834);
  function box(x, h, z, w, height, d, color, rz = 0) {
    B.box(trim, w, height, d, x, h, z, { color, rz });
  }
  function beam(a, b, w, color) {
    B.beam(trim, a, b, w, { color });
  }
  function cross(x, y, z, size) {
    box(x, y + size / 2, z, .14, size, .14, iron);
    box(x, y + size * .65, z, size * .62, .14, .14, iron);
  }
  function arch(x, sill, z, w, height, color) {
    const r = w / 2, y = sill + height - r;
    box(x, (y + sill) / 2, z, w, y - sill, .15, color);
    for (const s of [-1, 1]) box(x + s * r, (y + sill) / 2, z + .1, .19, y - sill, .2, cream);
    const pt = a => [x + r * Math.cos(a), y + r * Math.sin(a), z + .075];
    const c = [x, y, z + .075];
    for (let j = 0; j < 10; j++) {
      const a = pt(j * Math.PI / 10), b = pt((j + 1) * Math.PI / 10);
      B.quad(trim, c, a, b, b, { color });
      beam(a, b, .2, cream);
    }
    box(x, y + r, z + .13, .26, .39, .23, stone);
  }

  // Broad stone stair below the door, with the aisles stepping down on
  // either side of the tall, clay-tiled central roof.
  box(0, -3.25, -10, 15.8, 6.5, 24, stone);
  for (let i = 0; i < 11; ++i) box(0, -2.2 - .11 * i, 2.2 + .4 * i, 7 + .28 * i, 4.35 - .22 * i, .45, stone);
  box(0, 4.72, -12, 8.1, 9.45, 24, plaster);
  for (const s of [-1, 1]) {
    box(s * 5.52, 3.23, -12.05, 3.56, 6.46, 23.7, plaster);
    box(s * 5.56, 6.22, -12, 4.63, .35, 24.8, clay, -.44 * s);
    box(s * 2.21, 10.78, -12, 5.36, .38, 25.28, clay, -.59 * s);
    beam([0, 12.36, .55], [s * 4.47, 9.37, .55], .45, cream);
    beam([s * 3.72, 7.29, .35], [s * 7.64, 5.44, .35], .37, cream);
    box(s * 3.67, 4.73, .13, .65, 9.46, .63, cream);
    box(s * 3.67, 1, .17, .93, 2, .81, stone);
    box(s * 3.67, 9, .17, 1, .39, .85, stone);
    arch(s * 5.52, 1.7, -.12, 1.37, 2.9, glass);
    box(s * 5.52, 2.98, .03, .074, 2.65, .09, bronze);
    box(s * 5.52, 3.45, .03, 1.31, .08, .09, bronze);
    B.setFrame(site.clone().multiply(new THREE.Matrix4().makeRotationY(s * Math.PI / 2)));
    for (let j = 0; j < 5; j++) {
      const x = s * (2.4 + j * 4.58);
      arch(x, 2.23, 7.34, 1.49, 2.53, glass);
      box(x + 2.17, 2.72, 7.36, .48, 5.44, .54, cream);
    }
    B.setFrame(site);
  }
  const peak = [0, 12.42, .21];
  B.quad(trim, [-4.05, 9.43, .21], [4.05, 9.43, .21], peak, peak, { color: plaster });
  box(0, 12.31, -12, .36, .34, 25.3, ridge);
  cross(0, 12.41, .49, 1.78);
  arch(0, .05, .16, 3.22, 4.95, wood);
  box(0, 1.92, .26, .1, 3.77, .09, iron);
  for (const y of [1, 2.8]) box(0, y, .27, 3.16, .12, .1, iron);
  box(0, 5.56, .22, 7.84, .33, .66, cream);
  // Rose window with a stone surround, spokes and central gold boss.
  for (const [r, z, tone] of [[1.62, .19, cream], [1.37, .25, glass], [.32, .42, bronze]]) {
    const disc = new THREE.CircleGeometry(r, 24);
    B.geo(trim, disc, new THREE.Matrix4().makeTranslation(0, 7.81, z), tone);
  }
  for (let i = 0; i < 6; i++) box(0, 7.81, .33, 2.85, .088, .12, cream, i * Math.PI / 6);

  // Bell tower at the upper end of the nave. Its recessed arches face all
  // four streets. The bell and clapper stand proud of the dark recess.
  const tower = site.clone().multiply(new THREE.Matrix4().makeTranslation(-3.4, 0, -23.6));
  B.setFrame(tower);
  box(0, 9.63, 0, 4.68, 19.26, 4.68, plaster);
  for (const h of [10.9, 14.55, 18.93, 19.4]) box(0, h, 0, 5.15, .34, 5.15, cream);
  for (let i = 0; i < 4; i++) {
    B.setFrame(tower.clone().multiply(new THREE.Matrix4().makeRotationY(i * Math.PI / 2)));
    arch(0, 15, 2.39, 2.47, 3.52, iron);
    B.tube(trim, [0, 15.84, 2.59], [0, 17.4, 2.59], .86, 10, { color: bronze, r1: .32 });
    box(0, 15.71, 2.59, .28, .47, .3, bronze);
    box(-2.1, 16.75, 2.33, .31, 4.15, .26, cream);
    const apex = [0, 23.8, 0];
    B.quad(trim, [-2.67, 19.52, 2.67], [2.67, 19.52, 2.67], apex, apex, { color: clay });
    beam([-2.67, 19.52, 2.67], apex, .18, ridge);
  }
  cross(0, 23.67, 0, 2.31);
  B.setFrame();
}
