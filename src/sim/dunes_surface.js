// The same cross sections drive the mesh, tyre contacts and surface changes.
// Rows: lap metre, barrier distance from centre, asphalt beyond white line,
// fraction of remaining depth filled with gravel (rest is sand), painted fan.
// Long diagonals on the way in and rounded, deep escapes on the way out.
const left = [
  [0, 10.8, 5], [175, 11, 5], [288, 13, 5], [400, 19, 8],
  [498, 30, 16, 0, 1], [550, 46, 35, 0, 1], [566, 85, 82, 0, 1],
  [576, 79, 77, 0, 1], [596, 38, 29, 0, 1], [640, 17, 7],
  [698, 18, 4], [762, 31, 10, 1], [826, 39, 15, 1, 1], [925, 23, 9, 1],
  [1010, 16, 3], [1120, 17, 3], [1250, 26, 10, 0.8],
  [1320, 42, 23, 1, 1], [1376, 74, 50, 1, 1], [1430, 56, 32, 1, 1],
  [1480, 26, 12, 1], [1540, 16, 4], [1640, 15, 4],
  [1690, 36, 6, 1], [1740, 52, 9, 1], [1810, 21, 6, 0.8],
  [1860, 16, 3], [1950, 19, 4], [2040, 33, 7, 1], [2108, 64, 15, 1, 0.5],
  [2130, 58, 13, 1, 0.5], [2190, 34, 6, 1], [2270, 16, 3],
  [2410, 17, 3], [2500, 14, 4], [2574, 11, 2], [2650, 17, 3],
  [2840, 16, 3], [3120, 18, 4], [3290, 16, 4], [3410, 21, 5],
  [3550, 35, 6, 1], [3680, 60, 10, 1], [3780, 38, 7, 1],
  [3870, 23, 8, 0.7], [3930, 42, 13, 1, 1], [3974, 62, 18, 1, 1],
  [4050, 43, 24, 1, 1], [4170, 22, 7, 0.7], [4250, 16, 3],
  [4480, 16, 3], [4620, 24, 11, 0.6], [4730, 47, 31, 1, 1],
  [4776, 81, 55, 1, 1], [4840, 54, 36, 1, 1], [4930, 26, 13, 1],
  [5010, 15, 6], [5120, 10.8, 5], [5412, 10.8, 5],
];
const right = [
  [0, 44, 44], [90, 44, 44], [226, 26, 26], [336, 14, 7],
  [460, 14, 3], [566, 11, 2], [608, 15, 4], [658, 35, 16, 1, 1],
  [710, 24, 10, 1], [768, 16, 4], [948, 16, 3], [1200, 17, 4],
  [1370, 14, 4], [1440, 17, 4], [1540, 35, 6, 1], [1620, 45, 8, 1],
  [1670, 24, 8, 0.5], [1728, 15, 4], [1800, 23, 6, 0.7],
  [1860, 43, 6, 1], [1930, 44, 7, 1], [2030, 16, 4],
  [2112, 12, 3], [2270, 16, 3], [2370, 23, 8, 0.7],
  [2480, 47, 8, 1], [2530, 32, 13, 1], [2570, 54, 39, 1, 1],
  [2590, 62, 40, 1, 1], [2640, 35, 16, 1, 1], [2780, 17, 4],
  [3000, 16, 3], [3170, 31, 10, 1], [3250, 52, 24, 1, 1],
  [3300, 76, 30, 1, 1], [3400, 50, 12, 1, 1], [3530, 22, 7, 0.8],
  [3650, 15, 3], [3800, 17, 4], [3960, 14, 4], [4130, 17, 4],
  [4510, 16, 3], [4770, 13, 4], [4860, 16, 5], [4930, 22, 22],
  [5060, 44, 44], [5412, 44, 44],
];

const widths = [
  [0, 14], [340, 14], [500, 17.6], [546, 18], [574, 16.2], [642, 14],
  [1150, 14], [1330, 16.4], [1370, 16], [1430, 14], [1980, 14],
  [2100, 15.2], [2190, 14], [3100, 14], [3240, 15], [3300, 14],
  [4510, 14], [4740, 16], [4820, 14], [5412, 14],
];

