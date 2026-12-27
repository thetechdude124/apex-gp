// Temporary street circuit equipment. The forward ridges of each rail, the
// advertising hoardings and the impact cushions follow the collision surface.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { fenceFine, contactStrip, tyreWall } from '../detail.js';
import { profileStrip, camberY, ribbon } from '../ribbons.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';
import { addPerson } from '../figures.js';
import { tunnel } from './tunnel.js';

const L = 1, R = -1;
const zinc = lin('#979fa4'), graphite = lin('#35383d'), orange = lin('#ff6816');
const material = o => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });

// Three galvanised W beams on a narrow sill. Texture V covers one rail
// independently so the fasteners sit in the hollows between the folds.
export const railProfiles = [.71, .38, .05].map(y => [
  [.074, y, 0], [0, y + .068, .21], [.061, y + .165, .5],
  [0, y + .262, .79], [.074, y + .33, 1],
]);
export const netProfile = [[.27, 1, 0], [.27, 3.55, 2.28], [-.31, 4.25, 3.09]];

function galvanised() {
  const [c, g] = cnv(1024, 96), rand = rng(316);
  const roll = g.createLinearGradient(0, 0, 0, 96);
  for (const [y, tone] of [[0, '#9ea3a4'], [.2, '#dee0de'], [.49, '#92969c'],
    [.54, '#c4cad1'], [.78, '#ced1d4'], [1, '#7d858b']]) roll.addColorStop(y, tone);
  g.fillStyle = roll; g.fillRect(0, 0, 1024, 96);
  for (let k = 0; k < 2100; k++) {
    g.fillStyle = rand() < .6 ? '#212b3613' : '#fffff420';
    g.fillRect(rand() * 1024, rand() * 96, rand() ** 3 * 98, 1 + rand() * 2);
  }
  // Lap joint, washers, hex-head bolts and the second post at mid-panel.
  g.fillStyle = '#343940'; g.fillRect(9, 0, 3, 96);
  g.fillStyle = '#ffffff'; g.fillRect(12, 0, 1, 96);
  for (const [x, y] of [[32, 11], [55, 11], [32, 85], [55, 85], [44, 48], [556, 48]]) {
    g.fillStyle = '#22242b'; g.beginPath(); g.arc(x, y + 2, 6, 0, 7); g.fill();
    g.fillStyle = '#868b93'; g.beginPath(); g.arc(x, y, 5.4, 0, 7); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(x - 3, y - 3, 6, 3);
  }
  return canvasTex(c, { repeat: true });
}

export function barrierKit(root) {
  if (root.userData.monacoRails) return root.userData.monacoRails;
  const armco = material({ map: galvanised(), metalness: .46, roughness: .53 });
  const net = material({ map: fenceFine(), transparent: true, depthWrite: false, roughness: .78 });
  // Two-sided transparent wires don't need separate front/back passes.
  net.forceSinglePass = true;
  const steel = material({ vertexColors: true, metalness: .24, roughness: .66 });
  steel.userData.noUV = true;
  return root.userData.monacoRails = { armco, net, steel };
}

// Alternating groups of four interlocked red / white energy absorbers.
function cushions() {
  const [c, g] = cnv(1024, 128), rand = rng(131);
  for (let k = 0; k < 8; k++) {
    const x = k * 128;
    g.fillStyle = k < 4 ? '#da1935' : '#f0efeb'; g.fillRect(x, 0, 128, 128);
    const seam = g.createLinearGradient(x, 0, x + 128, 0);
    for (const [p, col] of [[0, '#12151eac'], [.035, '#12151e33'], [.07, '#fbfbfb22'],
      [.15, '#ffffff00'], [.9, '#ffffff00'], [.98, '#31191a44'], [1, '#12151ecd']]) seam.addColorStop(p, col);
    g.fillStyle = seam; g.fillRect(x, 0, 128, 128);
    for (const y of [18, 108]) {
      g.fillStyle = '#251f2538'; g.fillRect(x, y, 128, 4);
      g.fillStyle = '#ffffff40'; g.fillRect(x, y + 4, 128, 2);
      for (const v of [14, 114]) {
        g.fillStyle = '#424249'; g.fillRect(x + v - 3, y - 2, 6, 7);
        g.fillStyle = '#acadab'; g.fillRect(x + v - 2, y - 2, 4, 2);
      }
    }
  }
  for (let k = 0; k < 360; k++) {
    g.fillStyle = '#29232c1b';
    g.fillRect(rand() * 1024, 64 + 64 * rand(), 80 * rand(), 4 * rand());
  }
  return canvasTex(c, { repeat: true });
}

