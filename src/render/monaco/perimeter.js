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
// The upper return on the full-height screens is angled at 45 degrees,
// including the section from turns 13 to 15 upgraded for the 2024 race.
const grandstandNet = [netProfile[0], netProfile[1], [-.43, 4.25, 3.16]];
const lowNet = [[.27, 1, 0], [.27, 2.55, 1.38]];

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
  const net = material({ map: fenceFine(), transparent: true, opacity: .69, depthWrite: false, roughness: .78 });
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
  ['A V I O R A', '#00543f', '#f2d773', 'bold 95px Georgia, serif'],
  ['NORDLINE', '#16336a', '#ffffff', '900 96px Arial'],
  ['MERIDIAN', '#5b1436', '#ffffff', '91px Georgia, serif'],
  ['TYREX', '#ffcf18', '#b21822', 'italic 900 106px Arial'],
  ['TUNDRA', '#f3f3ee', '#b21d36', 'bold 95px Arial'],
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

// Race-week colour changes follow the lap. Short breaks at access points
// leave the Armco exposed. A zero side dresses both sides of the street.
// [side, start, end, campaign]
const posters = [
  [L, 4, 92, 3], [R, 44, 86, 3], [0, 96, 148, 3], [0, 154, 178, 3],
  [L, 216, 224, 2], [R, 210, 238, 1],
  [L, 234, 358, 4], [R, 264, 356, 4], [0, 376, 450, 1], [0, 454, 530, 4],
  [L, 536, 610, 4], [R, 544, 692, 4], [L, 628, 720, 4], [R, 702, 798, 4],
  [L, 726, 774, 4], [L, 800, 886, 2], [R, 816, 914, 2],
  [L, 892, 976, 5], [R, 928, 978, 5], [0, 984, 1066, 5], [R, 1070, 1174, 5],
  [L, 1080, 1104, 5], [L, 1138, 1212, 5], [R, 1180, 1212, 5],
  [R, 1224, 1286, 2], [R, 1292, 1312, 2], [L, 1326, 1374, 2],
  [L, 1386, 1410, 7], [R, 1372, 1458, 7], [L, 1458, 1474, 7],
  [0, 1482, 1506, 2], [0, 1510, 1648, 2], [0, 1676, 1786, 2],
  [R, 1792, 2034, 2], [L, 1800, 1900, 2], [L, 1914, 2022, 2], [0, 2040, 2072, 2],
  [L, 2072, 2086, 2], [L, 2096, 2112, 1], [L, 2116, 2140, 1],
  [L, 2144, 2264, 1], [R, 2194, 2268, 1], [0, 2276, 2354, 1],
  [R, 2360, 2418, 4], [L, 2360, 2464, 4], [R, 2426, 2528, 4],
  [L, 2470, 2564, 4], [R, 2542, 2580, 4], [0, 2596, 2670, 4],
  [R, 2680, 2742, 2], [L, 2750, 2788, 2], [0, 2794, 2856, 7],
  [L, 2862, 2904, 7], [R, 2870, 2904, 7], [0, 2910, 2938, 6],
  [L, 2942, 3024, 6], [R, 2974, 3010, 6], [L, 3042, 3138, 3],
  [R, 3050, 3170, 3], [L, 3148, 3248, 3], [R, 3180, 3310, 3],
  [L, 3260, 3328, 3],
];
const returns = { 1: 2, 5: 5, 8: 7, 10: 2, 15: 2 };
// Exposed orange ends at the hairpin, chicane and entrance to the straight.
const paintedTips = { [L]: [[2086, 2094]], [R]: [[1286, 1292], [3010, 3016]] };

const indexAt = (T, s) => Math.round(s / T.ds) % T.N;
const wallAt = (T, i, side) => side * (side === L ? T.wallL[i] : T.wallR[i]);
const closed = (T, i, side) => (side !== T.pit.side || !T.pit.entryGap[i]) && !T.edges[side].escape[i];

function point(T, i, d, h = 0) {
  return [T.x[i] + T.nx[i] * d, T.h[i] + camberY(T, i, d) + h, -T.y[i] - T.ny[i] * d];
}

