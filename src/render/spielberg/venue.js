import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { buildStand, getVenue, venueFlush } from '../grandstand.js';
import { lattice, trussZ } from '../furniture.js';
import { rng } from '../scenery_textures.js';
import { banner, sponsorMaps } from './perimeter.js';

const silver = lin('#c7cdd0'), dark = lin('#363e48'), white = lin('#e9eae9');
const signed = map => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.61 });
const ring = () => signed(banner('STYRIA RING', '#101d42', '#ffffff'));
const station = (T, s) => Math.round(((s + T.length) % T.length) / T.ds) % T.N;

function structure(root, name, x, y, h, angle) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, h, -y); g.rotation.y = angle;
  root.add(g);
  return g;
}

// Roof of Start-Ziel, on the spectator side. A repeated sawtooth leading
// edge spans the blocks, interrupted by the glazed voestalpine wing.
function startZiel(root, T, mats) {
  const p = T.pit.pos(-26, 19.5);
  const g = structure(root, 'Start-Ziel', p.x, p.y, p.h, Math.atan2(T.ty[0], T.tx[0]) + Math.PI);
  const B = new Batch(), title = ring();
  g.userData.apexStand = { len: 400 };
  for (const x of [-140, -40, 60, 160]) {
    const stand = buildStand(mats, { len: 99.8, rows: 23, rowH: 0.47, rowD: 0.81,
      y0: 1.6, covered: false, customRoof: true, seats: 1, foot: 9, seed: x + 161, accent: '#25365d' });
    stand.position.x = x; g.add(stand);
  }
  const top = x => 17 + Math.max(0, 1 - Math.abs(x + 6) / 92) * 2;
  for (let i = 0; i < 40; i++) {
    const x = i * 10 - 190, y = top(x), h = top(x + 10);
    const a = [x, y, -4.6], b = [x + 5, (h + y) / 2 + 0.78, -5.4], c = [x + 10, h, -4.6];
    const e = [x, y - 1.4, 22], f = [x + 5, (h + y) / 2 - 0.72, 22], k = [x + 10, h - 1.4, 22];
    B.quad(mats.sheet, a, e, f, b, { color: silver, uv: [0, 0, 6, 1.3] });
    B.quad(mats.sheet, b, f, k, c, { color: silver, uv: [0, 0, 6, 1.3] });
    B.beam(mats.steel, a, b, 0.45, { color: white });
    B.beam(mats.steel, b, c, 0.45, { color: white });
    B.beam(mats.steel, [x, -3, 21], e, 0.47, { color: dark });
    B.beam(mats.steel, [x, y - 3.5, 21], a, 0.35, { color: dark });
    B.beam(mats.steel, a, e, 0.28, { color: dark });
    for (let n = 0; n < 5; n++) {
      const z = 0.4 + n * 4, dz = n % 2 ? 2 : -2;
      B.beam(mats.steel, [x, y - 0.052 * (z + dz + 4.6), z + dz],
        [x, y - 0.136 * (z - dz + 4.6), z - dz], 0.14, { color: dark });
    }
    B.box(mats.glow, 3.7, 0.09, 0.16, x + 5, y - 0.32, 0, { color: [1.28, 1.24, 1.12] });
  }

  // The media lounge projects past the columns. Angled white end cheeks
  // enclose long horizontal windows, with a split in the folded fascia.
  const fascia = signed(banner('ironbark', '#dae0e3', '#1f4261'));
  B.box(mats.glass, 89, 5.8, 24, -6, 21.3, 5, { uv: 0.105 });
  for (let x = -50; x < 40; x += 3) B.box(mats.steel, 0.14, 5.8, 0.18, x, 21.3, -7.07, { color: dark });
  B.box(mats.paint, 92, 0.8, 26.8, -6, 18.6, 4.5, { color: white });
  B.box(mats.sheet, 101, 0.72, 31, -6, 24.5, 5.6, { color: silver });
  B.box(mats.paint, 101, 0.62, 0.45, -6, 24.5, -9.9, { color: white });
  for (const s of [-1, 1]) {
    const x = -6 + s * 46;
    B.box(mats.clad, 4, 6.2, 27, x, 21.5, 4.6, { rz: -s * 0.59, color: white });
    B.beam(mats.paint, [x - 3 * s, 18.5, -9], [x + 4 * s, 24.4, -10], 0.9, { color: white });
  }
  B.quad(title, [4, 19, -9.11], [-16, 19, -9.11], [-16, 21.65, -9.11], [4, 21.65, -9.11]);
  B.quad(fascia, [4, 21.65, -9.11], [-16, 21.65, -9.11], [-16, 24.22, -9.11], [4, 24.22, -9.11]);
  B.flush(g, venueFlush(mats));
}

