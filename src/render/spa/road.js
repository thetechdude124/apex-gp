import * as THREE from 'three';
import { BED_X, BED_Y, blockHeight, FLUTE, KERB_X, SURF } from '../../sim/spa/spaSurface.js';
import { VALLEY } from './spaValley.js';
import { camberY } from '../ribbons.js';
import * as TX from '../textures.js';
import { gravelSurface, grassSurface, runoffSurface } from '../surface.js';

export function valleySample(x, z, cover = false) {
  const u = THREE.MathUtils.clamp(x / 40 + 30, 0, 59.999);
  const v = THREE.MathUtils.clamp(z / 40 + 30, 0, 59.999);
  const col = Math.floor(u), row = Math.floor(v), index = col + row * 61;
  const value = i => cover ? (VALLEY[i] & 7) / 7 : (VALLEY[i] >> 3) * 2;
  const along = i => THREE.MathUtils.lerp(value(i), value(i + 1), u - col);
  return THREE.MathUtils.lerp(along(index), along(index + 61), v - row);
}

const red = 2,
  yellow = 3,
  turquoise = 4,
  bare = 0;
// prettier-ignore
const fans = [
  {side:-1,colours:[red,bare,red,yellow],keys:[[116,0,0],[142,0,5],[175,0,7],[193,0,14],[212,0,5],[244,0,0]]},
  {side:1,colours:[turquoise],keys:[[132,0,0],[185,0,4],[194,0,4],[201,0,0]]},
  {side:1,colours:[yellow,bare,red],keys:[[231,0,0],[254,1.6,6],[270,4,0]]},
  {side:-1,colours:[red,bare,red,red,bare,yellow,yellow,bare,yellow],
    keys:[[1521,0,0],[1540,.05,10],[1566,.1,17],[1592,1.7,19],[1617,.3,17],[1635,0,10],[1665,0,0]]},
  {side:-1,colours:[turquoise],
    keys:[[1660,13,0],[1704,7,6],[1742,4,10],[1804,0,10],[1850,0,6],[1895,0,0]]},
  {side:1,colours:[yellow,bare,yellow,red,red,bare,red],
    keys:[[1699,0,0],[1732,0,7],[1766,.4,12],[1820,0,14],[1862,.25,11],[1904,.25,4],[1958,0,0]]},
];

