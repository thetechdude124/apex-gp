import { lineFromOffsets } from './trackgen.js';
import { initEscapeContact } from './escapeContact.js';

// Sections read outwards from the white line. Distances in metres, heights
// in mm. Each column is [offset, trough, crest]. Paint follows the casting:
// the steep back edge of each tooth is a separate face, not a normal map.
export const profiles = {
  1: { surface: 'kerb', pitch: 0.6, section: [
    [0, 0, 0], [0.32, 11, 15], [0.82, 30, 43], [1.16, 38, 58], [1.28, 0, 0],
  ] },
  2: { surface: 'kerbHigh', pitch: 0.55, section: [
    [0, 0, 0], [0.4, 15, 19], [0.85, 33, 48], [1.12, 38, 61],
    [1.23, 57, 84], [1.51, 62, 95], [1.64, 0, 0],
  ] },
  3: { surface: 'kerb', pitch: 0.5, yellow: 1.04, section: [
    [0, 0, 0], [0.35, 19, 32], [0.7, 42, 72], [0.95, 56, 91], [1.04, 53, 53],
    [1.18, 121, 121], [1.36, 201, 201], [1.5, 231, 231], [1.64, 240, 240],
    [1.79, 231, 231], [1.98, 180, 180], [2.2, 66, 66], [2.34, 0, 0],
  ] },
  4: { surface: 'kerbExit', pitch: 0.6, exit: true, section: [
    [0, 0, 0], [0.42, 12, 19], [0.83, 19, 30], [0.94, 15, 25],
    [1.06, 19, 41], [1.85, 25, 55], [2.02, 0, 0],
  ] },
  5: { surface: 'kerbFlat', pitch: 0.75, section: [
    [0, 0, 0], [0.25, 7, 9], [0.86, 13, 18], [0.98, 0, 0],
  ] },
  6: { surface: 'kerbExit', pitch: 0.6, exit: true, section: [
    [0, 0, 0], [0.38, 17, 30], [0.91, 38, 65], [1.04, 27, 45],
    [1.19, 42, 78], [1.97, 59, 104], [2.12, 40, 75], [2.21, 0, 0],
  ] },
  7: { surface: 'kerbHigh', pitch: 0.55, section: [
    [0, 0, 0], [0.4, 21, 32], [0.87, 43, 72], [1.14, 53, 86],
    [1.29, 78, 115], [1.59, 86, 132], [1.73, 61, 98], [1.82, 0, 0],
  ] },
};

