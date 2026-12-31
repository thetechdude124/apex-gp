import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { buildStand, flagMesh, getVenue, venueFlush } from '../grandstand.js';
import { lattice, trussZ } from '../furniture.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';
import { signage, panelUV } from './perimeter.js';

export const santernoLandscape = {
  grass: [85, 113, 49], dry: 0.22, terrain: [75, 101, 50], hills: 30,
  kinds: ['oak', 'beech', 'umbrella', 'cypress'], count: 4400,
  tightForest: true, ground: tosaHill, plant: parkland, town: false, sea: false, fields: 0.73,
  // Mid-May, mid-afternoon CEST. The simulation's +Z points south.
  day: { az: 308, elev: 56, cover: 0.36, soft: 0.14, fogD: 0.00046, sun: 4.38, hemi: 0.56 },
};

const white = lin('#eeeee8'), red = lin('#cf1728'), green = lin('#138454');
const zinc = lin('#939aa0'), dark = lin('#30353c'), blue = lin('#233757');
const frame = (yaw, x, h, y) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, h, -y);

function sign(text, fg, bg) {
  const [c, g] = cnv(1024, 128);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = fg; g.font = 'italic 900 88px Arial'; g.textAlign = 'center';
  g.fillText(text, 512, 96, 951);
  return new THREE.MeshStandardMaterial({ map: canvasTex(c), vertexColors: true, side: THREE.DoubleSide });
}

// The footprint and floor count follow the operator's aerial and terrace
// photos. Frame +X up the straight, +Z into the paddock. The actual team
// garages, timing stands, crews and pit service remain the game's own.
function paddock(root, T, m) {
  const B = new Batch();
  const set = (station, d) => {
    const p = T.pit.pos(station, -d);
    B.setFrame(frame(Math.atan2(T.ty[p.i], T.tx[p.i]), p.x, p.h, p.y));
  };
  // Keep the entire tower, including its stairs, on the museum forecourt
  // upstream of the exit lights. Drivers see open road through the gate.
  set(183, 33);
  const title = sign('MILLRACE', '#ffffff', '#b7192a');
  B.box(m.clad, 18, 25.4, 12, 0, 11.25, 0, { color: dark });
  for (let k = 0; k < 6; k++) {
    const y = 3.25 + k * 3.48;
    B.box(m.glass, 18.45, 2.58, 12.5, 0, y + 1.29, 0, { uv: 0.16 });
    for (let x = -9; x <= 9; x += 1.8) B.box(m.steel, 0.07, 2.62, 0.1, x, y + 1.28, -6.28, { color: zinc });
    B.box(m.paint, 19, 0.94, 12.98, 0, y + 3, 0, { color: white });
    if (k < 3) {
      for (let j = 0; j < 3; j++) B.box(m.paint, 6.3, 0.96, 0.09, 6.3 * (j - 1), y + 3, -6.51, { color: [red, white, green][j] });
    } else {
      B.quad(title, [9.5, y + 2.52, -6.52], [-9.5, y + 2.52, -6.52],
        [-9.5, y + 3.48, -6.52], [9.5, y + 3.48, -6.52]);
    }
  }
  // The three red arches of the Torre dell’Autodromo, external landings
  // and stair flights are visible in silhouette from the grid.
  for (const x of [-7.6, 0, 7.6]) {
    for (const dx of [-1.9, 1.9]) B.tube(m.paint, [x + dx, 0, 6.6], [x + dx, 29.4, 6.6], 0.31, 8, { color: red });
    let prev;
    for (let i = 0; i <= 10; i++) {
      const a = i * Math.PI / 10, p = [x + 1.9 * Math.cos(a), 26.8 + 1.9 * Math.sin(a), 6.6];
      if (prev) B.beam(m.paint, prev, p, 0.48, { color: red });
      prev = p;
    }
  }
  for (let k = 0; k < 7; k++) {
    B.box(m.steel, 18, 0.21, 2.4, 0, k * 3.48, 7.8, { color: dark });
    B.beam(m.steel, [-7, k * 3.48, 7.8], [0, (k + 1) * 3.48, 7.8], 0.22, { t2: 1.7, color: zinc });
  }

  // Checco Costa museum. Triangular red supports, recessed glazing and
  // the low photovoltaic canopy facing the grandstand.
  set(115, 32);
  B.box(m.clad, 99, 12, 20, 0, 4, 0, { color: dark, skip: 'b' });
  B.box(m.glass, 99.2, 5.8, 20.2, 0, 7.4, 0, { uv: 0.09 });
  B.box(m.paint, 103, 0.58, 27, 0, 11, 0, { color: white, rx: -0.085 });
  B.box(m.paint, 99, 0.6, 23, 0, 4, -1.2, { color: red });
  for (let i = -48; i <= 48; i += 8) {
    for (const dx of [-3, 3]) B.beam(m.paint, [i, 4.1, -10.5], [i + dx, 9.9, -12.9], 0.33, { color: red });
    B.box(m.glass, 7.9, 0.2, 26, i, 11.43, 0, { color: blue, rx: -0.085, uv: 0.39 });
    B.tube(m.steel, [i, 11.9, 11], [i, 15.6, 11], 0.055, 6, { color: white });
  }
  const museum = sign('MUSEO  DEL  CIRCUITO', '#ffffff', '#202329');
  B.quad(museum, [25, 2.8, -12.81], [-25, 2.8, -12.81], [-25, 4.1, -12.81], [25, 4.1, -12.81]);
  // Silver media centre and the white race direction block at pit entry.
  set(-54, 32);
  B.box(m.clad, 86, 4.4, 17, 0, 12.4, 0, { color: zinc });
  B.box(m.glass, 86.2, 2.72, 17.3, 0, 12.6, 0, { uv: 0.09 });
  B.box(m.paint, 88, 0.42, 20, 0, 14.7, 0, { color: white });
  set(-255, 31);
  B.box(m.clad, 21, 16, 17, 0, 6, 0, { color: white, skip: 'b' });
  B.box(m.glass, 22, 3.25, 18.6, 0, 12.15, 0, { uv: 0.11 });
  B.box(m.paint, 23, 0.6, 19, 0, 14, 0, { color: white });
  for (const x of [-6, 3, 6]) B.tube(m.steel, [x, 14, 0], [x, 22 + x * 0.4, 0], 0.081, 6, { color: zinc });
  B.flush(root, venueFlush(m));
}