function paintFan(i, fan, start, end, nextStart, nextEnd, band) {
  const { keys, colours } = fan;
  let k = 1;
  while (keys[k][0] <= i) k++;
  const [s, inner, width] = keys[k - 1],
    [t, outer, span] = keys[k];
  function boundary(row, f, a, b) {
    const u = (row - s) / (t - s);
    return Math.min(b, a + inner + (outer - inner) * u + f * (width + (span - width) * u));
  }
  let a = start,
    b = nextStart;
  for (let n = 0; n <= colours.length; n++) {
    const c = boundary(i, n / colours.length, start, end),
      d = boundary(i + 1, n / colours.length, nextStart, nextEnd);
    if (c > a || d > b) band(a, c, b, d, n ? colours[n - 1] : 0);
    a = c;
    b = d;
  }
  if (a < end || b < nextEnd) band(a, end, b, nextEnd, 0);
}
// Each profile row follows the metre survey. The first-to-third diagonal is
// the same one used by SpaSurface.facet when a wheel crosses a tapered block.
export function buildSpaRoad(root, T, asp, sc) {
  const spa = T.spa, book = spa.t;
  const run = runoffSurface(asp), gravel = gravelSurface(TX.gravel());
  const verge = grassSurface(TX.mowedGrass(sc.grass, sc.dry), { base: sc.grass, dry: sc.dry });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74 });
  const colors = [0x868686, 0xdcded6, 0xcb281e, 0xf3c12b, 0x368b85].map(c => new THREE.Color(c));
  const batches = new Map();
  function strip(mat, color, rows, cols, point, flip = false) {
    if (!batches.has(mat)) batches.set(mat, { pos: [], uv: [], rgb: [], idx: [] });
    const { pos, uv, rgb, idx } = batches.get(mat);
    const base = pos.length / 3, w = cols.length;
    for (const r of rows) for (const c of cols) {
      const p = point(r, c);
      pos.push(p.x, p.y, p.z);
      uv.push(p.x / 7, p.z / 7);
      if (mat === paint) colors[color].toArray(rgb, rgb.length);
    }
    for (let r = 1; r < rows.length; r++) for (let k = 1; k < w; k++) {
      const a = base + (r - 1) * w + k - 1, b = a + 1, c = b + w, d = a + w;
      if (flip) idx.push(a, c, b, a, d, c);
      else idx.push(a, b, c, a, c, d);
    }
  }
  for (const side of [-1, 1]) {
    const p = side < 0 ? spa.left : spa.right;
    for (let i = 0; i < book.n; i++) {
      const j = book.wrap(i + 1), next = p.runoff[i] === p.runoff[j] ? j : i;
      const pos = (f, offset, lift = 0) => {
        const d = -side * offset;
        const u = book.wrap(i + f - 560) / T.ds, k = Math.floor(u), l = (k + 1) % T.N;
        const mix = (a, b) => a + (b - a) * (u - k);
        return new THREE.Vector3(mix(T.x[k] + d*T.nx[k], T.x[l] + d*T.nx[l]),
          mix(T.h[k] + camberY(T, k, d), T.h[l] + camberY(T, l, d)) + lift,
          -mix(T.y[k] + d*T.ny[k], T.y[l] + d*T.ny[l]));
      };
      const kerb = p.kerb[i] + p.kerb[j] > 0;
      if (kerb) strip(paint, 2 + (Math.floor(i / 2) % 2), FLUTE, KERB_X, (f, u) => {
        const mix = a => a[i] + (a[j] - a[i]) * f;
        return pos(f, mix(book.halfWidth) + u * mix(p.kerb), blockHeight(p.shape[i], u, f) * mix(p.ramp));
      }, side < 0);
      const start = book.halfWidth[i] + p.kerb[i], end = book.halfWidth[j] + p.kerb[j];
      const band = (a, b, c, d, color, mat = color ? paint : run) => {
        strip(mat, color, [0, 1], [0, 1], (f, k) => pos(f, f ? (k ? d : c) : (k ? b : a)), side < 0);
      };
      const asphalt = p.runoff[i] === SURF.ASPHALT;
      const a = p.paved[i], b = p.paved[next];
      let from = asphalt ? p.bar[i] : a, to = asphalt ? p.bar[j] : b;
      const fan = fans.find(z => z.side === side && i >= z.keys[0][0] && i < z.keys.at(-1)[0]);
      if (fan) paintFan(i, fan, start, from, end, to, band);
      else band(start, from, end, to, 0);
      if (p.runoff[i] === SURF.GRAVEL) {
        from = p.gravelEnd[i]; to = p.gravelEnd[next];
        strip(gravel, 0, [0, 1], BED_X, (f, u) =>
          pos(f, f ? b + (to - b) * u : a + (from - a) * u, BED_Y[BED_X.indexOf(u)] * p.bedScale(f ? j : i)), side < 0);
      }
      band(from, p.bar[i] + .5, to, p.bar[j] + .5, 0, verge);
    }
  }
  const exit = spa.exit;
  for (let s = exit.start; s < exit.join; s++) {
    const w = exit.width;
    strip(run, 0, [s, s+1], [-w, 0, w], (r, d) => exit.point(r, d));
    for (const side of [-1, 1]) {
      const h = side > 0 ? 1.05 : .13, d = side * w;
      const profile = [[d, -2], [d, h], [d + side*.32, h], [d + side*.32, -2]];
      strip(paint, 0, [s, s+1], profile, (r, [x, y]) => {
        const p = exit.point(r, x); p.y += y; return p;
      }, side < 0);
    }
  }
  for (const [mat, batch] of batches) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(batch.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
    if (mat === paint) g.setAttribute('color', new THREE.Float32BufferAttribute(batch.rgb, 3));
    g.setIndex(batch.idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return { run, gravel, verge, kerb: paint };
}
