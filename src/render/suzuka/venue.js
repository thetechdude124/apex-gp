import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { buildStand, flagMesh, getVenue, venueFlush } from '../grandstand.js';
import { buildBrakingBoards } from '../brakingBoards.js';
import { terrainGrid } from '../hallbergLandscape.js';
import { lattice, trussZ } from '../furniture.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { mergeStatic } from '../merge.js';
import { boards, bridge, cutting, panel } from './road.js';
import { grounds } from './grounds.js';
import { amusementPark } from './park.js';

export { buildCrossingRoad } from './road.js';

const white = lin('#f4f4ef'), zinc = lin('#b0bcc2'), ink = lin('#203041'), red = lin('#d01a36');

export const kitsune = {
  grass: [95, 130, 63], terrain: [73, 105, 49], dry: .25, hills: 38, fields: .36,
  kinds: ['oak', 'pine', 'beech'], count: 4300, treeCell: 560, town: false,
  // Keep the dense foreground. Thin distant hill silhouettes and use
  // the planted belts below in place of a second row of random trees.
  keepTree: ({ dist }, rotation) => dist < 170 || rotation < 3.8,
  day: { elev: 49, az: 135, sun: 4.25, hemi: .88, env: 1.32, fogD: .00053, cover: .24 },
  // Four foreground groups around the crossover can drop out of the
  // mirrors independently. The outer forest uses the regular grid.
  treeSections: (x, z) => (x < -930 ? 0 : 1) + (z < -119 ? 0 : 2),
  terrainGrid, cutting, treeBelts,
};

// The woodland follows the west loop, opening up along the farm fields
// and the east grandstands. Keep a service path between trunks and fence.
function treeBelts(T, spots, heightAt, blocked) {
  const random = rng(1962);
  for (const [a, b, side, rows] of [
    [560, 860, 1, 2], [1210, 1610, 1, 2], [1760, 2160, 1, 2],
    [2360, 2560, 1, 3], [2590, 2970, -1, 2], [3000, 3460, 1, 4],
    [3190, 3370, -1, 2], [3420, 3790, -1, 3], [3880, 4470, -1, 4],
    [3830, 4540, 1, 2], [4710, 5010, 1, 2], [4790, 4990, -1, 2],
  ]) for (let row = 0; row < rows; row++) {
    for (let s = a; s < b; s += 6 + random() * 6) {
      const i = Math.round(s / T.ds), d = side * (T.edges[side].wall[i] + 10 + row * 9 + random() * 6);
      const x = T.x[i] + d * T.nx[i], y = T.y[i] + d * T.ny[i];
      const { h, dist, wl } = heightAt(x, y);
      if (dist < wl + 6 || blocked(x, y)) continue;
      const kind = random() < .38 ? 'pine' : random() < .65 ? 'oak' : 'beech';
      spots[kind].push([x, h - .55, -y, .89 + random() * .62, random() * Math.PI]);
    }
  }
}

// Staggered stands, in blocks that follow the outside of the circuit.
// Station, side, frontage, rows. The V seats have a deep suspended roof.
const sites = [
  ['Q1', 5105, 1, 67, 23], ['Q2', 5182, 1, 78, 25], ['R', 5260, 1, 67, 18],
  ['S', 5354, 1, 78, 18], ['V1', -270, 1, 76, 28], ['V2', -168, 1, 124, 32],
  ['V3', -43, 1, 124, 32], ['A1', 97, 1, 115, 17], ['A2', 210, 1, 100, 13],
  ['B1', 430, 1, 85, 14], ['B2', 552, 1, 86, 22], ['C1', 662, 1, 92, 25],
  ['C2', 763, 1, 89, 23], ['D', 881, -1, 64, 13], ['E', 1150, -1, 70, 12],
  ['G', 1490, -1, 80, 14], ['I', 2595, -1, 62, 14], ['J', 2675, -1, 51, 12],
  ['L', 3495, -1, 78, 12], ['M', 3640, -1, 64, 10], ['O', 4500, -1, 96, 11],
];

