import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { venueFlush } from '../grandstand.js';
import { panel } from './road.js';

const scarlet = lin('#e12736'), ivory = lin('#f9f4e9'), navy = lin('#163047');
const zinc = lin('#aab6b9'), aqua = lin('#00a5ab');

// The wheel stands on the high side of the last corner. Two lattices
// straddle the passenger cabins. Spokes alternate between both hubs.
export function amusementPark(root, T, m, ad, heightAt, clear) {
  const p = T.pit.pos(-365, 89);
  const g = new THREE.Group(), B = new Batch();
  g.name = 'Sun wheel';
  g.position.set(p.x, heightAt(p.x, p.y).h, -p.y);
  g.rotation.y = -.58;
  root.add(g);
  const h = 39, n = 48;
  const polar = (i, r, z) => [r * Math.cos(i * 2 * Math.PI / n), h + r * Math.sin(i * 2 * Math.PI / n), z];
  const cabins = ['#dc1e37', '#ed5a25', '#ffbd29', '#149e84', '#2978c5', '#964790'].map(lin);
  for (const side of [-1, 1]) {
    const z = side * 2;
    for (const x of [-16, 16]) {
      const a = [x, 0, 6.3 * side], b = [0, h, 4 * side];
      B.box(m.conc, 5, 8, 5, x, -2.5, a[2], { color: zinc, skip: 'b' });
      B.tube(m.paint, a, b, 1.04, 8, { color: ivory, r1: .67 });
      B.beam(m.paint, [0, 5.2, a[2]], [x * .71, 11.3, 5.6 * side], .45, { color: scarlet });
    }
    B.beam(m.paint, [-14.2, 5.2, 6 * side], [14.2, 5.2, 6 * side], .6, { color: ivory });
    for (let k = 0; k < n; k++) {
      const color = Math.floor(k / 4) % 2 ? ivory : scarlet;
      const rim = polar(k, 33, z), mid = polar(k + .5, 30.5, z);
      for (const r of [30.5, 33]) B.beam(m.paint, polar(k, r, z), polar(k + 1, r, z), .38, { color });
      for (const i of [k, k + 1]) B.beam(m.paint, polar(i, 33, z), mid, .2, { color });
      B.beam(m.paint, polar(k - 4, 2.4, 3 * side), mid, .16, { color: k % 3 ? scarlet : ivory });
      B.beam(m.paint, polar(k + 5, 3.6, 2.8 * side), mid, .11, { color: scarlet });
      B.box(m.glow, .33, .33, .33, ...rim, { color: k % 3 ? [2, .2, .06] : [2, 1.85, 1.38] });
    }
    // Hub medallion, held proud of the bearings.
    const face = new THREE.CircleGeometry(4.9, 28);
    const pose = new THREE.Matrix4().makeRotationY(side < 0 ? Math.PI : 0).setPosition(0, h, side * 5.4);
    B.geo(m.paint, face, pose, ivory);
    pose.scale(new THREE.Vector3(.66, .66, 1)).setPosition(0, h, side * 5.42);
    B.geo(m.paint, face, pose, scarlet);
  }
  B.tube(m.steel, [0, h, -5.3], [0, h, 5.3], 3.8, 18, { color: navy });
  for (let k = 0; k < n; k++) {
    const [x, y] = polar(k, 33, 0), color = cabins[Math.floor(k / 4) % cabins.length];
    B.beam(m.steel, [x, y, -2], [x, y, 2], .23, { color: zinc });
    B.box(m.paint, .25, .64, .3, x, y - .36, 0, { color: navy });
    B.box(m.paint, 2.18, .32, 2.7, x, y - .82, 0, { color });
    B.box(m.glass, 1.94, 1.28, 2.44, x, y - 1.59, 0, { color: lin('#85a6ca'), skip: 'tb' });
    B.box(m.paint, 2, .85, 2.5, x, y - 2.61, 0, { color });
  }
  B.box(m.clad, 30, 9, 10, 0, -2, 0, { color: ivory, skip: 'b' });
  B.box(m.sheet, 34, .6, 11, 0, 2.64, 0, { color: scarlet });
  B.quad(ad, [-12, -.2, 5.04], [12, -.2, 5.04], [12, 2.4, 5.04], [-12, 2.4, 5.04], panel(6));
  // Low switchbacks of the adjacent ride behind the grandstand.
  const path = new THREE.CatmullRomCurve3([
    [-24, 5, -20], [-52, 8, -24], [-51, 14, -53], [-12, 19, -62],
    [40, 8, -32], [68, 6, -14], [80, 14, -34], [44, 22, -51], [4, 9, -31],
  ].map(a => new THREE.Vector3(...a)), true);
  for (let i = 0; i < 96; i++) {
    const a = path.getPoint(i / 96), b = path.getPoint((i + 1) / 96);
    const rail = (p, y) => [p.x, p.y + y, p.z];
    B.beam(m.paint, rail(a, 0), rail(b, 0), .68, { color: aqua });
    B.beam(m.steel, rail(a, .85), rail(b, .85), .17, { color: ivory });
    B.beam(m.steel, rail(a, 0), rail(a, .85), .12, { color: zinc });
    if (i % 3 === 0) B.beam(m.paint, [a.x, -9, a.z], rail(a, 0), .49, { color: ivory });
  }
  // Fine spokes have very little shadow coverage at track distance.
  B.flush(g, mat => ({ ...venueFlush(m)(mat), cast: false }));
  clear.push({ x: p.x, y: p.y, r: 62 });
}
