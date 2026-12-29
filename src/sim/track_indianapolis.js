// Indianapolis oval. Metres, +x north along the backstretch, -y east.
// Each end is two quarter-mile arcs separated by a 1/8 mile short chute.
import { lineFromOffsets } from './trackgen.js';

const mile = 1609.344, straight = mile * 5 / 8, chute = mile / 8, turn = mile / 4;
const length = 2 * (straight + chute + 2 * turn);
const radius = turn * 2 / Math.PI, breadth = chute + 2 * radius;
const tangent = straight / 2, bank = (9 + 12 / 60) * Math.PI / 180;
const smooth = (s, a, b) => {
  const u = Math.max(0, Math.min(1, (s - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

// Reflect the first quarter of the lap about the two axes of the oval.
// The tangents line up exactly, including the seam at the Yard of Bricks.
function surveyPoint(s) {
  const u = Math.min(s, length - s);
  const v = Math.min(u, length / 2 - u);
  let x = v, z = 0;
  if (v > tangent) {
    const angle = Math.min(v - tangent, turn) / radius;
    x = tangent + radius * Math.sin(angle);
    z = radius * (1 - Math.cos(angle)) + Math.max(0, v - tangent - turn);
  }
  return [s < length / 2 ? -x : x, u < length / 4 ? -z : z - breadth];
}

function shapeRoad(T) {
  const slopes = new Float64Array(T.N);
  T.halfWidth = new Float64Array(T.N);
  T.edges = { 1: { paved: new Float64Array(T.N) }, '-1': {} };
  for (let i = 0; i < T.N; i++) {
    const s = i * T.ds % (length / 2);
    const v = Math.min(s, length / 2 - s);
    // The road widens from 50 to 60 ft. Pivot around the apron so the
    // access lane inside each bank stays level with the infield.
    const w = smooth(v, tangent - 67, tangent + 40) * (1 - smooth(v, tangent + turn - 40, tangent + turn + 67));
    T.halfWidth[i] = 7.62 + 1.524 * w;
    T.camber[i] = -bank * w;
    slopes[i] = Math.tan(T.camber[i]);
    T.h[i] = -(T.halfWidth[i] + 2.5) * slopes[i];
  }
  T.bankHeight = (i, d) => Math.min(d, T.halfWidth[i] + 2.5) * slopes[i];
  T.bankAngle = (i, d) => Math.atan((T.bankHeight(i, d + .8) - T.bankHeight(i, d - .8)) / 1.6);
}

function finishRoad(T) {
  const P = T.pit;
  P.wallHalf = .28;
  P.approachSpeed = 60; // m/s on the flat access lane inside Turn 4
  P.apronZone = new Uint8Array(T.N);
  for (let i = 0; i < T.N; i++) {
    const r = P.rel(i * T.ds);
    const apron = smooth(r, P.e0, P.e1) * (1 - smooth(r, P.x0, P.x1));
    const pit = smooth(r, -510, -425) * (1 - smooth(r, 403, 490));
    T.wallR[i] = 10.25;
    T.wallL[i] = 26 + 5 * apron - 4 * pit;
    const low = T.halfWidth[i] + 2.5;
    T.edges[1].paved[i] = low + (21.5 - low) * apron + 5.5 * pit;
    // The entry taper is open for crossing between Turns 3 and 4.
    if (r > P.e0 && r < P.e1) P.apronZone[i] = 1;
  }
  T.edges[1].wall = T.wallL;
  T.edges[-1].wall = T.wallR;
  // Past the fork, keep track limits on the apron between the two white
  // lines. A car in the access lane can proceed up to the limiter.
  T.limitAt = (i, d) => {
    const r = P.rel(i * T.ds);
    return r >= P.e1 && r <= P.lim0 && d > P.wallD ? T.edges[1].paved[i] : T.halfWidth[i];
  };
  T.surfaceAt = (T, S, i, d) => Math.abs(d) <= T.halfWidth[i] ? S.track
    : d <= T.edges[1].paved[i] ? S.runoff : S.grass;
  // The safety car, pit assist and markings sample the surface at their
  // own lateral offset. The normal lanePos helper also goes through pos.
  const flat = P.pos;
  P.pos = (r, d, out) => {
    const p = flat(r, d, out), i = p.i, j = (i + 1) % T.N;
    const f = ((r % length + length) % length) / T.ds - i;
    p.h += (1 - f) * T.bankHeight(i, d) + f * T.bankHeight(j, d);
    return p;
  };
  P.entryTarget = r => r < P.e0 ? P.edgeD : P.lat(r);
  // Carry the guide past both banked turns. Keep it tangent to the
  // straight as it returns to the racing line, even without a limiter.
  P.guideEnd = P.x1 + 150;
  let guide;
  P.exitLine = () => {
    if (guide) return guide;
    const offsets = T.rl.alpha.slice();
    for (let i = 0; i * T.ds < P.guideEnd; i++) {
      const r = i * T.ds;
      const f = smooth(r, P.lim1 - 135, P.lim1 - 10) * (1 - smooth(r, P.x1, P.guideEnd));
      offsets[i] += (P.lat(r) - offsets[i]) * f;
    }
    guide = lineFromOffsets(T, offsets);
    guide.release = { i: Math.round(P.lim1 / T.ds), speed: P.speed };
    return guide;
  };
}

export const indianapolis = {
  id: 'indianapolis', name: 'Tinderbox Oval', country: 'Midwest superspeedway',
  blurb: 'Four banked lefts around the 2.5-mile oval. Draft down the straights, dive low after Turn 3 for pit road and merge after Turn 2.',
  scenery: 'indianapolis', stands: [], time: 'midday', weather: 'sunny',
  // Bird’s Eye positions and targets in world metres (north, up, east).
  landmarks: [
    { id: 'pagoda', label: 'Timing tower', detail: 'Finish line', eye: [66, 34, -12], target: [0, 22, 46] },
    { id: 'pits', label: 'Pit road', detail: 'Garages', eye: [312, 8, 13], target: [282, 4.5, 24] },
    { id: 't1', label: 'Turn 1', detail: 'Banking', eye: [-604, 8, 31], target: [-674, 3, 61] },
    { id: 'infield', label: 'Infield', detail: 'Museum', eye: [-730, 351, 653], target: [-220, 0, 347] },
  ],
  surveyPoint, surveyLength: length, width: 15.24, shapeRoad, finishRoad,
  sectorMetres: [tangent + 2 * turn + chute, length / 2 + tangent],
  // No DRS or raised road-course kerbs on the oval.
  drsZones: 0, kerbZones: [], aiTurnRadius: 330, lineMargin: 1.55,
  trialStartMetres: length - 1650, trialRollBack: 280,
  pitSpec: {
    side: 1, customWalls: true, releaseAtLimit: true, followApron: true,
    e0: -1060, e1: -902, nose0: -462, lim0: -392,
    lim1: 345, nose1: 440, x0: 1512, x1: 1710,
    laneD: 16.5, boxD: 22, garageD: 27,
    boxes: Array.from({ length: 10 }, (_, k) => -314.4 + 25.2 * k),
  },
};
