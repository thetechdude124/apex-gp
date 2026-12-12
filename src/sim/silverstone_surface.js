import { pitJunctions, exitBands } from './silverstone_pit.js';

// The gravel bed on the inside of Club is set back from both the
// track and the pit shortcut. Its long side runs alongside the shortcut.
export const clubTrap = {
  x: 132, y: -244, halfX: 29, halfY: 28, angle: .17, radius: 2,
  margin(x, y) {
    const dx = x - this.x, dy = y - this.y, c = Math.cos(this.angle), s = Math.sin(this.angle);
    const u = Math.abs(c * dx - s * dy) - this.halfX + this.radius;
    const v = Math.abs(s * dx + c * dy) - this.halfY + this.radius;
    return Math.hypot(Math.max(0, u), Math.max(0, v)) - this.radius;
  },
  height(x, y) { return 2.42 + .006 * (x - this.x) - .009 * (y - this.y); },
};

// Cross-sections from the white lines outwards. All lengths are in metres.
// [station, wall from centre, hard shoulder from edge, gravel depth beyond
// shoulder]. Beyond the trap is mown grass. Final extents respect the shared
// clearance pass, especially between the Wellington and National straights.
const left = [
  [0, 14, 1], [100, 15, 0.45], [220, 32, 1], [256, 42, 7],
  [278, 64, 16, 24], [310, 88, 23, 58], [368, 72, 18, 48],
  [442, 72, 13, 50], [504, 69, 14, 45], [560, 48, 12, 25],
  [618, 31, 0.3], [680, 43, 2], [720, 59, 15, 15],
  [782, 82, 31, 45], [824, 69, 27, 36], [868, 24, 9], [900, 14, 2.8], [920, 13, 2.8], [954, 17, 2.8],
  [970, 23, 0.3], [1040, 28, 0.25], [1118, 25, 2], [1190, 20, 0.4],
  [1310, 17, 0.25], [1550, 16, 0.3], [1730, 23, 0.4],
  [1800, 20, 3], [1870, 18, 4], [1930, 40, 15, 9],
  [1990, 54, 10, 32], [2060, 47, 6, 34], [2120, 41, 7, 29],
  [2220, 30, 6, 16], [2300, 24, 2, 8], [2400, 21, 4],
  [2550, 18, 3], [2650, 12, 4], [2760, 13, 1], [2840, 19, 2],
  [2900, 40, 13, 9], [2960, 77, 36, 31], [3020, 84, 50, 27],
  [3090, 66, 37, 20], [3160, 38, 17, 12], [3240, 27, 4],
  [3340, 28, 0.4], [3450, 26, 2.8], [3538, 28, 3],
  [3580, 42, 8, 12], [3620, 60, 19, 29], [3670, 55, 15, 31],
  [3730, 30, 4, 10], [3775, 21, 2], [3850, 39, 6, 16],
  [3920, 68, 16, 41], [3970, 67, 18, 38], [4050, 43, 8, 25],
  [4150, 24, 0.35], [4360, 18, 0.3], [4630, 21, 0.3], [4760, 36, 0.4],
  [4820, 46, 3, 5], [4900, 65, 17, 33], [4970, 81, 22, 50],
  [5040, 75, 16, 50], [5110, 64, 14, 34], [5200, 41, 2, 12],
  [5270, 30, 0.5], [5330, 23, 15], [5390, 14, 7], [5420, 16, 7],
  [5466, 44, 34], [5520, 53, 22, 24], [5580, 45, 16, 19],
  [5640, 37, 13, 15], [5690, 34, 9, 17], [5780, 32, 5, 18],
  [5840, 24, 4, 11], [5880, 15, 1], [5891, 14, 1],
];
const right = [
  [0, 45, 40], [170, 45, 40], [212, 23, 18], [260, 16, 8],
  [296, 15, 0.4], [362, 22, 0.3], [422, 34, 4], [480, 62, 18, 34],
  [542, 70, 26, 32], [597, 62, 22, 29], [644, 34, 6, 17], [690, 22, 0.4],
  [752, 14, 2.7], [800, 20, 2.7], [854, 26, 3], [900, 49, 21, 15],
  [926, 74, 27, 39], [982, 55, 24, 20], [1035, 37, 13, 14],
  [1070, 39, 16, 13], [1095, 45, 23, 13], [1128, 64, 34, 21], [1172, 63, 36, 18], [1220, 42, 18, 14],
  [1290, 23, 4], [1390, 16, 0.4], [1580, 18, 0.4], [1700, 24, 2],
  [1770, 43, 9, 17], [1830, 61, 17, 36], [1880, 57, 20, 27],
  [1920, 35, 10, 9], [1990, 18, 2], [2080, 20, 1], [2170, 16, 0.45],
  [2310, 13, 0.3], [2430, 11, 1], [2500, 14, 5],
  [2580, 16, 10], [2850, 16, 10], [2920, 20, 5], [2960, 20, 1],
  [3080, 23, 0.25], [3210, 19, 0.3], [3400, 28, 3], [3480, 38, 6],
  [3530, 30, 4], [3592, 20, 3], [3640, 32, 24], [3690, 49, 29, 12],
  [3770, 57, 13, 36], [3830, 46, 12, 24], [3900, 26, 1], [3950, 26, 2],
  [4020, 43, 22], [4100, 43, 18, 12], [4200, 28, 4],
  [4310, 18, 0.3], [4580, 18, 0.35], [4740, 22, 0.4], [4860, 25, 0.25],
  [4960, 24, 2], [5060, 25, 0.4], [5160, 21, 1],
  [5220, 20, 13], [5300, 18, 11], [5370, 19, 2], [5410, 24, 7],
  [5460, 16, 1], [5530, 22, 0.35], [5610, 25, 0.3], [5660, 14, 1],
  [5700, 18, 9], [5740, 45, 40], [5891, 45, 40],
];

