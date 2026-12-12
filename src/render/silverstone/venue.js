// Northamptonshire airfield. The building frames below use local x along
// the frontage, y up, +z back from the first row towards the concourse.
import * as THREE from 'three';
import { buildAirfield, paintAirfield, airfieldGround } from './airfield.js';
import { Batch, lin } from '../batch.js';
import { buildStand, getVenue, venueFlush } from '../grandstand.js';
import { lattice, trussZ } from '../furniture.js';
import { sign, silverstoneSign } from './perimeter.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';

export const silverstoneScenery = {
  grass: [100, 114, 69], terrain: [98, 110, 68], dry: 0.46, hills: 7,
  ground: airfieldGround, paintTerrain: paintAirfield,
  entryGround(T, x, y, h, i, lat, distance, k) {
    const bp = T.pit.bypass;
    // The grass between Club and the shortcut is a continuous fitted
    // surface. Keep the coarse grid underneath it, including at the crest.
    const left = (x - bp.x[k]) * bp.nx[k] + (y - bp.y[k]) * bp.ny[k];
    if (i >= bp.first && i < bp.last && lat < 0 && left > 9) return Math.min(h, bp.h[k]) - 1;
    return THREE.MathUtils.lerp(bp.h[k] - .14, h, THREE.MathUtils.smoothstep(distance, 12, 32));
  },
  // Only the wooded perimeter has trees. Leave the old airfield open.
  kinds: ['oak', 'beech'], count: 0, treeBelts, fields: 0.85, town: false,
};
// July afternoon sun in a frame rotated ~37° east of north. The weather
// system still owns overcast, rain, and explicit session overrides.
export const summerLight = {
  elev: 49, az: -15, sun: 4.15, hemi: 0.64, shadowR: 2.1,
  cover: 0.51, soft: 0.1, fogD: 0.00037, zen: [0.084, 0.208, 0.436],
  hor: [0.59, 0.69, 0.79], fog: [0.61, 0.69, 0.78],
};

const white = lin('#e8e9e8'), metal = lin('#a0aab4'), charcoal = lin('#282e35');
const navy = lin('#122c4c');
const rad = Math.PI / 180;

// Front centre, yaw, length and seat count in rows. The large stands
// around Club, Copse and Stowe turn in separate, straight sections.
const stands = [
  ['Hamilton South', -41, -135, 269, 115, 23],
  ['Hamilton North', -22, 28, 270, 65, 14, false],
  ['Abbey A', -33, 110, 270, 76, 17, false],
  ['Abbey B', -73, 208, 249, 119, 21],
  ['Farm', 86, 279, 42, 73, 20],
  ['Farm Curve', 169, 312, 21, 82, 18],
  ['Village A', 129, 496, 230, 126, 18, false],
  ['Village B', 170, 635, 249, 88, 16, false],
  ['Village C', 202, 722, 245, 85, 21],
  ['Aintree', 206, 863, 194, 88, 17, false],
  ['Brooklands', -359, 915, 211, 115, 20],
  ['Luffield', -504, 697, 280, 150, 22],
  ['Luffield Corner', -415, 572, 346, 111, 17],
  ['Woodcote A', -517, 847, 267, 113, 19],
  ['Woodcote B', -495, 954, 244, 96, 21],
  ['National Pits', -392, 1090, 222, 173, 21],
  ['Copse A', -167, 1304, 220, 63, 21],
  ['Copse B', -98, 1367, 209, 70, 21],
  ['Copse C', -24, 1383, 170, 64, 17],
  ['Copse D', 52, 1344, 142, 70, 16, false],
  ['Maggots', 198, 1010, -53, 101, 15, false],
  ['Becketts', 586, 796, 134, 208, 25],
  ['Chapel', 663, 564, 56, 119, 16, false],
  ['Stowe A', 729, -219, 95, 82, 17, false],
  ['Stowe B', 733, -313, 76, 80, 17, false],
  ['Stowe C', 684, -397, 36, 94, 17, false],
  ['Vale', 258, -180, 164, 111, 16],
  ['Club A', 77, -359, 354, 79, 22],
  ['Club B', 3, -311, 318, 83, 24],
  ['Club C', -40, -244, 278, 65, 24],
];

function frame(root, name, x, y, h, yaw) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, h, -y);
  g.rotation.y = yaw * rad;
  root.add(g);
  return g;
}

