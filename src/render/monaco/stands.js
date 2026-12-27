// The temporary tribunes use short, separately aligned sections on the
// curved quays. Local X runs down each bank, +Z from the track to the back.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { getVenue, buildStand, venueFlush } from '../grandstand.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';

// ID, centre of front row (east, north), base above sea, heading, span,
// rows, optional first terrace height, optional steel platform on piles.
const stands = [
  ['A1', 103, 770, 4, -88, 40, 12],
  ['B', 565, 1064, 44, -70, 34, 15],
  ['C', 854, 1216, 15, 105, 29, 10, 1.8, 1],
  ['K1', 153, 728, 2.8, -114, 34, 15, 2.4],
  ['K2', 141, 694, 2.7, -104, 34, 14, 2.4],
  ['K3', 135.6, 660, 2.7, -96, 33, 13, 2.4],
  ['K4', 134.6, 623, 2.7, -89, 38, 11, 2.4],
  ['K5', 140, 595, 2.7, -56, 19, 10, 2.4],
  ['L', 160, 569, 2.7, -54, 31, 16, 2.1],
  ['N', 248, 581, 2.1, 100, 38, 19, 2.1, 1],
  ['O', 257, 533, 2.1, 100, 54, 19, 2.1, 1],
  ['P', 266, 483, 2.1, 100, 42, 19, 2.1, 1],
  ['T1', 196, 408, 2.6, 106, 37, 20, 2.9, 1],
  ['T2', 211, 370, 2.6, 115, 38, 21, 2.9, 1],
  ['T3', 236, 336, 2.6, 138, 33, 18, 2.9, 1],
  ['V', 212, 328, 2.7, -51, 27, 9],
  ['X1', 150, 331, 3.1, 303, 27, 6],
  ['X2', 171, 300, 3.1, 310, 36, 6],
];

const red = lin('#d4203d'), pearl = lin('#fff8e9'), iron = lin('#383c47');
const zinc = lin('#a1a4a9'), soot = lin('#21252e');
const rad = Math.PI / 180;
const frame = (x, y, h, a) => new THREE.Matrix4().makeRotationY(a * rad).setPosition(x, h, -y);

// Small sector identifiers at the entrances. The same atlas carries the
// lettering for the restaurant fascia so the terrace can share a draw.
function lettering() {
  const [c, g] = cnv(1024, 512);
  g.fillStyle = '#e8e3d6'; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#b6082c'; g.fillRect(0, 0, 1024, 384);
  g.textAlign = 'center';
  for (let i = 0; i < stands.length; i++) {
    const x = i % 8 * 128, y = Math.floor(i / 8) * 128;
    g.strokeStyle = g.fillStyle = '#fff9f1';
    g.lineWidth = 3;
    g.strokeRect(x + 6, y + 6, 116, 116);
    g.font = 'bold 16px sans-serif'; g.fillText('TRIBUNE', x + 64, y + 35);
    g.font = 'bold 68px sans-serif'; g.fillText(stands[i][0], x + 64, y + 101);
  }
  g.fillStyle = '#25222a'; g.fillRect(0, 384, 1024, 128);
  g.fillStyle = '#fbeacc'; g.font = 'bold 90px serif';
  g.fillText('L A   R A S C A S S E', 512, 474);
  return new THREE.MeshStandardMaterial({ vertexColors: true, map: canvasTex(c) });
}

