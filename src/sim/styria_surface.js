// Station in metres from the grid. Heights relative to the garage floor,
// fitted to the Terrarium DEM trend and the operator's 65 m / +12% / -9.3%.
// Last column is tangent grade in percent. Keep the garage slab level.
const elevation = [
  [0, 0, 0], [156, 0, 0], [208, 1.8, 7.8], [288, 10.6, 11.3],
  [324, 14.3, 8.5], [394, 18.6, 3.2], [490, 19.3, -0.5],
  [574, 18.8, -0.4], [650, 19, 1], [792, 22.6, 3.2],
  [935, 28.6, 5.9], [1020, 34.8, 8.7], [1110, 43.8, 11.1],
  [1210, 55.5, 11.9], [1254, 60.5, 9.9], [1280, 62.7, 6.6],
  [1344, 65, 0], [1410, 63.9, -2.9], [1600, 56.4, -3.8],
  [1770, 51.1, -2.7], [1910, 46.5, -4.2], [2020, 40.5, -6.8],
  [2080, 36.2, -7.25], [2160, 31.4, -4.1], [2260, 29.3, 0],
  [2400, 30.9, 1.85], [2520, 33, 0.9], [2560, 33.2, 0],
  [2640, 30, -6.8], [2700, 25, -9.25], [2770, 18.7, -8.25],
  [2850, 14, -3.6], [2910, 12.9, 0], [3010, 14.1, 1.7],
  [3150, 15.9, 1.2], [3230, 17.35, 2.7], [3370, 22.7, 3.4],
  [3450, 24.2, 0], [3550, 23.1, -1.95], [3640, 20.4, -4.35],
  [3720, 16, -6.25], [3810, 9.7, -7.7], [3870, 5.3, -6.3],
  [3930, 2.4, -3.2], [4010, 0.57, -1.5], [4090, 0, 0], [4318, 0, 0],
];

// Small modelled waves at the grade breaks and the loaded braking areas.
// [station, half length, mm]. They move the road itself, including its edges.
const ripples = [
  [198, 8, -6], [224, 11, 10], [246, 9, -9], [294, 8, 8], [341, 10, -11],
  [468, 7, -5], [635, 14, 8], [829, 8, 6], [887, 9, -8], [1004, 12, 10],
  [1154, 10, -7], [1182, 7, 7], [1228, 11, -10], [1260, 8, 12], [1314, 7, -7],
  [1506, 8, 5], [1808, 14, -9], [1932, 8, -7], [1972, 11, 12], [1988, 7, -9],
  [2042, 9, -12], [2092, 7, 7], [2130, 12, -10], [2328, 14, 8], [2476, 8, 7],
  [2548, 7, -6], [2632, 11, 10], [2776, 10, -8], [2838, 9, 11], [2916, 8, -10],
  [3074, 12, -6], [3200, 8, 6], [3454, 11, 9], [3560, 9, -8], [3618, 9, 12],
  [3682, 8, -8], [3784, 10, 10], [3812, 7, -11], [3868, 8, 9], [3954, 9, -8],
];

const widths = [
  [0, 13], [185, 13], [304, 12.6], [334, 12.3], [374, 13], [512, 12.2],
  [718, 12], [916, 12.5], [1010, 12], [1170, 12.6], [1246, 13], [1274, 12.4],
  [1340, 13], [1460, 12], [1830, 12], [2058, 13], [2140, 12.8], [2260, 12],
  [2468, 12], [2548, 12.6], [2640, 12.3], [2690, 13], [2812, 12.1], [2946, 12],
  [3070, 12.25], [3192, 13], [3330, 12], [3540, 12], [3666, 12.6], [3710, 13],
  [3808, 13], [3870, 12.2], [3910, 13], [4318, 13],
];