// Cantilevered white roof. Ribs, tension rods and the front lighting rail
// are visible through the windscreen. Alternating roof bays carry flags.
function canopy(g, m, len, rows, ad) {
  const B = new Batch(), flags = [], half = len / 2, depth = rows * .8;
  const h = 7.2 + rows * .46;
  const profile = [[-2, h + 2.8], [5, h + 1.45], [17, h + .3], [depth + 2, h]];
  const ribs = Math.round(len / 10);
  for (let j = 1; j < profile.length; j++) {
    const [a, y] = profile[j - 1], [b, z] = profile[j];
    B.quad(m.sheet, [-half, y, a], [-half, z, b], [half, z, b], [half, y, a],
      { color: white, uv: [0, 0, (b - a) / 3, len / 3] });
    B.box(m.steel, len, .24, .27, 0, z - .17, b, { color: zinc });
  }
  for (let j = 0; j <= ribs; j++) {
    const x = (j / ribs - .5) * (len - .6);
    B.box(m.conc, .82, h + 6, .92, x, h / 2 - 3, depth + 1.5, { color: zinc, skip: 'b' });
    B.beam(m.steel, [x, h - 2.7, depth + 1.5], [x, h + 2.6, -2], .31, { color: white });
    for (let k = 1; k < profile.length; k++) {
      const [a, y] = profile[k - 1], [b, z] = profile[k];
      B.beam(m.steel, [x, y, a], [x, z, b], .23, { color: white });
      B.beam(m.steel, [x, y, a], [x, h + 2.6 - 5.3 * (b + 2) / (depth + 3.5), b], .15, { color: zinc });
    }
    B.box(m.paint, 2.8, .54, .44, x, h + 1.85, -1.7, { color: ink });
    B.box(m.glow, 2.6, .35, .15, x, h + 1.8, -1.95, { rx: -.4, color: [1.5, 1.48, 1.4] });
    if (j % 2) {
      B.tube(m.steel, [x, h + 3, -2], [x, h + 8, -2], .06, 5, { color: zinc });
      flags.push({ x, y: h + 8, z: -2, w: 3.6, h: 2.1, k: 0 });
    }
  }
  B.box(m.paint, len, 1.3, .35, 0, h + 2.8, -2, { color: white });
  B.box(m.paint, len, .25, .42, 0, h + 2.23, -2, { color: red });
  B.quad(ad, [half, h + 2.4, -2.21], [-half, h + 2.4, -2.21], [-half, h + 3.42, -2.21],
    [half, h + 3.42, -2.21], panel(0, Math.round(len / 10)));
  B.flush(g, venueFlush(m));
  g.add(flagMesh(flags, m.flag));
}

function terraces(root, T, m, ad, clear) {
  // Join static seats and structures by material in each spectator area.
  // Preserve individual moving flags. No per-seat scene graph or update.
  const blocks = new Map();
  sites.forEach(([name, s, side, len, rows], k) => {
    const p = T.pit.pos(s, 0), i = p.i, wall = T.edges[side].wall;
    let offset = wall[i];
    // Screen the full frontage against the local gravel fan.
    for (let delta = -len; delta <= len; delta += 2) {
      const j = (i + T.N + Math.round(delta / T.ds)) % T.N;
      const x = T.x[j] + side * wall[j] * T.nx[j] - p.x, y = T.y[j] + side * wall[j] * T.ny[j] - p.y;
      if (Math.abs(T.tx[i] * x + T.ty[i] * y) < len / 2 + 3)
        offset = Math.max(offset, side * (T.nx[i] * x + T.ny[i] * y));
    }
    const main = name.startsWith('V'), g = new THREE.Group(), pad = offset + (main ? 5.6 : 8);
    const base = T.pit.pos(s, side * pad);
    g.position.set(base.x, p.h + .65, -base.y);
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]) + (side > 0 ? Math.PI : 0);
    g.rotation.z = -side * Math.atan(T.grade[i]);
    g.name = name;
    g.add(buildStand(m, { len, rows, seed: 56 + k, covered: false, customRoof: main,
      rowD: .8, rowH: .46, foot: 7, y0: main ? 3 : 1.6, buriedFoot: true,
      accent: '#d82139', accent2: '#f7f7f7', seats: main ? 0 : 3 }));
    if (main) canopy(g, m, len, rows, ad);
    for (let u = -len / 2; u <= len / 2; u += 10) {
      const d = side * (pad + rows * .4);
      clear.push({ x: p.x + u * T.tx[i] + d * T.nx[i], y: p.y + u * T.ty[i] + d * T.ny[i], r: rows * .4 + 8 });
    }
    const section = ['QRS', 'V', 'A', 'BC', 'DE', 'G', 'IJ', 'LM', 'O'].find(block => block.includes(name[0]));
    if (!blocks.has(section)) blocks.set(section, new THREE.Group());
    blocks.get(section).add(g);
  });
  for (const [letter, block] of blocks) {
    block.name = 'Tribune ' + letter;
    if (block.children.length > 1) mergeStatic(block);
    root.add(block);
  }
}