// Small undulations and settlement at braking points and resurfacing joints.
// [centre, half length, signed peak in mm]. Applied after broad elevation smoothing.
const bumps = [
  [227, 8, -6], [416, 13, 11], [459, 8, -10], [482, 7, 9], [558, 12, -14],
  [613, 7, 8], [714, 10, -9], [912, 9, 6], [1208, 9, -7], [1284, 12, 16],
  [1310, 7, -9], [1438, 9, -10], [1624, 12, 11], [1732, 9, -9],
  [1936, 8, 7], [2050, 10, -15], [2066, 8, 8], [2202, 6, 7],
  [2436, 14, -10], [2482, 9, 13], [2520, 7, -10], [2534, 7, 9],
  [2560, 9, -13], [2642, 10, 8], [2886, 8, -9], [3142, 10, 11],
  [3226, 8, -12], [3344, 11, -14], [3582, 10, 8], [3714, 12, -12],
  [3904, 9, 12], [4024, 9, -11], [4332, 9, -8], [4636, 12, -12],
  [4672, 7, 9], [4704, 7, -8], [4816, 12, -12], [4950, 8, 6],
];

function sample(rows, T, set) {
  let j = 1;
  for (let i = 0; i < T.N; i++) {
    const s = i * T.ds;
    while (s > rows[j][0]) j++;
    const a = rows[j - 1], b = rows[j], t = (s - a[0]) / (b[0] - a[0]);
    set(i, k => (a[k] || 0) * (1 - t) + (b[k] || 0) * t);
  }
}

export function shapeRoad(T) {
  const array = () => new Float32Array(T.N);
  T.halfWidth = array();
  sample(widths, T, (i, at) => { T.halfWidth[i] = at(1) / 2; });
  for (const [s, radius, mm] of bumps) {
    for (let i = Math.ceil((s - radius) / T.ds); i * T.ds < s + radius; i++) {
      T.h[i] += mm * 0.0005 * (1 + Math.cos(Math.PI * (i * T.ds - s) / radius));
    }
  }
  // Vertical curvature over a wheelbase, for crest unloading and compressions.
  T.verticalCurve = array();
  for (let i = 0; i < T.N; i++) {
    T.verticalCurve[i] = (T.h[(i + 2) % T.N] - 2 * T.h[i] + T.h[(i + T.N - 2) % T.N]) / (4 * T.ds ** 2);
  }
  T.edges = {};
  for (const side of [1, -1]) {
    const wall = side > 0 ? T.wallL : T.wallR;
    const kerb = side > 0 ? T.kerbL : T.kerbR;
    const paved = array(), gravel = array(), paint = array();
    sample(side > 0 ? left : right, T, (i, at) => {
      wall[i] = at(1);
      paved[i] = at(2);
      gravel[i] = at(3);
      paint[i] = at(4);
    });
    T.edges[side] = { kerb, paved, gravel, paint, distance: array(), taper: array() };
  }
}

// Heights in metres above the banked asphalt. Profile breakpoints are also
// mesh columns. The serrations grow deeper towards the outside of the kerb.
export const profiles = {
  1: { surface: 'kerb', pitch: 0.6, teeth: 0.023, section: [[0, 0], [0.24, 0.016], [1.16, 0.055], [1.33, 0.055], [1.4, 0]] },
  2: { surface: 'kerbHigh', pitch: 0.6, teeth: 0.026, turf: 2.65, section: [[0, 0], [0.64, 0.041], [0.72, 0.068], [1.36, 0.094], [1.49, 0.09], [1.55, 0]] },
  3: { surface: 'kerb', pitch: 0.6, teeth: 0.018, section: [[0, 0], [0.35, 0.024], [1.08, 0.051], [1.25, 0]] },
  4: { surface: 'kerbExit', pitch: 0.5, teeth: 0.021, turf: 3.6, section: [[0, 0], [0.5, 0.025], [1.48, 0.042], [2, 0.03], [2.1, 0]] },
  5: { surface: 'kerbFlat', pitch: 0.6, teeth: 0.006, section: [[0, 0], [0.24, 0.012], [0.94, 0.018], [1.1, 0]] },
};
export const antiCut = [[1.25, 0], [1.38, 0.022], [1.56, 0.11], [1.74, 0.14], [1.9, 0.14], [2.12, 0.085], [2.3, 0]];

