import { configurePits as configureApron } from './santerno_surface.js';

// Stations from the grid. A narrow right fork inside T18, a downhill
// working lane and a protected acceleration lane to the T1 50 m board.
export const pitSpec = {
  side: -1, e0: -570, nose0: -474, e1: -390, lim0: -335,
  laneD: 14.4, boxD: 19.8, garageD: 24,
  boxes: Array.from({ length: 10 }, (_, i) => -265 + i * 28),
  lim1: 38, nose1: 75, x0: 75, x1: 320,
  releaseAtLimit: true, followApron: true, customWalls: true,
};

function ease(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

export function configurePits(T) {
  configureApron(T);
  const P = T.pit;
  P.wallD = 9.6;
  P.laneHalf = 2.85;
  P.edgeD = 3.6;
  P.approachSpeed = 33;
  // Open out at the East course junction, tuck in behind the grass
  // island, then ease parallel to the garages. Paint, limiter, tyres,
  // assist and entry arrows all sample the same line.
  P.lat = r => {
    if (r < P.e1) return P.edgeD + (12.8 - P.edgeD) * ease((r - P.e0) / 70)
      + (P.laneD - 12.8) * ease((r - P.nose0) / (P.e1 - P.nose0));
    return P.laneD + (P.edgeD - P.laneD) * ease((r - P.x0) / 161);
  };
  P.entryTarget = r => {
    if (r >= P.e0) return -P.lat(r);
    const u = (T.length + r) / T.ds, i = Math.floor(u), a = T.rl.alpha;
    const d = a[i] + (u - i) * (a[i + 1] - a[i]);
    // Take the left apex of the chicane before committing to the fork.
    return d + (-P.edgeD - d) * ease(1 + (r - P.e0) / 66);
  };
  // Avoid pulling left to the outside line as T1 is already turning in.
  P.guideBlend = 366;
  P.guideEnd = 415;
  // Right edge of the exit becomes the track's own edge on the straight.
  const outer = P.outerLine;
  P.outerLine = (r, w) => r < P.x0 ? outer(r, w) : Math.max(w - .1, P.lat(r) + P.laneHalf);
  P.apronZone = new Uint8Array(T.N);
  for (let i = 0; i < T.N; i++) {
    const r = P.rel(i * T.ds);
    if (r >= P.e0 && r <= 239) P.apronZone[i] = 1;
  }
}