// [station, barrier from centre, paved shoulder from line, gravel fraction,
// Austrian flag fan intensity]. Gravel runs out to grass on the climbing side.
// Wide corners are taken at closely spaced angles around the escape roads.
const outside = [
  [0, 10.3, 1], [164, 10.3, 1], [224, 12, 1.4], [278, 15, 5],
  [302, 22, 17, 0, 0.4], [316, 49, 43, 0, 1], [328, 82, 54, 1, 1],
  [346, 68, 37, 1, 1], [371, 46, 19, 1, 1], [410, 24, 10, 0, 0.9],
  [448, 15, 5], [534, 14, 2.7], [646, 16, 1], [750, 15, 1], [803, 18, 3],
  [842, 33, 8, 1], [885, 51, 12, 1], [922, 35, 7, 1], [961, 14, 2],
  [1032, 13, 1.6], [1128, 14, 2], [1196, 16, 2], [1238, 22, 8],
  [1254, 39, 33, 0, 0.75], [1266, 95, 55, 1, 1], [1274, 83, 39, 1, 1], [1290, 42, 26, 1, 1],
  [1340, 24, 15, 0, 1], [1374, 18, 9, 0, 0.92], [1416, 15, 4], [1476, 14, 1.1], [1690, 13, 1.1],
  [1820, 14, 1], [1922, 15, 1.3], [2012, 16, 2], [2046, 21, 3, 1],
  [2066, 58, 3, 1], [2080, 102, 2.2, 1], [2096, 91, 1.8, 1],
  [2120, 50, 1.8, 1], [2170, 34, 1.8, 1], [2220, 28, 1.8, 1],
  [2310, 53, 1.8, 1], [2384, 54, 1.8, 1], [2392, 47, 2.2],
  [2420, 20, 1.5], [2520, 14, 1.5], [2622, 14, 2.4], [2760, 17, 1.1],
  [2840, 13, 1], [2920, 14, 2.2], [2996, 21, 2], [3048, 31, 1.8, 1],
  [3120, 49, 1.8, 1], [3174, 55, 1.8, 1], [3250, 48, 1.8, 1],
  [3344, 16, 1.8, 1], [3360, 14, 1.4], [3500, 14, 1.6], [3588, 15, 2],
  [3620, 21, 12, 0, 0.8], [3652, 64, 23, 1, 1], [3680, 95, 24, 1, 1],
  [3710, 68, 23, 1, 1], [3760, 47, 20, 1, 1], [3806, 30, 15, 1, 1],
  [3834, 23, 9], [3860, 24, 18, 0, 0.8], [3882, 68, 63, 0, 1],
  [3906, 72, 66, 0, 1], [3960, 37, 33, 0, 1], [4012, 22, 17, 0, 1],
  [4046, 13, 4], [4094, 10.3, 1], [4318, 10.3, 1],
];
const inside = [
  [0, 44, 44], [182, 44, 44], [260, 20, 20], [328, 19.5, 19.5],
  [410, 19.5, 19.5], [494, 16, 1.8], [560, 15, 1.2], [702, 18, 1.2],
  [766, 18, 2], [817, 32, 23, 1, 0.9], [894, 35, 26, 1, 1],
  [956, 58, 24, 1, 0.6], [1016, 22, 6, 1], [1066, 23, 2.4, 1],
  [1150, 34, 2, 1], [1200, 37, 3, 1], [1236, 24, 7, 1], [1250, 16, 2.5], [1266, 10, 2.5],
  [1312, 14, 2.2], [1480, 15, 1], [1808, 12.5, 1], [1950, 14, 1],
  [2050, 16, 2], [2100, 13, 2], [2208, 15, 1], [2310, 15, 2],
  [2390, 14, 1.2], [2480, 14, 1.3], [2520, 22, 5, 1], [2550, 56, 13, 1],
  [2584, 89, 18, 1], [2630, 68, 3, 1], [2660, 52, 1.8, 1],
  [2720, 41, 1.8, 1], [2796, 20, 1.8, 1], [2830, 16, 2.1, 1],
  [2874, 42, 2, 1], [2918, 55, 1.8, 1], [2960, 48, 1.8, 1],
  [3004, 37, 1.8, 1], [3062, 26, 1.5, 1], [3128, 19, 1.5, 1],
  [3160, 14, 1.4], [3300, 16, 1.1], [3550, 14, 1], [3632, 15, 1.6],
  [3698, 14, 2], [3730, 16, 2], [3784, 17, 2.2], [3808, 17, 2.2],
  [3868, 13, 2.2], [3930, 12, 2], [3990, 12, 2], [4040, 14, 7],
  [4092, 44, 44], [4318, 44, 44],
];

function sample(T, rows, set) {
  let j = 1;
  for (let i = 0; i < T.N; i++) {
    const s = i * T.ds;
    while (s > rows[j][0]) j++;
    const a = rows[j - 1], b = rows[j], span = b[0] - a[0], t = (s - a[0]) / span;
    set(i, k => (a[k] || 0) * (1 - t) + (b[k] || 0) * t, a, b, span, t);
  }
}