// Lap station, distance to the first barrier face, paved shoulder width,
// proportion of the remaining verge that is gravel, green apron width.
// The park and the Santerno constrain the outside of Tamburello. The
// diagonal gravel beds switch sides at Turn 5 and Acque Minerali.
const left = [
  [0, 17, 0.4], [100, 13, 0.3], [236, 11, 0.3], [332, 12, 1.3], [425, 12, 0.4],
  [610, 14, 0.4], [670, 16, 2, 0, 2], [703, 13, 3.8, 0, 3.8], [743, 16, 1],
  [764, 25, 1, 0.94], [801, 31, 1.4, 0.94], [848, 19, 0.6, 0.88], [864, 14, 2],
  [890, 12, 3.4, 0, 3.4], [947, 13, 0.3], [1090, 16, 0.3], [1210, 21, 0.3],
  [1300, 32, 2, 0, 2], [1335, 36, 3, 0, 3], [1388, 24, 0.6],
  [1412, 26, 0.6, 0.97], [1440, 58, 2.3, 0.97], [1468, 63, 2.4, 0.95],
  [1510, 37, 2.3, 0.96], [1540, 20, 2.8, 0.82, 2.8], [1560, 18, 1.4, 0, 1.4],
  [1610, 13, 0.4], [1680, 10.7, 1.6], [1730, 13, 1.6], [1825, 16, 0.4],
  [2025, 14, 1.2], [2130, 16, 0.5], [2270, 12, 0.4], [2330, 18, 2.8, 0, 2.8],
  [2400, 26, 0.6], [2470, 13, 0.5], [2600, 11, 0.4], [2690, 11.8, 1.2],
  [2734, 22, 3.6, 0.94, 3.6], [2770, 38, 4.1, 0.98, 4.1], [2820, 41, 5.5, 0.98, 5.5],
  [2852, 54, 8.7, 0.97, 8.7], [2880, 47, 7.8, 0.97, 7.8], [2920, 34, 2.6, 0.97, 2.6],
  [2980, 18, 1.2, 0.94, 1.2], [3000, 13, 0.3], [3160, 11, 0.3], [3310, 14, 1.2],
  // Variante Alta: grass straight ahead at T14, then a transverse gravel
  // strip and the paved return on the left of the downhill straight.
  [3340, 14, 1.2], [3352, 19, 2.5, 0, 2.5], [3406, 46, 2.5, 0, 2.5],
  [3420, 42, 0.5], [3421, 41, 0.5, 0.8], [3430, 38, 0.5, 0.82],
  [3431, 37, 0.5], [3433, 36, 24], [3441, 34, 22], [3443, 33, 0.5],
  [3470, 26, 0.5], [3530, 14, 0.35], [3580, 13, 0.35], [3750, 12, 0.4],
  [3925, 13, 1.3], [3990, 16, 1.1, 0.91], [4050, 36, 0.7, 0.96],
  [4106, 27, 0.6, 0.86], [4126, 19, 1.8, 0, 1.8], [4150, 15, 3.8, 0, 3.8],
  [4205, 34, 0.5], [4260, 14, 4, 0, 4], [4288, 12, 4, 0, 4],
  [4330, 12, 0.3], [4460, 14, 1.2], [4580, 15, 0.4], [4660, 20, 0.5, 0.92],
  [4770, 34, 1, 0.92], [4830, 32, 5, 0.89, 2], [4885, 22, 2.8, 0, 1.6], [4909, 17, 0.4],
];
const right = [
  [0, 45], [198, 45], [230, 23], [251, 20.6], [352, 20.6],
  [382, 19], [424, 14.2], [462, 13, 0.5], [546, 14, 0.3],
  [623, 20, 1.3], [652, 22, 1.3, 0.87], [676, 24, 3.1, 0.92, 3.1],
  [704, 48, 3.5, 0.96, 3.5], [724, 43, 3, 0.97, 3], [760, 24, 3, 0.94, 3],
  [796, 53, 0.6, 0.96], [839, 53, 0.5, 0.96], [892, 36, 0.5, 0.96],
  [932, 24, 2.3, 0.94], [1005, 15, 2.3, 0.85], [1042, 13, 2.6, 0, 2.6],
  [1090, 13, 0.4], [1220, 14, 1.3], [1290, 20, 1.3], [1316, 23, 1.5, 0.88],
  [1360, 33, 0.45, 0.94], [1394, 47, 1.5, 0.95], [1420, 24, 2.8, 0.95, 2.8],
  [1455, 37, 0.5, 0.96], [1524, 16, 0.5, 0.8], [1544, 13, 0.5], [1614, 16, 0.35],
  [1642, 17, 0.7, 0.95], [1682, 30, 0.8, 0.95], [1716, 60, 0.9, 0.96],
  [1740, 37, 1.5, 0.95], [1760, 16, 2.5, 0.92], [1815, 15, 2.4, 0.6],
  [1850, 14, 1.9, 0, 1.9], [1950, 14, 0.4], [2100, 18, 0.3], [2220, 16, 0.4],
  [2300, 15, 0.4], [2318, 23, 0.6, 0.93], [2354, 57, 1.4, 0.94, 1.4],
  [2380, 51, 2.4, 0.95], [2435, 35, 2.5, 0.96], [2494, 17, 1.3, 0.92, 1.3],
  [2520, 15, 0.7], [2650, 15, 0.4], [2740, 10.7, 1.7], [2800, 12, 0.35],
  [2840, 11, 3.6, 0, 3.6], [2865, 12, 3.6, 0, 3.6], [2915, 17, 0.45],
  [2990, 20, 1.4], [3100, 14, 0.35], [3250, 13, 0.3], [3338, 11, 0.4],
  // The green apron wraps around T15 and meets the gravel at track-out.
  [3358, 11.5, 2.5, 0, 2.5], [3370, 13, 3, 0, 3], [3382, 24, 14, 0, 14],
  [3390, 27, 20, 0, 20], [3396, 17, 16, 1, 16], [3397, 17, 2.4, 0.98],
  [3480, 18, 2.4, 0.98], [3481, 18, 13, 1, 13], [3560, 17, 10, 0, 10],
  [3615, 16, 0.45], [3760, 13, 0.4], [3890, 12, 0.35], [4000, 14, 1.4],
  [4105, 16, 1.4], [4128, 25, 0.5, 0.94], [4150, 69, 0.65, 0.94],
  [4184, 64, 2.5, 0.94], [4220, 43, 2.4, 0.94], [4254, 22, 1.3, 0.8],
  [4274, 21, 0.45, 0.93], [4312, 26, 2.4, 0.95], [4352, 21, 2.3, 0.94],
  [4368, 12, 2, 0, 2], [4397, 10, 0.5], [4425, 10.5], [4469, 15.4],
  [4509, 19.4], [4543, 20.6], [4600, 20.6], [4623, 27], [4641, 45], [4909, 45],
];