function bridges(root, T, m) {
  const B = new Batch();
  const ad = new THREE.MeshStandardMaterial({ map: signage(root), side: THREE.DoubleSide, vertexColors: true });
  for (const s of [278, 2076, 2990, 3270, 3930, 4628]) {
    const pt = T.pit.pos(s, 0), i = pt.i;
    B.setFrame(frame(Math.atan2(T.ty[i], T.tx[i]), pt.x, pt.h, pt.y));
    const a = -T.wallL[i] - 2, b = T.wallR[i] + 2;
    for (const z of [a, b]) {
      lattice(B, m.steel, 0, z, 1.65, -1, 9, dark, 1.9, 0.12);
      B.box(m.conc, 2.5, 3.5, 2.5, 0, -1.1, z, { color: zinc, skip: 'b' });
    }
    trussZ(B, m.steel, 0, 1.9, 6.63, 9.22, a, b, dark, 2.4, 0.12);
    const [v, w] = panelUV(s);
    for (const x of [-1.1, 1.1]) B.quad(ad, [x, 6.46, a - 1], [x, 6.46, b + 1], [x, 9.44, b + 1], [x, 9.44, a - 1],
      { uv: [0, v, Math.round((b - a + 2) / 23), w] });
    B.box(m.sheet, 2.15, 0.1, b - a + 2, 0, 9.4, (a + b) / 2, { color: zinc });
  }
  B.flush(root, venueFlush(m));
}