export function shapeRoad(T) {
  const array = () => new Float32Array(T.N);
  T.halfWidth = array();
  sample(T, widths, (i, at) => { T.halfWidth[i] = at(1) / 2; });
  sample(T, elevation, (i, at, a, b, span, t) => {
    const u = 1 - t;
    T.h[i] = a[1] * u * u * (1 + 2 * t) + b[1] * t * t * (1 + 2 * u)
      + span * 0.01 * t * u * (u * a[2] - t * b[2]);
  });
  for (const [s, radius, mm] of ripples) {
    for (let i = Math.ceil((s - radius) / T.ds); i * T.ds < s + radius; i++) {
      T.h[i] += 0.0005 * mm * (1 + Math.cos(Math.PI * (i * T.ds - s) / radius));
    }
  }
  T.verticalCurve = array();
  for (let i = 0; i < T.N; i++) {
    T.verticalCurve[i] = (T.h[(i + 2) % T.N] - 2 * T.h[i] + T.h[(i + T.N - 2) % T.N]) / (4 * T.ds ** 2);
  }
  // Leave braking and cornering margin on the two steep descents. This
  // affects the guide and AI profiles only, never the tyre's grip.
  T.profileGrip = array();
  sample(T, [
    [0, 1], [1030, 1], [1220, 0.94], [1280, 0.92], [1360, 1],
    [1820, 1], [1920, 0.93], [2040, 0.91], [2120, 0.94],
    [2200, 1], [2470, 1], [2550, 0.96], [2670, 0.95], [2770, 1], [4318, 1],
  ], (i, at) => { T.profileGrip[i] = at(1); });
  T.edges = {};
  for (const side of [1, -1]) {
    const wall = side > 0 ? T.wallL : T.wallR;
    const kerb = side > 0 ? T.kerbL : T.kerbR;
    const paved = array(), gravel = array(), paint = array();
    sample(T, side > 0 ? outside : inside, (i, at) => {
      wall[i] = at(1);
      paved[i] = at(2);
      gravel[i] = at(3);
      paint[i] = at(4);
    });
    T.edges[side] = { kerb, paved, gravel, paint, strip: array(), apron: array(), distance: array(), taper: array() };
  }
}

// [distance from line, valley height, crest height] in metres. The first
// 12 cm of the outside kerbs carries the contrasting blue paint.
export const profiles = {
  1: { surface: 'kerb', pitch: 0.6, section: [[0, 0, 0], [0.35, 0.011, 0.018], [1.1, 0.034, 0.061], [1.25, 0.032, 0.058], [1.36, 0, 0]] },
  2: { surface: 'kerbHigh', pitch: 0.55, section: [[0, 0, 0], [0.55, 0.027, 0.046], [0.62, 0.048, 0.069], [1.23, 0.071, 0.098], [1.4, 0.064, 0.086], [1.5, 0, 0]] },
  3: { surface: 'kerb', pitch: 0.5, section: [[0, 0, 0], [0.12, 0, 0], [0.64, 0.018, 0.034], [1.31, 0.027, 0.053], [1.5, 0, 0]] },
  4: { surface: 'kerbExit', pitch: 0.5, section: [[0, 0, 0], [0.12, 0, 0], [0.76, 0.019, 0.034], [1.59, 0.021, 0.043], [1.8, 0, 0]] },
  5: { surface: 'kerbFlat', pitch: 0.6, section: [[0, 0, 0], [0.32, 0.009, 0.012], [1, 0.012, 0.017], [1.15, 0, 0]] },
  6: { surface: 'kerbExit', pitch: 0.5, section: [[0, 0, 0], [0.12, 0, 0], [0.64, 0.014, 0.024], [1.32, 0.022, 0.044], [1.5, 0, 0]] },
};
export const deterrent = [
  [1.5, 0], [1.53, 0.018], [1.59, 0.063], [1.66, 0.099], [1.76, 0.121],
  [1.9, 0.13], [2.06, 0.122], [2.17, 0.102], [2.25, 0.063], [2.31, 0.018], [2.34, 0],
];

export const ridgeWidth = deterrent.at(-1)[0];
const ridgeCentre = (deterrent[0][0] + ridgeWidth) / 2;