// One atlas for the race-week hoardings and bridges. Keep the lettering
// within a gutter so a whole number of panels fits even the short returns.
const campaigns = [
  ['MONACO', '#aa0020', '#ffffff', 'bold 96px Georgia, serif'],
  ['V E L O C E', '#006555', '#ffffff', 'italic 900 88px Arial'],
  ['KERBSTONE  GP', '#171b24', '#ffffff', 'italic 900 88px Arial'],
  ['A V I O R A', '#233432', '#e9ca82', 'bold 95px Georgia, serif'],
  ['NORDLINE', '#102659', '#ffffff', '900 96px Arial'],
  ['MERIDIAN', '#5b1436', '#ffffff', '91px Georgia, serif'],
  ['TYREX', '#ffcf18', '#b21822', 'italic 900 106px Arial'],
  ['TUNDRA', '#f3f3ee', '#116f8c', 'bold 95px Arial'],
];

function decals() {
  const [c, g] = cnv(1024, 1024), rand = rng(85);
  campaigns.forEach(([name, bg, ink, font], k) => {
    g.save(); g.translate(0, k * 128);
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
    g.fillStyle = ink; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, k ? 563 : 512, 70, 700);
    if (!k) {
      for (const x of [76, 862]) {
        g.fillRect(x, 34, 86, 60);
        g.fillStyle = '#d81529'; g.fillRect(x + 2, 36, 82, 28);
        g.fillStyle = ink;
      }
    } else if (k === 3 || k === 5) {
      g.translate(136, 64);
      for (const a of [0, Math.PI / 4]) {
        g.rotate(a); g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(-28, -28, 56, 56);
      }
    } else {
      for (let n = 0; n < 3; n++) {
        const x = 86 + 30 * n;
        g.fillStyle = k === 2 ? ['#ff1731', '#ff1731', ink][n] : ink;
        g.beginPath(); g.moveTo(x, 98); g.lineTo(x + 37, 28 + 8 * n);
        g.lineTo(x + 60, 28 + 8 * n); g.lineTo(x + 23, 98); g.fill();
      }
    }
    g.restore();
    const y = k * 128;
    g.fillStyle = '#070e1c7a'; g.fillRect(0, y, 3, 128);
    for (const x of [12, 1012]) for (const dy of [12, 115]) {
      g.fillStyle = '#252735b3'; g.fillRect(x, y + dy, 4, 4);
      g.fillStyle = '#ddd'; g.fillRect(x, y + dy, 4, 2);
    }
    for (let n = 0; n < 190; n++) {
      g.fillStyle = '#16151e0c'; g.fillRect(1024 * rand(), y + 88 + rand() * 39, 92 * rand(), 2);
    }
  });
  const map = canvasTex(c);
  map.wrapS = THREE.RepeatWrapping;
  return material({ map, vertexColors: true, side: THREE.FrontSide, roughness: .67 });
}

const uv = (row, a = 0, b = 1) => [a, 1 - (row + .96) / 8, b, 1 - (row + .04) / 8];

// [side, start, end, artwork]. Hand-picked stretches leave the harbour and
// the Fairmont island open and keep the approaches to the boards legible.
const posters = [
  [L, 6, 78, 2], [L, 110, 166, 3], [L, 240, 320, 0],
  [R, 394, 512, 1], [L, 560, 612, 4], [R, 638, 712, 4],
  [R, 752, 822, 3], [L, 872, 928, 2],
  [R, 1000, 1076, 5], [L, 1124, 1174, 0], [R, 1276, 1316, 6],
  [L, 1340, 1376, 4], [R, 1410, 1456, 7], [L, 1450, 1482, 7],
  [R, 1890, 2004, 5], [L, 1980, 2062, 0],
  [R, 2174, 2272, 1], [R, 2326, 2370, 0],
  [L, 2418, 2498, 6], [R, 2530, 2574, 7], [L, 2602, 2676, 7],
  [R, 2716, 2762, 2], [R, 2794, 2872, 3], [L, 2930, 2968, 0],
  [L, 3006, 3048, 1], [L, 3120, 3210, 4], [L, 3272, 3336, 2],
];