// Frame for objects whose front faces the racing surface, including
// objects on the infield. +Z is always away from the spectator rail.
function place(root, T, g, s, d, yaw, rise = 0) {
  const p = T.pit.pos(s, d);
  g.position.set(p.x, p.h + rise, -p.y);
  g.rotation.y = (yaw ?? Math.atan2(T.ty[p.i], T.tx[p.i])) + (d > 0 ? Math.PI : 0);
  root.add(g);
}

function stands(root, T, m) {
  // station, signed setback, length, rows, roof, orientation, base offset
  // At the Tosa hairpin the end stand spans several track normals.
  const tosa = buildStand(m, { len: 96, rows: 17, covered: false, foot: 9, buriedFoot: true, seats: 3, seed: 12 });
  tosa.position.set(-1174, 13, 880);
  root.add(tosa);
  const sites = [
    [143, 19, 146, 16, true, 2.93], [244, 18, 38, 12, true],
    [1143, 26, 92, 12],
    [1830, -24, 89, 14, false, 0.13, 1.4],
    [2885, 59, 96, 14, false, -0.32, 1.5],
    [2966, -29, 68, 15, false, -0.05, 1.4], [3039, -26, 72, 14, false, 0.01, 0.6],
    [3450, -27, 87, 13, false, 0.39],
    [4012, -23, 59, 10, false, 0.42],
    [4740, 42, 90, 12], [4838, 40, 91, 13],
  ];
  sites.forEach(([s, d, len, rows, covered = false, yaw, rise], k) => {
    const g = buildStand(m, { len, rows, covered, seed: 15 + k, seats: 3, foot: 8, buriedFoot: true,
      accent: '#bd2228', accent2: '#e6e6de', customRoof: !covered && k % 2 === 0 });
    g.userData.apexStand = { len };
    place(root, T, g, s, d, yaw, rise);
  });
}

// The open spectator banks, especially the climb away from Rivazza.
// The turf, terraces and crowd rows follow the same slope.
function bank(root, T, m, s, d, length, rows, yaw, rise, grade = 0) {
  const g = new THREE.Group(), B = new Batch(), flags = [], R = rng(s);
  const half = length * 0.5, lawn = lin('#47652c');
  const top = rows * 0.49, depth = rows * 0.97;
  B.quad(m.paint, [-half, 0, 0], [-half, top, depth], [half, top, depth], [half, 0, 0], { color: lawn });
  B.box(m.conc, length, 5, 0.35, 0, -2.5, 0, { color: zinc, skip: 'b' });
  for (const sign of [1, -1]) {
    const a = half * sign, b = a + 9 * sign;
    B.quad(m.sheet, [b, -4, 0], [a, 0, 0], [a, top, depth], [b, -4, depth], { color: lawn });
  }
  B.quad(m.paint, [-half, top, depth], [-half, -5, depth + 19],
    [half, -5, depth + 19], [half, top, depth], { color: lawn });
  for (let i = 0; i < rows; i++) {
    const z = (i + 0.4) * 0.97, h = (i + 0.4) * 0.49;
    for (let x = -half + R() * 3; x < half - 5; x += 19) {
      if (R() < 0.046) continue;
      const b = Math.min(half - 1, x + 17.2 + 1.5 * R());
      const u = R(), v = Math.floor(R() * 4) / 4;
      B.quad(m.crowd, [b, h, z], [x, h, z], [x, h + 1.42, z], [b, h + 1.42, z],
        { uv: [u, v + 0.006, u + (b - x) / 13.5, v + 0.244], normal: [0, 0.5, -0.866] });
      if (R() < 0.12) {
        const y = h + 3.1 + R() * 2;
        B.tube(m.steel, [x, h, z], [x, y, z], 0.038, 5, { color: zinc });
        flags.push({ x, y, z, w: 2.5, h: 1.5, k: R() < 0.8 ? 1 : 5 });
      }
    }
  }
  if (flags.length) g.add(flagMesh(flags, m.flag));
  B.flush(g, venueFlush(m));
  if (grade) {
    const slope = new THREE.Matrix4().makeShear(grade, 0, 0, 0, 0, 0);
    for (const mesh of g.children) mesh.geometry.applyMatrix4(slope);
  }
  place(root, T, g, s, d, yaw, rise);
}

