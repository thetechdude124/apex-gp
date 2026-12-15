// Temporary Hallberg comparison. All curves are in the original circuit's
// metre coordinates, so the two layouts can share one physical pit road.
import { hallberg } from './track_hallberg.js';
import { project, tracePoly } from './trackgen.js';

function cubic(points, b, c, d, steps) {
  const a = points.at(-1);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    points.push(a.map((v, k) => u ** 3 * v + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]));
  }
}

// Keep T1–13 and the original timing line. Start tracing on the pit
// straight, after both versions of T15 have reached its tangent.
const { poly, ...base } = hallberg;
const { pts } = tracePoly(hallberg);
const first = pts.findIndex(([x]) => x > 62);
const last = pts.findLastIndex(([x, y]) => x > -103 && y > 180);
const approach = [[62.15, 0], ...pts.slice(first + 1, last + 1), [-103, 189.39]];
const blue = approach.slice(), red = approach.slice();

// Blue opens progressively into the straight. Red runs further outside
// the old diagonal and unwinds a short right-hand return onto the grid.
cubic(blue, [-122.7, 177.48], [-134, 160], [-136.3, 137.25], 64);
cubic(blue, [-137.9, 121.42], [-135, 107], [-128.2, 93], 46);
cubic(blue, [-100, 35], [-46, 0], [34, 0], 198);
cubic(red, [-131.5, 172.16], [-147.7, 147], [-147.7, 108], 98);
cubic(red, [-147.7, 62], [-132, 29], [-94, 1], 126);
cubic(red, [-69, -17.42], [-44, -30], [-22, -30], 82);
cubic(red, [10, -30], [19, 0], [50, 0], 80);

// The entry forks on the straight before T14. The last controls run
// parallel to the garages well before the speed-limit line.
const bypassPts = [[-47.72, 218.42]];
cubic(bypassPts, [-78, 200.1], [-98, 166], [-96.7, 137.4], 12);
cubic(bypassPts, [-95, 100], [-76, 72], [-47.5, 50.8], 12);
cubic(bypassPts, [-20, 30.34], [-2, 16.25], [26, 16.25], 10);
bypassPts.push([38, 16.25], [50, 16.25], [62.15, 16.25]);

const pitSpec = {
  ...hallberg.pitSpec, bypassPts, e0: 4232, entryEnd: 4316,
  nose0: -288, e1: -260, lim0: -248,
  outerWall(r, P, smooth) {
    if (r < P.e1 - 2) return 14 + (P.wallD - 14) * smooth((r - P.nose0 + 64) / 48);
    if (r < -210) return P.laneD + 4.5 + (P.outerD - P.laneD - 4.5) * smooth((r - P.e1) / 36);
    return hallberg.pitSpec.outerWall(r, P, smooth);
  },
};

function finishRoad(T) {
  hallberg.finishRoad(T);
  const P = T.pit, bp = P.bypass;
  P.apron.bays = P.apron.bays.filter(b => b.r > 0);
  P.apron.inPost = -234;
  P.onEntry = (r, d) => r >= P.e1 && d > P.wallD && d <= P.garageD;
  const index = r => Math.round((T.length + r) / T.ds);
  // Match the grade across the full width of the fork, including the
  // white lines. Blend onto the shortcut's own grade past the island.
  const blend = s => {
    const w = Math.max(0, Math.min(1, (s - 54) / 36));
    return w * w * (3 - 2 * w);
  };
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
  // The bypass measures distance along its own centreline. Its walls
  // intersect the 14 m track barrier 34 and 56 lap metres after the fork.
  bp.outerStart = 35.5 / bp.len;
  bp.split = 55.5 / bp.len;
  const start = index(P.e0 + 34), end = index(P.e0 + 56);
  T.wallL.fill(14, index(P.e0 - 16), start + 1);
  P.entryGap.fill(0);
  P.entryGap.fill(1, start, end + 1);
  P.entryGap.fill(1, index(P.nose0) - 1, Math.ceil((T.length + P.e1) / T.ds) + 1);
  P.zone.fill(0, end + 1, index(P.e1));
  // Share the tapered mouth with tyre contact. The regular apron starts
  // at the other end of the independent road and includes the exit.
  const { verge, concrete } = P.apron;
  P.apron.forkEnd = end * T.ds - T.length;
  P.apron.concrete = r => {
    if (r >= P.e1 - 1) return concrete(r);
    const t = Math.max(0, Math.min(1, (r - P.e0) / 34));
    return verge + (14 - verge) * t * t * (3 - 2 * t);
  };
}

function variant(name, path, blurb, exitKerbs) {
  return {
    ...base, id: 'hallberg-' + name.toLowerCase(), name: 'Hallberg · ' + name,
    previewColor: name === 'Blue' ? '#42caff' : '#ff5349',
    country: 'Test layout', menuImage: hallberg.id, blurb, path, startOffset: 260, trialSector: 3,
    pitSpec, finishRoad,
    antiCuts: hallberg.antiCuts.filter(k => k.turn !== 14),
    kerbZones: [
      ...hallberg.kerbZones.filter(([, a]) => a < 4156),
      [1, 4156, 4214, 4], [-1, 4228, 4292, 5], [1, 4310, 4390, 5],
      ...exitKerbs,
    ],
    brakingBoards: [...hallberg.brakingBoards.slice(0, -1), { turn: 14, at: 4294, side: -1, max: 100 }],
  };
}

export const hallbergBlue = variant('Blue', blue,
  'One long left from T14 through T15. Time Trial starts at the end of sector 2.',
  [[1, 4450, 4510, 5], [-1, 4550, 4630, 4]]);
export const hallbergRed = variant('Red', red,
  'A wider loop and a right-hand return to the pit straight. Time Trial starts at the end of sector 2.',
  [[1, 4510, 4590, 5], [-1, 4610, 4650, 5]]);