const widths = [
  [0, 15], [206, 15], [315, 13], [438, 12], [586, 12], [694, 11.3],
  [762, 12], [900, 12.3], [1060, 11.8], [1300, 11.5], [1416, 11.2],
  [1520, 12], [1682, 13.25], [1740, 12.2], [1885, 11.5], [2160, 11.5],
  [2320, 12], [2430, 11.6], [2600, 11], [2740, 11.2], [2820, 11.8],
  [2854, 10.8], [2950, 10.6], [3220, 10.6], [3346, 10.3], [3375, 10],
  [3410, 11.4], [3510, 12], [3960, 12], [4100, 13], [4160, 11.7],
  [4268, 11.1], [4364, 12.2], [4575, 13], [4710, 14], [4880, 15], [4909, 15],
];

// Local settlement, braking ripples and changes of surfacing. Station,
// half length in metres, signed amplitude in mm. Estimates, not survey data.
const bumps = [
  [265, 10, -7], [411, 8, 6], [561, 13, -12], [594, 9, 9], [626, 9, -10],
  [645, 8, 6], [708, 11, -13], [776, 8, 8], [904, 11, -9], [996, 7, 6],
  [1191, 8, -8], [1258, 12, 11], [1305, 10, -10], [1383, 9, 9], [1443, 8, -8],
  [1568, 13, 15], [1615, 9, -11], [1632, 8, 7], [1660, 10, -9], [1726, 11, -14],
  [1810, 12, 12], [2012, 8, -8], [2180, 10, 7], [2220, 12, 12], [2285, 10, -12],
  [2378, 11, -10], [2498, 7, 6], [2632, 10, -9], [2681, 10, 12], [2730, 12, -15],
  [2788, 9, 9], [2813, 9, -12], [2863, 10, -9], [3021, 9, 7], [3175, 10, -7],
  [3238, 11, 12], [3280, 8, -8], [3297, 7, 6], [3325, 9, -9], [3376, 8, -12],
  [3431, 10, 9], [3551, 9, -7], [3702, 10, 8], [3902, 8, -8], [3987, 13, 15],
  [4011, 9, -11], [4042, 8, 7], [4094, 11, -14], [4148, 11, -13], [4244, 8, 9],
  [4304, 9, -8], [4450, 11, 8], [4592, 10, -8], [4720, 8, 5],
];