function stands(root, T, mats, heightAt) {
  startZiel(root, T, mats);
  // Front edge in local survey coordinates. Positive local z points
  // backwards up the terraces. Split the uphill grandstand into steps.
  let seed = 20;
  function deck(name, x, y, h, angle, len, rows, covered = false) {
    // Fit the stepped seating to the hillside across its whole footprint.
    // A centre-point height leaves the uphill end of a long stand buried.
    let low = h;
    const c = Math.cos(angle), s = Math.sin(angle), samples = Math.ceil(len / 4);
    for (let q = 0; q <= samples; q++) {
      const dx = len * (q / samples - 0.5);
      for (let row = 0; row <= rows; row += 2) {
        const z = row * 0.8;
        const ground = heightAt(x + dx * c + z * s, y + dx * s - z * c).h;
        low = Math.min(low, ground);
        h = Math.max(h, ground - row * 0.44 + 0.2);
      }
    }
    const g = structure(root, name, x, y, h, angle);
    const st = buildStand(mats, { len, rows, covered, seats: 1, rowH: 0.44, rowD: 0.8,
      seed: ++seed, accent: '#1c3456', accent2: '#dee2ea', foot: Math.max(3, h - low + 2) });
    g.add(st);
    // The two levels of Remus converge behind the apex. There is no room
    // to place a video screen across the road from either stand.
    if (name !== 'T3' && name !== 'T3 Nord') g.userData.apexStand = { len };
  }
  // Steiermark and Red Bull A–E. Offset the front by the measured
  // escape depth, including the flare of the Niki Lauda runoff.
  for (const [s, d, len, rows] of [[435, 49, 72, 24], [517, 42, 84, 25], [601, 39, 80, 25],
    [681, 36, 74, 22], [754, 35, 68, 20], [811, 41, 42, 17]]) {
    const i = station(T, s), p = T.pit.pos(s, d);
    deck(s < 500 ? 'Steiermark' : 'Nord', p.x, p.y, p.h + 1.2, Math.atan2(T.ty[i], T.tx[i]) + Math.PI, len, rows);
  }
  deck('T3', -883, 649, 61, -0.79, 145, 23);
  deck('T3 Nord', -823, 775, 70, -0.08 + Math.PI, 99, 24);
  deck('T4 West', 74, 652, 39, -1.20 + Math.PI, 61, 20, true);
  deck('T4 Ost', 90, 582, 36, -1.49 + Math.PI, 76, 20, true);
  // Aim the covered infield seats at the downhill run, clear of the bull.
  const i = station(T, 2740), p = T.pit.pos(2740, 42);
  deck('Mitte', p.x, p.y, p.h, Math.atan2(T.ty[i], T.tx[i]) + Math.PI, 92, 18, true);
  deck('T9', 469, 299, 19, Math.PI / 2, 126, 19);
  deck('T10', 468, 145, 7, Math.PI / 2, 106, 21);
}