// Wrap the three steel beams with a printed panel. Raising it above the
// railing would put an opaque band across the driver's view of the town.
function hoardings(B, { S, artwork }, side, art) {
  for (let a = 0, b; a < S.N; a = b) {
    const row = artwork[a];
    b = a + 1;
    while (b < S.N && artwork[b] === row) b++;
    if (row < 0) continue;
    const points = [], lengths = [0];
    for (let i = a; i <= b; i++) {
      const p = point(S, i % S.N, -side * .018, .075);
      const prev = points.at(-1);
      if (prev) lengths.push(lengths.at(-1) + Math.hypot(p[0] - prev[0], p[2] - prev[2]));
      points.push(p);
    }
    const span = lengths.at(-1), repeats = Math.max(1, Math.round(span / 6.4));
    const u = k => repeats * lengths[k] / span;
    const top = ([x, h, z]) => [x, h + .94, z];
    for (let k = 0; k < points.length - 1; k++) {
      const l = side === L ? k : k + 1, r = side === L ? k + 1 : k;
      B.quad(art, points[l], points[r], top(points[r]), top(points[l]), { uv: uv(row, side * u(l), side * u(r)) });
    }
  }
}

// The full-height screens with a returned top protect the spectator banks.
// Short vertical panels leave sight of the quay and the streets beyond.
// The island at Loews and the tunnel lining sit directly behind bare rails.
const OPEN = 0, LOW = 1, HIGH = 2;
const screens = {
  [L]: [
    [286, 617, LOW], [714, 840, LOW],                 // Beau Rivage, Hôtel de Paris
    [1150, 1206, LOW], [1206, 1330, OPEN],            // upper and lower garden
    [1330, 1384, LOW], [1424, tunnel.entry, LOW],     // Mirabeau Bas, Portier
    [tunnel.exit, 2062, LOW], [2062, 2120, OPEN],     // quay and chicane island
    [2120, 2180, LOW], [2320, 2416, LOW],             // Tabac inside
    [2910, 2944, LOW],
  ],
  [R]: [
    [362, 552, LOW], [837, 944, LOW],                // climb and Casino garden
    [1090, 1164, LOW], [1308, 1380, LOW],
    [1408, tunnel.entry, LOW], [tunnel.exit, 2042, LOW],
    [2150, 2280, LOW], [2590, 2698, LOW],            // retaining wall, pool
    [2712, 2778, LOW], [2888, 2944, LOW],
  ],
};
function screen(s, side) {
  if (s >= tunnel.entry && s < tunnel.exit) return OPEN;
  for (const [a, b, level] of screens[side]) if (s >= a && s < b) return level;
  return HIGH;
}

// [receiving side, from, to], including the recovery bays, not the inside
// of the apex where the driver needs to sight the next change of direction.
const impactZones = [
  [L, 216, 226], [R, 762, 794], [L, 898, 924], [L, 1138, 1156],
  [R, 1244, 1286], [L, 1352, 1370], [L, 1458, 1464],
  [L, 2120, 2152], [R, 2378, 2412],
  [R, 2548, 2564], [R, 2734, 2754],
  [L, 2912, 2944], [L, 3000, 3024],
];
const crush = [[0, -.16, 0], [0, 1.01, .93], [.075, 1.09, 1], [.87, 1.09, .96]];
const pack = [[.87, -.14, 0], [.87, 1.32, 1]];
const sill = [[.19, -2], [.19, .08], [.35, .08], [.35, -2]];
const lid = [[.87, 1.32], [1.4, 1.32], [1.4, -2]];
const cable = ([d, h]) => [[d, h - .012], [d, h + .012]];
const cables = [[.27, 2.8], grandstandNet[1], grandstandNet[2]].map(cable);
const lowCables = [[.27, 1.83], [.27, 2.55]].map(cable);