export function buildSilverstoneVenue(root, T, heightAt) {
  const mats = getVenue(root).mats;
  for (const mat of [mats.steel, mats.paint, mats.glow]) mat.userData.noUV = true;
  const clear = [{ x: -48, y: 0, r: 70 }, { x: 270, y: 367, r: 204 },
    { x: 172, y: 148, r: 116 }, { x: 395, y: -44, r: 142 }, { x: -187, y: 641, r: 80 }];
  homeFlags(mats);
  hotel(root, T, mats);
  nationalPits(root, mats, clear);
  bridges(root, T, mats);
  trackside(root, mats, heightAt);
  buildAirfield(root, mats, heightAt);
  for (const [name, x, y, yaw, len, rows, covered = true] of stands) {
    const h = heightAt(x, y).h, seed = rows + len;
    const g = frame(root, name + ' Grandstand', x, y, h, yaw);
    g.userData.apexStand = { len };
    g.add(buildStand(mats, { len, rows, y0: 2.3, rowD: 0.8, foot: 8, buriedFoot: true, seed, covered,
      accent: '#184768', accent2: '#b9c1c6', seats: 1, fill: covered ? 0.96 : 0.84 }));
    for (let dx = -len / 2; dx <= len / 2; dx += 12) {
      const p = new THREE.Vector3(dx, 0, 9).applyEuler(g.rotation).add(g.position);
      clear.push({ x: p.x, y: -p.z, r: 17 });
    }
  }
  return clear;
}

function hotel(root, T, m) {
  const B = new Batch(), g = frame(root, 'Hilton Garden Inn', -43, 2, T.h[0] - 0.45, -90);
  const taupe = lin('#baa993');
  B.box(m.clad, 104, 23.4, 17, 0, 10.1, 8.5, { color: charcoal, skip: 'b' });
  B.box(m.glass, 103, 5.3, 15, 0, 2.65, 7.2, { uv: 0.14 });
  B.box(m.glass, 11, 21.7, 17.2, 1, 11, 8, { color: metal, uv: 0.16 });
  for (let x = -49; x <= 49; x += 7) {
    for (const sign of [-1, 1]) B.beam(m.steel, [x, -0.5, -1.2], [x + sign * 1.7, 6.4, -2], 0.38, { color: white });
  }
  for (const x of [-28, 29]) {
    B.box(m.clad, 44, 14.6, 1.6, x, 14.15, -0.72, { color: taupe });
    for (let j = 0; j < 4; j++) {
      const y = 8.75 + 3.48 * j;
      for (let col = 0; col < 11; col++) {
        const u = x + (col - 5) * 4;
        B.box(m.glass, 2.9, 2.36, 0.21, u, y, -1.54, { uv: 0.28 });
        B.box(m.steel, 0.06, 2.36, 0.08, u + 0.62, y, -1.69, { color: charcoal });
      }
      B.box(m.paint, 44.5, 0.32, 1.15, x, y - 1.44, -1.42, { color: white });
    }
  }
  B.box(m.paint, 105, 1.35, 2.3, 0, 6, -1.05, { color: charcoal });
  B.box(m.sheet, 106, 0.38, 20.5, 0, 22.3, 6.6, { color: white });
  for (let x = -48; x <= 50; x += 7) {
    B.box(m.steel, 0.36, 0.29, 8.4, x, 22.5, -1.8, { color: white, rx: 0.13 });
  }
  B.flush(g, venueFlush(m));

  const walk = frame(root, 'Hamilton Straight footbridge', 0, -18, T.h[0], 90);
  B.box(m.glass, 3.4, 3.25, 69, 0, 12.1, -9.5, { uv: 0.2, color: metal });
  for (const y of [10.35, 13.85]) B.box(m.paint, 4.3, 0.45, 69, 0, y, -9.5, { color: white });
  for (let z = -43; z < 25; z += 2) {
    B.box(m.steel, 3.56, 3.48, 0.13, 0, 12.1, z, { color: white });
    for (const x of [-1.82, 1.82]) {
      if ((z + 43) % 4 === 0) B.beam(m.steel, [x, 10.5, z], [x, 13.7, z + 4], 0.17, { color: white });
    }
  }
  for (const z of [-17, T.pit.wallD + .45]) {
    B.box(m.conc, 1.65, 14, 1.4, 0, 4, z, { color: metal, skip: 'b' });
    for (const k of [-1, 1]) B.beam(m.steel, [0, 7, z], [0, 10.4, z + k * 4], 0.44, { color: white });
  }
  B.flush(walk, venueFlush(m));
}

