import { length, timing } from './barcelona/layout.js';
import { buildSurface, frame, roadHeight, verge, wrap } from './barcelona/surface.js';

// The game uses one start/finish at the grid and positive offsets to the left.
// The survey starts at T1 and measures to the right, with Z pointing south.
const lap = s => wrap(s - timing.grid);
const station = (T, i, f = 0) => wrap(timing.grid + (i + f) * T.ds);

function shapeRoad(T) {
  T.halfWidth = new Float64Array(T.N);
  T.edges = {};
  for (let i = 0; i < T.N; i++) {
    const s = station(T, i), p = frame(s);
    T.h[i] = roadHeight(p, 0);
    T.camber[i] = -Math.asin(p.bank);
    T.halfWidth[i] = Math.min(verge(s, -1).edge, verge(s, 1).edge);
  }
}

function finishRoad(T) {
  for (const side of [1, -1]) {
    const wall = side > 0 ? T.wallL : T.wallR;
    const kerb = side > 0 ? T.kerbL : T.kerbR;
    const runoff = side > 0 ? T.runoffL : T.runoffR;
    const edge = new Float64Array(T.N);
    T.edges[side] = { wall, edge };
    for (let i = 0; i < T.N; i++) {
      const v = verge(station(T, i), -side);
      wall[i] = v.wall;
      edge[i] = v.edge;
      kerb[i] = v.k ? 1 : 0;
      runoff[i] = v.gravel - v.paved > .025 ? 1 : 3;
    }
  }
  T.limitAt = (i, d) => T.edges[d > 0 ? 1 : -1].edge[i];
  // Build the indexed mesh only when this circuit is driven, not for menu previews.
  let mesh;
  T.pavement = () => mesh ??= buildSurface();
  T.surfaceAt = (T, S, i, d, f) => {
    if (Math.abs(d) < 5) return S.track;
    const hit = T.pavement().at(station(T, i, f), -d);
    if (!hit) return S.grass;
    switch (hit.kind) {
      case 'road': case 'line': return S.track;
      case 'kerb': return S.kerb;
      case 'grass': return S.grass;
      case 'gravel': return S.gravel;
      default: return S.runoff;
    }
  };
  T.contactIncludesVerge = true;
  T.contactHeight = (T, i, f, d) => {
    const s = station(T, i, f), hit = T.pavement().at(s, -d);
    return hit ? Math.max(hit.kind === 'kerb' ? 0 : -.06, hit.y - roadHeight(frame(s), -d)) : 0;
  };
  T.runoffPose = (T, e) => { e.h = roadHeight(frame(station(T, e.idx, e.frac)), -e.d); };
  const P = T.pit, pos = P.pos;
  P.wallD = 10.2;
  P.laneD = 13.4;
  P.pos = (r, d, out) => {
    const p = pos(r, d, out);
    p.h = roadHeight(frame(timing.grid + r), -d);
    return p;
  };
}

export const barcelona = {
  id: 'montmelo', name: 'Circuit de Barcelona-Catalunya', country: 'Montmeló, Spain',
  blurb: 'The 4.657 km Spanish GP layout. Hold the long right at Renault, crest Campsa and take the fast final turns onto the pit straight.',
  width: 13, scenery: 'catalan', time: 'day', kerbZones: [],
  surveyLength: length,
  trialRollBack: 810, // Europcar and New Holland
  surveyPoint(s) {
    const p = frame(timing.grid + s);
    return [p.x, -p.z];
  },
  shapeRoad, finishRoad,
  sectorMetres: timing.sectors.map(lap),
  drsMetres: timing.drs.map(z => ({ detect: lap(z.detect), start: lap(z.start), end: lap(z.end) })),
  pitSpec: {
    side: -1, e0: timing.pit.entry - timing.grid, e1: 3512 - timing.grid,
    nose0: 3512 - timing.grid, nose1: 4199 - timing.grid,
    lim0: timing.pit.limit - timing.grid, lim1: timing.pit.release - timing.grid,
    x0: 4199 - timing.grid, x1: timing.pit.exit - timing.grid,
    boxes: Array.from({ length: 10 }, (_, k) => -113 + k * 29),
  },
};
