import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { buildStand, flagMesh, getVenue, venueFlush } from '../grandstand.js';
import { lattice, trussZ } from '../furniture.js';
import { buildBrakingBoards } from '../brakingBoards.js';
import { monzaSign } from './boxes.js';
import { buildMonzaPark } from './landscape.js';
import { signage, panelUV } from './perimeter.js';

const white = lin('#eeeeea'), zinc = lin('#adb7be'), steel = lin('#39434c');
const red = lin('#cd1530'), green = lin('#008452'), tricolore = [green, white, red];

// Frames in the park have their front at z=0. The seats, buildings and
// their footprints extend away from the road in the +z direction.
function place(root, clear, name, x, y, h, yaw, len, depth) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, h, -y);
  g.rotation.y = yaw;
  root.add(g);
  const n = Math.ceil(len / 12);
  for (let k = 0; k <= n; k++) {
    const u = (k / n - .5) * len;
    const p = new THREE.Vector3(u, 0, depth / 2).applyEuler(g.rotation).add(g.position);
    clear.push({ x: p.x, y: -p.z, r: depth / 2 + 8 });
    // Keep the front sightline clear of overhanging broadleaf crowns.
    const f = new THREE.Vector3(u, 0, -6).applyEuler(g.rotation).add(g.position);
    clear.push({ x: f.x, y: -f.z, r: 12 });
  }
  return g;
}

// The central tribune has a glazed press gallery, a curved cantilevered
// canopy and a band of Italian colours along its nose. Modelling each
// transverse rib separately keeps the underside open from the cockpit.
function centrale(g, m, title) {
  const B = new Batch(), flags = [];
  const sections = [[-3, 20.2], [2, 19.27], [9, 18.54], [16, 18.27], [22, 18.57]];
  for (let k = 1; k < sections.length; k++) {
    const [a, h0] = sections[k - 1], [b, h1] = sections[k];
    B.quad(m.sheet, [-91, h0, a], [-91, h1, b], [91, h1, b], [91, h0, a],
      { uv: [0, 0, (b - a) / 4, 45], color: white });
    B.box(m.steel, 182, .16, .19, 0, h1 - .16, b, { color: zinc });
  }
  for (let x = -90; x <= 90; x += 10) {
    B.box(m.conc, .78, 22, .84, x, 7, 20.95, { color: zinc, skip: 'b' });
    B.beam(m.steel, [x, 15.8, 21], [x, 19.85, -3], .29, { color: white });
    for (let k = 1; k < sections.length; k++) {
      const [a, h0] = sections[k - 1], [b, h1] = sections[k];
      B.beam(m.steel, [x, h0, a], [x, h1, b], .21, { color: zinc });
      B.beam(m.steel, [x, h0, a], [x, 19.85 - .169 * (b + 3), b], .14, { color: zinc });
      B.box(m.steel, .13, h1 - 19.85 + .169 * (b + 3), .13, x, (h1 + 19.85 - .169 * (b + 3)) / 2, b, { color: zinc });
    }
    if (x % 20 === 0) {
      B.box(m.paint, 3.9, .41, .34, x, 19.19, -1.9, { color: steel });
      B.box(m.glow, 3.62, .22, .24, x, 19.02, -2.02, { rx: -.5, color: [1.8, 1.79, 1.74] });
      B.tube(m.steel, [x, 20, -2.94], [x, 25.5, -2.94], .059, 6, { color: zinc });
      flags.push({ x, y: 25.4, z: -2.94, w: 3.6, h: 2.1, k: 1 });
    }
  }
  B.box(m.paint, 182, .91, .16, 0, 19.92, -3, { color: white });
  tricolore.forEach((color, k) => B.box(m.paint, 60.66, .4, .18, 60.66 * (1 - k), 19.56, -3.1, { color }));
  B.box(m.glass, 70, 4.1, 12, 0, 20.26, 15.8, { uv: .12 });
  B.box(m.paint, 72, .46, 15, 0, 22.33, 15.6, { color: white });
  for (let x = -35; x <= 35; x += 2.5) B.box(m.paint, .13, 3.85, .12, x, 20.35, 9.76, { color: white });
  B.box(m.paint, 42.2, 3.2, .55, 0, 19.64, -3.1, { color: steel });
  B.quad(title, [21, 18.1, -3.4], [-21, 18.1, -3.4], [-21, 21.2, -3.4], [21, 21.2, -3.4]);
  B.flush(g, venueFlush(m));
  g.add(flagMesh(flags, m.flag));
}