function sample(T, rows, put) {
  let j = 1;
  for (let i = 0; i < T.N; i++) {
    const m = i * T.ds;
    while (m > rows[j][0]) j++;
    const a = rows[j - 1], b = rows[j], f = (m - a[0]) / (b[0] - a[0]);
    put(i, k => (a[k] ?? 0) * (1 - f) + (b[k] ?? 0) * f);
  }
}

export function shapeRoad(T) {
  shapeShoulders(T, { widths, bumps, left, right });
  // Wet braking into Rivazza: the profile's steady-state grip estimate
  // is optimistic while braking downhill and turning in together.
  T.wetPace = new Float32Array(T.N);
  sample(T, [[0, 1], [3900, 1], [4000, 0.92], [4130, 0.92], [4190, 1], [4909, 1]],
    (i, at) => { T.wetPace[i] = at(1); });
}

// Both Italian circuits use measured distances from the edge stripe. Set
// the profiles before trackgen smooths the fences and fits the pit road.
export function shapeShoulders(T, { widths, bumps, left, right }) {
  const field = () => new Float32Array(T.N);
  T.halfWidth = field();
  sample(T, widths, (i, at) => { T.halfWidth[i] = at(1) / 2; });
  for (const [s, r, mm] of bumps) {
    for (let i = Math.ceil((s - r) / T.ds); i * T.ds < s + r; i++) {
      T.h[i] += 0.0005 * mm * (1 + Math.cos(Math.PI * (i * T.ds - s) / r));
    }
  }
  T.verticalCurve = field();
  for (let i = 0; i < T.N; i++) {
    T.verticalCurve[i] = (T.h[(i + 2) % T.N] + T.h[(i + T.N - 2) % T.N] - 2 * T.h[i]) / (4 * T.ds ** 2);
  }
  T.edges = {};
  for (const side of [1, -1]) {
    const wall = side > 0 ? T.wallL : T.wallR;
    const kerb = side > 0 ? T.kerbL : T.kerbR;
    const paved = new Float64Array(T.N), gravel = new Float64Array(T.N), green = field();
    sample(T, side > 0 ? left : right, (i, at) => {
      wall[i] = at(1);
      paved[i] = at(2);
      gravel[i] = at(3);
      green[i] = at(4);
    });
    T.edges[side] = { kerb, paved, gravel, green, distance: field(), taper: field() };
  }
}

function ease(x) {
  const f = Math.max(0, Math.min(1, x));
  return f * f * (3 - 2 * f);
}

export function configurePits(T) {
  const P = T.pit;
  // Both ends of the lane taper into the actual edge stripe. Use the same
  // offsets for the road mesh, the paint and the grass contact boundary.
  P.laneHalf = 3.1;
  P.wallHalf = .28;
  P.outerLine = (r, w) => {
    const t = ease(Math.min((r - P.e0) / 26, (P.x1 - r) / 28));
    return w - 0.1 + (P.lat(r) + P.laneHalf - w + 0.1) * t;
  };
  // The driving aid stays inside the divider until the end of the wall.
  // Build after racing-line optimisation, only when a car uses this exit.
  P.guideEnd = P.x1 + 80;
  let guide;
  P.exitLine = () => {
    if (guide) return guide;
    const offsets = T.rl.alpha.slice();
    for (let i = Math.floor((P.lim1 - 65) / T.ds); i * T.ds < P.guideEnd; i++) {
      const r = i * T.ds;
      const f = ease((r - P.lim1 + 65) / 55) * ease((P.guideEnd - r) / (P.guideEnd - (P.guideBlend ?? P.mergeStart ?? P.x1)));
      offsets[i] += (P.side * P.lat(r) - offsets[i]) * f;
    }
    guide = lineFromOffsets(T, offsets);
    guide.release = { i: Math.round(P.lim1 / T.ds), speed: P.speed };
    return guide;
  };
}

export function finishRoad(T) {
  configurePits(T);
  finishShoulders(T, profiles);
  straightenTrap(T, 706, 818);
  straightenTrap(T, 1372, 1484);
  varianteAlta(T);
}