// Rust-coloured open steel shell. Faceted rings describe the changing
// section from the rear haunch through the shoulder hump to the muzzle.
function bull(root, mats, heightAt) {
  const x = -308, y = 363;
  const g = structure(root, 'Der Bulle von Spielberg', x, y, heightAt(x, y).h, -2.18);
  const B = new Batch(), R = rng(1184);
  const rust = lin('#803c20'), iron = lin('#46291d'), gold = lin('#e3b568');
  const hide = new THREE.MeshStandardMaterial({ metalness: 0.57, roughness: 0.61, vertexColors: true, side: THREE.DoubleSide });
  const rings = [
    [-7.7, 7.2, 0.22, 0.25], [-7.3, 7.1, 1.35, 1.3], [-6, 7.1, 2.05, 2.02],
    [-4.5, 6.8, 1.93, 2.38], [-2.4, 6.7, 1.82, 2.13], [-0.5, 7.2, 2.18, 2.78],
    [1.3, 7.85, 2.55, 3.36], [2.6, 8.2, 2.56, 3.35], [3.8, 8, 2.22, 2.85],
    [5.2, 7.55, 1.75, 2.27], [5.9, 7.5, 1.68, 1.74], [6.6, 7.21, 1.8, 1.69],
    [7.4, 6.47, 1.35, 1.38], [8.1, 5.97, 1.2, 0.75], [8.55, 6.01, 0.24, 0.21],
  ];
  const sample = (i, k) => {
    const [x, h, w, r] = rings[i], t = k * Math.PI / 10;
    return [x, h + Math.sin(t) * r, w * Math.cos(t)];
  };
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 20; k++) {
    const a = sample(i - 1, k), b = sample(i, k), c = sample(i, k + 1), d = sample(i - 1, k + 1);
    const tint = 0.6 + R() * 0.9;
    B.quad(hide, a, b, c, d, { color: rust.map(v => v * tint) });
    B.beam(hide, a, c, 0.075, { color: iron });
    B.beam(hide, a, d, 0.058, { color: rust });
  }
  function taper(points, color) {
    for (let n = 1; n < points.length; n++) {
      const a = points[n - 1], b = points[n];
      B.tube(hide, a, b, a[3], 9, { color, r1: b[3] });
    }
  }
  for (const s of [-1, 1]) {
    taper([[-5.5, 7.5, s, 1.12], [-4.88, 4.9, s * 1.2, 0.8], [-6.4, 3.3, s * 1.52, 0.46],
      [-7 + s, 0.68, s * 1.9, 0.36], [-6.95 + s, -0.28, s * 1.92, 0.52]], rust);
    taper([[2, 7, s * 1.5, 1.17], [2.75, 4.8, s * 1.6, 0.85], [1.85 + s * 1.15, 2.5, s * 1.6, 0.44],
      [3.18 + s * 1.6, 0.75, s * 1.7, 0.3], [3.46 + s * 1.6, -0.56, s * 1.7, 0.52]], rust);
    taper([[6.86, 7.7, s, 0.45], [7.32, 7.5, s * 2.4, 0.39], [7.83, 7.8, s * 3.21, 0.27],
      [8.52, 8.68, s * 3.56, 0.15], [9.03, 9.66, s * 3.39, 0.009]], gold);
    taper([[5.6, 8.44, s * 1.3, 0.42], [5, 8.44, s * 2.3, 0.08]], iron);
    B.box(hide, 0.27, 0.18, 0.32, 7.2, 7.24, s * 1.46, { color: gold });
  }
  taper([[-6.8, 8.6, 0, 0.25], [-8.6, 7.85, 0.5, 0.19], [-9.35, 5.3, 0.99, 0.18],
    [-10.6, 4.46, 1.7, 0.24], [-11.58, 4.31, 2, 0.07]], iron);
  // The silver arch straddles the sculpture, splayed at both feet.
  const arch = t => [0.8 + 1.9 * Math.sin(t), 17.5 * Math.sin(t), 11.6 * Math.cos(t)];
  for (let i = 0; i < 48; i++) {
    const t = i * Math.PI / 48, a = arch(t), b = arch(t + Math.PI / 48);
    B.beam(mats.steel, a, b, 1.32 - 0.72 * Math.sin(t), { color: silver, t2: 1.6 });
  }
  for (const s of [-1, 1]) B.box(mats.conc, 2.9, 5, 2.5, 0.8, -2.4, 11.6 * s, { color: silver });
  B.flush(g);
}

// Trussed bridges at the crossings visible on the orthophoto. Place the
// uprights behind the two fences, including on the wider braking side.
function bridges(root, T, mats) {
  const sponsors = sponsorMaps(root);
  const signs = [signed(sponsors.aws), signed(sponsors.pirelli), signed(banner('MERIDIAN AIR', '#570e30', '#ffffff')),
    signed(sponsors.rolex), signed(sponsors.heineken)];
  for (const [s, k] of [[682, 0], [1418, 3], [1720, 1], [1972, 1], [3346, 4], [3674, -1], [4076, 2]]) {
    const i = station(T, s), B = new Batch();
    const g = structure(root, 'Gantry ' + s, T.x[i], T.y[i], T.h[i], Math.atan2(T.ty[i], T.tx[i]));
    const a = -T.wallL[i] - 2.6, b = T.wallR[i] + 2.6;
    if (k < 0) {
      // Cantilever over Rindt with a downward-facing camera pod.
      lattice(B, mats.steel, 0, b, 1.55, -3, 9.3, silver);
      trussZ(B, mats.steel, 0, 1.48, 7.8, 9.3, -4, b, silver);
      B.box(mats.paint, 0.8, 0.5, 0.8, 0, 7.55, -3, { color: dark });
    } else {
      for (const z of [a, b]) {
        lattice(B, mats.steel, 0, z, 1.45, -3, 9.3, silver);
        B.box(mats.conc, 2.5, 4.2, 2.5, 0, -1.45, z, { color: silver });
      }
      trussZ(B, mats.steel, 0, 1.5, 6.55, 9.2, a, b, dark, 2.4, 0.12);
      const repeats = Math.max(1, Math.round((b - a) / 24));
      for (const f of [-1, 1]) {
        const left = f < 0 ? a : b, right = f < 0 ? b : a;
        B.quad(signs[k], [f, 6.4, left], [f, 6.4, right], [f, 9.5, right], [f, 9.5, left],
          { uv: [0, 0, repeats, 1] });
      }
      B.box(mats.sheet, 2.01, 0.12, b - a, 0, 6.45, (b + a) / 2, { color: dark });
      B.box(mats.sheet, 2.01, 0.12, b - a, 0, 9.5, (b + a) / 2, { color: silver });
    }
    B.flush(g);
  }
}