// Metres along the lap, side, frontage length, rows, roof. Separate blocks
// follow the changing sightlines through the two chicanes and Parabolica.
const sites = [
  ['Vedano', -445, 1, 94, 18],
  ['Laterale destra C', -342, 1, 100, 19],
  ['Laterale destra B', -235, 1, 103, 21],
  ['Laterale destra A', -136, 1, 86, 21],
  ['Tribuna Centrale', 0, 1, 180, 25, true],
  ['Laterale sinistra', 156, 1, 118, 17],
  ['Piscina', 322, 1, 98, 16],
  ['Alta Velocità A', 465, -1, 96, 19],
  ['Alta Velocità B', 553, -1, 69, 23, true],
  ['Prima Variante A', 539, 1, 108, 22],
  ['Prima Variante B', 730, -1, 81, 19],
  ['Biassono', 814, 1, 100, 14],
  ['Roggia', 1777, -1, 89, 21],
  ['Seconda Variante', 1965, 1, 84, 16],
  ['Lesmo 1', 2262, 1, 74, 14],
  ['Lesmo 2', 2597, 1, 63, 12],
  ['Ingresso Ascari', 3559, -1, 88, 18],
  ['Ascari A', 3692, 1, 62, 18],
  ['Ascari B', 3777, 1, 70, 18],
  ['Uscita Ascari A', 3914, -1, 85, 21],
  ['Uscita Ascari B', 4011, -1, 97, 18],
  ['Parabolica E', 4552, 1, 94, 16],
  ['Parabolica D', 4652, 1, 98, 19],
  ['Parabolica C', 4751, 1, 93, 21],
  ['Parabolica B', 4846, 1, 79, 20],
  ['Parabolica A', 4917, 1, 76, 17, true],
  ['Parabolica interna', 5350, -1, 115, 18],
  ['Podio', 5460, -1, 86, 18],
];

function stands(root, T, m, heightAt, clear, title) {
  sites.forEach(([name, s, side, len, rows, covered = false], k) => {
    const p = T.pit.pos(s, 0), i = p.i;
    const yaw = Math.atan2(T.ty[i], T.tx[i]) + (side > 0 ? Math.PI : 0);
    const main = name === 'Tribuna Centrale';
    // Project the whole stretch of guardrail onto the stand normal.
    // Using only the midpoint would bury the ends in the gravel fans.
    const { wall, shiftX, shiftY } = T.edges[side];
    let setback = wall[i];
    for (let d = -len; d <= len; d += 2) {
      const j = (i + Math.round(d / T.ds) + T.N) % T.N;
      const dx = T.x[j] + (shiftX?.[j] ?? 0) + side * wall[j] * T.nx[j] - p.x;
      const dy = T.y[j] + (shiftY?.[j] ?? 0) + side * wall[j] * T.ny[j] - p.y;
      if (Math.abs(dx * T.tx[i] + dy * T.ty[i]) < len / 2 + 3)
        setback = Math.max(setback, side * (dx * T.nx[i] + dy * T.ny[i]));
    }
    const { x, y } = T.pit.pos(s, side * (setback + 6.8));
    const h = Math.max(p.h - .25, heightAt(x, y).h);
    const g = place(root, clear, name, x, y, h, yaw, len, rows * .8 + 2);
    if (k % 2) g.userData.apexStand = { len };
    const y0 = main ? 2.6 : 2;
    g.add(buildStand(m, { len, rows, rowD: .8, rowH: .46, y0, foot: 6, buriedFoot: true,
      covered: covered && !main, customRoof: main, seed: 1922 + k, seats: 2,
      accent: '#b91c30', accent2: '#eeeeea' }));
    if (main) centrale(g, m, title);

    // Hand-held tricolours amid the crowd, below the roof or front of it.
    const B = new Batch(), flags = [];
    for (let u = 8; u < len - 4; u += 17) {
      const row = (u * 3 + k * 7) % (rows - 6), x = u - len / 2;
      const y = y0 + row * .46, z = row * .8 + .28;
      B.tube(m.steel, [x, y, z], [x, y + 4, z], .037, 5, { color: zinc });
      flags.push({ x, y: y + 4, z, w: 2.9, h: 1.72, k: u % 3 ? 1 : 5 });
    }
    B.flush(g, venueFlush(m));
    g.add(flagMesh(flags, m.flag));
  });
}