// Retained pit complex on the National circuit. Recessed shutters below
// the continuous hospitality deck, with timing windows facing Woodcote.
function nationalPits(root, m, clear) {
  const B = new Batch(), g = frame(root, 'National pits', -236, 1130, 8.65, 41.3);
  g.rotation.z = Math.atan(0.0074);
  B.box(m.clad, 318, 8, 16, 0, 2, 8.1, { color: metal, skip: 'b' });
  B.box(m.conc, 318, 0.4, 12, 0, -0.32, -5.9, { color: metal });
  B.box(m.glass, 317, 2.55, 13, 0, 7.28, 6, { uv: 0.16 });
  for (const y of [5.8, 8.7]) B.box(m.paint, 320, 0.44, 18, 0, y, 5.1, { color: white });
  B.box(m.paint, 320, 0.65, 0.22, 0, 5.62, -4, { color: navy });
  for (let x = -155; x <= 155; x += 6.2) {
    B.box(m.sheet, 5.62, 4.55, 0.23, x, 2.15, 0, { color: charcoal });
    B.box(m.steel, 0.23, 5.8, 0.28, x + 3.1, 2.8, -0.32, { color: white });
    B.box(m.paint, 0.16, 2.9, 0.2, x, 7.3, -0.6, { color: white });
    if (x % 3 < 0.8) B.box(m.clad, 3, 0.89, 2, x, 9.35, 9, { color: metal });
  }
  B.box(m.clad, 20, 15, 18, -124, 5.8, 7, { color: metal, skip: 'b' });
  for (const y of [9.8, 13.7]) {
    B.box(m.glass, 22, 3.1, 19, -124, y, 5, { uv: 0.17 });
    B.box(m.paint, 24, 0.56, 21, -124, y + 1.8, 5, { color: white });
  }
  for (const x of [-131, -119]) B.tube(m.steel, [x, 15.6, 5], [x, 21, 5], 0.085, 6, { color: metal });
  B.flush(g, venueFlush(m));
  for (let x = -150; x <= 150; x += 15) {
    const u = new THREE.Vector3(x, 0, 7).applyEuler(g.rotation).add(g.position);
    clear.push({ x: u.x, y: -u.z, r: 19 });
  }
}

function bridges(root, T, m) {
  const B = new Batch();
  const panel = map => new THREE.MeshStandardMaterial({ map, vertexColors: true });
  const venue = panel(silverstoneSign(root)), race = panel(sign('BRITISH GP', '#103d73'));
  for (const [s, banner, foot] of [[616, race], [1540, venue], [2660, venue],
    [3280, race], [4361, venue, true], [4700, race], [5176, venue]]) {
    const i = Math.round(s / T.ds);
    const g = frame(root, foot ? 'Hangar Bridge' : 'Gantry ' + s,
      T.x[i], T.y[i], T.h[i], Math.atan2(T.ty[i], T.tx[i]) / rad);
    const a = -T.wallL[i] - 2, b = T.wallR[i] + 2;
    for (const z of [a, b]) lattice(B, m.steel, 0, z, 1.45, -2, 8.4, metal);
    trussZ(B, m.steel, 0, foot ? 3.2 : 1.4, 6.2, 8.4, a, b, charcoal);
    const x = foot ? -1.75 : -0.83;
    B.quad(banner, [x, 6.12, a], [x, 6.12, b], [x, 8.52, b], [x, 8.52, a],
      { uv: [0, 0, Math.round((b - a) / 19), 1] });
    if (foot) {
      B.box(m.sheet, 3.65, 0.5, b - a + 31, 0, 6.05, (a + b) / 2, { color: metal });
      B.box(m.sheet, 3.4, 2.7, b - a + 31, 0, 7.55, (a + b) / 2, { color: white });
      for (const [z, k] of [[a, -1], [b, 1]]) {
        B.box(m.clad, 5.5, 11, 6.3, 0, 3.5, z + k * 15, { color: metal, skip: 'b' });
        B.box(m.sheet, 3, 2.45, 17, 0, 4.5, z + k * 25, { color: white, rx: 0.4 * k });
      }
    }
    B.flush(g, venueFlush(m));
  }
}

// Use the venue's waving cloth shader and retain the international flags.
// Replace three panels on this session's copy of the atlas.
function homeFlags(mats) {
  const [c, g] = cnv(1024, 128);
  g.drawImage(mats.flag.map.image, 0, 0, 1024, 128);
  for (const k of [0, 3, 6]) {
    g.save();
    g.translate(k * 128, 0);
    g.beginPath(); g.rect(0, 0, 128, 128); g.clip();
    g.fillStyle = '#012169'; g.fillRect(0, 0, 128, 128);
    for (const [color, w] of [['white', 22], ['#c8102e', 9]]) {
      g.strokeStyle = color; g.lineWidth = w;
      for (const y of [0, 128]) for (const x of [0, 128]) {
        const dy = w === 9 ? (x ? -6 : 6) : 0;
        g.beginPath(); g.moveTo(x, y + dy); g.lineTo(64, 64 + dy); g.stroke();
      }
      g.fillStyle = color;
      const h = w === 9 ? 25 : 42;
      g.fillRect(0, 64 - h / 2, 128, h); g.fillRect(64 - h / 4, 0, h / 2, 128);
    }
    g.restore();
  }
  mats.flag.map = canvasTex(c);
}