const indexAt = (T, s) => Math.round(s / T.ds) % T.N;
const wallAt = (T, i, side) => side * (side === L ? T.wallL[i] : T.wallR[i]);
const closed = (T, i, side) => side !== T.pit.side || !T.pit.entryGap[i];

function point(T, i, d, h = 0) {
  return [T.x[i] + T.nx[i] * d, T.h[i] + camberY(T, i, d) + h, -T.y[i] - T.ny[i] * d];
}

function hoardings(B, T, art, steel) {
  const reverse = lin('#b3b7b7');
  for (const [side, start, end, row] of posters) {
    const a = indexAt(T, start), b = Math.min(T.N, Math.round(end / T.ds));
    const points = [], backs = [], lengths = [0];
    for (let i = a; i <= b; i++) {
      const j = i % T.N;
      const d = wallAt(T, j, side) + side * .15;
      const p = point(T, j, d, 1.07);
      backs.push(point(T, j, d + side * .05, 1.07));
      const prev = points.at(-1);
      if (prev) lengths.push(lengths.at(-1) + Math.hypot(p[0] - prev[0], p[2] - prev[2]));
      points.push(p);
    }
    const span = lengths.at(-1), repeats = Math.max(1, Math.round(span / 6.4));
    const u = k => repeats * lengths[k] / span;
    const top = ([x, h, z]) => [x, h + .95, z];
    for (let k = 0; k < points.length - 1; k++) {
      if (!closed(T, a + k, side)) continue;
      const l = side === L ? k : k + 1, r = side === L ? k + 1 : k;
      B.quad(art, points[l], points[r], top(points[r]), top(points[l]), { uv: uv(row, side * u(l), side * u(r)) });
      // Across the harbour and from the hill the backs are visible, too.
      B.quad(steel, backs[r], backs[l], top(backs[l]), top(backs[r]), { color: reverse });
    }
  }
}

// Loews has a low inner garden wall and rail. The tunnel has continuous
// guardrails beneath the gallery. The tall fence ends at the portals.
function fenced(T, i, side) {
  const s = (i + .5) * T.ds;
  return (s < tunnel.entry || s > tunnel.exit) && !(side === L && s > 1240 && s < 1300);
}

// [receiving side, from, to], including the recovery bays, not the inside
// of the apex where the driver needs to sight the next change of direction.
const impactZones = [
  [L, 185, 226], [R, 762, 794], [L, 898, 924], [L, 1122, 1156],
  [R, 1244, 1290], [L, 1352, 1370], [L, 1430, 1464],
  [R, 2076, 2118], [L, 2120, 2152], [R, 2378, 2412],
  [R, 2548, 2564], [L, 2690, 2714], [R, 2734, 2754],
  [L, 2912, 2944], [L, 3000, 3024],
];
const crush = [[0, -.16, 0], [0, 1.01, .93], [.075, 1.09, 1], [.87, 1.09, .96]];
const pack = [[.87, -.14, 0], [.87, 1.32, 1]];
const sill = [[.19, -2], [.19, .08], [.35, .08], [.35, -2]];
const lid = [[.87, 1.32], [1.4, 1.32], [1.4, -2]];
const cables = [[.27, 2.8], [.27, 3.55], [-.31, 4.25]].map(([d, h]) => [[d, h - .016], [d, h + .016]]);