// Divide each yellow kerb into whole panels along its own arc. Sample
// both sides of a joint and the rolled ends even on a short inside arc.
function mouldRidge(edge, start, end) {
  const d = edge.distance, length = d[end] - d[start];
  const panels = Math.round(length / 2.2), pitch = length / panels;
  const cuts = [];
  for (const x of [0.045, 0.14, 0.3, 0.55, 0.85, 1.2]) cuts.push(x, length - x);
  for (let k = 1; k < panels; k++) cuts.push(k * pitch - 0.045, k * pitch, k * pitch + 0.045);
  cuts.sort((a, b) => a - b);
  let next = 0;
  for (let i = start; i < end; i++) {
    const a = d[i] - d[start], b = d[i + 1] - d[start];
    const row = m => {
      const tip = Math.min(m, length - m), t = Math.min(1, tip / 1.2);
      const span = Math.max(0.04, Math.sqrt(1 - Math.max(0, 1 - tip / 0.55) ** 2));
      const joint = Math.abs(m - pitch * Math.round(m / pitch));
      const rise = t * t * (3 - 2 * t) * (1 - 0.065 * Math.max(0, 1 - joint / 0.045));
      return { f: (m - a) / (b - a), m, pitch, span, heights: deterrent.map(([, h]) => h * rise) };
    };
    const rows = [row(a)];
    while (next < cuts.length && cuts[next] < b) {
      if (cuts[next] > a) rows.push(row(cuts[next]));
      next++;
    }
    rows.push(row(b));
    edge.ridges[i] = rows;
  }
}

export function ridgeOffset(row, x) {
  return ridgeCentre + (x - ridgeCentre) * row.span;
}

// Map a wheel on a narrowing cap back into the full-width cross section.
function ridgeX(rows, f, x) {
  let r = 1;
  while (rows[r].f < f) r++;
  const a = rows[r - 1], b = rows[r];
  const span = a.span + (b.span - a.span) * (f - a.f) / (b.f - a.f);
  return ridgeCentre + (x - ridgeCentre) / span;
}

// The renderer and contact sampler use these same world-space vertices.
// Every mould fits inside the banked part of the shoulder.
export function kerbVertex(T, i, side, x, f, rise) {
  const j = (i + 1) % T.N;
  const a = side * (T.halfWidth[i] + x), b = side * (T.halfWidth[j] + x);
  const mix = (u, v) => u + f * (v - u);
  return {
    x: mix(T.x[i] + T.nx[i] * a, T.x[j] + T.nx[j] * b),
    y: mix(T.y[i] + T.ny[i] * a, T.y[j] + T.ny[j] * b),
    h: mix(T.h[i] + a * Math.sin(T.camber[i]), T.h[j] + b * Math.sin(T.camber[j])) + rise,
  };
}

// Split every two-metre interval at each tooth peak and trough, measuring
// pitch on the actual kerb arc. Contact queries use these same rows and
// the same right-to-left diagonal as the triangles in road.js.
function mould(edge, i, profile) {
  const { pitch, section } = profile;
  const start = edge.distance[i], end = edge.distance[i + 1], rows = [];
  const row = (m, tooth) => {
    const f = (m - start) / (end - start);
    const scale = edge.taper[i] * (1 - f) + edge.taper[i + 1] * f;
    rows.push({ f, m, heights: section.map(([, low, high]) => (low + tooth * (high - low)) * scale) });
  };
  const peak = 0.78;
  const part = m => {
    const u = m / pitch % 1;
    return Math.min(u / peak, (1 - u) / (1 - peak));
  };
  row(start, part(start));
  for (let k = Math.floor(start / pitch); k * pitch < end; k++) {
    const valley = k * pitch, top = (k + peak) * pitch;
    if (valley > start) row(valley, 0);
    if (top > start && top < end) row(top, 1);
  }
  row(end, part(end));
  return rows;
}

