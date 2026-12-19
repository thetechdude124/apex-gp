import { raised, wide, kerbContactHeight, antiCutHeight } from './kerbs.js';
import { project, tracePoly } from './trackgen.js';

const name = 'Hallberg Waldring';
const left = 1, right = -1;

function cubic(points, b, c, d, steps) {
  const a = points.at(-1);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    points.push(a.map((v, k) => u ** 3 * v + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]));
  }
}

// The first and last polygon vertices set the tangents for T1 and T13.
// Join the two straights with a continuous, opening left through T14–15.
const { pts } = tracePoly({
  name,
  poly: [
    [0, 0, 60],
    [900, 0, 28],
    [980, 250, 130],
    [800, 520, 140],
    [950, 800, 55],
    [700, 1000, 26],
    [620, 900, 30],
    [300, 950, 250],
    [-292.302495, 1147.434165, 24],
    [-234.183133, 682.479272, 90],
    [-394.86832980505136, 481.62277660168377, 85],
    [-344.86832980505136, 211.6227766016838, 94],
    [-150, 425, 80],
    [80, 300, 39],
    [-190, 136.8, 36],
  ],
});
const first = pts.findIndex(([x]) => x > 62);
const last = pts.findLastIndex(([x, y]) => x > -103 && y > 180);
const path = [[62.15, 0], ...pts.slice(first + 1, last + 1), [-103, 189.39]];
cubic(path, [-122.7, 177.48], [-134, 160], [-136.3, 137.25], 64);
cubic(path, [-137.9, 121.42], [-135, 107], [-128.2, 93], 46);
cubic(path, [-100, 35], [-46, 0], [34, 0], 198);

// The entry forks on the straight before T14. The last controls run
// parallel to the garages well before the speed-limit line.
const bypassPts = [[-47.72, 218.42]];
cubic(bypassPts, [-78, 200.1], [-98, 166], [-96.7, 137.4], 12);
cubic(bypassPts, [-95, 100], [-76, 72], [-47.5, 50.8], 12);
cubic(bypassPts, [-20, 30.34], [-2, 16.25], [26, 16.25], 10);
bypassPts.push([38, 16.25], [50, 16.25], [62.15, 16.25]);

function smooth(t) {
  const w = Math.max(0, Math.min(1, t));
  return w * w * (3 - 2 * w);
}

// Extra fraction of the dry corner target, in metres along the lap. GT3s
// start scrubbing the front tyres sooner than the lighter cars.
function aiCornerPace(s, classId) {
  if (s > 500 && s < 625) { // T1
    return (classId === 'gtc' ? .05 : .10) * smooth((s - 500) / 47) * smooth((625 - s) / 30);
  }
  if (s > 1820 && s < 1908) { // T6, before the forest straight's DRS zone
    const entry = smooth((s - 1820) / 20);
    // Formula cars can brake later, but need to settle by the apex.
    if (classId === 'formA' || classId === 'formB') return .12 * entry * smooth((1870 - s) / 20);
    return (classId === 'gtc' ? .06 : .10) * entry * smooth((1908 - s) / 28);
  }
  return 0;
}

export const hallberg = {
  id: 'hallberg',
  name,
  country: 'Central-European forest',
  blurb: 'Use DRS on the forest straight, brake hard for the hairpin and carry speed through the long left from T14 to T15. Pit entry is on the left before T14.',
  width: 12.5,
  path, startOffset: 260,
  trialStartMetres: 4172, // between T13 and the pit entry before T14
  wallBase: 14,
  runoff: 24,
  elevMetres: [
    [0, 0], [425, -4], [850, 6], [1359, 20], [1784, 30], [2124, 14],
    [2699, 4], [3274, -8], [-1106, -6], [-875, -2], [-720, -8], [-595, -6],
  ],
  sectorMetres: [1416, 2982],
  aiCornerPace,
  drsMetres: [
    { detect: -404, start: -224, end: 434, endBoardSide: left }, // leave the T1 braking boards clear
    { detect: 1660, start: 1908, end: 2580 }, // T6 exit through the kink to T8 braking
  ],
  scenery: 'waldring',
  time: 'midday', weather: 'cloudy',
};