// Sweep all the fittings along one continuous contour per side. A runoff
// can turn back on itself in road coordinates. Splice in its actual outline
// so neither the rails nor the thinner cables can bridge the opening.
function boundary(T, side) {
  const zones = impactZones.filter(([q]) => q === side);
  const mouths = new Map(T.escapes.filter(b => b.side === side).map(b => [b.start, b]));
  const S = { x: [], y: [], h: [], nx: [], ny: [], camber: [], ds: T.ds, width: T.width };
  // The shared pit walls use the same T.wallR offsets. Their structure
  // is built in pits.js but their track-facing panels continue through.
  const print = new Int8Array(T.N).fill(-1);
  for (const [q, a, b, row] of posters) {
    if (!q || q === side) print.fill(row, indexAt(T, a), indexAt(T, b));
  }
  const solid = [], pad = [], level = [], station = [], artwork = [];
  function row(x, y, h, bank, closed, cushion, mesh, i, sign = print[i]) {
    artwork.push(sign);
    S.x.push(x); S.y.push(y); S.h.push(h); S.camber.push(bank);
    solid.push(closed); pad.push(cushion); level.push(mesh); station.push(i);
  }
  for (let i = 0; i < T.N; i++) {
    const bay = mouths.get(i);
    if (bay) {
      for (const p of bay.points.slice(0, -1)) {
        const sign = p.pad || bay.turn === 5 || bay.turn === 10 ? returns[bay.turn] : -1;
        row(p.x, p.y, p.h, 0, true, !!p.pad, LOW, -1, sign);
      }
      i = bay.end - 1;
      continue;
    }
    const d = wallAt(T, i, side), s = (i + .5) * T.ds, wall = closed(T, i, side);
    const cushion = wall && zones.some(([, a, b]) => s >= a && s < b);
    row(T.x[i] + T.nx[i] * d, T.y[i] + T.ny[i] * d, T.h[i] + camberY(T, i, d),
      T.camber[i], wall, cushion, wall ? screen(s, side) : OPEN, i);
  }
  S.N = S.x.length;
  const offset = new Float32Array(S.N), setback = new Float32Array(T.N);
  for (let i = 0; i < S.N; i++) {
    const a = (i + S.N - 1) % S.N, b = (i + 1) % S.N;
    const dx = S.x[b] - S.x[a], dy = S.y[b] - S.y[a], m = Math.hypot(dx, dy);
    S.nx.push(-dy / m); S.ny.push(dx / m);
    // The posts stand behind the entire cushion and tyre stack. Taper
    // the wire over two panels either side of an exposed end plate.
    offset[i] = pad[a] || pad[i] ? 1.16 : pad[(a + S.N - 1) % S.N] || pad[b] ? .48 : 0;
    if (station[i] >= 0) setback[station[i]] = offset[i];
  }
  return { S, solid, pad, level, offset, setback, artwork, station };
}

function barriers(root, T, kit, B, art) {
  const { net, steel, armco } = kit;
  const pads = material({ map: cushions(), roughness: .81 });
  const rubber = material({ map: tyreWall(), roughness: .9 });
  const painted = material({ color: 0xff7b0b, map: armco.map, roughness: .59 });
  const backing = material({ color: 0x37393d, roughness: .92 });
  const shade = new THREE.MeshBasicMaterial({ map: contactStrip(), transparent: true, depthWrite: false,
    color: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -1 });
  const supports = new Batch({ uv: false });
  const add = (geom, mat, cast = false) => {
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true; mesh.castShadow = cast;
    if (mat === net) { mesh.renderOrder = 3; mesh.userData.noAO = true; }
    root.add(mesh);
  };
  const setback = {};
  for (const side of [L, R]) {
    const edge = boundary(T, side);
    hoardings(B, edge, side, art);
    const { S, solid, pad, level, offset, station } = edge;
    setback[side] = edge.setback;
    const rail = i => solid[i] && !pad[i], buffered = i => pad[i];
    const high = i => level[i] === HIGH, low = i => level[i] === LOW;
    const sweep = (profiles, mat, mask, uLen, wire, cast) => add(profileStrip(S,
      { d: i => wire ? side * offset[i] : 0, side, profiles, mask, uLen, compact: true, uv: !!uLen }), mat, cast);

    const tip = i => paintedTips[side].some(([a, b]) => {
      const s = (station[i] + .5) * T.ds;
      return s >= a && s < b;
    });
    sweep(railProfiles, armco, i => rail(i) && !tip(i), 4);
    sweep(railProfiles, painted, i => rail(i) && tip(i), 4);
    sweep([sill], backing, rail);
    sweep([crush], pads, buffered, 7.2);
    sweep([pack], rubber, buffered, 5.4);
    sweep([lid], backing, buffered);
    sweep([grandstandNet], net, high, 1.12, true);
    sweep(cables, backing, high, null, true);
    sweep([lowNet], net, low, 1.12, true);
    sweep(lowCables, backing, low, null, true);
    // The single backing strip casts the shadow of the folded steel.
    sweep([[[.12, -.28], [.12, 1.03]]], backing, i => solid[i], null, false, true);
    add(ribbon(S, { d0: () => 0, d1: () => -side * .83, compact: true,
      mask: i => solid[i] && solid[(i + S.N - 1) % S.N], y: () => .006 }), shade);

    // Measure along the fence itself. Around the hairpin the two sides
    // have radically different lengths between identical lap stations.
    let step = 0, count = 0;
    for (let i = 0; i < S.N; i++) {
      if (!solid[i]) { step = count = 0; continue; }
      const j = (i + 1) % S.N, a = point(S, i, 0), b = point(S, j, 0);
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (buffered(i) !== buffered(j)) {
        const p = (off, h) => point(S, j, side * off, h);
        supports.quad(steel, p(0, -.2), p(.87, -.2), p(.87, 1.09), p(0, 1.09), { color: graphite });
        supports.quad(steel, p(.87, -.2), p(1.4, -.2), p(1.4, 1.32), p(.87, 1.32), { color: graphite });
      }
      const upright = (at, height, back) => {
        supports.beam(steel, at(back + .29, -.12), at(back + .29, height === HIGH ? 3.59 : 2.59), .085, { color: zinc });
        if (height === HIGH) supports.beam(steel, at(back + .29, 3.55), at(back - .43, 4.27), .078, { color: zinc });
      };
      if (level[i] !== level[j]) {
        upright((x, h) => point(S, j, side * x, h), Math.max(level[i], level[j]), offset[j]);
      }
      for (; step < len; step += 2) {
        const t = step / len, mix = (v, w) => v + (w - v) * t;
        const at = (x, h) => [mix(a[0], b[0]) + side * x * mix(S.nx[i], S.nx[j]),
          mix(a[1], b[1]) + h, mix(a[2], b[2]) - side * x * mix(S.ny[i], S.ny[j])];
        if (rail(i)) supports.beam(steel, at(.15, -.1), at(.15, 1.07), .157, { color: zinc });
        if (++count % 2 || level[i] === OPEN) continue;
        const back = mix(offset[i], offset[j]);
        upright(at, level[i], back);
      }
      step -= len;
      if (i % 420 === 419) supports.flush(root, () => ({ cast: false }));
    }
  }
  supports.flush(root, () => ({ cast: false }));
  return setback;
}