export function kerbHeight(type, x, m, taper) {
  const p = profiles[type], raised = type === 3 && x > 1.25;
  const section = raised ? antiCut : p.section;
  for (let k = 1; k < section.length; k++) {
    const [b, hb] = section[k];
    if (x > b) continue;
    const [a, ha] = section[k - 1];
    const h = ha + (hb - ha) * ((x - a) / (b - a));
    if (raised) return h * taper;
    const phase = m / p.pitch % 1;
    const tooth = Math.min(phase / 0.82, (1 - phase) / 0.18);
    return h * (1 + (tooth - 0.5) * p.teeth / 0.06) * taper;
  }
  return 0;
}

export function finishRoad(T) {
  // The shared wall clearance pass and pit entry can change the available depth.
  for (const side of [1, -1]) {
    T.edges[side].wall = side > 0 ? T.wallL : T.wallR;
    const { wall, kerb, paved, gravel, paint, distance, taper } = T.edges[side];
    const ro = side > 0 ? T.runoffL : T.runoffR;
    for (let i = 0; i < T.N; i++) {
      const w = T.halfWidth[i], pit = T.pit.side === side && T.pit.zone[i];
      const p = profiles[kerb[i]];
      const shoulder = p?.turf ?? (kerb[i] === 3 ? 2.3 : p?.section.at(-1)[0] ?? 1.1);
      paved[i] = pit ? wall[i] : Math.min(wall[i], w + Math.max(shoulder + 0.4, paved[i]));
      gravel[i] = paved[i] + gravel[i] * (wall[i] - paved[i]);
      if (pit) paint[i] = 0;
      ro[i] = pit ? 0 : gravel[i] > paved[i] + 0.1 ? (paint[i] ? 2 : 1) : paved[i] >= wall[i] - 0.01 ? 3 : 0;
      // Arc length at mid-kerb, not centreline length. Otherwise stripes
      // compress to a fraction of their width on the inside of T1 and T10.
      const j = (i + 1) % T.N;
      if (j) {
        const a = side * (w + 0.7), b = side * (T.halfWidth[j] + 0.7);
        distance[j] = distance[i] + Math.hypot(T.x[j] + T.nx[j] * b - T.x[i] - T.nx[i] * a,
          T.y[j] + T.ny[j] * b - T.y[i] - T.ny[i] * a);
      }
      if (i > 0 && kerb[i] && kerb[i - 1] === kerb[i]) {
        taper[i] = kerb[i - 2] === kerb[i] && kerb[j] === kerb[i] ? 1 : 0.6;
      }
    }
  }
  T.contactHeight = contactHeight;
  T.kerbPitch = type => profiles[type]?.pitch;
  T.surfaceAt = surfaceAt;
}

function surfaceAt(T, S, i, d, f) {
  const j = (i + 1) % T.N;
  const mix = a => a[i] + f * (a[j] - a[i]);
  const edge = T.edges[d > 0 ? 1 : -1], ad = Math.abs(d), x = ad - mix(T.halfWidth);
  if (x <= 0) return S.track;
  const type = edge.kerb[i], p = profiles[type];
  if (p) {
    if (x <= p.section.at(-1)[0]) return S[p.surface];
    if (type === 3 && x <= 2.3) return S.sausage;
    if (x <= p.turf) return S.astroturf;
  }
  return ad <= mix(edge.paved) ? S.runoff : ad <= mix(edge.gravel) ? S.gravel : S.sand;
}

function contactHeight(T, i, f, d) {
  const edge = T.edges[d > 0 ? 1 : -1], j = (i + 1) % T.N;
  const mix = a => a[i] + f * (a[j] - a[i]);
  const x = Math.abs(d) - mix(T.halfWidth);
  if (x <= 0 || !edge.kerb[i]) return 0;
  return kerbHeight(edge.kerb[i], x, mix(edge.distance), mix(edge.taper));
}