function ferrisWheel(root, T, m) {
  const B = new Batch(), g = new THREE.Group();
  const point = (k, r, z) => [r * Math.cos(k * Math.PI / 14), 23 + r * Math.sin(k * Math.PI / 14), z];
  for (const sign of [-1, 1]) {
    for (const x of [-10, 10]) B.tube(m.paint, [x, -2, sign * 5], [0, 23, sign * 2], 0.54, 8, { color: white });
    for (let k = 0; k < 28; k++) {
      B.tube(m.steel, [0, 23, sign], point(k, 19, sign), 0.078, 5, { color: white });
      for (const r of [18.1, 19]) B.beam(m.paint, point(k, r, sign), point(k + 1, r, sign), 0.21, { color: white });
      B.beam(m.steel, point(k, 18.1, sign), point(k + 1, 19, sign), 0.1, { color: zinc });
    }
  }
  B.tube(m.paint, [0, 23, -2.6], [0, 23, 2.6], 2.2, 18, { color: red });
  for (let k = 0; k < 28; k++) {
    const [x, y] = point(k, 19, 0);
    B.box(m.paint, 2.56, 0.85, 2.3, x, y - 1.59, 0, { color: k % 2 ? red : white });
    B.box(m.glass, 2.38, 1.14, 2.2, x, y - 0.6, 0, { uv: 0.45 });
    B.box(m.paint, 2.65, 0.25, 2.38, x, y, 0, { color: white });
  }
  B.flush(g);
  place(root, T, g, 40, 64, 2.03);
}

export function buildSanternoVenue(root, T, heightAt) {
  const { mats } = getVenue(root);
  for (const mat of [mats.steel, mats.paint, mats.glow]) mat.userData.noUV = true;
  const garages = new THREE.Group();
  paddock(garages, T, mats);
  root.add(garages);
  bridges(root, T, mats);
  stands(root, T, mats);
  bank(root, T, mats, 1262, 44, 122, 13, -1.95, 0.5);
  bank(root, T, mats, 1456, 73, 74, 23, -2.44, 0.4);
  bank(root, T, mats, 1930, -22, 106, 15, 0.13, 0.9, 0.05);
  bank(root, T, mats, 2015, -24, 52, 10, 0.13, 0.8, 0.025);
  bank(root, T, mats, 4403, 18, 128, 22, -2.77, 0.7);
  bank(root, T, mats, 4529, 19, 114, 18, -2.78, 0.9);
  bank(root, T, mats, 4644, 27, 93, 13, -3.07, 0.4);
  ferrisWheel(root, T, mats);
  houses(root, T, mats, heightAt);
  hospitality(root, T, mats);
  return [{ x: -923, y: -667, r: 42 }, { x: -6, y: -32, r: 18 }];
}