const widths = [
  [0, 14], [246, 14], [293, 15], [570, 15], [710, 16.4], [764, 17],
  [920, 16.5], [980, 15], [1125, 15], [1220, 12], [1610, 12],
  [1760, 15], [2170, 15], [2400, 13], [2510, 14], [2820, 15],
  [2960, 14.6], [3400, 14.6], [3500, 15.5], [3630, 14.6], [3870, 15],
  [4020, 15.4], [4180, 12], [4600, 12], [4770, 15], [5280, 15],
  [5350, 14.5], [5410, 15.9], [5470, 15], [5650, 14.4], [5690, 14], [5891, 14],
];

// Local estimates below the DTM sampling scale. Centre, half-length, mm.
// Abbey apex, settlement on the old pit straight, changes of surface at
// the National link and the uneven downhill braking zone into Vale.
const relief = [
  [278, 11, -8], [296, 8, 15], [313, 9, -7], [501, 10, 6],
  [680, 10, -10], [705, 8, 11], [770, 8, 8], [864, 6, -8], [914, 8, 10],
  [1096, 9, -7], [1288, 12, 6], [1660, 11, -7], [1746, 8, 9],
  [1818, 10, -13], [1962, 7, 8], [2088, 8, -9], [2228, 9, 9],
  [2452, 12, -8], [2530, 7, 7], [2674, 10, -10], [2790, 8, 5],
  [2914, 10, 9], [2970, 7, -9], [3078, 7, 10], [3310, 11, 7],
  [3476, 9, -8], [3616, 7, 10], [3644, 7, -9], [3772, 8, 7],
  [3924, 10, -10], [4072, 8, 8], [4340, 11, -7], [4702, 9, 10],
  [4834, 8, -8], [4982, 8, 9], [5146, 8, -11], [5222, 7, 10],
  [5282, 9, -14], [5304, 8, 13], [5336, 7, -11], [5362, 8, 10],
  [5412, 6, -9], [5502, 7, 9], [5632, 7, -10],
];

// [surface, rib spacing, rib depth, cross-section (distance, height)].
// The trough and crest of each rib are vertices, including at partial casts.
export const profiles = {
  1: { surface: 'kerb', pitch: 0.55, depth: 0.017, section: [[0, 0], [0.3, 0.012], [1.18, 0.047], [1.38, 0.043], [1.5, 0]] },
  2: { surface: 'kerbHigh', pitch: 0.5, depth: 0.022, section: [[0, 0], [0.55, 0.031], [0.66, 0.06], [1.23, 0.084], [1.4, 0.08], [1.5, 0]] },
  3: { surface: 'kerb', pitch: 0.5, depth: 0.018, section: [[0, 0], [0.35, 0.016], [1.1, 0.052], [1.32, 0.049], [1.45, 0]] },
  4: { surface: 'kerbExit', pitch: 0.6, depth: 0.019, section: [[0, 0], [0.3, 0.014], [1.25, 0.037], [1.84, 0.027], [2, 0]] },
  5: { surface: 'kerbFlat', pitch: 0.6, depth: 0.007, section: [[0, 0], [0.26, 0.012], [1.04, 0.019], [1.3, 0]] },
};
export const pad = [[1.45, 0], [1.55, 0.04], [1.79, 0.118], [2, 0.125], [2.23, 0.09], [2.45, 0]];
const blocks = [1117, 1127, 1854, 1866, 2953, 2964, 3590, 3601, 3761, 3773,
  3903, 3915, 4930, 4952, 4974, 5462, 5474];