// Inside and outside strips are independent. Keep the fast changes of
// direction flush. Only the backs of selected slow apexes have anti-cuts.
const flat = 5, exit = 4, sausage = 3, stepped = 2, standard = 1;
hallberg.kerbColors = ['#b7212c', '#eeeae0'];
hallberg.antiCuts = [
  { turn: 5, side: left, start: 1740, end: 1758, profile: raised },
  { turn: 13, side: right, start: 4098, end: 4122, profile: wide },
];
hallberg.finishRoad = T => {
  T.antiCutHeight = antiCutHeight;
  T.contactHeight = kerbContactHeight;
  T.pit.apron = hallbergApron(T);
  openPitEntry(T);
};
hallberg.kerbZones = [
  [right, 434, 535, flat], [left, 548, 608, stepped], [right, 601, 704, exit],
  [left, 768, 906, flat], [right, 879, 997, exit],
  [right, 1060, 1224, flat], [left, 1192, 1316, exit],
  [right, 1324, 1390, flat], [left, 1404, 1482, standard], [right, 1470, 1556, exit],
  [right, 1600, 1712, flat], [left, 1718, 1782, standard],
  [right, 1838, 1894, standard], [left, 1880, 1984, exit],
  [right, 2146, 2230, flat], [left, 2228, 2294, flat],
  [right, 2640, 2756, flat], [left, 2766, 2836, stepped], [right, 2828, 2940, exit],
  [right, 3200, 3308, flat], [left, 3296, 3384, flat],
  [left, 3452, 3556, flat], [right, 3538, 3600, flat],
  [left, 3590, 3764, standard], [right, 3824, 3950, standard], [left, 3932, 4048, exit],
  [right, 4060, 4166, standard], [left, 4156, 4214, exit],
  [right, 4228, 4292, flat], [left, 4310, 4390, flat],
  [left, 4450, 4510, flat], [right, 4550, 4630, exit],
  ...hallberg.antiCuts.map(k => [k.side, k.start, k.end, sausage]),
];

const wallTurn = -366, wallHalf = .25;
hallberg.pitSpec = {
  side: left, bypassPts, e0: 4232, entryEnd: 4316, e1: -260, lim0: -248, nose0: -262,
  nose1: 90, lim1: 96, x0: 96, x1: 242,
  laneD: 16.25, boxD: 21.75, garageD: 25.75,
  releaseAtLimit: true, followApron: true,
  // Bring the T15 barrier in to meet the pit wall before the two roads
  // run parallel. Beyond the join the perimeter runs behind the garages.
  outerWall(r, P, smooth) {
    if (r < P.e1) return hallberg.wallBase + (P.wallD - wallHalf - hallberg.wallBase) * smooth((r - wallTurn) / 60);
    if (r < -210) return P.laneD + 4.5 + (P.outerD - P.laneD - 4.5) * smooth((r - P.e1) / 36);
    const lane = smooth((P.x1 - r) / (P.x1 - P.x0));
    const garages = smooth((111 - r) / 47);
    const shoulder = hallberg.wallBase + (P.laneD + 7.5 - hallberg.wallBase) * lane;
    return shoulder + (P.outerD - shoulder) * garages;
  },
};

// Share the tapered pit pavement between the renderer and the tyres.
// Both white lines meet the centre of the 22 cm track edge at the tips.
function hallbergApron(T) {
  const P = T.pit, edge = T.width / 2 - .19, verge = T.width / 2 + 1.4;
  const open = r => (P.lat(r) - P.edgeD) / (P.laneD - P.edgeD);
  const outside = r => edge + (P.laneD + P.laneHalf - edge) * open(r);
  const inside = r => {
    // Ease the last metre into the track line with a common tangent.
    const gap = Math.max(0, P.lat(r) - P.laneHalf - edge);
    return edge + (gap < 1 ? gap * gap * (2 - gap) : gap);
  };
  const asphalt = r => verge + (P.laneD + P.laneHalf - verge) * open(r);
  const concrete = r => {
    const fi = ((r + T.length) % T.length) / T.ds, i = Math.floor(fi);
    const wall = T.wallL[i] + (T.wallL[(i + 1) % T.N] - T.wallL[i]) * (fi - i);
    const d = asphalt(r);
    return d + (wall + .1 - d) * open(r);
  };
  const bays = [{ r: 73, d: 31 }];
  return { edge, verge, inside, outside, asphalt, concrete, bays };
}