function bank(B, m, labels, spec, k) {
  const [id, x, y, h, heading, len, rows, y0 = 1.65, piles] = spec;
  const half = len / 2, depth = rows * .8, top = y0 + rows * .51;
  B.setFrame(frame(x, y, h, heading));
  const stand = buildStand(m, {
    len, rows, rowD: .8, rowH: .51, y0, foot: piles ? .15 : 2.5,
    covered: false, customRoof: true, seed: k + 11, seats: 0, accent: '#bc1931',
  });
  for (const mesh of stand.children) {
    B.geo(mesh.material, mesh.geometry);
    mesh.geometry.dispose();
  }

  if (piles) {
    // The N, O and P banks stand on the pontoon across the swimming
    // pool basin. A steel deck ties the piles to transverse I-beams.
    B.box(m.steel, len + .5, .34, depth + 1.4, 0, -.18, depth * .5, { color: iron });
    B.box(m.steel, len + .5, .09, depth + 1.46, 0, -.12, depth * .5, { color: zinc });
    for (let x = -half + .6; x < half; x += 4.8) {
      B.box(m.steel, .3, .38, depth + 1.2, x, -.49, depth * .5, { color: iron });
      for (const z of [0, depth]) {
        B.tube(m.steel, [x, -h - .4, z], [x, -.58, z], .26, 6, { color: iron });
        if (x + 4.8 < half) B.beam(m.steel, [x, -h, z], [x + 4.8, -.5, z], .17, { color: zinc });
      }
    }
  }

  const u = k % 8 / 8, v = .75 - Math.floor(k / 8) / 4;
  const uv = [u + .001, v + .002, u + .124, v + .248];
  for (const sign of [-1, 1]) {
    const centre = sign * (half - .88);
    B.quad(labels, [centre + .69, y0 - 1.5, -.34], [centre - .69, y0 - 1.5, -.34],
      [centre - .69, y0 - .12, -.34], [centre + .69, y0 - .12, -.34], { uv });
  }
  // Diagonal bracing, rails, and red-and-white pennants make the
  // temporary tribunes legible from behind, particularly from pit exit.
  const back = depth + .52, bays = Math.round(len / 5);
  for (let i = 0; i <= bays; i++) {
    const x = (i / bays - .5) * len;
    B.box(m.steel, .09, top + 2.15, .1, x, top / 2 + 1.02, back, { color: zinc });
    if (i < bays) {
      const x1 = x + len / bays;
      B.beam(m.steel, [x, .2, back], [x1, top + 1.1, back], .092, { color: zinc });
      B.beam(m.steel, [x1, .2, back], [x, top + 1.1, back], .092, { color: zinc });
    }
  }
  for (const y of [top + 1.62, top + 2.11]) B.box(m.steel, len, .064, .07, 0, y, back, { color: zinc });
  // Only the upper seats of T have shade over them. The lower rows
  // look across the track towards the garages without a roof in view.
  if (id.startsWith('T')) {
    const front = depth - 7.6, eaves = top + 3.2;
    for (let i = 0; i <= bays; i++) {
      const x = (i / bays - .5) * len;
      B.box(m.steel, .19, 4.2, .21, x, eaves - 2.56, back, { color: zinc });
      B.beam(m.steel, [x, eaves - 1.58, back], [x, eaves - .2, front + .9], .14, { color: iron });
      B.beam(m.steel, [x, eaves - .61, back], [x, eaves - .1, front], .12, { color: zinc });
    }
    B.quad(m.sheet, [-half, eaves - .5, back], [half, eaves - .5, back],
      [half, eaves, front], [-half, eaves, front], { color: pearl, uv: [0, 0, len / 5, 2] });
    B.box(m.paint, len, .38, .13, 0, eaves - .09, front, { color: pearl });
    B.box(m.paint, len, .095, .15, 0, eaves - .17, front, { color: red });
  }
  for (let x = -half + 1; x < half - 2; x += 14) {
    const y = top + 5.7;
    B.tube(m.steel, [x, top + .7, back], [x, y + .13, back], .049, 5, { color: zinc });
    for (let i = 0; i < 6; i++) {
      const flag = (t, v) => [x + .37 * t, y - v - .048 * t, back + .18 * Math.sin(1.25 * t) + v * .087];
      for (const j of [0, 1]) {
        const t = j * .74;
        B.quad(m.sheet, flag(i, t), flag(i + 1, t), flag(i + 1, t + .74), flag(i, t + .74), { color: j ? pearl : red });
      }
    }
  }
}