function varianteAlta(T) {
  // The left fence continues along the approach, well beyond the centre
  // of T15. Give the outside of T14 more fence length so the rows clear
  // the first bend before fanning back around the second kerb.
  const { start, end } = straightenTrap(T, 3330, 3420, 1, 'grass', t => t + .75 * t * (1 - t));
  const rows = T.edges[1].fan.slice(start, end + 1);
  // Carry the lap station across each grass triangle. A car going straight
  // on can otherwise jump between apexes and miss the gravel altogether.
  const vertices = [], triangles = [];
  rows.forEach((row, r) => {
    for (const p of row) vertices.push({ ...p, i: start + r });
    if (!r) return;
    for (let k = 0; k < trapCols; k++) {
      const a = (r - 1) * row.length + k, b = a + row.length;
      triangles.push([a, a + 1, b], [a + 1, b + 1, b]);
    }
  });
  // Keep the collision polyline through the long diagonal return, until
  // the left barrier runs parallel to the road again.
  const exit = Math.round(3530 / T.ds);
  const points = rows.map(row => row.at(-1));
  for (let i = end + 1; i <= exit; i++) points.push(T.pit.pos(i * T.ds, T.wallL[i]));
  initEscapeContact(T, [
    { start, end: exit, side: 1, points, vertices, triangles },
    { start, end, side: -1 },
  ]);
}

export function finishShoulders(T, profiles) {
  const P = T.pit;
  T.kerbProfiles = profiles;
  for (const side of [1, -1]) {
    const edge = T.edges[side];
    edge.wall = side > 0 ? T.wallL : T.wallR;
    const { wall, kerb, paved, gravel, green, distance, taper } = edge;
    const runoff = side > 0 ? T.runoffL : T.runoffR;
    for (let i = 0; i < T.N; i++) {
      const j = (i + 1) % T.N, prev = (i + T.N - 1) % T.N;
      const pit = T.pit.side === side && T.pit.zone[i], w = T.halfWidth[i];
      // Cover both ends of every kerb segment, even as the last tooth
      // subsides. The wall has already been trimmed for inside curvature.
      const p = profiles[kerb[i] || kerb[prev]];
      const toe = p ? p.section.at(-1)[0] + 0.08 : 0;
      if (pit) {
        const r = P.rel(i * T.ds);
        const service = ease(Math.min((r - P.lim0 + 26) / 36, (P.lim1 + 28 - r) / 32));
        const shoulder = Math.max(w + Math.max(toe, paved[i]), P.outerLine(r, w) + .65);
        paved[i] = Math.min(wall[i], shoulder + (wall[i] - shoulder) * service);
        green[i] = Math.max(0, (P.wall[i] ? P.wallD : P.lat(r) - P.laneHalf) - w);
      } else {
        paved[i] = Math.min(wall[i], w + Math.max(toe, paved[i]));
        green[i] = Math.min(green[i], paved[i] - w);
      }
      gravel[i] = pit ? paved[i] : paved[i] + gravel[i] * (wall[i] - paved[i]);
      runoff[i] = pit ? 0 : gravel[i] > paved[i] + 0.1 ? 1 : paved[i] > w + 4 ? 3 : 0;
      // The inside and outside castings have very different arc lengths.
      if (j) {
        const a = side * (w + 0.82), b = side * (T.halfWidth[j] + 0.82);
        distance[j] = distance[i] + Math.hypot(T.x[j] + T.nx[j] * b - T.x[i] - T.nx[i] * a,
          T.y[j] + T.ny[j] * b - T.y[i] - T.ny[i] * a);
      }
      if (kerb[i] && kerb[i] === kerb[prev]) {
        taper[i] = kerb[i - 2] === kerb[i] && kerb[j] === kerb[i] ? 1 : 0.58;
      }
    }
  }
  T.runoffPose = runoffPose;
  T.surfaceAt = surfaceAt;
  T.contactHeight = contactHeight;
  T.kerbSlope = kerbSlope;
  T.kerbPitch = type => profiles[type]?.pitch;
}