function barriers(root, T, kit) {
  const { net, steel, armco } = kit;
  const pads = material({ map: cushions(), roughness: .81 });
  const rubber = material({ map: tyreWall(), roughness: .9 });
  const backing = material({ color: 0x37393d, roughness: .92 });
  const shade = new THREE.MeshBasicMaterial({ map: contactStrip(), transparent: true, depthWrite: false,
    color: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -1 });
  const B = new Batch({ uv: false });
  const add = (geom, mat, cast = false) => {
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true; mesh.castShadow = cast;
    if (mat === net) { mesh.renderOrder = 3; mesh.userData.noAO = true; }
    root.add(mesh);
  };
  for (const side of [L, R]) {
    const zones = impactZones.filter(([q]) => q === side);
    const d = i => wallAt(T, i, side), solid = i => closed(T, i, side);
    const buffered = i => solid(i) && zones.some(([, a, b]) => i * T.ds >= a && i * T.ds < b);
    const rail = i => solid(i) && !buffered(i), fence = i => solid(i) && fenced(T, i, side);
    const sweep = (profiles, mat, mask, uLen, cast) => add(profileStrip(T,
      { d, side, profiles, mask, uLen, compact: true, uv: !!uLen }), mat, cast);

    sweep(railProfiles, armco, rail, 4);
    sweep([sill], backing, rail);
    sweep([crush], pads, buffered, 7.2);
    sweep([pack], rubber, buffered, 5.4);
    sweep([lid], backing, buffered);
    sweep([netProfile], net, fence, 1.12);
    sweep(cables, backing, fence);
    // The single backing strip casts the shadow of the folded steel.
    sweep([[[.12, -.28], [.12, 1.03]]], backing, solid, null, true);
    add(ribbon(T, { d0: d, d1: i => d(i) - side * .83, compact: true,
      mask: i => solid(i) && solid((i + T.N - 1) % T.N), y: () => .006 }), shade);

    // Measure along the fence itself. Around the hairpin the two sides
    // have radically different lengths between identical lap stations.
    let step = 0, count = 0;
    for (let i = 0; i < T.N; i++) {
      if (!solid(i)) { step = count = 0; continue; }
      const j = (i + 1) % T.N, a = point(T, i, d(i)), b = point(T, j, d(j));
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (buffered(i) !== buffered(j)) {
        const p = (off, h) => point(T, j, d(j) + side * off, h);
        B.quad(steel, p(0, -.2), p(.87, -.2), p(.87, 1.09), p(0, 1.09), { color: graphite });
        B.quad(steel, p(.87, -.2), p(1.4, -.2), p(1.4, 1.32), p(.87, 1.32), { color: graphite });
      }
      const upright = at => {
        B.beam(steel, at(.29, -.12), at(.29, 3.59), .094, { color: zinc });
        B.beam(steel, at(.29, 3.55), at(-.31, 4.29), .088, { color: zinc });
      };
      if (fence(i) !== fence(j)) upright((x, h) => point(T, j, d(j) + side * x, h));
      for (; step < len; step += 2) {
        const t = step / len, mix = (v, w) => v + (w - v) * t;
        const at = (x, h) => [mix(a[0], b[0]) + side * x * mix(T.nx[i], T.nx[j]),
          mix(a[1], b[1]) + h, mix(a[2], b[2]) - side * x * mix(T.ny[i], T.ny[j])];
        if (rail(i)) B.beam(steel, at(.15, -.1), at(.15, 1.07), .157, { color: zinc });
        if (++count % 2 || !fence(i)) continue;
        upright(at);
        if (count % 14 === 0) B.box(steel, .15, .3, .15, ...at(.23, 2.16), { color: orange });
      }
      step -= len;
      if (i % 420 === 419) B.flush(root, () => ({ cast: false }));
    }
  }
  B.flush(root, () => ({ cast: false }));
}

// Distances count back from turn-in, in lap metres. The fast run out of
// the tunnel gets the longest sequence, with the first sign in daylight.
export const brakingBoards = [
  { turn: 1, at: 178, side: L, max: 150 },
  { turn: 3, at: 698, side: R, max: 100 },
  { turn: 5, at: 1098, side: L, max: 100 },
  { turn: 6, at: 1230, side: R, max: 50 },
  { turn: 8, at: 1404, side: L, max: 50 },
  { turn: 10, at: 2080, side: R, max: 200 },
  { turn: 12, at: 2352, side: R, max: 100 },
  { turn: 13, at: 2502, side: R, max: 50 },
  { turn: 15, at: 2676, side: L, max: 100 },
  { turn: 17, at: 2894, side: L, max: 100 },
];