function sample(T, rows, set) {
  let j = 1;
  for (let i = 0; i < T.N; i++) {
    const m = i * T.ds;
    while (m > rows[j][0]) j++;
    const a = rows[j - 1], b = rows[j], t = (m - a[0]) / (b[0] - a[0]);
    set(i, k => (1 - t) * (a[k] ?? 0) + t * (b[k] ?? 0));
  }
}

export function shapeRoad(T) {
  const { N, ds, h } = T;
  const array = () => new Float32Array(N);
  T.halfWidth = array();
  sample(T, widths, (i, at) => { T.halfWidth[i] = at(1) / 2; });
  for (const [s, r, height] of relief) {
    for (let i = Math.ceil((s - r) / ds); i * ds < s + r; i++) {
      h[i] += height * 0.0005 * (1 + Math.cos(Math.PI * (i * ds - s) / r));
    }
  }
  T.verticalCurve = array();
  for (let i = 0; i < N; i++) {
    T.verticalCurve[i] = (h[(i + 2) % N] - 2 * h[i] + h[(i + N - 2) % N]) / (4 * ds * ds);
  }
  T.edges = {};
  for (const side of [1, -1]) {
    const wall = side > 0 ? T.wallL : T.wallR, paved = new Float64Array(N), gravel = new Float64Array(N);
    sample(T, side > 0 ? left : right, (i, at) => {
      wall[i] = at(1);
      paved[i] = at(2);
      gravel[i] = at(3);
    });
    T.edges[side] = { side, teeth: [], kerb: side > 0 ? T.kerbL : T.kerbR, paved, gravel,
      distance: array(), taper: array(), block: array(), turf: array() };
  }
}

// In these infields the end of the modelled verge is not a barrier.
// Leave the outer catch fences and the dedicated pit wall in place.
const openings = {
  1: [[825, 1270], [1776, 1900]],
  '-1': [[650, 878], [1906, 2310]],
};

export function finishRoad(T) {
  pitJunctions(T);
  for (const side of [1, -1]) {
    const e = T.edges[side], runoff = side > 0 ? T.runoffL : T.runoffR;
    const { kerb, paved, gravel, distance, block, taper, turf } = e;
    const wall = e.wall = side > 0 ? T.wallL : T.wallR;
    e.open = new Uint8Array(T.N);
    for (const [a, b] of openings[side]) e.open.fill(1, Math.round(a / T.ds), Math.round(b / T.ds));
    if (side === T.pit.side) {
      const at = r => Math.round((T.length + r) / T.ds);
      e.open.fill(1, at(T.pit.entryEnd), at(T.pit.e1));
    }
    let previous = 0;
    for (let i = 0; i < T.N; i++) {
      const w = T.halfWidth[i], m = i * T.ds;
      const pit = side === T.pit.side && T.pit.apronZone[i];
      const type = kerb[i], p = profiles[type];
      // A new profile starts at zero height. Its last row ramps back down
      // before a different mould starts, even on consecutive kerbs.
      if (p && kerb[i - 1] === type) {
        taper[i] = kerb[i - 2] === type && kerb[i + 1] === type ? 1 : 0.55;
      }
      if (type === 3 && taper[i]) {
        for (const centre of blocks) block[i] = Math.max(block[i], Math.min(1, (4.5 - Math.abs(m - centre)) / 2));
      }
      // Green bonded strips on the high speed exits, before the paved fan.
      turf[i] = type === 4 && !pit && (m < 460 || m > 1100) ? 3.65 : 0;
      const cast = type === 3 ? pad.at(-1)[0] : p?.section.at(-1)[0] ?? 0;
      // Each cast spans [i,i+1]. Preserve the apron under its final row.
      const extent = Math.max(cast, turf[i]);
      paved[i] = pit ? wall[i] : Math.min(wall[i], w + Math.max(extent, previous, paved[i]));
      previous = extent;
      gravel[i] = Math.min(wall[i], paved[i] + gravel[i]);
      runoff[i] = pit ? 0 : gravel[i] > paved[i] + 0.1 ? 1 : paved[i] > w + 5 ? 3 : 0;
      // Integrate at the centre of the cast so both sides have equal pitch.
      if (i) {
        const a = side * (T.halfWidth[i - 1] + 0.75), b = side * (w + 0.75);
        distance[i] = distance[i - 1] + Math.hypot(T.x[i] + b * T.nx[i] - T.x[i - 1] - a * T.nx[i - 1],
          T.y[i] + b * T.ny[i] - T.y[i - 1] - a * T.ny[i - 1]);
      }
    }
    if (side === T.pit.side) exitBands(T, e);
    for (let i = 0; i < T.N - 1; i++) {
      if (kerb[i]) e.teeth[i] = toothRows(e, i, profiles[kerb[i]]);
    }
  }
  T.contactHeight = contactHeight;
  T.kerbPitch = type => profiles[type]?.pitch;
  T.surfaceAt = surfaceAt;
}