// Both faces of the bridges read in the direction of approaching traffic,
// including in the mirrors. Keep the posts outside both catch fences.
function bridges(root, T, m, clear) {
  const ad = new THREE.MeshStandardMaterial({ map: signage(root), vertexColors: true, roughness: .66 });
  for (const s of [262, 1302, 1592, 2050, 2415, 2830, 4165, 4535, 5173]) {
    const { x, y, h, i } = T.pit.pos(s, 0);
    const a = -T.wallL[i] - 2.5, b = T.wallR[i] + 2.5;
    const B = new Batch(), g = new THREE.Group();
    g.name = 'Ponte ' + s;
    g.position.set(x, h, -y);
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);
    for (const z of [a, b]) {
      lattice(B, m.steel, 0, z, 1.65, -.2, 9.65, steel, 2.1);
      B.box(m.conc, 2.6, 5.6, 2.6, 0, -2.06, z, { color: zinc, skip: 'b' });
      clear.push({ x: x - T.nx[i] * z, y: y - T.ny[i] * z, r: 9 });
    }
    trussZ(B, m.steel, 0, 1.88, 6.43, 9.7, a, b, steel, 2.58);
    const [v0, v1] = panelUV(s), repeats = Math.max(1, Math.round((b - a) / 25));
    for (const f of [-1, 1]) {
      const l = f < 0 ? a - 1 : b + 1, r = f < 0 ? b + 1 : a - 1;
      B.quad(ad, [f * 1.1, 6.35, l], [f * 1.1, 6.35, r], [f * 1.1, 9.77, r], [f * 1.1, 9.77, l],
        { uv: [0, v0, repeats, v1] });
      B.box(m.glow, .2, .2, .23, 0, 9.99, f < 0 ? a : b, { color: [1.72, .59, .08] });
    }
    for (const h of [6.37, 9.77]) B.box(m.sheet, 2.25, .13, b - a + 2, 0, h, (a + b) / 2, { color: zinc });
    B.flush(g, venueFlush(m));
    root.add(g);
  }
}

// The shared transporter yard lies just outside the garage wall. A second
// row of hospitality units and the low white marquees face across the yard.
function paddock(root, T, m, heightAt, clear, title) {
  const yaw = Math.atan2(T.ty[0], T.tx[0]);
  for (let s = -186; s < 171; s += 18) {
    const { x, y } = T.pit.pos(s, -53);
    clear.push({ x, y, r: 37 });
  }
  const p = T.pit.pos(-15, -88);
  const club = place(root, clear, 'Paddock', p.x, p.y, heightAt(p.x, p.y).h, yaw, 298, 26);
  const B = new Batch();
  for (let k = -4; k <= 4; k++) {
    const x = k * 33, h = 7.2 + (k % 2) * .8;
    const trim = [steel, red, white, green, zinc][(k + 4) % 5];
    B.box(m.clad, 28, h + 4, 19, x, h / 2 - 2, 11, { color: white, skip: 'b' });
    B.box(m.glass, 28.2, 2.88, 19.65, x, h - 1.55, 10.81, { uv: .16 });
    for (const y of [h - 3.18, h]) B.box(m.paint, 29, .39, 21.8, x, y, 10.65, { color: trim });
    for (const dx of [-13, -7, 7, 13]) B.box(m.steel, .22, h, .22, x + dx, h / 2, .31, { color: zinc });
    for (const dx of [-9, 0, 9]) {
      const apex = [x + dx, h + 3.8, 10];
      const corners = [[-4.5, -7], [4.5, -7], [4.5, 7], [-4.5, 7]].map(([a, b]) => [x + dx + a, h + .18, 10 + b]);
      for (let j = 0; j < 4; j++) B.quad(m.sheet, corners[(j + 1) % 4], corners[j], apex, apex, { color: white });
    }
  }
  B.flush(club, venueFlush(m));

  // North of the garages the terraced hospitality building looks down
  // the pit exit. Its overhanging corner windows also face the grid.
  const q = T.pit.pos(256, -38);
  const lodge = place(root, clear, 'Sala panoramica', q.x, q.y, q.h, yaw, 56, 23);
  B.box(m.clad, 54, 17, 18, 0, 5, 12.8, { color: zinc, skip: 'b' });
  for (let i = 0; i < 3; i++) {
    const h = 4.16 + i * 4.2, w = 57 - 4 * i;
    B.box(m.glass, w, 3.88, 21, 0, h + 1.91, 10.8, { uv: .13 });
    B.box(m.paint, w + 1, .54, 22.9, 0, h, 10.43, { color: white });
    for (let x = -w / 2; x <= w / 2; x += 3) B.box(m.steel, .13, 3.9, .17, x, h + 2, .25, { color: steel });
  }
  B.box(m.sheet, 55, .6, 24, 0, 16.75, 10, { color: white });
  B.quad(title, [17, 13.2, .13], [-17, 13.2, .13], [-17, 16.22, .13], [17, 16.22, .13]);
  B.flush(lodge, venueFlush(m));
}

