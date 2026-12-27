import { configurePits as configureApron } from './santerno_surface.js';

// Metres from the shared grid/timing line. Leave Alboreto on the right
// and straighten up before the entry gate. The speed restriction ends
// while the pit wall is still protecting cars from the main straight.
export const pitSpec = {
  side: -1, e0: -516, e1: -308, nose0: -342, lim0: -225,
  laneD: 16, boxD: 21.5, garageD: 25.5,
  boxes: Array.from({ length: 10 }, (_, i) => -152 + i * 31),
  lim1: 190, nose1: 252, x0: 258, x1: 398,
  releaseAtLimit: true, followApron: true, customWalls: true,
};

export function configurePits(T) {
  configureApron(T);
  const P = T.pit;

  // Follow the normal approach into Alboreto. Only after the apex do
  // pitting rivals and the blue arrows hold right instead of running wide.
  P.entryTarget = r => {
    if (r >= P.e0) return P.side * P.lat(r);
    const sample = (T.length + r) / T.ds, i = Math.floor(sample);
    const a = T.rl.alpha;
    const d = a[i] + (sample - i) * (a[i + 1] - a[i]);
    const t = Math.max(0, 1 - (P.e0 - r) / 128);
    return d + (P.side * P.edgeD - d) * t * t * (3 - 2 * t);
  };

  // Change from solid paint to a broken line exactly where the lane's
  // left edge meets the right edge of the racing surface.
  let i = Math.floor(P.x0 / T.ds);
  while (i * T.ds < P.x1 && P.lat(i * T.ds) - P.laneHalf > T.halfWidth[i] - .1) i++;
  P.mergeStart = i * T.ds;
}