function ease(s, start, end) {
  const t = Math.max(0, Math.min(1, (s - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

// Use the centre of the actual 20 cm track stripe, including the change
// of track width on the climb and through the exit of Turn 9.
function whiteLine(T, r) {
  const row = ((T.length + r) % T.length) / T.ds, i = Math.floor(row);
  const w = T.halfWidth[i];
  return w + (T.halfWidth[(i + 1) % T.N] - w) * (row - i) - 0.1;
}

// Match the main apron to the two edges of the independent Boxenstraße.
// The fence needs a wider opening than the asphalt. The slanted road
// normals meet the near and far shoulders at different stations.
function pitDividers(T) {
  const P = T.pit, bp = P.bypass;
  const split = bp.split;
  const point = {}, crossfall = new Float32Array(bp.M + 1);
  const project = (x, y, s) => {
    for (let k = 0; k < 3; k++) {
      const p = P.pos(s, 0, point);
      s += (x - p.x) * T.tx[p.i] + (y - p.y) * T.ty[p.i];
    }
    return s;
  };
  // Leave the circuit stripe tangentially, then meet each bypass line
  // at its own station and heading. The outer line starts at the kerb.
  const join = Math.round(56 * bp.M / bp.len);
  const guide = (side, start) => {
    const p = bp.sample(join / bp.M, side * 3.45);
    const end = project(p.x, p.y, P.e0 + 56);
    const { x, y, i } = P.pos(end, 0, point);
    const offset = (x - p.x) * T.nx[i] + (y - p.y) * T.ny[i] - whiteLine(T, end);
    const slope = -(p.tx * T.nx[i] + p.ty * T.ny[i]) / (p.tx * T.tx[i] + p.ty * T.ty[i]);
    const line = r => {
      const t = (r - start) / (end - start);
      return whiteLine(T, r) + t * t * ((3 - 2 * t) * offset - (1 - t) * (end - start) * slope);
    };
    return { start, end, line };
  };
  // Lap metres and bypass metres diverge after the fork. Project a car
  // joining partway along the guide onto the bypass before blending in.
  const capture = (r, { X: x, Y: y, psi }) => {
    let u = (r - P.e0) / bp.len;
    for (let k = 0; k < 4; k++) {
      const p = bp.sample(u, 0, point);
      u += ((x - p.x) * p.tx + (y - p.y) * p.ty) / bp.len;
    }
    u = Math.max(0, Math.min(1, u));
    const p = bp.sample(u, 0, point);
    const off = P.side * ((x - p.x) * p.nx + (y - p.y) * p.ny);
    const heading = psi - Math.atan2(p.ty, p.tx);
    const slope = P.side * Math.tan(heading) * bp.len / (P.e1 - P.e0);
    return { r: P.e0 + u * (P.e1 - P.e0), off, slope: Math.max(-0.4, Math.min(0.4, slope)) };
  };
  P.entryGuide = { join, outer: guide(1, P.e0), inner: guide(-1, P.e0 + 28), capture };

  // Hold the branch on the sloping asphalt until the painted fork. Blend
  // into its own grade once clear of the island's impact barrels.
  for (let q = 0; q <= bp.M * (split + 0.12); q++) {
    const u = q / bp.M;
    const s = project(bp.x[q], bp.y[q], P.e0 + u * bp.len);
    const { x, y, i } = P.pos(s, 0, point);
    const d = (bp.x[q] - x) * T.nx[i] + (bp.y[q] - y) * T.ny[i];
    const t = Math.max(0, (u - split) / 0.12);
    const blend = 1 - t * t * (3 - 2 * t);
    bp.h[q] += (P.pos(s, d, point).h - bp.h[q]) * blend;
    // The two roads meet obliquely on a descent. Carry that slope
    // across the width of the fork to avoid a step at either white line.
    crossfall[q] = blend * P.side * T.grade[i] * (bp.nx[q] * T.tx[i] + bp.ny[q] * T.ty[i]);
  }
  const sample = bp.sample;
  bp.sample = (u, lat = 0, out) => {
    const p = sample(u, lat, out);
    const q = Math.max(0, Math.min(bp.M, u * bp.M)), i = Math.min(bp.M - 1, Math.floor(q));
    p.h += lat * (crossfall[i] + (q - i) * (crossfall[i + 1] - crossfall[i]));
    return p;
  };
  const station = r => Math.round((T.length + r) / T.ds);
  P.zone.fill(0, station(P.e0 - 32), station(P.e0));
  P.entryNose = station(P.entryEnd);
  P.entryGap.fill(0);
  P.entryGap.fill(1, station(P.e0 + 18), P.entryNose);
  // Only skip the segment where the perimeter jumps from the divider
  // to the far side of the pit apron. The pit wall takes over here.
  const last = station(P.e1) - 1;
  P.entryGap[last] = 1;
  for (let i = 0; i < T.N; i++) {
    const s = i * T.ds, r = P.rel(s);
    if (s < 3680 || r > P.e1) continue;
    // End the upstream fence on a gentle outward arc. Across the split
    // the island runs nearly parallel to the track, clear of both routes.
    if (s < 3744) {
      T.wallR[i] = 14.25 + 1.75 * ease(s, 3680, 3724) - 3 * ease(s, 3724, 3744);
      continue;
    }
    if (s >= 3780 && s < 3930) {
      const island = 17 - 2.6 * ease(s, 3800, 3868);
      T.wallR[i] = island + (T.wallR[i] - island) * ease(s, 3868, 3930);
      continue;
    }
    const start = s < 3780;
    if (!start && r < P.e1 - 65) continue;
    // Leave room behind the impact face for the concrete and fence posts.
    const lat = start ? bp.halfW : -bp.halfW - 0.7;
    // Monotone on the approach and departure, not around the apex.
    const along = u => {
      bp.sample(u, lat, point);
      return (point.x - T.x[i]) * T.tx[i] + (point.y - T.y[i]) * T.ty[i];
    };
    let a = start ? 0 : 0.65, b = start ? split : 1;
    if (along(b) < 0) continue;
    for (let k = 0; k < 14; k++) {
      const mid = (a + b) / 2;
      if (along(mid) < 0) a = mid;
      else b = mid;
    }
    const d = Math.abs((point.x - T.x[i]) * T.nx[i] + (point.y - T.y[i]) * T.ny[i]);
    if (start) {
      T.wallR[i] = d + (17 - d) * ease(s, 3762, 3780);
    } else {
      // Round the corner where the two limits cross, always staying
      // inside both so the fence clears the full width of the bypass.
      const wall = T.wallR[i], blend = Math.max(0, 2 - Math.abs(wall - d));
      T.wallR[i] = Math.min(wall, d) - blend * blend / 8;
    }
  }
  // The perimeter's concrete is 54 cm wide with mesh at its back edge.
  // Bring both onto the centre of the straight pit wall across the apron.
  const start = last * T.ds - T.length;
  const taper = d => r => d + (P.wallD - d) * ease(r, start, P.nose0);
  P.entryWall = { start, offset: taper(T.wallR[last] + 0.27), fence: taper(T.wallR[last] + 0.53) };
  P.wall.fill(1, last, station(P.nose0) + 1);
}

export function finishRoad(T) {
  const P = T.pit;
  // Bank the entry and exit with the road, including both painted lines.
  const pos = P.pos;
  P.pos = (s, d, out) => {
    const p = pos(s, d, out);
    const i = p.i, j = (i + 1) % T.N;
    const f = ((s % T.length + T.length) % T.length) / T.ds - i;
    const bank = k => Math.sign(d) * Math.min(Math.abs(d), T.halfWidth[k] + 2.5) * Math.sin(T.camber[k]);
    p.h += (1 - f) * bank(i) + f * bank(j);
    return p;
  };
  pitDividers(T);
  // Keep the race-side impact face at the pit wall offset through Turn 3.
  // The outside fence and the assisted lane follow their own wider arcs.
  // The left stripe joins the track before the car crosses the white
  // line. The right stripe follows it through the rest of the merge.
  const mergeLine = (d, end) => r => d + (whiteLine(T, r) - d) * ease(r, P.x0, end);
  const innerEnd = P.x0 + 48, outerEnd = P.x1 + 14;
  P.exitRail = {
    start: Math.round(P.nose1 / T.ds), end: Math.round(374 / T.ds),
    innerEnd, outerEnd, inner: mergeLine(P.exitLaneD - P.laneHalf, innerEnd), outer: mergeLine(P.exitLaneD + P.laneHalf, outerEnd),
  };
  P.wall.fill(1, P.exitRail.start, P.exitRail.end);
  P.island = T.halfWidth.map((w, i) => {
    const s = i * T.ds;
    return Math.max(0, Math.min(1, (s - 236) / 36, (374 - s) / 24)) * (P.wallD - w - ridgeWidth);
  });
  // Open the meadow inside Turns 6–7 between the two gravel beds. Keep
  // the surveyed verge edge for the turf, but no fence or collision there.
  T.edges[1].open = new Uint8Array(T.N).fill(1, Math.round(2398 / T.ds), Math.round(2996 / T.ds));
  for (const side of [1, -1]) {
    const edge = T.edges[side], wall = side > 0 ? T.wallL : T.wallR;
    const { kerb, paved, strip, apron, gravel, paint, distance, taper } = edge;
    const runoff = side > 0 ? T.runoffL : T.runoffR;
    edge.wall = wall;
    edge.rows = new Array(T.N);
    edge.ridges = new Array(T.N);
    for (let i = 0; i < T.N; i++) {
      const j = (i + 1) % T.N, w = T.halfWidth[i], pit = P.side === side && P.zone[i];
      const type = kerb[i], p = profiles[type];
      // The 2024 T9/10 sequence is kerb, gravel, painted fan, then
      // (at T9 only) a deep outer trap. T4/6 gravel abuts the exit kerb.
      const width = type === 3 ? ridgeWidth : p?.section.at(-1)[0] ?? 0.85;
      let end = pit ? wall[i] : Math.min(wall[i], w + Math.max(width, paved[i]));
      if (side < 0) {
        const s = i * T.ds, r = P.rel(s);
        if (s >= P.x0 && s < 494) end = Math.min(wall[i], P.exitRail.outer(s) + 1.9);
        if (s >= 3698 && s < 3744) {
          const line = P.entryGuide.outer.line(Math.max(P.e0, r));
          end = Math.min(wall[i], line + 2.1 - ease(s, 3706, 3744));
        }
        if (s >= 3780 && s < 3836) end = Math.min(wall[i], 17 + (w + 2.2 - 17) * ease(s, 3780, 3836));
      }
      // Keep the full width to the last kerb row. Pin both boundaries
      // together on the next row so gravel never fans across the apron.
      const narrow = type === 6 || kerb[i - 1] === 6;
      const lip = narrow || kerb[i - 2] === 6 || kerb[j] === 6;
      paved[i] = narrow ? w + 1.5 : lip ? w + 4 : end;
      strip[i] = narrow ? w + 4 : paved[i];
      apron[i] = Math.max(end, strip[i]);
      gravel[i] = apron[i] + gravel[i] * (wall[i] - apron[i]);
      if (pit) paint[i] = 0;
      runoff[i] = type === 6 ? 4 : gravel[i] > apron[i] + 0.05 ? (paint[i] ? 2 : 1) : end >= wall[i] - 0.01 ? 3 : 0;
      if (j) {
        const a = side * (w + 0.75), b = side * (T.halfWidth[j] + 0.75);
        distance[j] = distance[i] + Math.hypot(T.x[j] + T.nx[j] * b - T.x[i] - T.nx[i] * a,
          T.y[j] + T.ny[j] * b - T.y[i] - T.ny[i] * a);
      }
      if (type && kerb[i - 1] === type) taper[i] = kerb[i - 2] === type && kerb[j] === type ? 1 : 0.5;
    }
    const bank = paved.map((v, i) => Math.min(v, T.halfWidth[i] + 2.5));
    // The renderer and tyre sampler share the subdivisions of each ribbon.
    edge.bands = [
      { a: T.halfWidth, b: bank, material: 'run', cols: 3 },
      { a: bank, b: paved, material: 'run', cols: 3 },
      { a: paved, b: strip, material: 'gravel', cols: 5, sink: 0.026 },
      { a: strip, b: apron, material: 'run', cols: 5 },
      { a: apron, b: gravel, material: 'gravel', cols: 8, sink: 0.035 },
      { a: gravel, b: wall, material: 'verge', cols: 4, sink: 0.028 },
    ];
    for (let i = 0; i < T.N; i++) {
      if (kerb[i]) edge.rows[i] = mould(edge, i, profiles[kerb[i]]);
      if (kerb[i] === 3 && kerb[i - 1] !== 3) {
        let end = i + 1;
        while (kerb[end] === 3) end++;
        mouldRidge(edge, i, end);
      }
    }
    if (side < 0) {
      for (const [a, b] of [[314, 330], [1258, 1278]]) {
        mouldRidge(edge, Math.round(a / T.ds), Math.round(b / T.ds));
      }
    }
  }
  T.contactHeight = contactHeight;
  T.kerbPitch = type => profiles[type]?.pitch;
  T.contactIncludesVerge = true;
  T.surfaceAt = surfaceAt;
}

function surfaceAt(T, S, i, d, f = 0) {
  const j = (i + 1) % T.N, mix = a => a[i] + f * (a[j] - a[i]);
  const ad = Math.abs(d), x = ad - mix(T.halfWidth);
  if (x <= 0) return S.track;
  const e = T.edges[d > 0 ? 1 : -1], type = e.kerb[i], p = profiles[type];
  if (p && x <= p.section.at(-1)[0]) return S[p.surface];
  if (e.ridges[i]) {
    const u = ridgeX(e.ridges[i], f, x);
    if (u >= deterrent[0][0] && u <= ridgeWidth) return S.sausage;
  }
  if (d < 0 && x > ridgeWidth && x < ridgeWidth + mix(T.pit.island)) return S.grass;
  if (ad <= mix(e.paved)) return S.runoff;
  if (ad <= mix(e.strip)) return S.gravel;
  if (ad <= mix(e.apron)) return S.runoff;
  return ad <= mix(e.gravel) ? S.gravel : S.grass;
}

export function shoulderY(T, side, band, i, t) {
  const span = band.b[i] - band.a[i], x = band.a[i] + t * span - T.halfWidth[i];
  const pit = side === T.pit.side && T.pit.zone[i];
  const drop = pit ? 0.029 : 0.009;
  return -Math.min(1, x) * drop - (band.sink || 0) * Math.sin(Math.PI * t) * Math.min(1, span);
}

// Barycentric height at the origin, with each vertex relative to the
// contact patch. The inside of Turn 3 compresses two metres of centreline
// into as little as 26 cm of verge, so station fraction alone is inaccurate.
function surfaceTriangle(a, b, c) {
  const u = b.x * c.y - b.y * c.x;
  const v = c.x * a.y - c.y * a.x;
  const w = a.x * b.y - a.y * b.x;
  const area = u + v + w;
  if (Math.abs(area) < 1e-10 || u * area < -1e-9 || v * area < -1e-9 || w * area < -1e-9) return null;
  return (u * a.h + v * b.h + w * c.h) / area;
}

function vergeHeight(T, i, f, d) {
  const side = d > 0 ? 1 : -1, ad = Math.abs(d), j = (i + 1) % T.N;
  if (ad <= T.halfWidth[i] * (1 - f) + T.halfWidth[j] * f) return 0;
  if (side < 0 && (T.pit.island[i] || T.pit.island[j])) {
    const x = ad - T.halfWidth[i] * (1 - f) - T.halfWidth[j] * f - ridgeWidth;
    if (x > 0 && x < T.pit.island[i] * (1 - f) + T.pit.island[j] * f) return 0;
  }
  if (side === T.pit.side && T.pit.zone[i] && ad >= T.width / 2 + 1.4) {
    const r = T.pit.rel(i * T.ds);
    if (r >= T.pit.e1 && r < T.pit.exitRail.end * T.ds) return -0.012;
  }
  const p = T.pit.pos((i + f) * T.ds, d);
  for (const band of T.edges[side].bands) {
    const { a, b, cols } = band;
    if (ad < Math.min(a[i], a[j]) || ad > Math.max(b[i], b[j])) continue;
    const vertex = (row, t) => {
      const x = a[row] + (b[row] - a[row]) * t;
      const bank = Math.min(x, T.halfWidth[row] + 2.5) * Math.sin(T.camber[row]);
      return {
        x: T.x[row] + T.nx[row] * side * x - p.x,
        y: T.y[row] + T.ny[row] * side * x - p.y,
        h: T.h[row] + side * bank + shoulderY(T, side, band, row, t) - p.h,
      };
    };
    // Match ribbon()'s triangles (a,b,c) and (b,d,c).
    let left = vertex(i, 0), nextLeft = vertex(j, 0);
    for (let k = 1; k <= cols; k++) {
      const right = vertex(i, k / cols), nextRight = vertex(j, k / cols);
      const h = surfaceTriangle(left, right, nextLeft) ?? surfaceTriangle(right, nextRight, nextLeft);
      if (h != null) return h;
      left = right; nextLeft = nextRight;
    }
  }
  return 0;
}

function contactHeight(T, i, f, d) {
  const e = T.edges[d > 0 ? 1 : -1], type = e.kerb[i];
  if (!type) return vergeHeight(T, i, f, d);
  const j = (i + 1) % T.N;
  let x = Math.abs(d) - T.halfWidth[i] * (1 - f) - T.halfWidth[j] * f;
  if (x <= 0) return 0;
  const yellow = e.ridges[i] && x > deterrent[0][0];
  if (yellow) {
    x = ridgeX(e.ridges[i], f, x);
    if (x < deterrent[0][0]) return vergeHeight(T, i, f, d);
  }
  const section = yellow ? deterrent : profiles[type].section;
  if (x > section.at(-1)[0]) return vergeHeight(T, i, f, d);
  let k = 1;
  while (section[k][0] < x) k++;
  const lo = d > 0 ? k : k - 1, hi = d > 0 ? k - 1 : k;
  const rows = yellow ? e.ridges[i] : e.rows[i];
  let r = 1;
  while (rows[r].f < f) r++;
  const p = T.pit.pos((i + f) * T.ds, d);
  const vertex = (row, col) => {
    const offset = yellow ? ridgeOffset(row, section[col][0]) : section[col][0];
    const v = kerbVertex(T, i, d > 0 ? 1 : -1, offset, row.f, row.heights[col]);
    v.x -= p.x; v.y -= p.y; v.h -= p.h;
    return v;
  };
  const a = rows[r - 1], b = rows[r];
  const first = vertex(a, lo), last = vertex(b, hi);
  const h = surfaceTriangle(first, vertex(a, hi), last) ?? surfaceTriangle(first, last, vertex(b, lo));
  if (h != null) return h;

  // At a taper the projected contact can fall just across a shared seam.
  // Evaluate the same diagonal in section coordinates at that boundary.
  const u = (x - section[lo][0]) / (section[hi][0] - section[lo][0]), v = (f - a.f) / (b.f - a.f);
  return u > v ? a.heights[lo] * (1 - u) + a.heights[hi] * (u - v) + b.heights[hi] * v
    : a.heights[lo] * (1 - v) + b.heights[lo] * (v - u) + b.heights[hi] * u;
}