function openPitEntry(T) {
  const P = T.pit, bp = P.bypass;
  P.onEntry = (r, d) => r >= P.e1 && d > P.wallD && d <= P.garageD;
  const index = r => Math.round((T.length + r) / T.ds);
  // Match the grade across the full width of the fork, including the
  // white lines. Blend onto the shortcut's own grade past the island.
  const blend = s => smooth((s - 54) / 36);
  for (let q = 0; q <= bp.M; q++) {
    const s = q * bp.len / bp.M;
    if (s > 90) break;
    const road = project(T, bp.x[q], bp.y[q], index(P.e0 + s));
    bp.h[q] = road.h + (bp.h[q] - road.h) * blend(s);
  }
  const sample = bp.sample;
  bp.sample = (u, d, out) => {
    const p = sample(u, d, out);
    const s = u * bp.len;
    if (d && s < 90) {
      // The centreline already includes the blend. Add just the crossfall.
      const hint = index(P.e0 + s), centre = sample(u);
      const dh = project(T, p.x, p.y, hint).h - project(T, centre.x, centre.y, hint).h;
      p.h += dh * (1 - blend(s));
    }
    return p;
  };
  // Join the pit wall to the last full section of circuit fence. Both
  // share the same half-metre thickness and the same impact faces.
  const join = Math.ceil((T.length + P.nose0) / T.ds);
  P.nose0 = join * T.ds - T.length;
  P.wallHalf = wallHalf;
  // The shortcut has its own timing distance and lateral origin. Use
  // the car's projection on the circuit for clearance to the fence back.
  bp.split = 55.5 / bp.len;
  bp.bounds = (u, centre, road, offset) => {
    const back = road.i < join ? road.wallL + 2 * wallHalf : P.wallD + wallHalf;
    return {
      wallL: Infinity, wallR: road.s < T.length + wallTurn ? Infinity : road.d - back - (centre + offset),
      pavedL: centre + bp.halfW, pavedR: u < bp.split ? Infinity : bp.halfW - centre,
    };
  };

  // Leave the fork open, then resume the outer fence beyond the pit gate.
  const end = index(P.e0 + 56);
  P.entryGap.fill(0);
  P.entryGap.fill(1, index(P.e0 + 20), index(P.e0 + 76) + 1);
  P.entryGap.fill(1, join, index(P.lim0) + 1);
  // surfaceAt reads the segment's first sample, even on a partial apron.
  P.zone.fill(0, end + 1, Math.floor((T.length + P.e1) / T.ds));
  T.runoffPose = (track, e) => {
    if (e.bypassU != null || e.d < 0) return;
    const p = e.pr;
    if (P.entryGap[p.i] && P.entryGap[p.i + 1]) {
      p.wallL = Infinity;
    } else if (e.s > track.length + P.e0 && e.s < track.length + P.e1 && e.d > p.wallL + wallHalf) {
      // A driver on the grass behind the circuit fence can rejoin
      // the shortcut without being pushed through the fence onto T14.
      p.wallR = -p.wallL - 2 * wallHalf;
      p.wallL = Infinity;
    }
  };
  // Share the tapered mouth with tyre contact. The regular apron starts
  // at the other end of the independent road and includes the exit.
  const { verge, concrete } = P.apron;
  P.apron.forkEnd = end * T.ds - T.length;
  P.apron.concrete = r => {
    if (r >= P.e1) return concrete(r);
    if (r > P.apron.forkEnd) return verge;
    const t = Math.max(0, Math.min(1, (r - P.e0) / 34));
    return verge + (14 - verge) * t * t * (3 - 2 * t);
  };
}

hallberg.stands = [
  { m: -52, side: right, len: 278 }, { m: 576, side: right, len: 110 },
  { m: 1436, side: right, len: 92 }, { m: 2800, side: right, len: 102 },
  { m: 4110, side: left, len: 76 },
];
// Fixed distance references in metres. Keep the existing major stops and
// count down to turn-in in sector three. The two lefts at T10–11 share
// one run of boards, starting before the faster first bend.
hallberg.brakingBoards = [
  { turn: 1, at: 578, side: right, max: 150 },
  { turn: 4, at: 1448, side: right, max: 150 },
  { turn: 5, at: 1752, side: right, max: 150 },
  { turn: 6, at: 1870, side: left, max: 100 },
  { turn: 8, at: 2802, side: right, max: 150 },
  { turn: 9, at: 3208, side: left, max: 100 },
  { turn: 11, at: 3580, side: right, max: 200 },
  { turn: 12, at: 3824, side: left, max: 100 },
  { turn: 13, at: 4058, side: left, max: 150 },
  { turn: 14, at: 4294, side: right, max: 100 },
];
hallberg.armcoZones = [
  [left, 416, 960], [right, 716, 1370], [left, 1180, 1660],
  [left, 1820, 2674], [right, 1890, 2536],
  [left, 2934, 3170], [right, 3024, 3550], [left, 3402, 3800],
  [right, 3890, 4260], [left, 4280, 4400],
];