function countdown(root, T, B, steel, night) {
  const faces = new Map();
  function plate(text) {
    if (!faces.has(text)) {
      const [c, g] = cnv(384, 256);
      g.fillStyle = '#fafaf6'; g.fillRect(0, 0, 384, 256);
      g.fillStyle = g.strokeStyle = '#080a10'; g.lineWidth = 8;
      g.strokeRect(10, 10, 364, 236);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 211px Arial';
      g.fillText(text, 192, 139, 330);
      const map = canvasTex(c);
      // Reflective white backing stays readable in shade and under headlights.
      faces.set(text, material({ map, vertexColors: true, emissiveMap: map, emissive: night ? 0xc4c4bd : 0x727273 }));
    }
    return faces.get(text);
  }
  const hang = (i, side, text) => {
    const d = wallAt(T, i, side), [x, h, z] = point(T, i, d - side * .84, 3.04);
    const j = (i + T.N - Math.round(32 / T.ds)) % T.N;
    const yaw = Math.atan2(T.x[j] - x, -T.y[j] - z);
    const mount = point(T, i, d + side * .29, 3.33);
    B.setFrame();
    B.beam(steel, point(T, i, d + side * .29, .6), mount, .104, { color: zinc });
    B.beam(steel, mount, [x, h + .29, z], .087, { color: zinc });
    B.beam(steel, mount, [x, h - .3, z], .067, { color: zinc });
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, h, z));
    B.box(steel, 1.51, 1.04, .10, 0, 0, -.01, { color: graphite, skip: 'f' });
    B.quad(plate(text), [-.75, -.51, .04], [.75, -.51, .04], [.75, .51, .04], [-.75, .51, .04]);
  };
  for (const { at, side, max } of brakingBoards) {
    for (let n = 50; n <= max; n += 50) hang(indexAt(T, at - n), side, String(n));
  }
  for (const { start } of T.drs) hang(start, L, 'DRS');
  B.flush(root);
  B.setFrame();
}

// Lightweight timing bridge on Boulevard Albert Ier. The five live light
// pods are added by the common start sequence at +0.60 m towards the grid.
function startBridge(B, T, steel, art) {
  const yaw = Math.atan2(T.ty[0], T.tx[0]) - Math.PI / 2;
  B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(T.x[0], T.h[0], -T.y[0]));
  const span = 7.15;
  B.box(steel, span*2, .16, 1.37, 0, 7.32, 0, { color: graphite });
  B.box(steel, 5.8, 1.43, .62, 0, 8.06, 0, { color: graphite });
  for (const sign of [-1,1]) {
    const post = sign * 6.34;
    for (const z of [-.51,.51]) {
      B.box(steel, .2, 7.6, .2, post, 3.58, z, { color: zinc });
      B.beam(steel, [post,6,z], [post-1.4*sign,7.23,z], .13, { color: zinc });
      B.box(steel, span*2, .12, .12, 0, 8.83, z, { color: zinc });
    }
    for (let k = 0; k < 7; k++) {
      const z = k % 2 ? -.51 : .51;
      B.beam(steel, [post,k+.21,z], [post,k+1.21,-z], .082, { color: zinc });
    }
    for (const x of [2.81, 4.88, 7.02]) B.box(steel, .13, 1.53, 1.1, sign*x, 8.1, 0, { color: zinc });
    for (const q of [-1,1]) {
      const x = sign * 4.95, a = x - 2.2*q, b = x + 2.2*q, z = q*.59;
      B.quad(art, [a,7.44,z], [b,7.44,z], [b,8.76,z], [a,8.76,z], { uv: uv(0) });
    }
  }
  B.setFrame();
}

function crossings(B, T, steel, art) {
  // Spectator routes and light race trusses. In local coordinates +z
  // faces the approaching driver and +x is the right side of the road.
  for (const [s, row, walkway] of [[390, 1], [1020, 0], [2030, 5], [2330, 4, true], [2870, 0, true]]) {
    const i = indexAt(T, s), yaw = Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2;
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(T.x[i], T.h[i], -T.y[i]));
    const a = -T.wallL[i] - .86, b = T.wallR[i] + .86, centre = (a + b) / 2;
    const w = b - a, depth = walkway ? 1.22 : .48;
    for (const x of [a, b]) {
      B.box(steel, .68, .48, depth * 2.35, x, .2, 0, { color: graphite });
      for (const z of [-depth + .12, depth - .12]) {
        B.box(steel, .22, 6.1, .22, x, 2.84, z, { color: zinc });
        B.beam(steel, [x, 4.22, z], [x + (x === a ? 1.38 : -1.38), 5.56, z], .1, { color: zinc });
      }
      for (let k = 0; k < 4; k++) {
        const z = (k % 2 ? -1 : 1) * (depth - .2);
        B.beam(steel, [x, .4 + 1.3 * k, z], [x, 1.7 + 1.3 * k, -z], .085, { color: zinc });
      }
    }
    B.box(steel, w + .58, .26, 2 * depth, centre, 5.48, 0, { color: graphite });
    for (let x = a; x <= b; x += 1.3) B.box(steel, .11, .12, depth * 2, x, 5.32, 0, { color: zinc });
    for (const q of [1, -1]) {
      const z = q * depth;
      for (let x = a; x <= b; x += 1.78) B.box(steel, .066, 1.76, .064, x, 6.38, z - q * .14, { color: zinc });
      B.box(steel, w + .58, .075, .09, centre, 7.23, z, { color: graphite });
      const l = centre - q * (w / 2 + .29), r = centre + q * (w / 2 + .29);
      B.quad(art, [l, 5.58, z], [r, 5.58, z], [r, 7.21, z], [l, 7.21, z], { uv: uv(row) });
    }
  }
  B.setFrame();
}