// The climb and the harbour straight run almost side by side, separated
// vertically by as much as 25 m. Continue the upper street on a masonry
// ledge beyond the Armco. The lower buildings mask much of its face.
function beauRivage(B, m, T) {
  const [canvas, g] = cnv(512, 512), R = rng(748);
  g.fillStyle = '#6d665b'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 16; y++) for (let x = -y % 2 * 32; x < 512; x += 64) {
    const shade = Math.floor(152 + R() * 58);
    g.fillStyle = 'rgb(' + shade + ',' + (shade - 8) + ',' + (shade - 20) + ')';
    g.fillRect(x, y * 32, 62, 30);
    g.fillStyle = '#fff4df74'; g.fillRect(x, y * 32, 62, 2);
  }
  for (let i = 0; i < 4500; i++) {
    g.fillStyle = R() < .5 ? '#66523731' : '#fff6e524';
    g.fillRect(R() * 512, R() * 512, 2 + R() * 4, 1 + R() * 3);
  }
  const stone = new THREE.MeshLambertMaterial({ map: canvasTex(canvas, { repeat: true }), vertexColors: true });
  const start = Math.round(272 / T.ds), end = Math.round(584 / T.ds);
  const pale = lin('#ded5c5'), kerb = lin('#a7a49b');
  const p = (i, dh = 0, out = 0) => {
    const d = T.wallR[i] + 2.3 + out;
    return [T.x[i] - d * T.nx[i], T.h[i] + dh, -T.y[i] + d * T.ny[i]];
  };
  B.setFrame();
  for (let i = start; i < end; i++) {
    const j = i + 1, a = p(i), b = p(j);
    const c = p(i, 1 - T.h[i]), d = p(j, 1 - T.h[j]);
    B.quad(stone, c, d, b, a, { uv: [i * .33, 0, j * .33, T.h[i] / 6],
      colors: [iron, iron, pale, pale] });
    B.quad(m.conc, a, b, p(j, -.05, -2.1), p(i, -.05, -2.1), { color: kerb });
    B.beam(m.conc, p(i, -.26), p(j, -.26), .66, { color: pale });
    B.beam(m.steel, p(i, .85, -.1), p(j, .85, -.1), .068, { color: iron });
    B.beam(m.steel, p(i, .41, -.1), p(j, .41, -.1), .045, { color: iron });
    B.beam(m.steel, p(i, 0, -.1), p(i, .86, -.1), .068, { color: iron });
    if (i % 4 === 0) {
      B.beam(m.conc, p(i, -.57), c, .46, { color: kerb });
      B.box(m.conc, .75, .42, .71, a[0], a[1] - .64, a[2], { color: pale });
    }
  }
}