// The loaded tyre bears on the road-facing flank of the yellow hump.
// Average over a tyre width to round off the facet joints. The force fades
// over the crown and cannot pull the car deeper into the cut on descent.
function kerbSlope(T, i, f, d, height) {
  const side = Math.sign(d);
  const rise = height - contactHeight(T, i, f, d - side * .34);
  return side * Math.max(0, rise / .34);
}

export const trapCols = 3;

// Runoff can extend well beyond the centre of curvature. Intersect each
// normal with the straight fence for the lateral offsets, but join the
// lip to that fence in order for the mesh.
export function straightenTrap(T, start, end, side = -1, surface = 'gravel', spacing = t => t) {
  const edge = T.edges[side];
  const paved = surface === 'paved';
  const a = Math.round(start / T.ds), b = Math.round(end / T.ds);
  const A = T.pit.pos(a * T.ds, side * edge.wall[a]), B = T.pit.pos(b * T.ds, side * edge.wall[b]);
  const dx = B.x - A.x, dy = B.y - A.y;
  edge.fan ??= new Array(T.N);
  edge.fanSurface = surface;
  edge.shiftX ??= new Float32Array(T.N);
  edge.shiftY ??= new Float32Array(T.N);
  for (let i = a; i <= b; i++) {
    const t = spacing((i - a) / (b - a));
    const d = -side * ((T.x[i] - A.x) * dy - (T.y[i] - A.y) * dx) / (T.nx[i] * dy - T.ny[i] * dx);
    edge.wall[i] = d;
    if (surface !== 'grass') edge.gravel[i] = d;
    edge.shiftX[i] = A.x + dx * t - T.x[i] - side * d * T.nx[i];
    edge.shiftY[i] = A.y + dy * t - T.y[i] - side * d * T.ny[i];
    if (paved) edge.paved[i] = d;

    const lip = T.halfWidth[i] + 2.5, inner = paved ? lip : Math.max(edge.paved[i], lip);
    const x = T.x[i] + side * inner * T.nx[i], y = T.y[i] + side * inner * T.ny[i];
    const h = T.h[i] + side * lip * Math.sin(T.camber[i]);
    edge.fan[i] = Array.from({ length: trapCols + 1 }, (_, k) => ({
      x: x + (A.x + dx * t - x) * k / trapCols,
      y: y + (A.y + dy * t - y) * k / trapCols,
      h,
    }));
  }
  return { start: a, end: b };
}

// Past the camber break the verges are level across the road. Deep in
// a fan, station is ambiguous. Locate the car in world space in
// the exact triangles used by ribbon(), including its choice of diagonal.
function runoffPose(T, e) {
  if (e.pr.runoffH != null) return; // already projected onto the grass at Variante Alta
  e.camber = 0;
  const { fan } = T.edges[Math.sign(e.d)];
  if (!fan?.[e.idx]) {
    // At long offsets the closest centreline chord can be a fraction
    // of a sample away from the cross-section directly under the car.
    // Interpolate between the two neighbouring cross-sections instead.
    const along = i => (e.body.X - T.x[i]) * T.tx[i] + (e.body.Y - T.y[i]) * T.ty[i];
    const level = i => T.h[i] + Math.sign(e.d) * (T.halfWidth[i] + 2.5) * Math.sin(T.camber[i]);
    let i = e.idx;
    if (along(i) < 0) i = (i + T.N - 1) % T.N;
    else if (along((i + 1) % T.N) > 0) i = (i + 1) % T.N;
    const j = (i + 1) % T.N, a = along(i), b = along(j);
    if (a >= 0 && b <= 0 && a - b > 0.01) {
      e.grade = (level(j) - level(i)) / (a - b);
      e.h = level(i) + a * e.grade;
    }
    return;
  }
  sampleFan(fan, e.idx, e.body.X, e.body.Y, e);
}