// Sheltered marshal stations and brackets for the live flag displays.
// The apron rises above the sill, with a handrail and an extinguisher
// behind the catch fence. Folded flags stay put when the circuit is clear.
function marshals(root, B, T, steel) {
  const mounts = root.userData.flagMounts = [];
  const posts = [
    [176, L], [336, L], [522, R], [721, R], [856, L], [1088, L], [1208, R],
    [1320, L], [1470, R], [1952, L], [2070, R], [2230, L], [2350, R],
    [2510, R], [2662, L], [2890, L], [2984, L], [3226, L],
  ];
  const paint = material({ vertexColors: true, roughness: .82 });
  paint.userData.noUV = true;
  for (const [station, side] of posts) {
    const i = indexAt(T, station), d = wallAt(T, i, side);
    const yaw = Math.atan2(T.ty[i], T.tx[i]) + (side === R ? Math.PI : 0);
    const p = point(T, i, d + 1.14 * side);
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(...p));
    B.box(steel, 2.52, .14, 1.17, 0, .34, 0, { color: graphite });
    for (const x of [-1.18, 1.18]) {
      for (const z of [-.52, .52]) B.box(steel, .072, 2.83, .072, x, 1.15, z, { color: zinc });
      B.box(steel, .045, .045, 1.04, x, 1.47, 0, { color: zinc });
    }
    for (const h of [.92, 1.47, 2.45]) B.box(steel, 2.4, .05, .06, 0, h, -.52, { color: zinc });
    B.box(steel, 2.62, .11, 1.38, 0, 2.56, 0, { color: lin('#e1deda') });
    B.box(steel, 2.62, .065, .04, 0, 2.54, .695, { color: orange });
    for (const x of [-.47, .47]) {
      addPerson(B, paint, x > 0 ? 'stand' : 'hips', x, .41, .04, -side * (x > 0 ? .37 : .68),
        { suit: x > 0 ? '#f76616' : '#f2410b', lid: '#f8f7f5', helmet: x > 0 });
    }
    B.tube(paint, [-.97, .41, .32], [-.97, 1.03, .32], .118, 8, { color: lin('#c81726') });
    B.box(steel, .23, .075, .12, -.97, 1.06, .32, { color: graphite });
    for (const [k, color] of ['#d42621', '#f5ca12', '#2b9c56', '#004cbb'].entries()) {
      const x = .79 + .095 * k;
      B.tube(paint, [x, .5, .25], [x, 1.58 + .04 * k, .28], .045, 5, { color: lin(color) });
    }

    // Suspend from the fence. No posts on the running surface.
    const at = point(T, i, d + .29 * side);
    const centre = point(T, i, d - .94 * side, 3.23);
    B.setFrame();
    B.beam(steel, at, [at[0], at[1] + 3.62, at[2]], .094, { color: zinc });
    B.beam(steel, [at[0], at[1] + 3.23, at[2]], centre, .09, { color: graphite });
    mounts.push({ i, centre, yaw: Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2 + side * .2 });
    if (mounts.length % 4 === 0) B.flush(root, () => ({ cast: false }));
  }
  B.flush(root, () => ({ cast: false }));
}

export function buildPerimeter(root, T, night = false) {
  const kit = barrierKit(root), art = decals(), B = new Batch();
  barriers(root, T, kit);
  hoardings(B, T, art, kit.steel);
  startBridge(B, T, kit.steel, art);
  crossings(B, T, kit.steel, art);
  B.flush(root);
  countdown(root, T, B, kit.steel, night);
  marshals(root, B, T, kit.steel);
}