function gantries(root, T, m, ad, clear) {
  const B = new Batch();
  for (const [s, row] of [[-300, 6], [260, 1], [739, 4], [1580, 0], [1882, 3],
    [2370, 7], [2820, 4], [3390, 1], [4140, 2], [4930, 5]]) {
    const { x, y, h, i } = T.pit.pos(s, 0);
    const a = -T.wallL[i] - 2, b = s < 0 ? T.pit.wallD : T.wallR[i] + 2;
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i])).setPosition(x, h, -y));
    for (const z of [a, b]) {
      lattice(B, m.steel, 0, z, 1.24, -.2, 9.52, ink, 2.1);
      B.box(m.conc, 1.9, 4.6, 2, 0, -1.89, z, { color: zinc, skip: 'b' });
      clear.push({ x: x - z * T.nx[i], y: y - z * T.ny[i], r: 7 });
    }
    trussZ(B, m.steel, 0, 1.6, 6.41, 9.38, a, b, zinc, 3.5);
    const uv = panel(row, Math.max(1, Math.round((b - a) / 25)));
    for (const sign of [-1, 1]) {
      const l = sign < 0 ? a - .9 : b + .9, r = sign < 0 ? b + .9 : a - .9, u = sign * .9;
      B.quad(ad, [u, 6.35, l], [u, 6.35, r], [u, 9.54, r], [u, 9.54, l], uv);
      B.box(m.paint, 1.83, 3.19, .17, 0, 7.94, l, { color: ink });
    }
    for (const y of [6.36, 9.54]) B.box(m.sheet, 1.84, .12, b - a + 2, 0, y, (a + b) / 2, { color: zinc });
  }
  B.flush(root, venueFlush(m));
}

export function buildCrossingVenue(root, T, heightAt, night) {
  const { mats: m } = getVenue(root);
  for (const mat of [m.steel, m.paint, m.glow]) mat.userData.noUV = true;
  const clear = [], ad = new THREE.MeshStandardMaterial({ map: boards(root), vertexColors: true, roughness: .65 });
  // Keep the shared flag atlas unmodified for all other circuits.
  const [c, g] = cnv(512, 64);
  g.drawImage(m.flag.map.image, 0, 0);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#cf143d'; g.beginPath(); g.ellipse(32, 32, 11.5, 18.6, 0, 0, 2 * Math.PI); g.fill();
  m.flag.map = canvasTex(c);
  const at = T.pit.pos(2250, 0);
  clear.push({ x: at.x, y: at.y, r: 46 });
  for (let s = -320; s <= 50; s += 20) {
    const p = T.pit.pos(s, -54);
    clear.push({ x: p.x, y: p.y, r: 37 });
  }
  bridge(root, T, m, ad);
  terraces(root, T, m, ad, clear);
  gantries(root, T, m, ad, clear);
  amusementPark(root, T, m, ad, heightAt, clear);
  grounds(root, T, m, ad, heightAt, clear);
  buildBrakingBoards(root, T, m, night);
  return clear;
}