// A stepped group of spectator pavilions on the left after Remus.
function pavilions(root, T, heightAt, mats) {
  const B = new Batch(), title = ring(), red = lin('#c72036'), navy = lin('#172c49');
  for (const [s, d, bays] of [[1390, 47, 4], [1460, 44, 6], [1518, 42, 3]]) {
    const i = station(T, s), p = T.pit.pos(s, d), w = bays * 8;
    const g = structure(root, 'Remus terrace', p.x, p.y, heightAt(p.x, p.y).h, Math.atan2(T.ty[i], T.tx[i]));
    B.box(mats.conc, w + 2, 6, 17, 0, -2.3, 2, { color: silver });
    B.box(mats.clad, w, 4.4, 10, 0, 2.9, 0, { color: navy });
    B.box(mats.glass, w - 0.6, 3.45, 0.2, 0, 2.65, 5, { uv: 0.16 });
    B.box(mats.paint, w + 1, 0.52, 14, 0, 4.85, 1.4, { color: red });
    for (let x = -w / 2; x <= w / 2; x += 4) {
      B.box(mats.steel, 0.15, 4, 0.15, x, 2.65, 5.16, { color: silver });
      B.box(mats.steel, 0.1, 1.1, 0.1, x, 1.25, 10.3, { color: silver });
    }
    for (let x = 4 - w / 2; x < w / 2; x += 8) {
      const v = ((x + w / 2 - 4) / 8 % 4) / 4;
      B.quad(mats.crowd, [x - 3.5, 0.7, 9.65], [x + 3.5, 0.7, 9.65],
        [x + 3.5, 2.32, 9.65], [x - 3.5, 2.32, 9.65], { uv: [0, v + 0.004, 0.38, v + 0.246] });
      for (const dir of [-1, 1]) {
        B.box(mats.sheet, 4.31, 0.18, 13.8, x + dir * 2.04, 5.66, 1.4, { rz: -dir * 0.3, color: white });
      }
    }
    for (const h of [1.28, 1.76]) B.box(mats.steel, w, 0.07, 0.07, 0, h, 10.3, { color: silver });
    B.quad(title, [-6, 4, 8.43], [6, 4, 8.43], [6, 5.5, 8.43], [-6, 5.5, 8.43]);
    B.flush(g, venueFlush(mats));
  }
}

function hillside(root, heightAt, mats) {
  const R = rng(408);
  // Whitewashed farmhouses and tiled guesthouses up behind Schlossgold.
  for (const [x, y, angle, n] of [[-440, 774, -0.19, 3], [-223, 749, 0.12, 3],
    [-608, 879, 0.2, 3], [246, 934, 0.65, 4], [-688, -154, 0.34, 4], [-60, -197, 0.27, 4]]) {
    const B = new Batch();
    for (let k = 0; k < n; k++) {
      const u = x + k * 26, v = y + R() * 24, w = 6 + R() * 4, h = 6 + R() * 3;
      const g = structure(root, 'Hof', u, v, heightAt(u, v).h, angle + R() * 0.24);
      const roof = lin(R() < 0.5 ? '#883c28' : '#514d49');
      B.box(mats.conc, 2 * w, h + 6, 10, 0, (h - 6) / 2, 0, { color: lin('#ede2cd') });
      for (const s of [-1, 1]) {
        B.box(mats.sheet, 2 * w + 2.2, 0.34, 6.9, 0, h + 1.17, s * 3, { color: roof, rx: s * 0.46 });
        for (let j = -w + 2; j < w; j += 3.2) for (const dy of [-1.6, -4.6]) {
          B.box(mats.glass, 1.28, 1.73, 0.12, j, h + dy, s * 5, { color: dark });
        }
      }
      B.box(mats.conc, 1, 3.5, 1.2, w / 2, h + 1.9, 1.7, { color: silver });
      B.flush(g);
    }
  }
}

export function buildSpielbergVenue(root, T, heightAt) {
  const { mats } = getVenue(root);
  stands(root, T, mats, heightAt);
  bridges(root, T, mats);
  // (the hillside sculpture is left out: the real one is an artwork that belongs to the venue's owner)
  hillside(root, heightAt, mats);
  pavilions(root, T, heightAt, mats);
}
