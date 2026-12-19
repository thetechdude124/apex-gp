import { length, timing } from './valles/layout.js';
import { buildSurface, curbAt, fade, frame, mix, pitDivider, pitTrackFace, pitLane, roadHeight, verge, wrap } from './valles/surface.js';
import { lineFromOffsets } from './trackgen.js';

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
  // Only the ribbed and double casts have a repeating one-metre tooth.
  T.kerbPitch = (type, i, f, d) => {
    const shape = curbAt(station(T, i, f), -Math.sign(d))?.[5];
    return shape === 'rib' || shape === 'double' ? 1 : 0;
  };
  T.contactHeight = (T, i, f, d) => {
    const s = station(T, i, f), hit = T.pavement().at(s, -d);
    return hit ? Math.max(hit.kind === 'kerb' ? 0 : -.06, hit.y - roadHeight(frame(s), -d)) : 0;
  };
  T.runoffPose = (T, e) => { e.h = roadHeight(frame(station(T, e.idx, e.frac)), -e.d); };
  const P = T.pit, pos = P.pos;
  P.wallD = timing.pit.wall;
  P.wallHalf = timing.pit.wallHalf;
  P.takeoverAtLimit = true;
  P.dividerAt = r => r >= P.nose0 && r <= P.nose1 ? pitDivider(timing.grid + r) : null;
  P.trackFaceAt = r => pitTrackFace(timing.grid + r);
  P.lat = r => pitLane(timing.grid + r);
  P.onEntry = (r, dl) => r >= P.e0 && r < P.lim0 &&
    (r >= P.nose0 ? dl > P.dividerAt(r) : dl > Math.max(6.3, P.lat(r) - timing.pit.halfWidth));
  P.pos = (r, d, out) => {
    const p = pos(r, d, out);
    p.h = roadHeight(frame(timing.grid + r), -d);
    return p;
  };
  // Follow the normal line out of Europcar, then cross to the dashed opening.
  P.entryTarget = r => {
    if (r >= P.e0) return P.side * P.lat(r);
    const u = wrap(r) / T.ds, i = Math.floor(u);
    const d = mix(T.rl.alpha[i], T.rl.alpha[(i + 1) % T.N], u - i);
    return mix(d, P.side * P.edgeD, fade(r, P.e0 - 105, P.e0));
  };
  // Build after the main racing line is solved. Brake assist and the green
  // arrows must stay on the pit side of the concrete until the merge.
  P.guideEnd = P.x1 + 120;
  let guide;
  P.exitLine = () => {
    if (guide) return guide;
    const offsets = T.rl.alpha.slice();
    for (let i = 0; i * T.ds < P.guideEnd; i++) {
      const r = i * T.ds;
      const weight = fade(r, P.lim1 - 100, P.lim1 - 25) * (1 - fade(r, P.x1, P.guideEnd));
      offsets[i] = mix(offsets[i], P.side * P.lat(r), weight);
    }
    guide = lineFromOffsets(T, offsets);
    guide.release = { i: Math.round(P.lim1 / T.ds), speed: P.speed };
    return guide;
  };
}

// Metres from the grid. Fade the target in and out inside the bend.
function corner(s, start, end, change, rise = 25, fall = rise) {
  if (s <= start || s >= end) return 0;
  return change * fade(s, start, start + rise) * fade(s, end, end - fall);
}

function aiCornerPace(s, classId) {
  const grand = classId === 'formA', formula = grand || classId === 'formB';
  const gt = classId === 'gtc', lmp2 = classId === 'proto2';
  if (formula && s < 755) return corner(s, 655, 755, grand ? .06 : .05); // T1
  // Easing off before the apex of the long T3 right reduces understeer
  // and raises the minimum speed in the second half of the corner.
  if (s < 1110) return corner(s, 940, 1110, grand ? -.04 : formula ? -.05 : -.06);
  if (s < 2040) return corner(s, 1945, 2040, -.06); // T5

  // Keep the extra commitment shorter where a car starts to push wide.
  if (s < 2470) { // T7
    if (!formula) return corner(s, 2393, 2438, .05, 20, 15);
    return corner(s, 2360, 2470, grand ? .06 : .05);
  }
  if (!gt && s < 2835) { // T9
    if (lmp2) return corner(s, 2745, 2790, .05, 20, 15);
    return corner(s, 2705, 2835, grand ? .10 : formula ? .07 : .08);
  }
  if (s < 3430) return corner(s, 3330, 3430, -.04); // T10
  if ((formula || lmp2) && s < 3664) return corner(s, 3619, 3664, -.05, 20, 15); // T12
  // T13 only. Leave the final right onto the straight alone.
  if (gt || lmp2) return corner(s, 3915, 3960, gt ? .04 : .05, 20, 15);
  return corner(s, 3880, 4010, formula ? .10 : .08);
}

export const valles = {
  id: 'valles', name: 'Copper Loom Circuit', country: 'Catalonia, Spain',
  blurb: '4.657 km in the hills north of the city. Hold the long Turn 3 right-hander, crest the blind Turn 9 and take the fast final turns onto the pit straight.',
  width: 13, scenery: 'catalan', time: 'day', kerbZones: [],
  surveyLength: length,
  trialRollBack: 810, // Europcar and New Holland
  surveyPoint(s) {
    const p = frame(timing.grid + s);
    return [p.x, -p.z];
  },
  shapeRoad, finishRoad, aiCornerPace,
  sectorMetres: timing.sectors.map(lap),
  drsMetres: timing.drs.map(z => ({ detect: lap(z.detect), start: lap(z.start), end: lap(z.end) })),
  pitSpec: {
    side: -1, laneD: timing.pit.lane, boxD: timing.pit.boxD, releaseAtLimit: true,
    e0: timing.pit.entry - timing.grid, e1: 3650 - timing.grid,
    nose0: timing.pit.nose - timing.grid, nose1: timing.pit.tail - timing.grid,
    lim0: timing.pit.limit - timing.grid, lim1: timing.pit.release - timing.grid,
    x0: timing.pit.tail - timing.grid, x1: timing.pit.exit - timing.grid,
    boxes: Array.from({ length: timing.pit.boxes }, (_, k) =>
      timing.pit.firstBox - timing.grid + k * timing.pit.boxSpacing),
  },
};