// Ochre masonry and terracotta roofs amid the park's mature trees.
function cascine(root, T, m, heightAt, clear) {
  const ochre = lin('#e3bc85'), cotto = lin('#ad5538'), shutter = lin('#274236');
  for (const [s, d, len] of [[1425, -62, 22], [2030, 48, 28], [2990, 42, 35], [3026, 55, 16], [5140, 76, 26]]) {
    const { x, y, i } = T.pit.pos(s, d), yaw = Math.atan2(T.ty[i], T.tx[i]) + (d > 0 ? Math.PI : 0);
    const g = place(root, clear, 'Cascina ' + s, x, y, heightAt(x, y).h, yaw, len, 13);
    const B = new Batch(), h = len > 30 ? 10.5 : 7.3;
    B.box(m.paint, len, h + 3, 12, 0, (h - 3) / 2, 6, { color: ochre, skip: 'b' });
    for (const f of [-1, 1]) {
      B.box(m.sheet, len + 1.3, .36, 7.12, 0, h + .99, 6 + f * 3.28, { rx: f * .36, color: cotto, uv: .52 });
      B.quad(m.sheet, [f * len / 2, h, 0], [f * len / 2, h, 12],
        [f * len / 2, h + 2.24, 6], [f * len / 2, h + 2.24, 6], { color: ochre });
      B.box(m.paint, .88, 2.4, .88, f * len / 3, h + 2.2, 5, { color: ochre });
      B.box(m.paint, 1.14, .25, 1.14, f * len / 3, h + 3.52, 5, { color: cotto });
    }
    for (let x = -len / 2 + 2; x < len / 2 - 1; x += 3.94) {
      for (let y = h - 1.93; y > 1; y -= 3.14) {
        B.box(m.glass, 1.27, 1.94, .1, x, y, -.04, { color: steel });
        B.box(m.paint, 1.51, .13, .31, x, y - 1, -.12, { color: white });
        for (const f of [-1, 1]) B.box(m.paint, .57, 1.94, .13, x + f * .99, y, -.07, { color: shutter });
      }
    }
    B.flush(g, venueFlush(m));
  }
}

export function buildMonzaVenue(root, T, heightAt, night) {
  const { mats } = getVenue(root);
  for (const mat of [mats.steel, mats.paint, mats.glow]) mat.userData.noUV = true;
  const clear = [], title = monzaSign('POPLAR PARK AUTODROMO', '#143047');
  stands(root, T, mats, heightAt, clear, title);
  bridges(root, T, mats, clear);
  paddock(root, T, mats, heightAt, clear, title);
  cascine(root, T, mats, heightAt, clear);
  buildMonzaPark(root, T, heightAt, clear);
  buildBrakingBoards(root, T, mats, night);
  return clear;
}