// Distances count back from turn-in, in lap metres. The fast run out of
// the tunnel gets the longest sequence, with the first sign in daylight.
export const brakingBoards = [
  { turn: 1, at: 178, side: R, max: 150 },
  { turn: 3, at: 698, side: R, max: 100 },
  { turn: 5, at: 1098, side: R, max: 100 },
  { turn: 6, at: 1230, side: R, max: 50 },
  { turn: 8, at: 1404, side: L, max: 50 },
  { turn: 10, at: 2080, side: R, max: 200 },
  { turn: 12, at: 2352, side: R, max: 100 },
  { turn: 13, at: 2502, side: R, max: 50 },
  { turn: 15, at: 2676, side: L, max: 100 },
  { turn: 17, at: 2894, side: L, max: 100 },
];

function countdown(root, T, B, steel, night, setback) {
  const faces = new Map();
  function plate(text) {
    if (!faces.has(text)) {
      // Upright numbers on the outside of the street, including
      // Mirabeau and the tunnel descent. Keep each digit full-sized.
      const [c, g] = cnv(192, 448);
      g.fillStyle = '#fafaf6'; g.fillRect(0, 0, 192, 448);
      g.fillStyle = g.strokeStyle = '#080a10'; g.lineWidth = 6;
      g.strokeRect(8, 8, 176, 432);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 161px Arial';
      for (let i = 0; i < text.length; i++) {
        g.fillText(text[i], 96, 236 + 133 * (i - (text.length - 1) / 2), 148);
      }
      const map = canvasTex(c);
      // Reflective white backing stays readable in shade and under headlights.
      faces.set(text, material({ map, vertexColors: true, emissiveMap: map, emissive: night ? 0xc4c4bd : 0x727273 }));
    }
    return faces.get(text);
  }
  const hang = (i, side, text) => {
    const d = wallAt(T, i, side), [x, h, z] = point(T, i, d - side * .39, 2.14);
    const j = (i + T.N - Math.round(32 / T.ds)) % T.N;
    const yaw = Math.atan2(T.x[j] - x, -T.y[j] - z);
    const post = d + side * (.29 + setback[side][i]);
    B.setFrame();
    B.beam(steel, point(T, i, post, .6), point(T, i, post, 2.72), .082, { color: zinc });
    for (const y of [-.48, .48]) {
      B.beam(steel, point(T, i, post, 2.14 + y), [x, h + y, z], .056, { color: zinc });
    }
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, h, z));
    B.box(steel, .64, 1.46, .10, 0, 0, -.01, { color: graphite, skip: 'f' });
    B.quad(plate(text), [-.31, -.72, .04], [.31, -.72, .04], [.31, .72, .04], [-.31, .72, .04]);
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