// Shared by wheel contact and by the flexible markers on the escape road.
export function sampleFan(fan, index, x, y, out) {
  let i = index;
  while (fan[i - 1]) i--;
  for (; fan[i + 1]; i++) {
    const a = fan[i], b = fan[i + 1];
    for (let k = 0; k < trapCols; k++) {
      if (onFace(x, y, out, a[k], a[k + 1], b[k]) || onFace(x, y, out, b[k + 1], b[k], a[k + 1])) return true;
    }
  }
  return false;
}

function onFace(px, py, e, a, b, c) {
  const x = px - a.x, y = py - a.y;
  const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - a.x, vy = c.y - a.y;
  const det = ux * vy - uy * vx;
  if (Math.abs(det) < 1e-9) return false;
  const u = (x * vy - y * vx) / det, v = (y * ux - x * uy) / det;
  if (u < 0 || v < 0 || u + v > 1) return false;
  // a and b are on the same row at the same elevation.
  e.h = a.h + v * (c.h - a.h);
  if (!e.pr) return true;
  const slope = (c.h - a.h) / det;
  e.grade = slope * (ux * e.pr.ty - uy * e.pr.tx);
  e.camber = Math.atan(slope * (ux * e.pr.ny - uy * e.pr.nx));
  return true;
}

function surfaceAt(T, S, i, d, f) {
  const j = (i + 1) % T.N, mix = a => a[i] + (a[j] - a[i]) * f;
  const edge = T.edges[d > 0 ? 1 : -1], ad = Math.abs(d), x = ad - mix(T.halfWidth);
  if (x <= 0) return S.track;
  const p = T.kerbProfiles[edge.kerb[i]];
  if (p && x <= p.section.at(-1)[0]) return p.yellow && x > p.yellow ? S.sausage : S[p.surface];
  if (ad <= mix(edge.paved)) return S.runoff;
  return ad <= mix(edge.gravel) ? S.gravel : S.grass;
}

export const peak = 0.78;
export function kerbVertex(p, point, metres, taper) {
  const phase = metres / p.pitch % 1;
  const tooth = Math.min(phase / peak, (1 - phase) / (1 - peak));
  return taper * 0.001 * (point[1] + (point[2] - point[1]) * tooth);
}

function contactHeight(T, i, f, d) {
  const edge = T.edges[d > 0 ? 1 : -1], p = T.kerbProfiles[edge.kerb[i]];
  if (!p) return 0;
  const j = (i + 1) % T.N;
  const { section, pitch } = p;
  const x = Math.abs(d) - (T.halfWidth[i] + f * (T.halfWidth[j] - T.halfWidth[i]));
  if (x <= 0 || x >= section.at(-1)[0]) return 0;

  // Intersect the same two triangles drawn by castings(). Each tooth
  // is split at its crest and at any intervening centreline sample.
  const { distance, taper } = edge;
  const a = distance[i], b = j === 0 ? a + T.ds : distance[j], m = a + (b - a) * f;
  const tooth = Math.floor(m / pitch), crest = (tooth + peak) * pitch;
  const lo = Math.max(a, m < crest ? tooth * pitch : crest);
  const hi = Math.min(b, m < crest ? crest : (tooth + 1) * pitch);
  const start = d > 0 ? hi : lo, end = d > 0 ? lo : hi;
  const t0 = taper[i] + (taper[j] - taper[i]) * ((start - a) / (b - a));
  const t1 = taper[i] + (taper[j] - taper[i]) * ((end - a) / (b - a));
  let k = 1;
  while (x > section[k][0]) k++;
  const l = section[k - 1], r = section[k];
  const u = (x - l[0]) / (r[0] - l[0]), v = start === end ? 0 : (m - start) / (end - start);
  const diagonal = (1 - Math.max(u, v)) * kerbVertex(p, l, start, t0)
    + Math.min(u, v) * kerbVertex(p, r, end, t1);
  return diagonal + (u > v ? (u - v) * kerbVertex(p, r, start, t0) : (v - u) * kerbVertex(p, l, end, t1));
}