// The Santerno bank and Acque Minerali park make a much denser canopy
// than the open crest at Piratella and the houses lining Via dei Colli.
function parkland(T, spots, heightAt, blocked) {
  const R = rng(1979);
  const rows = [
    // start, end, side, first setback from guardrail, spacing, depth in rows, species
    [282, 650, 1, 5, 6.5, 3], [399, 645, -1, 5, 6, 3],
    [662, 1100, 1, 6, 6, 2], [814, 1342, -1, 6, 6, 3],
    [1190, 1290, 1, 6, 11, 1, 'umbrella'], [1488, 1596, -1, 6, 8, 2],
    [1530, 1620, 1, 8, 11, 1, 'cypress'], [1818, 2115, 1, 5, 7, 2],
    [2034, 2226, -1, 9, 12, 1, 'cypress'], [2265, 2332, 1, 7, 7, 2],
    [2430, 2740, 1, 5, 5.5, 3], [2498, 2834, -1, 5, 6.5, 3],
    [2800, 2862, 1, 6, 9, 1, 'umbrella'], [2910, 3280, 1, 5, 10, 2, 'umbrella'],
    [2950, 3266, -1, 6, 6, 3], [3580, 3810, 1, 9, 7, 2],
    [3600, 3950, -1, 6, 7, 2], [3840, 3970, 1, 6, 10, 1, 'umbrella'],
  ];
  // Poplars along the gardens of the houses behind the Rivazza gravel.
  for (const [x, y] of [[770, -20], [746, -5], [774, 6], [766, 30], [753, 57],
    [742, 64], [725, 96], [704, 113], [706, 129], [678, 137], [719, 131],
    [736, 130], [645, 140], [658, 163], [705, 181], [662, 201]]) {
    spots[R() < 0.2 ? 'cypress' : 'oak'].push([x, heightAt(x, y).h - 0.5, -y, 1.1 + R() * 0.5, R() * Math.PI]);
  }
  for (const [a, b, side, pad, step, depth, species] of rows) {
    for (let row = 0; row < depth; row++) {
      for (let s = a + R() * step; s < b; s += step * (0.77 + R() * 0.46)) {
        const i = Math.round(s / T.ds);
        const offset = T.edges[side].wall[i] + pad + row * 8 + R() * 3;
        const kind = species || (R() < 0.46 ? 'oak' : 'beech');
        const scale = 1.05 + 0.54 * R();
        const rot = R() * Math.PI;
        const crown = (kind === 'cypress' ? 2.6 : kind === 'beech' ? 7.6 : 6.4) * scale;
        const d = side * Math.max(offset, T.halfWidth[i] + crown + .6);
        const x = T.x[i] + T.nx[i] * d, y = T.y[i] + T.ny[i] * d;
        if (blocked(x, y)) continue;
        const h = heightAt(x, y);
        if (h.dist < Math.abs(d) - 2) continue; // opposite bank of a bend
        spots[kind].push([x, h.h - 0.5, -y, scale, rot]);
      }
    }
  }
}

// Two and three storey villas above the first Rivazza, with ochre
// plaster, dark shutters and low pitched terracotta tile roofs.
function houses(root, T, m, heightAt) {
  const R = rng(1981), plaster = ['#dab589', '#f4e7c7', '#dfb482', '#e6cbb7'].map(lin);
  const roofs = ['#9f4c30', '#b35938', '#80452b'].map(lin), shutter = lin('#344135');
  const row = [
    [754, -16, 1.27], [759, 17, 1.13], [753, 45, 1.42], [730, 76, 1.13],
    [690, 116, 2.4], [661, 137, 2.6], [690, 154, 2.8], [746, 103, 2.6],
  ];
  for (const [s, d] of [[1250, 57], [1580, 49], [2090, -50], [2125, -52],
    [2270, -69], [2375, 65], [3130, -54], [3180, -48], [3615, 57], [3750, -41]]) {
    const { x, y, i } = T.pit.pos(s, d);
    row.push([x, y, Math.atan2(T.ty[i], T.tx[i]) + (d > 0 ? Math.PI : 0) + (R() - 0.5) * 0.46]);
  }
  for (const [x, y, angle] of row) {
    const g = new THREE.Group(), B = new Batch();
    g.position.set(x, heightAt(x, y).h, -y);
    g.rotation.y = angle;
    const floors = R() < 0.54 ? 3 : 2, h = 3.2 * floors, width = R() < 0.45 ? 12 : 16;
    const color = plaster[Math.floor(R() * plaster.length)], tile = roofs[Math.floor(R() * roofs.length)];
    B.box(m.paint, width, h + 5, 11, 0, (h - 5) / 2, 0, { color, skip: 'b' });
    for (const side of [-1, 1]) {
      B.box(m.sheet, width + 1.2, 0.32, 6.48, 0, h + 0.89, side * 3, { color: tile, rx: side * 0.31, uv: 0.43 });
      const a = [side * width / 2, h, -5.5], b = [a[0], h, 5.5], c = [a[0], h + 1.84, 0];
      B.quad(m.sheet, a, b, c, c, { color });
    }
    B.box(m.paint, 0.8, 2.3, 0.8, 3.5, h + 1.85, 1.8, { color });
    B.box(m.paint, 1, 0.18, 1, 3.5, h + 3, 1.8, { color: tile });
    for (let level = 0; level < floors; level++) {
      const base = level * 3.2 + 1.65;
      for (let u = 2 - width / 2; u < width / 2; u += 4) {
        B.box(m.glass, 1.23, 1.92, 0.1, u, base, -5.5, { color: dark });
        B.box(m.paint, 1.65, 0.14, 0.31, u, base - 1, -5.57, { color: white });
        for (const dx of [-0.92, 0.92]) B.box(m.paint, 0.56, 1.93, 0.13, u + dx, base, -5.53, { color: shutter });
      }
    }
    // The short ends are seen obliquely under braking. Alternate window
    // bays and the characteristic canvas awnings on the upper balconies.
    for (const side of [-1, 1]) {
      for (let k = 0; k < floors; k++) for (const z of [-2.5, 2.5]) {
        const y = k * 3.2 + 1.65;
        B.box(m.glass, 0.12, 1.84, 1.36, side * width / 2, y, z, { color: dark });
        B.box(m.paint, 0.35, 0.12, 1.6, side * (width / 2 + 0.12), y - 0.92, z, { color: white });
      }
    }
    if (R() > 0.35) {
      const cloth = R() < 0.75 ? lin('#40836b') : lin('#bc754e');
      const y = h - 2.8;
      B.box(m.paint, width - 2, 0.18, 1.65, 0, y, -6.24, { color: white });
      B.box(m.paint, width - 2, 0.09, 2.1, 0, y + 2.2, -6.46, { color: cloth, rx: -0.29 });
      B.box(m.steel, width - 2, 0.07, 0.07, 0, y + 1.2, -7, { color: dark });
      for (let u = -width / 2 + 1; u < width / 2; u++) B.box(m.steel, 0.07, 1.2, 0.07, u, y + 0.6, -7, { color: dark });
    }
    B.flush(g);
    root.add(g);
  }
}

