// Approximate footprints and site alignment after © OpenStreetMap contributors.
// https://www.openstreetmap.org/copyright — domes, bays and heights estimated.
// Local X runs north-east up the side of the Café, +Z south-east towards
// the sea. The plazas of the hotel, Casino and Café share this alignment.
import * as THREE from 'three';
import { crowdStrips } from '../venue_textures.js';
import { Batch, lin } from '../batch.js';
import { ARCH, ROOM, LOGGIA, BRASSERIE, IRON, BALUSTER, CLOCK, HOTEL, CASINO, CAFE, tile, stonework } from './stonework.js';

const cream = lin(0xf2dfbe), shell = lin(0xe7c8a2), gilt = lin(0xcea04a), shadow = lin(0xab8b69);
const slate = lin(0x455360), copper = lin(0x659888), glass = lin(0x446674), iron = lin(0x223235);
const claret = lin(0x8b2631), white = lin(0xf8f0dd);
const pi = Math.PI, sin = Math.sin, cos = Math.cos;
const plazaLevel = 43.85;
export function plazaFrame() {
  return new THREE.Matrix4().makeRotationY(Math.atan2(.8, .6)).setPosition(601, plazaLevel, -1045);
}

export function casinoSquare(root, night) {
  const B = new Batch(), bay = stonework(night);
  const masonry = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const crowd = new THREE.MeshLambertMaterial({
    map: crowdStrips(), alphaTest: .5, side: THREE.DoubleSide, vertexColors: true,
  });
  const polished = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: .78, roughness: .12, color: 0xcbd1d2, vertexColors: true });
  B.setFrame(plazaFrame());
  function box(x, y, z, w, h, d, color, ry = 0) {
    B.box(masonry, w, h, d, x, y, z, { ry, color });
  }
  function bar(a, b, r, color) {
    B.beam(masonry, a, b, r, { color });
  }
  function pole(a, b, r, color, r1 = r, n = 8) {
    B.tube(masonry, a, b, r, n, { color, r1 });
  }
  // Front normal (sin a, 0, cos a). Keep the UVs legible from the street.
  function panel(type, x, y, z, w, h, a) {
    const dx = cos(a) * w * .5, dz = -sin(a) * w * .5;
    B.quad(bay, [x - dx, y, z - dz], [x + dx, y, z + dz],
      [x + dx, y + h, z + dz], [x - dx, y + h, z - dz], { uv: tile(type) });
  }
  function cap(x, y, z, r, n, color) {
    const g = new THREE.CircleGeometry(r, n).rotateX(-pi / 2);
    B.geo(masonry, g, new THREE.Matrix4().makeTranslation(x, y, z), color);
    g.dispose();
  }
  function flag(x, y, z, h) {
    pole([x, y, z], [x, y + h, z], .065, white, .035);
    for (let i = 0; i < 2; i++) {
      const point = (k, j) => [x + k * .82, y + h - .15 - j * .8 - k * .05, z + .25 * sin(k * 2)];
      for (let k = 0; k < 4; k++) B.quad(masonry, point(k, i + 1), point(k + 1, i + 1),
        point(k + 1, i), point(k, i), { color: i ? white : lin(0xcf142b) });
    }
  }
  // Profiles from the sill upward. Each storey may have its own continuous
  // balcony or a narrow projecting string course.
  const hotel = [[5.7, ARCH], [4.8, LOGGIA, BALUSTER], [4, ROOM, IRON], [4, ROOM],
    [4, ROOM, IRON], [4, ROOM], [3.5, ARCH, IRON]];
  // The hotel entrances are at plaza height. Its harbour face exposes two
  // lower levels on the climb from Beau Rivage up to Massenet.
  const lower = [[4.6, ARCH], [4, BRASSERIE]];
  const casino = [[7.1, ARCH], [6, LOGGIA, BALUSTER], [3.6, ROOM]];
  const cafe = [[5.9, BRASSERIE], [5.2, ARCH, IRON], [4.3, ROOM, BALUSTER]];
  function elevation(x, z, a, width, profile, y, dressed, round = false) {
    const count = round ? 1 : Math.max(1, Math.round(width / 4.25)), pitch = width / count;
    const point = (t, v, d) => [x + t * cos(a) + d * sin(a), v, z - t * sin(a) + d * cos(a)];
    let floor = 0;
    for (const [h, kind, balcony] of profile) {
      for (let i = 0; i < count; i++) {
        const u = (i + .5) * pitch - width / 2;
        const alternate = sin(x * 6 + z * 5 + i * 3.9 + floor * 5.6) < .1;
        panel(kind + (alternate ? 4 : 0), ...point(u, y, .02), pitch + .02, h, a);
        if (balcony && dressed) panel(balcony, ...point(u, y + .12, .93), pitch + (round ? .23 : 0), 1.04, a);
        // Groups on the balconies face the racing surface, behind the rails.
        const group = Math.abs(sin(x * 13 + z * 3 - floor * 5.1 + i * 1.6));
        if (balcony && dressed && y > 0 && group > .52) {
          const l = u - pitch * .38, r = u + pitch * .39, v = Math.floor(4 * group) * .25;
          B.quad(crowd, point(l, y + .56, .63), point(r, y + .56, .63),
            point(r, y + 2.04, .63), point(l, y + 2.04, .63),
            { uv: [group, v + .002, group + (r - l) / 20, v + .248] });
        }
        if (dressed && floor < 2 && !round) {
          const t = u - pitch * .5;
          box(...point(t, y + h / 2, .12), .46, h, .44, cream, a);
          box(...point(t, y + h - .48, .2), .75, .29, .73, white, a);
          box(...point(t, y + .55, .2), .68, .9, .63, cream, a);
        }
      }
      if (dressed) {
        const depth = balcony ? 1.1 : .34;
        box(...point(0, y, depth * .45), width + (round ? depth * .31 : .08), .29, depth, cream, a);
        if (balcony) bar(point(-width / 2, y + 1.17, .93), point(width / 2, y + 1.17, .93), .092, balcony === IRON ? iron : cream);
      }
      y += h;
      floor++;
    }
    box(...point(0, y, .27), width + .34, .48, .93, cream, a);
    if (dressed) {
      box(...point(0, y - .44, .14), width + .1, .24, .53, shadow, a);
      for (let i = 0; i < count; i++) box(...point((i + .5) * pitch - width / 2, y - .68, .24), .43, .69, .67, cream, a);
    }
  }
  function wing(x, z, w, d, profile, fronts, bottom = 0) {
    const top = bottom + profile.reduce((sum, [h]) => sum + h, 0);
    // The sea-facing edge of the terrace drops more than 20 metres.
    if (bottom < 1) box(x, bottom - 14, z, w, 28, d, shadow);
    box(x, (top + bottom) / 2, z, w - .14, top - bottom, d - .14, shell);
    for (const [key, a, dx, dz, span] of [['s', 0, 0, d / 2, w], ['n', pi, 0, -d / 2, w],
      ['e', pi / 2, w / 2, 0, d], ['w', -pi / 2, -w / 2, 0, d]]) {
      if (profile === hotel && (key === 's' || key === 'w'))
        elevation(x + dx, z + dz, a, span, lower, bottom - 8.6, false);
      elevation(x + dx, z + dz, a, span, profile, bottom, fronts.includes(key));
    }
    box(x, top + .17, z, w + .25, .36, d + .25, slate);
    return top;
  }
  function rotunda(x, z, r, profile, segments, y = 0) {
    const step = pi * 2 / segments, apothem = r * cos(step / 2);
    const top = y + profile.reduce((sum, [h]) => sum + h, 0);
    if (y < 1) pole([x, y - 24, z], [x, y, z], r, shadow, r, segments);
    for (let i = 0; i < segments; i++) {
      const a = (i + .5) * step;
      if (profile === hotel && z > 45)
        elevation(x + sin(a)*(apothem+.16), z + cos(a)*(apothem+.16), a,
          (r+.16) * 2 * sin(step / 2), lower, y - 8.6, true, true);
      elevation(x + sin(a) * apothem, z + cos(a) * apothem, a, r * 2 * sin(step / 2), profile, y, true, true);
    }
    cap(x, top + .12, z, r + .25, segments, slate);
    return top;
  }
  // Copper cupolas with raised seams, tapered drums and brass finials.
  function cupola(x, y, z, r, color = copper) {
    const section = [[1.1, 0], [1.05, .18], [1, .27], [.97, .58], [.81, .98], [.57, 1.24], [.26, 1.38]];
    for (let j = 0; j < section.length - 1; j++) {
      const [a, h] = section[j], [b, k] = section[j + 1];
      pole([x, y + h * r, z], [x, y + k * r, z], a * r, j === 0 ? cream : color, b * r, 20);
      for (let i = 0; i < 10; i++) {
        const t = i * pi / 5;
        bar([x + a * r * cos(t), y + h * r, z + a * r * sin(t)],
          [x + b * r * cos(t), y + k * r, z + b * r * sin(t)], .105, j === 0 ? cream : gilt);
      }
    }
    pole([x, y + 1.38 * r, z], [x, y + 1.65 * r, z], .28 * r, gilt, .12 * r);
    pole([x, y + 1.65 * r, z], [x, y + 2.15 * r, z], .12 * r, gilt, .01);
  }
  function mansard(x, y, z, w, d, h) {
    const step = Math.min(w * .26, d * .26, h * .7);
    const lo = [], hi = [];
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      lo.push([x + a * w / 2, y, z + b * d / 2]);
      hi.push([x + a * (w / 2 - step), y + h, z + b * (d / 2 - step)]);
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      B.quad(masonry, lo[i], lo[j], hi[j], hi[i], { color: slate });
      bar(lo[i], hi[i], .19, glass);
    }
    box(x, y + h, z, w - 2 * step + .35, .35, d - 2 * step + .35, glass);
  }

  // Hôtel de Paris, including the sea-facing rotunda overlooking Massenet.
  const roof = wing(-70, 8, 77, 74, hotel, 'new');
  mansard(-70, roof + .32, 8, 76, 73, 5.8);
  const roundRoof = rotunda(-73, 51, 20.8, hotel, 30, -.8);
  rotunda(-73, 51, 15.6, [[4.1, BRASSERIE, IRON]], 24, roundRoof + .16);
  const roofCone = new THREE.ConeGeometry(16.2, 1.68, 24);
  B.geo(masonry, roofCone, new THREE.Matrix4().makeTranslation(-73, roundRoof + 5.16, 51), slate);
  roofCone.dispose();
  for (const z of [-17, 28]) {
    const top = rotunda(-35.5, z, 5.7, hotel, 10, .33);
    cupola(-35.5, top + .15, z, 5.5, slate);
  }
  for (let i = 0; i < 10; i++) {
    const z = -21 + i * 6.4;
    box(-33, roof + 2.1, z, 3.4, 3.8, 3.4, shell);
    panel(ARCH, -31.25, roof + .49, z, 3.45, 3.43, pi / 2);
    mansard(-33, roof + 4, z, 3.7, 3.7, 1.48);
  }
  box(-30.55, 4.2, 6, 2.9, .31, 16, glass);
  for (const z of [-1, 13]) pole([-29.32, 0, z], [-29.32, 4.17, z], .115, gilt);
  panel(HOTEL, -29.04, 3.85, 6, 15.4, 1.05, pi / 2);
  flag(-32, roof + 1, 6, 8.4);

  // Opéra and Casino, an asymmetric plan behind a symmetrical clock front.
  B.setFrame(plazaFrame().multiply(new THREE.Matrix4().makeTranslation(2.6, 0, .8)));
  wing(50, 75, 143, 39, casino, 'n');
  wing(2, 80, 46, 49, [[7, ARCH], [7, LOGGIA], [5.5, ARCH]], 'sw', -.24);
  mansard(2, 19.58, 80, 46, 49, 6.8);
  cupola(2, 26.2, 80, 7.2);
  // The south-west return is the driver's first glimpse of the opera
  // house at Massenet. Break up the slate with dormers and two end bays.
  for (let z = 59; z < 104; z += 5.3) {
    box(-20.1, 21.16, z, 2.6, 3.4, 3.25, cream);
    panel(ARCH, -21.43, 19.62, z, 3.2, 3.28, -pi / 2);
    mansard(-20.1, 22.88, z, 3.1, 3.66, 1.24);
  }
  for (const z of [67, 95]) {
    wing(-20.3, z, 5.5, 8.25, [[7, ARCH], [7, LOGGIA, BALUSTER], [6.35, ROOM]], 'w');
    mansard(-20.3, 20.66, z, 6.8, 9, 5.5);
    pole([-20.3, 26, z], [-20.3, 28.4, z], .37, gilt, .018);
  }
  flag(-22.1, 11.7, 80, 8.2);
  for (const dx of [-1, 1]) {
    const x = 1 + dx * 15.1;
    wing(x, 55, 10, 11.5, [[7, ARCH], [6.2, LOGGIA, BALUSTER], [5.1, ARCH]], 'nwe');
    rotunda(x, 55, 4.52, [[4.8, ARCH]], 10, 18.6);
    cupola(x, 23.5, 55, 4.35);
    for (const side of [-1, 1]) {
      const u = x + side * 4.15;
      pole([u, .32, 48.76], [u, 18.23, 48.76], .42, cream);
      for (const v of [.8, 6.8, 12.8, 17.6]) box(u, v, 48.75, 1.26, .68, 1.25, cream);
      pole([u, 18, 49], [u, 20.87, 49], .49, gilt, .03);
    }
    wing(105 + 14 * dx, 75, 11, 40, [[8, ARCH], [6, LOGGIA], [4, ROOM]], 'n');
    mansard(105 + 14 * dx, 18.32, 75, 11, 40, 5);
  }
  wing(1, 53, 20.4, 7, [[7.7, ARCH], [6.1, BRASSERIE]], 'n');
  box(1, 14.2, 49, 21, 1.1, 2.5, cream);
  panel(CASINO, 1, 13.53, 47.67, 12.4, 1.18, pi);
  box(1, 15.93, 49.3, 6.7, 3.4, 2.4, shell);
  panel(CLOCK, 1, 14.9, 47.92, 3.9, 3.9, pi);
  for (const s of [-1, 1]) {
    bar([1 + s * 10.5, 14.5, 48.42], [1 + s * 1.9, 17.68, 48.42], .62, cream);
    bar([1 + s * 10.5, 14.9, 48.42], [1 + s * 1.9, 18.08, 48.42], .16, gilt);
    for (let j = 0; j < 3; j++) {
      const x = 1 + s * (2.9 + j * 2.9);
      pole([x, .35, 48.5], [x, 13.55, 48.5], .39, cream);
      box(x, 12.92, 48.5, 1.15, .63, 1.15, gilt);
      box(x, 1.38, 48.5, 1.13, 2.21, 1.13, cream);
    }
    flag(1 + s * 8, 14.3, 49, 7.8);
  }
  // Red canopy over the steps and a row of brass lanterns.
  for (let i = 0; i < 5; i++) box(1, .09 + .155 * i, 44 + .81 * i, 19 - .4 * i, .18, 1.8, cream);
  B.box(masonry, 14, .37, 5.8, 1, 4.86, 46.03, { color: claret, rx: -.15 });
  for (const s of [-1, 1]) pole([1 + s * 6.5, .16, 43.54], [1 + s * 6.5, 4.5, 43.54], .093, gilt);
  for (let j = 0; j < 6; j++) {
    const x = -9 + j * 4;
    pole([x, 0, 37], [x, 3.76, 37], .1, iron, .065);
    pole([x, 3.76, 37], [x, 4.47, 37], .14, white, .33);
    pole([x, 4.47, 37], [x, 4.81, 37], .39, iron, .015);
  }

  // Café de Paris. Colonnaded restaurant, deep green shop windows, layered
  // terraces and a lighter, set-back glazed restaurant at roof level.
  B.setFrame(plazaFrame());
  wing(69, 5, 58, 51, cafe, 'nwe', -.39);
  rotunda(46, -13.3, 8.1, cafe, 12, -.25);
  wing(65, 3, 41, 36, [[4, BRASSERIE, IRON]], 'wn', 15.52);
  box(65, 19.83, 3, 46, .3, 41, cream);
  box(68, 4.55, -21.62, 54, .37, 2.9, iron);
  panel(CAFE, 69, 4.11, -23.13, 15, 1.4, pi);
  panel(CAFE, 39.18, 4.62, 6.2, 13.5, 1.2, -pi / 2);
  for (const x of [30, 36]) for (let z = -12; z <= 24; z += 6) {
    pole([x, 0, z], [x, 3.33, z], .074, iron);
    pole([x, 2.94, z], [x, 3.75, z], 2.9, white, .13);
    pole([x, 3.75, z], [x, 3.89, z], .4, claret, .01);
    pole([x, .85, z], [x, .91, z], 1, shell, .02);
  }
  const paving = lin(0xdac5ab);
  box(16, -7.03, 25, 53, 14, 63, paving);
  box(23, -7.02, -11, 40, 14, 12, paving);
  box(11, -8.06, 76, 56, 16, 40, paving);
  box(73, -8.08, 38, 58, 16, 24, paving);
  for (let x = -10; x <= 42; x += 4.5) box(x, -.02, 25, .042, .04, 62, shadow);
  for (let z = -6; z <= 54; z += 4.5) box(16, -.025, z, 52, .035, .042, shadow);
  // Sky Mirror and its pool. The tilted, concave face catches the sky.
  for (const [r, h, color] of [[6.6, .32, cream], [6.1, .34, lin(0x619daa)]]) {
    pole([2, -.05, 5], [2, h, 5], r, color, r, 36);
    cap(2, h, 5, r, 36, color);
  }
  box(2, .72, 5, 1.63, 1, 1, iron);
  const disc = new THREE.SphereGeometry(5, 32, 8, 0, 2 * pi, 0, .49);
  B.geo(polished, disc, new THREE.Matrix4().makeRotationX(1.24).setPosition(2, 1.37, .47));
  disc.dispose();
  for (const mesh of B.flush(root, m => ({ cast: m !== crowd }))) mesh.name = 'Place du Casino';
}