function crossings(B, T, steel, art, setback) {
  // Spectator routes and light race trusses. In local coordinates +z
  // faces the approaching driver and +x is the right side of the road.
  // Leave the downhill sight line from the tunnel to the chicane clear,
  // including the 50 m board that hangs on the right at kilometre 2.03.
  for (const [s, row, walkway] of [[256, 1], [586, 4], [988, 5], [2302, 4, true], [2860, 7], [2938, 6, true]]) {
    const i = indexAt(T, s), yaw = Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2;
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(T.x[i], T.h[i], -T.y[i]));
    const a = -T.wallL[i] - .86 - setback[L][i], b = T.wallR[i] + .86 + setback[R][i];
    const centre = (a + b) / 2;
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
function marshals(root, B, T, steel, setback) {
  const posts = [
    [150, L], [368, R], [536, R], [624, L], [698, R], [790, L], [922, R],
    [1074, L], [1230, R], [1380, L], [1478, L], [1906, L], [2028, L],
    [2188, R], [2422, R], [2536, R], [2748, R], [2864, R], [3034, L], [3252, L],
  ];
  const paint = material({ vertexColors: true, roughness: .82 });
  paint.userData.noUV = true;
  for (const [n, [station, side]] of posts.entries()) {
    const i = indexAt(T, station), d = wallAt(T, i, side);
    const yaw = Math.atan2(T.ty[i], T.tx[i]) + (side === R ? Math.PI : 0);
    const p = point(T, i, d + (1.14 + setback[side][i]) * side);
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

    // White extinguisher placard and the fluorescent recovery markings
    // from sections 25–26 of the 2025 Monaco race director's notes.
    const white = lin('#fffdf7'), red = lin('#d11525');
    B.box(paint, .41, .55, .026, -.97, 1.94, .94, { color: white });
    B.box(paint, .155, .268, .01, -.97, 1.90, .961, { color: red });
    B.box(paint, .045, .06, .01, -.97, 2.06, .961, { color: red });
    B.box(paint, .188, .035, .01, -.97, 2.103, .961, { color: red });
    B.beam(paint, [-.84, 1.88, .966], [-.87, 2.08, .966], .029, { color: red });
    B.setFrame();
    const j = i + 1;
    if (closed(T, i, side) && !setback[side][i] && !setback[side][j]) {
      const patch = (k, h) => point(T, k, wallAt(T, k, side) - side * .031, h);
      const a = patch(i, .07), b = patch(j, .07), c = patch(j, 1.02), e = patch(i, 1.02);
      const trim = (u, v) => u.map((x, k) => x + .34 * (v[k] - x));
      B.quad(steel, a, trim(a, b), trim(e, c), e, { color: orange });
    }
    if (n % 4 === 3) B.flush(root, () => ({ cast: false }));
  }

  // The numbered light panels on the 2025 FIA circuit plan have their
  // own stations. This puts panels 11 and 12 under the gallery without
  // squeezing a marshal cabin between the rail and the tunnel lining.
  const mounts = root.userData.flagMounts = [];
  for (const [station, side] of [
    [3306, L], [136, L], [418, R], [566, L], [744, R], [904, L], [1082, L],
    [1238, R], [1330, L], [1388, L], [1512, L], [1740, L], [1988, L],
    [2238, L], [2506, R], [2666, L], [2858, L], [2984, L], [3158, L],
  ]) {
    const i = indexAt(T, station), d = wallAt(T, i, side);
    const at = point(T, i, d + (.29 + setback[side][i]) * side);
    const centre = point(T, i, d - .94 * side, 3.23);
    B.beam(steel, at, [at[0], at[1] + 3.62, at[2]], .094, { color: zinc });
    B.beam(steel, [at[0], at[1] + 3.23, at[2]], centre, .09, { color: graphite });
    const j = (i + T.N - indexAt(T, 22)) % T.N;
    mounts.push({ i, centre, yaw: Math.atan2(T.x[j] - centre[0], -T.y[j] - centre[2]) });
  }
  B.flush(root, () => ({ cast: false }));
}

export function buildPerimeter(root, T, night = false) {
  const kit = barrierKit(root), art = decals(), B = new Batch();
  const setback = barriers(root, T, kit, B, art);
  startBridge(B, T, kit.steel, art);
  crossings(B, T, kit.steel, art, setback);
  B.flush(root);
  countdown(root, T, B, kit.steel, night, setback);
  marshals(root, B, T, kit.steel, setback);
}
