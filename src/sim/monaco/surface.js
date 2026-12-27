import { buildEscapes } from './escapes.js';

// Local estimates. Metres from the grid, racing width, then
// the usable shoulders to each barrier. The pit branch replaces its own edge.
// Keep the chicane fans independent from the narrow harbour-side pavement.
const sections = [
  [0, 10, .52, .55], [100, 10.4, .48, .58], [160, 10.5, .55, .72],
  [178, 10.6, .8, 1], [192, 10.7, .75, 1.4], [208, 10.8, 1.05, 1.5],
  [221, 10, 1.4, 1.25], [250, 9.8, 1.6, .5], [280, 9.6, .56, .52],
  [368, 8.8, .78, .88], [478, 8.6, .96, .78], [520, 8.5, .68, .62],
  [626, 9.2, .9, .66], [686, 9.6, 1, 1.3], [725, 9.6, 1, 1.88], [772, 9.4, 1.2, 1.45],
  [811, 9.8, 1, 1.1], [849, 10, .8, .84], [875, 10.2, 1.65, 1.14], [895, 10.2, 2.12, 1.3],
  [929, 9.7, .9, .6], [1000, 9.6, .45, .48], [1080, 9.5, .52, .65],
  [1110, 9.8, .64, 1.1], [1124, 9.6, .95, 1.2], [1144, 9.2, 1.3, 1.2],
  [1180, 8.8, .66, .85], [1227, 8.6, .9, 1.36], [1258, 9.4, 1.2, 1.84],
  [1292, 8.8, 1, 1.42], [1316, 8.5, .5, .5], [1332, 8.8, 2.26, 1.2], [1344, 8.8, 2.92, 1.2],
  [1376, 9.2, .98, .78], [1412, 9.5, 1.25, .68], [1437, 9.4, 1.42, 1.3],
  [1466, 9.4, 1.4, .76], [1490, 9.4, .5, .5], [1890, 9.4, .5, .5],
  [1990, 10, .42, .46], [2060, 10.3, .65, .86], [2082, 9.4, .45, 1.15],
  [2088, 9.2, .36, 1.28], [2096, 9.1, 2.56, 1.3], [2105, 9, 3.15, 1.58], [2115, 9.4, 2.5, 2.3],
  [2130, 9.6, 1.85, 2.3], [2150, 9.6, 1.25, 1.62], [2175, 9.4, .85, .85],
  [2210, 9.2, .46, .46], [2320, 9.4, .38, .56], [2377, 9.5, 1.25, 1.38],
  [2410, 9.5, .5, 1.25], [2450, 9.8, .58, .45], [2505, 10, .68, 1.26],
  [2530, 9.7, 1.1, 2.7], [2568, 10, 2.4, 1.4], [2610, 9.8, 1.6, 1.14],
  [2650, 9.7, .64, .61], [2688, 9.8, 1.1, .82], [2702, 9.3, 1.18, 1.31],
  [2716, 9.4, 2.55, 6.35], [2726, 9.6, 2.21, 7.16], [2755, 10, 1, 2.8],
  [2780, 10, .56, .85], [2850, 9.6, .53, .45], [2898, 9.5, 1.88, 1.15], [2908, 9.5, 3.36, 1.22], [2916, 9.4, 2.62, 1.22],
  [2925, 9.4, 1.5, 1.28], [2948, 9.5, .93, .61], [2990, 9.8, .92, .76],
  [3010, 9.8, 2.55, 1.4], [3040, 9.4, 1.42, .82], [3090, 9.4, .62, .5],
  [3150, 10, .51, .55], [3337, 10, .52, .55],
];

// Crossfall (degrees left high). The low point switches sides with the
// cambered descent, then returns to the sea side at the tunnel entrance.
export const camber = [
  [0, 0], [380, 0], [420, .2], [490, -.8], [560, .35], [612, .76],
  [682, -.6], [750, -1.65], [805, -1.2], [855, .32], [898, 1.32],
  [963, -.3], [1030, -.6], [1090, .7], [1120, 1.65], [1162, 1],
  [1190, -.3], [1223, -.95], [1258, -1.86], [1286, -1.2], [1338, 1.3],
  [1380, -.45], [1435, 1.19], [1465, .11], [1515, -.84], [1600, -.77],
  [1730, -.59], [1880, -.65], [1990, -.84], [2050, -.5], [2095, -.08],
  [2145, .19], [2240, -.5], [2380, -1.24], [2460, -.28], [2532, -.14],
  [2580, .21], [2640, -.36], [2710, .12], [2760, -.33], [2850, -.2],
  [2900, 0], [2960, 0], [3130, 0],
].map(([s, angle]) => [s / 3337, angle]);