function hospitality(root, T, m) {
  const g = new THREE.Group(), B = new Batch();
  for (let i = -3; i <= 3; i++) {
    const x = 9.5 * i;
    B.box(m.paint, 9.4, 7, 8, x, 0.75, 0, { color: white, skip: 'b' });
    B.box(m.glass, 9.3, 2.2, 0.15, x, 2.75, -4);
    const apex = [x, 7.8, 0];
    const corners = [[x - 4.7, 4, -4.6], [x + 4.7, 4, -4.6], [x + 4.7, 4, 4.6], [x - 4.7, 4, 4.6]];
    for (let k = 0; k < 4; k++) B.quad(m.paint, corners[(k + 1) % 4], corners[k], apex, apex, { color: white });
  }
  B.flush(g);
  place(root, T, g, 3540, -31, 0.39);
}

// Between Turn 5 and the climb out of Tosa the two legs run close
// together at different elevations. Blend between the two fences here:
// snapping to the nearer track would leave a 20 m cliff on the hillside.
function tosaHill(T, x, y, h) {
  if (x < -1110 || x > -730 || y > -490 || y < -817) return h;
  const smooth = THREE.MathUtils.smoothstep;
  const fence = (a, b) => {
    let best = Infinity, level = 0;
    for (let i = Math.round(a / T.ds); i * T.ds < b; i += 3) {
      const d = Math.hypot(x - T.x[i] - T.nx[i] * T.wallL[i], y - T.y[i] - T.ny[i] * T.wallL[i]);
      if (d < best) { best = d; level = T.h[i]; }
    }
    return [best, level];
  };
  const [low, base] = fence(1150, 1700), [high, top] = fence(1770, 2240);
  const blend = smooth(x, -1110, -1020) * smooth(-x, 730, 850) * smooth(-y, 490, 610)
    * smooth(y, -817, -785) * smooth(Math.min(low, high), 7, 32);
  return h + blend * (base + (top - base) * smooth(low / (low + high), 0, 1) - h);
}