function trackside(root, m, heightAt) {
  const B = new Batch(), cedar = lin('#96795e');
  // Escapade. Pairs of staggered, timber-screened villas above the
  // gravel at Maggots, with upper rooms projecting over trackside decks.
  for (const [x, y, yaw, count] of [[324, 1030, 140, 11], [441, 965, 162, 8]]) {
    const g = frame(root, 'Escapade', x, y, heightAt(x, y).h, yaw);
    for (let j = 0; j < count; j++) {
      const u = (j - (count - 1) / 2) * 13.5, z = (j % 2) * 3;
      B.box(m.clad, 10.9, 5.8, 15, u, 1, z + 7.5, { color: cedar, skip: 'b' });
      B.box(m.glass, 9.8, 2.9, 0.2, u, 1.78, z, { uv: 0.18 });
      B.box(m.paint, 11.9, 0.46, 17.8, u, 3.86, z + 4.3, { color: metal });
      B.box(m.glass, 11, 3.65, 13.2, u, 5.9, z + 4.9, { uv: 0.16 });
      B.box(m.paint, 12.4, 0.43, 16, u, 7.88, z + 4.9, { color: charcoal });
      B.box(m.glass, 11.8, 1.04, 0.08, u, 4.55, z - 4.5, { uv: 0.12, color: metal });
      for (let k = 0; k < 8; k++) {
        B.box(m.paint, 0.17, 3.8, 0.6, u - 5.5 + k * 0.39, 5.9, z - 1.94, { color: cedar });
      }
    }
    B.flush(g, venueFlush(m));
  }

  // Hospitality terraces and the white peaks behind Vale and Maggots.
  for (const [name, x, y, yaw, bays] of [
    ['Silverstone Six', 335, 886, -25, 6], ['Vale hospitality', 466, -232, 160, 8],
    ['Woodcote clubhouse', -402, 925, 179, 4], ['Hangar hospitality', 500, 391, 205, 6],
  ]) {
    const g = frame(root, name, x, y, heightAt(x, y).h, yaw);
    const len = bays * 10;
    B.box(m.clad, len, 6.55, 16, 0, 1.1, 8, { color: white, skip: 'b' });
    B.box(m.paint, len + 1, 0.44, 19, 0, 4.45, 6.9, { color: navy });
    B.box(m.glass, len, 3.2, 15, 0, 6.2, 8, { uv: 0.16 });
    B.box(m.glass, len, 1.04, 0.08, 0, 5.18, -2.4, { uv: 0.14, color: metal });
    for (let k = 0; k < bays; k++) {
      const u = k * 10 - len / 2;
      B.box(m.paint, 0.21, 7.8, 0.21, u, 3.9, -1.54, { color: white });
      const corners = [[u, 7.8, -2], [u + 10, 7.8, -2], [u + 10, 7.8, 16], [u, 7.8, 16]];
      for (let i = 0; i < 4; i++) {
        const a = corners[i], b = corners[(i + 1) % 4];
        B.quad(m.sheet, a, b, [u + 5.05, 11, 7.05], [u + 5, 11, 7], { color: white });
      }
    }
    B.flush(g, venueFlush(m));
  }
}

// Concentrate broadleaves in Copse Wood and along the outer Hangar and
// Stowe field boundaries. Reuse the game's instance batches and foliage LOD.
function treeBelts(T, spots, heightAt, blocked) {
  const random = rng(1950);
  for (const [start, end, offset, width, count] of [
    [3030, 3350, 29, 85, 280], [3440, 3570, 90, 26, 38],
    [4170, 4330, 75, 22, 20], [4450, 4820, 96, 23, 54], [4880, 5140, 88, 50, 64],
  ]) {
    for (let k = 0; k < count; k++) {
      const i = Math.floor((start + random() * (end - start)) / T.ds);
      const d = T.wallL[i] + offset + random() * width;
      const x = T.x[i] + T.nx[i] * d, y = T.y[i] + T.ny[i] * d;
      if (blocked(x, y)) continue;
      const p = heightAt(x, y);
      if (p.dist < p.wl + 8) continue;
      const list = random() < 0.65 ? spots.oak : spots.beech;
      list.push([x, p.h - 0.3, -y, 0.92 + random() * 0.52, random() * Math.PI]);
    }
  }
}