// Station, half wavelength and signed settlement (mm). In particular,
// the crest on the run from Casino to Mirabeau and the approach to the
// Nouvelle Chicane after the fast downhill tunnel exit.
const relief = [
  [408, 11, 8], [465, 9, -9], [518, 8, 10], [604, 13, -8], [687, 10, 9],
  [778, 8, -6], [843, 6, 7], [917, 9, -11], [953, 10, -13], [976, 12, 28],
  [991, 9, -16], [1041, 8, 10], [1086, 7, -9], [1178, 9, 9], [1225, 8, -11],
  [1290, 7, 7], [1378, 9, -8], [1475, 8, 10], [1538, 8, -7], [1650, 10, 6],
  [1790, 11, -5], [1875, 8, 9], [1900, 11, -12], [1964, 10, 15], [2005, 8, -13],
  [2024, 10, 10], [2062, 9, -8], [2135, 7, 9], [2216, 9, -10], [2316, 8, 7],
  [2384, 9, -9], [2476, 8, 8], [2534, 8, 9], [2574, 7, -8], [2622, 8, 6],
  [2691, 7, -7], [2736, 9, 9], [2819, 8, -8], [2896, 7, 6],
];

const L = 1, R = -1;
export const kerbZones = [
  // Sainte Dévote, Beau Rivage, Massenet and Casino Square
  [R, 190, 210, 2], [L, 214, 246, 4], [L, 472, 494, 5],
  [L, 719, 832, 1], [R, 814, 842, 5], [R, 871, 908, 1], [L, 914, 936, 4],
  // Mirabeau Haute, the tight hotel island, Mirabeau Bas and Portier
  [R, 1106, 1151, 2], [L, 1152, 1170, 5], [R, 1208, 1284, 5], [L, 1236, 1280, 6],
  [R, 1320, 1353, 1], [L, 1358, 1382, 4], [R, 1420, 1445, 2], [L, 1450, 1472, 4],
  // Nouvelle Chicane and Tabac
  [R, 1992, 2076, 4], [R, 2100, 2122, 3], [R, 2122, 2136, 4], [L, 2138, 2155, 1], [R, 2158, 2180, 4],
  [L, 2360, 2388, 2], [R, 2390, 2415, 4],
  // Louis Chiron and the return around the swimming pool
  [L, 2514, 2540, 1], [R, 2556, 2586, 2], [L, 2589, 2628, 4],
  [R, 2687, 2708, 2], [L, 2712, 2738, 3], [R, 2740, 2768, 4],
  // The pit entry must stay flat between Rascasse and Anthony Noghès.
  [R, 2998, 3016, 2], [L, 3024, 3054, 4],
];

// Each transverse section reads from the paint toward the wall as
// [offset in m, trough in mm, crest in mm]. Low flat approach strips,
// narrow mouldings on the hairpin island and raised yellow chicane pads
// differ in both shape and tyre response.
export const profiles = {
  1: { surface: 'kerb', pitch: .48, section: [
    [0, 0, 0], [.18, 9, 12], [.74, 32, 49], [.91, 32, 47], [1, 0, 0],
  ] },
  2: { surface: 'kerbHigh', pitch: .46, section: [
    [0, 0, 0], [.45, 18, 30], [.65, 29, 47], [.76, 61, 78], [1.04, 64, 88], [1.15, 0, 0],
  ] },
  3: { surface: 'kerb', pitch: .45, pad: 1.06, section: [
    [0, 0, 0], [.38, 16, 26], [.82, 33, 58], [1.06, 38, 38],
    [1.16, 85, 85], [1.29, 126, 126], [1.42, 144, 144], [1.55, 137, 137],
    [1.68, 98, 98], [1.85, 0, 0],
  ] },
  4: { surface: 'kerbExit', pitch: .54, section: [
    [0, 0, 0], [.33, 8, 13], [.9, 22, 35], [1.15, 18, 29], [1.23, 0, 0],
  ] },
  5: { surface: 'kerbFlat', pitch: .56, section: [
    [0, 0, 0], [.22, 6, 11], [.58, 14, 20], [.66, 0, 0],
  ] },
  6: { surface: 'kerbHigh', pitch: .42, section: [
    [0, 0, 0], [.15, 7, 11], [.37, 56, 58], [.58, 92, 96], [.8, 98, 99], [.89, 0, 0],
  ] },
};

export function shapeRoad(T) {
  const { N, ds, h } = T;
  T.halfWidth = new Float64Array(N);
  T.edges = {};
  for (const side of [L, R]) {
    T.edges[side] = {
      kerb: side === L ? T.kerbL : T.kerbR,
      shoulder: new Float64Array(N),
      teeth: new Array(N),
    };
  }
  let k = 1;
  for (let i = 0; i < N; i++) {
    const s = i * ds;
    while (s > sections[k][0]) k++;
    const a = sections[k - 1], b = sections[k];
    const t = (s - a[0]) / (b[0] - a[0]);
    const at = n => a[n] + (b[n] - a[n]) * t * t * (3 - 2 * t);
    T.halfWidth[i] = at(1) / 2;
    T.edges[L].shoulder[i] = at(2);
    T.edges[R].shoulder[i] = at(3);
  }
  for (const [s, r, mm] of relief) {
    for (let i = Math.ceil((s - r) / ds); i * ds < s + r; i++) {
      h[i] += mm * .0005 * (1 + Math.cos(Math.PI * (i * ds - s) / r));
    }
  }
  T.verticalCurve = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    T.verticalCurve[i] = (h[(i + 2) % N] - 2 * h[i] + h[(i + N - 2) % N]) / (4 * ds * ds);
  }
}