// La Rascasse sits in the narrow strip between the braking zone, the
// return road and pit entry. Its glazed nose follows the right-hand bend.
function rascasse(B, m, labels, night) {
  B.setFrame(frame(254.5, 283.6, 2.66, 12));
  const brass = lin('#b6905f'), teak = lin('#a37350'), cream = lin('#f5edd6');
  const light = night ? m.glow : m.paint;
  const glow = night ? [1.6, 1.15, .71] : cream;
  const glass = lin('#63828d');
  // Closed central stair core and entrance steps below the western terrace.
  B.box(m.conc, 21.1, 2.5, 10.6, -2.5, -.91, 0, { color: pearl });
  B.box(m.paint, 20.8, .13, 10.4, -2.5, .405, 0, { color: teak });
  B.box(m.glass, 18, 3.5, 8.6, -1, 2.1, 0, { uv: .28 });
  B.box(m.clad, 4.5, 6.9, 6.8, -7.46, 3.68, 0, { color: pearl });
  B.box(m.glass, 13, 2.7, 5.5, 1.5, 5.2, 0, { uv: .36 });
  B.box(m.paint, 20.8, .38, 10.46, -2.5, 3.76, 0, { color: cream });
  B.box(m.paint, 18.4, .21, 9.92, -1.2, 6.84, 0, { color: cream, botColor: iron });
  B.box(m.steel, 18.5, .12, 10, -1.2, 6.76, 0, { color: brass });
  B.box(m.clad, 3.4, .87, 1.85, -7.4, 7.46, 0, { color: zinc });
  for (let x = -8.8; x < -6; x += .2) B.box(m.steel, .09, .5, .08, x, 7.5, .94, { color: iron });
  for (let x = -13.4; x < -13; x += .2)
    B.box(m.conc, .28, 1.3, 6.5, x, -.44 + (x + 13.4) * .57, 0, { color: pearl });

  for (const side of [-1, 1]) {
    for (let x = -12.6; x < 8.1; x += 2.28) {
      B.box(m.steel, .13, 3.15, .14, x, 2.03, side * 4.75, { color: iron });
      B.box(m.steel, .08, 1.13, .08, x, 4.5, side * 5.06, { color: iron });
      if (x > -10) {
        B.box(m.steel, .115, 2.74, .115, x, 5.32, side * 4.77, { color: pearl });
        B.box(light, .64, .08, .25, x + .61, 6.68, side * 3.9, { color: glow });
      }
    }
    B.box(m.steel, 20.72, .078, .078, -2.4, 5.04, side * 5.06, { color: iron });
    B.box(m.paint, 20.72, .71, .055, -2.4, 4.37, side * 5.06, { color: glass });
    B.box(m.sheet, 18.6, .17, 1.35, -1.3, 3.33, side * 4.91, { color: red, rx: side * .23 });
    B.box(m.paint, 18.6, .2, .06, -1.3, 3.11, side * 5.55, { color: red });
    B.box(m.paint, 10.3, 1.23, .22, -2, 6.55, side * 5.1, { color: soot });
    const a = -2 - side * 5, b = -2 + side * 5, z = side * 5.22;
    B.quad(labels, [a, 5.95, z], [b, 5.95, z], [b, 7.15, z], [a, 7.15, z], { uv: [.003, .003, .997, .246] });
    // Spectators under the overhang. The two faces use different rows.
    const v = side > 0 ? .25 : .5;
    B.quad(m.crowd, [-2 - side * 9.9, 4.35, side * 4.44], [-2 + side * 9.9, 4.35, side * 4.44],
      [-2 + side * 9.9, 5.6, side * 4.44], [-2 - side * 9.9, 5.6, side * 4.44],
      { uv: [0, v + .004, 1.24, v + .246] });
  }

  const corner = (i, h, r) => [8 + r * Math.sin(i * Math.PI / 12), h, -r * Math.cos(i * Math.PI / 12)];
  for (let i = 0; i < 12; i++) {
    const j = i + 1;
    const face = (mat, h0, h1, r, color, v = 1) => B.quad(mat,
      corner(j, h0, r), corner(i, h0, r), corner(i, h1, r), corner(j, h1, r),
      { color, uv: [j / 12, .004, i / 12, v - .004] });
    face(m.conc, -1.6, .47, 5.3, pearl);
    face(m.glass, .47, 3.6, 4.3);
    face(m.paint, 3.52, 3.95, 5.23, cream);
    face(m.paint, 4, 4.75, 5.05, glass);
    face(m.crowd, 4.36, 5.63, 4.41, pearl, .25);
    face(m.paint, 6.65, 6.94, 4.96, cream);
    B.beam(m.steel, corner(i, 5.01, 5.06), corner(j, 5.01, 5.06), .095, { color: iron });
    for (const [h, r, color] of [[.47, 5.3, teak], [3.95, 5.23, pearl], [6.94, 4.96, cream]]) {
      const hub = [8, h, 0];
      B.quad(m.paint, corner(j, h, r), corner(i, h, r), hub, hub, { color });
    }
    if (!(i % 2)) B.beam(m.steel, corner(i, .45, 4.73), corner(i, 6.81, 4.73), .105, { color: iron });
  }
}

export function buildStands(root, T, night) {
  const B = new Batch(), { mats } = getVenue(root), labels = lettering();
  stands.forEach((spec, i) => bank(B, mats, labels, spec, i));
  beauRivage(B, mats, T);
  rascasse(B, mats, labels, night);
  B.flush(root, venueFlush(mats));
}