const mix = (a, i, j, t) => a[i] + (a[j] - a[i]) * t;

function surfaceAt(T, S, i, d, f) {
  const j = (i + 1) % T.N, ad = Math.abs(d), x = ad - mix(T.halfWidth, i, j, f);
  if (x <= 0) return S.track;
  const e = T.edges[d > 0 ? 1 : -1], type = e.kerb[i], p = profiles[type];
  if (p) {
    if (x <= p.section.at(-1)[0]) return S[p.surface];
    if (type === 3 && x <= pad.at(-1)[0] && mix(e.block, i, j, f) > 0) return S.sausage;
    if (x <= e.turf[i]) return S.astroturf;
  }
  if (ad <= mix(e.paved, i, j, f)) return S.runoff;
  if (e.inner) {
    if (ad < mix(e.inner, i, j, f)) return S.grass;
    if (ad <= mix(e.outer, i, j, f)) return S.runoff;
  }
  if (d < 0 && i * T.ds > 5330 && i * T.ds < 5620 && ad > 15) {
    const px = mix(T.x, i, j, f) + d * mix(T.nx, i, j, f);
    const py = mix(T.y, i, j, f) + d * mix(T.ny, i, j, f);
    if (clubTrap.margin(px, py) <= 0) return S.gravel;
  }
  return ad <= mix(e.gravel, i, j, f) ? S.gravel : S.grass;
}

// Store the exact rows of the road mesh. Every sawtooth has a long rising
// face and a short return. The end rows can cut through either face.
const crest = 0.76;
function toothRows(e, i, p) {
  const a = e.distance[i], b = e.distance[i + 1], rows = [];
  function add(m) {
    const f = (m - a) / (b - a), phase = (m / p.pitch) % 1;
    const rib = Math.min(phase / crest, (1 - phase) / (1 - crest));
    const scale = (1 + (rib - 0.5) * p.depth / 0.05) * mix(e.taper, i, i + 1, f);
    rows.push({ m, f, scale });
  }
  add(a);
  for (let k = Math.floor(a / p.pitch); k * p.pitch < b; k++) {
    for (const m of [k * p.pitch, (k + crest) * p.pitch]) if (m > a && m < b) add(m);
  }
  add(b);
  return rows;
}

// Match Batch.quad's diagonal, including the mirrored winding on the
// opposite side. Bilinear interpolation rounds off the ends of the pads.
function heightOnFace(section, side, x, f, start, end) {
  const v = side > 0 ? 1 - f : f;
  const l = side > 0 ? end : start, r = side > 0 ? start : end;
  for (let k = 1; k < section.length; k++) {
    const [b, hb] = section[k];
    if (x > b) continue;
    const [a, ha] = section[k - 1], u = (x - a) / (b - a);
    return (1 - Math.max(u, v)) * ha * l + Math.min(u, v) * hb * r
      + (u > v ? (u - v) * hb * l : (v - u) * ha * r);
  }
  return 0;
}

function contactHeight(T, i, f, d) {
  const x = Math.abs(d) - mix(T.halfWidth, i, (i + 1) % T.N, f);
  const e = T.edges[d > 0 ? 1 : -1], rows = e.teeth[i];
  if (!rows || x <= 0) return 0;
  if (e.kerb[i] === 3 && x > pad[0][0]) {
    return heightOnFace(pad, e.side, x, f, e.block[i], e.block[i + 1]);
  }
  let k = 1;
  while (rows[k].f < f && k < rows.length - 1) k++;
  const a = rows[k - 1], b = rows[k];
  return heightOnFace(profiles[e.kerb[i]].section, e.side, x, (f - a.f) / (b.f - a.f), a.scale, b.scale);
}