// Walk along the kerb itself. In the hairpin the inside radius is barely
// half that of the centreline. Store the same ribs for the mesh and tyres.
function layKerb(T, e, side, first, last, profile) {
  const { pitch, section } = profile;
  const width = section.at(-1)[0];
  let distance = 0;
  for (let i = first; i <= last; i++) {
    const j = i + 1;
    const a = side * (T.halfWidth[i] + width / 2), b = side * (T.halfWidth[j] + width / 2);
    const step = Math.hypot(T.x[j] + T.nx[j] * b - T.x[i] - T.nx[i] * a,
      T.y[j] + T.ny[j] * b - T.y[i] - T.ny[i] * a);
    const rows = e.teeth[i] = [];
    const add = m => {
      const f = (m - distance) / step;
      const phase = m / pitch % 1, rib = Math.min(phase / .75, (1 - phase) / .25);
      const taper = Math.min(1, (i + f - first) / 2, (last + 1 - i - f) / 2);
      const heights = section.map(([, low, high]) => .001 * taper * (low + (high - low) * rib));
      rows.push({ f, m, heights });
    };
    add(distance);
    for (let k = Math.floor(distance / pitch); k * pitch < distance + step; k++) {
      for (const m of [k * pitch, (k + .75) * pitch]) if (m > distance && m < distance + step) add(m);
    }
    add(distance + step);
    distance += step;
  }
}

export function finishRoad(T) {
  for (let i = 0; i < T.N; i++) if (Math.abs(T.pit.rel(i * T.ds)) < 400) T.camber[i] = 0;
  for (const side of [L, R]) {
    const e = T.edges[side], wall = e.wall = side === L ? T.wallL : T.wallR;
    const runoff = side === L ? T.runoffL : T.runoffR;
    const width = i => profiles[e.kerb[i]]?.section.at(-1)[0] ?? 0;
    // The normal shared clearance pass leaves at least 2.5 m of verge.
    // On these streets the barriers hem in even the white lines. Ease the
    // guardrail out before each casting and return it after the last tooth.
    for (let i = 0; i < T.N; i++) {
      let gap = e.shoulder[i];
      for (let k = -6; k <= 5; k++) {
        const u = Math.max(0, Math.abs(k + .5) - .5) / 6;
        gap = Math.max(gap, (width(i + k) + .1) * (1 - u * u * (3 - 2 * u)));
      }
      wall[i] = T.halfWidth[i] + gap;
      runoff[i] = 3;
      if (e.kerb[i] && e.kerb[i] !== e.kerb[i - 1]) {
        let last = i;
        while (e.kerb[last + 1] === e.kerb[i]) last++;
        layKerb(T, e, side, i, last, profiles[e.kerb[i]]);
      }
    }
    e.paved = wall.slice();
  }
  buildEscapes(T);
  T.surfaceAt = surfaceAt;
  T.contactHeight = contactHeight;
  T.contactIncludesVerge = true; // Paving stays flush through the pit junctions.
  T.kerbPitch = type => profiles[type]?.pitch;
  T.kerbSlope = (T, i, f, d, height) => {
    const side = Math.sign(d);
    return side * Math.max(0, height - contactHeight(T, i, f, d - side * .31)) / .31;
  };
}

function edgeOffset(T, i, f, d) {
  return Math.abs(d) - (T.halfWidth[i] + f * (T.halfWidth[(i + 1) % T.N] - T.halfWidth[i]));
}

function surfaceAt(T, surfaces, i, d, f = 0) {
  const x = edgeOffset(T, i, f, d);
  if (x <= 0) return surfaces.track;
  const p = profiles[T.edges[Math.sign(d)].kerb[i]];
  if (!p || x > p.section.at(-1)[0]) return surfaces.runoff;
  return p.pad && x > p.pad ? surfaces.sausage : surfaces[p.surface];
}

// The sweep has one diagonal per face. Intersect that same pair of
// triangles, reversing station order for the left side with its winding.
function contactHeight(T, i, f, d) {
  const x = edgeOffset(T, i, f, d);
  if (x <= 0) return 0;
  const e = T.edges[Math.sign(d)], rows = e.teeth[i];
  if (!rows) return 0;
  const section = profiles[e.kerb[i]].section;
  if (x >= section.at(-1)[0]) return 0;
  let k = 1, j = 1;
  while (k < rows.length - 1 && rows[k].f < f) k++;
  while (section[j][0] < x) j++;
  const a = rows[d > 0 ? k : k - 1], b = rows[d > 0 ? k - 1 : k];
  const u = (x - section[j - 1][0]) / (section[j][0] - section[j - 1][0]);
  const v = (f - a.f) / (b.f - a.f);
  return (1 - Math.max(u, v)) * a.heights[j - 1] + Math.min(u, v) * b.heights[j]
    + (u > v ? (u - v) * a.heights[j] : (v - u) * b.heights[j - 1]);
}
