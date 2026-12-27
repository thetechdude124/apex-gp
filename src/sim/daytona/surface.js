import { lineFromOffsets } from '../trackgen.js';

function ease(a, b, s) {
  const t = Math.min(1, Math.max(0, (s - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function profile(s, keys) {
  for (let j = 1; j < keys.length; j++) {
    const [b, end] = keys[j];
    if (s <= b) {
      const [a, start] = keys[j - 1];
      return start + (end - start) * ease(a, b, s);
    }
  }
  return keys[keys.length - 1][1];
}

// The oval is 31° on the turns, 18° at the stripe, 2° along the back.
// The left edge is the hinge. The apron, garages and infield stay level.
// d is horizontal in the simulator, so the height uses tan.
const homeBank = [[-1550, 0], [-1500, 2], [-1290, 31], [-820, 31],
  [-565, 3], [-365, 3], [-125, 18], [108, 18], [255, 3], [312, 0]];
const westBank = [[2290, 0], [2350, 3], [2530, 31], [3040, 31],
  [3260, 2], [3660, 2], [3800, 0]];
const widths = [
  [0, 8.5], [228, 8.5], [308, 6.4], [410, 6.2], [566, 5.8],
  [780, 6.2], [920, 6.8], [1120, 6], [1580, 6], [1720, 6.7],
  [1920, 6], [2130, 6.4], [2260, 7], [2340, 8.5],
  [3720, 8.5], [3810, 6.5], [3900, 6], [3990, 6.2], [4110, 8.5],
];

export function bankRoad(T) {
  const ring = T.id === 'daytona-oval';
  const slopes = new Float64Array(T.N);
  T.halfWidth = new Float64Array(T.N);
  T.edges = {};
  T.profileGrip = new Float64Array(T.N).fill(1);
  for (let i = 0; i < T.N; i++) {
    const s = i * T.ds, r = s > T.length - 1600 ? s - T.length : s;
    const west = ring ? s + 1692.33 : s;
    const angle = r < 312 ? profile(r, homeBank)
      : west < 3800 ? profile(west, westBank) : 0;
    const w = ring ? 8.5 : profile(s, widths);
    T.halfWidth[i] = w;
    T.camber[i] = -angle * Math.PI / 180;
    slopes[i] = Math.tan(T.camber[i]);
    T.h[i] = -w * slopes[i];
    T.profileGrip[i] -= .065 * ease(200, 280, s) * (1 - ease(400, 480, s));
  }
  T.bankHeight = (i, d) => Math.min(d, T.halfWidth[i]) * slopes[i];
  T.bankAngle = (i, d) => Math.atan((T.bankHeight(i, d + .8) - T.bankHeight(i, d - .8)) / 1.6);
}

function edges(T) {
  const P = T.pit, flat = P.pos;
  P.pos = (r, d, out) => {
    const p = flat(r, d, out), i = p.i, j = (i + 1) % T.N;
    const f = ((r % T.length + T.length) % T.length) / T.ds - i;
    p.h += T.bankHeight(i, d) * (1 - f) + T.bankHeight(j, d) * f;
    return p;
  };
  for (const side of [1, -1]) {
    const wall = side > 0 ? T.wallL : T.wallR;
    T.edges[side] = { wall, paved: new Float64Array(T.N), open: new Uint8Array(T.N),
      hidden: new Uint8Array(T.N), kerb: side > 0 ? T.kerbL : T.kerbR };
  }
}

export function finishOval(T) {
  edges(T);
  T.wallR.fill(9.35);
  T.wallL.fill(22);
  T.edges[1].open.fill(1);
}

// Intersect each tri-oval normal with the straight fast lane, then
// follow the inside of the first two turns to the Horseshoe approach.
function pitRoad(T) {
  const P = T.pit;
  const exit = [[235, 26.5], [284, 13.2], [323, 15.6], [386, 11.5],
    [458, 11.5], [520, 12.6], [590, 11.6], [662, 16.2], [724, 11.6],
    [768, 9.7], [840, 6.9]];
  const chord = r => {
    const a = P.pos(r, 0), b = P.pos(r, 1);
    return (-73 - a.y) / (b.y - a.y);
  };
  P.edgeD = 6.1;
  // Match the direction of the fast lane without a sudden bend at the fork.
  const span = P.lim0 + 320, end = chord(P.lim0);
  const slope = (chord(P.lim0 + 1) - chord(P.lim0 - 1)) / 2;
  P.lat = r => {
    if (r < -320) return P.edgeD + 7.1 * ease(P.e0, -320, r);
    if (r < P.lim0) {
      const t = (r + 320) / span;
      return 13.2 + (end - 13.2) * ease(0, 1, t) + slope * span * t * t * (t - 1);
    }
    if (r < 235) return chord(r);
    if (r < 275) return chord(r) + (profile(r, exit) - chord(r)) * ease(235, 275, r);
    return profile(r, exit);
  };
  // The box offset runs perpendicular to pit road, independently of
  // the banking tangent. Blend the normals only beyond the service area.
  P.lanePos = (r, extra = 0, out = {}) => {
    const d = P.lat(r);
    const weight = ease(-294, P.lim0, r) * (1 - ease(P.lim1, 282, r));
    const p = P.pos(r, d + extra * (1 - weight), out);
    p.y -= extra * weight;
    return p;
  };
  P.laneD = P.lat(P.lim0);
  P.boxD = P.laneD + 5.5;
  P.garageD = P.laneD + 9;
  P.boxAt = r => P.lat(r) + 5.5;
  P.garageAt = r => P.lat(r) + 9;
  P.wallHalf = .27;
  P.wallD = 9.8;
  P.dividerAt = r => r < P.nose0 || r > P.nose1 ? null : P.lat(r) - 4.1 + .5 * ease(225, 270, r);
  P.trackFaceAt = r => Math.min(P.dividerAt(r) - P.wallHalf,
    23 + 52 * (1 - ease(-245, -157, r) * (1 - ease(-84, -12, r))));
  P.onEntry = (r, d) => r >= P.e0 && r < P.lim0 &&
    (r >= P.nose0 ? d > P.dividerAt(r) : d > 8.5 && Math.abs(d - P.lat(r)) < 4.6);
  P.entryTarget = r => P.lat(Math.max(P.e0, r));
  P.exitLine = () => {
    const offsets = T.rl.alpha.slice();
    for (let i = 0; i * T.ds < P.x1 + 72; i++) {
      const r = i * T.ds;
      const weight = ease(P.lim1 - 90, P.lim1 - 15, r) * (1 - ease(P.x1, P.x1 + 72, r));
      offsets[i] += (P.lat(r) - offsets[i]) * weight;
    }
    const line = lineFromOffsets(T, offsets);
    line.release = { i: Math.round(P.lim1 / T.ds), speed: P.speed };
    return line;
  };
}

const right = [[370, 31.3], [380, 32], [445, 43], [536, 18], [665, 16],
  [815, 25], [936, 18], [1024, 25], [1210, 34], [1380, 24],
  [1490, 26], [1630, 21], [1790, 19], [1920, 26], [2100, 22],
  [2170, 34], [2230, 24], [2280, 15.27]];
const left = [[810, 17], [970, 48], [1120, 26], [1300, 22], [1430, 19],
  [1540, 26], [1650, 38], [1770, 54], [1900, 35], [2060, 18],
  [2140, 15], [2200, 19], [2340, 24], [2600, 26], [3150, 23],
  [3420, 30], [3750, 24], [3860, 23], [3930, 34], [3990, 31],
  [4110, 21], [4630, 25], [5130, 24], [5220, 22]];
const rightPave = [[280, 9.35], [340, 20], [410, 17], [497, 12], [595, 7.8],
  [830, 8.4], [939, 8.2], [1030, 8.2], [1210, 7.5], [1400, 9],
  [1490, 14], [1600, 8], [1880, 8.2], [2050, 8], [2180, 13], [2270, 16], [2340, 9.35]];
const leftPave = [[815, 13], [880, 10], [970, 17], [1080, 12], [1200, 7.5],
  [1480, 8], [1600, 8.6], [1740, 16], [1810, 17], [1920, 10],
  [2100, 8.3], [2170, 8], [2280, 13], [2350, 18], [3710, 18],
  [3810, 9], [3920, 8], [4000, 9.3], [4110, 18]];
const busStop = [[3800, 12], [3870, 9], [3960, 9], [4050, 15], [4120, 9.35]];

// At each fork, intersect the road-course normal with the actual oval
// wall segments. The two tracks share pavement but have different tangents.
function ovalWall(T, i, station) {
  const O = T.oval, near = Math.round(station / O.ds);
  let along, across;
  for (let j = near - 16; j <= near + 16; j++) {
    const x = O.x[j] - O.nx[j] * O.wallR[j] - T.x[i];
    const y = O.y[j] - O.ny[j] * O.wallR[j] - T.y[i];
    const u = x * T.tx[i] + y * T.ty[i], d = -x * T.nx[i] - y * T.ny[i];
    if (along <= 0 && u >= 0) return across + (d - across) * -along / (u - along);
    along = u;
    across = d;
  }
  return 9.35;
}

export function finishRoad(T) {
  edges(T);
  pitRoad(T);
  const P = T.pit, L = T.edges[1], R = T.edges[-1];
  P.apronZone = new Uint8Array(T.N);
  for (let i = 0; i < T.N; i++) {
    const s = i * T.ds, r = P.rel(s);
    const cap = side => side * T.kappa[i] > .001 ? .82 / (side * T.kappa[i]) : Infinity;
    const infield = s >= 370 && s < 2280;
    const chicane = s > 3770 && s < 4120;
    R.hidden[i] = +!infield;
    R.wall[i] = chicane ? Math.max(9.35, (T.y[i] + 809.2) / T.ny[i])
      : infield ? Math.min(profile(s, right), cap(-1))
      : s > 278 && s < 370 ? ovalWall(T, i, s)
      : s >= 2280 && s < 2345 ? ovalWall(T, i, s - 1692.33) : 9.35;
    R.paved[i] = Math.min(R.wall[i], profile(s, chicane ? busStop : rightPave));
    let wall = profile(s, left);
    if (r >= P.e0 && r < 810) {
      const behind = 9 - 4.9 * ease(P.lim1, 270, r);
      const lane = P.lat(r) + behind;
      wall = r < -350 ? 22 + (lane - 22) * ease(P.e0, -350, r)
        : lane + (wall - lane) * ease(740, 810, r);
    }
    L.wall[i] = Math.min(wall, cap(1));
    L.hidden[i] = +(r >= P.lim0 && r <= P.lim1);
    L.paved[i] = Math.min(L.wall[i], r >= P.e0 && r < 815 ? Math.max(18, P.lat(r) + 9) : profile(s, leftPave));
    L.open[i] = +(s > 2070 && s < 2210);
    P.zone[i] = +(r >= P.e0 && r <= P.x1);
    // Only a car using pit exit can run beyond the inside of Turns 1 and 2.
    P.apronZone[i] = +(r >= P.e0 && r < P.lim0);
    T.runoffL[i] = +(L.paved[i] > 10) * 3;
    T.runoffR[i] = +(R.paved[i] > 10) * 3;
  }
  T.kerbPitch = type => type === 2 ? .5 : .6;
  T.contactHeight = contactHeight;
  T.surfaceAt = surfaceAt;
}

export const kerbWidth = type => type === 4 ? 2.1 : 1.45;

function sample(T, i, f, d) {
  const side = T.edges[d > 0 ? 1 : -1], j = (i + 1) % T.N;
  const offset = Math.abs(d) - (T.halfWidth[i] + (T.halfWidth[j] - T.halfWidth[i]) * f);
  return { side, offset, type: side.kerb[i], j };
}

function surfaceAt(T, S, i, d, f) {
  const { side, offset, type, j } = sample(T, i, f, d);
  if (offset <= 0) return S.track;
  if (type && offset < kerbWidth(type)) return type === 2 ? S.kerbHigh : type === 4 ? S.kerbExit : S.kerb;
  const r = T.pit.rel((i + f) * T.ds);
  if (d > 18 && r > -263 && r < 260 && d < T.pit.lat(r) - 4.4) return S.grass;
  if (d < 0 && r < -1600 && r > -1960 && T.y[i] + T.ny[i] * d < -782) return S.runoff;
  return Math.abs(d) <= side.paved[i] + (side.paved[j] - side.paved[i]) * f ? S.runoff : S.grass;
}

// Shared by the mesh, the tyre contact patch and the wheel audio pitch.
export function contactHeight(T, i, f, d) {
  const { offset, type } = sample(T, i, f, d);
  const w = kerbWidth(type);
  if (!type || offset <= 0 || offset >= w) return 0;
  const h = type === 2 ? .087 : type === 4 ? .036 : .052;
  const rib = Math.abs(2 * (((i + f) * T.ds / T.kerbPitch(type)) % 1) - 1);
  return h * Math.min(1, offset / .38, (w - offset) / .26) * (.72 + .28 * rib);
}
