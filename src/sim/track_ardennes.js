// The survey wraps at the Bus Stop approach. The race clock wraps 560 m later.
// Survey lateral offsets point right, opposite to the simulator's normal.
import { Vector3 } from '../../vendor/three/build/three.module.js';
import { lineFromOffsets } from './trackgen.js';
import { ARDENNES_LINE } from './ardennes/ardennesLine.js';
import { SPA_ELEVATION } from './ardennes/ardennesSurvey.js';
import { ArdennesSurface, SURF } from './ardennes/ardennesSurface.js';

const n = 7004, start = 560;
const wrap = s => (s + n) % n;
const station = (T, i, f = 0) => wrap(start + T.ds * (i + f));
const types = { apex: 1, saw: 2, double: 3, exit: 4, entry: 5, climb: 6 };
const compounds = ['track', 'kerb', 'runoff', 'grass', 'gravel'];

function ease(a, b, s) {
  const f = Math.min(1, Math.max(0, (s - a) / (b - a)));
  return f * f * (3 - 2 * f);
}

// Dry expert targets in lap metres. Leave Eau Rouge alone to keep the
// Kemmel peak unchanged. GT3s need a later, shorter push at T5 and T9.
const attack = { formA: .09, formB: .07, proto1: .07, proto2: .04 };
const corners = [
  [2230, 2265, 2310, 2420, attack], // Les Combes, after DRS
  [2285, 2300, 2310, 2340, { gtc: .03 }],
  [2480, 2515, 2540, 2570, attack], // Malmedy
  [3120, 3150, 3180, 3210, attack], // T9
  [3150, 3165, 3175, 3210, { gtc: .03 }],
  [3640, 3675, 3725, 3770, { formA: .10, formB: .09, proto1: .09, proto2: .05 }], // Pouhon
  [4330, 4365, 4420, 4450, { formA: .09, formB: .07, proto1: .07 }], // Fagnes
  // GT3s run wide at Pouhon but have room to carry speed at Blanchimont.
  [6010, 6045, 6060, 6095, { gtc: .045 }],
  [6540, 6570, 6600, 6630, { gtc: .035 }], // Bus Stop entry only
];

function aiCornerPace(s, classId) {
  for (const [start, turn, apex, end, gain] of corners) {
    if (s <= start) break;
    if (s >= end || !gain[classId]) continue;
    return gain[classId] * ease(start, turn, s) * (1 - ease(apex, end, s));
  }
  return 0;
}

// Lap metres from the timing line. Reserve some steering grip while
// braking and through sustained bends. This shapes all three AI profiles
// and the player's braking guide without changing the tyre physics.
function planCorners(T) {
  T.profileGrip = new Float64Array(T.N).fill(1);
  for (const [approach, turn, exit, clear, reserve] of [
    [884, 980, 1050, 1130, .04],   // Eau Rouge / Raidillon
    [2170, 2280, 2340, 2420, .04], // Les Combes
    [2780, 2900, 2990, 3100, .05], // Bruxelles
    [3500, 3640, 3770, 3900, .085], // Pouhon, first apex
    [3880, 3930, 4030, 4110, .04], // second apex
    [4180, 4290, 4420, 4520, .05], // Fagnes
    [4880, 5010, 5150, 5250, .04], // Stavelot
    [5880, 6020, 6100, 6190, .06], // Blanchimont
    [6490, 6600, 6660, 6750, .04], // Bus Stop
  ]) {
    for (let i = Math.ceil(approach / T.ds); i * T.ds < clear; i++) {
      const r = i * T.ds;
      T.profileGrip[i] -= reserve * ease(approach, turn, r) * (1 - ease(exit, clear, r));
    }
  }
}

function surveyPoint(s) {
  const u = wrap(s + start) / 4, k = Math.floor(u), t = u - k;
  function coord(axis) {
    const at = j => ARDENNES_LINE[(2 * (k + j) + axis + ARDENNES_LINE.length) % ARDENNES_LINE.length];
    const a = at(-1), b = at(0), c = at(1), d = at(2);
    return b + .5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*(b-c) + d-a)));
  }
  return [coord(0), -coord(1)];
}

function shapeRoad(T) {
  const array = () => new Float32Array(n);
  const book = {
    n, wrap, halfWidth: array(), bank: array(), barrierL: array(), barrierR: array(),
    kerbL: array(), kerbR: array(), runoffL: new Uint8Array(n), runoffR: new Uint8Array(n),
    point(s, d, lift = 0) {
      const p = T.pit.pos(s - start, -d);
      return new Vector3(p.x, p.h + lift, -p.y);
    },
    right(s) {
      const i = wrap(s - start) / T.ds;
      return new Vector3(-T.nx[i], -Math.sin(this.bank[s]), T.ny[i]);
    },
  };
  const road = T.ardennes = new ArdennesSurface(book);
  road.wallTargets(book.barrierL, book.barrierR);
  T.halfWidth = new Float64Array(T.N);
  T.edges = {};
  const h = T.h.slice();
  for (let i = 0; i < T.N; i++) {
    const s = station(T, i);
    T.h[i] = h[s / T.ds] + road.bumps[s];
    T.camber[i] = book.bank[s];
    T.halfWidth[i] = book.halfWidth[s];
    T.wallL[i] = book.barrierL[s];
    T.wallR[i] = book.barrierR[s];
  }
}

function finishRoad(T) {
  const road = T.ardennes, P = T.pit;
  planCorners(T);
  // Transfer the game's curvature and clearance limits back to the metre mesh.
  for (let s = 0; s < n; s++) {
    const i = Math.floor(wrap(s - start) / T.ds), j = (i + 1) % T.N;
    const wall = a => s % 2 ? (a[i] + a[j]) / 2 : a[i];
    road.left.bar[s] = wall(T.wallL);
    // The runoff at the bollard narrows into a walled entry lane. The
    // paddock only opens out once the car has straightened up past T19.
    if (s >= 200 && s < 740) {
      road.right.bar[s] = 13.08 + 4.8 * ease(200, 248, s) + 25.12 * ease(304, 374, s) - 25.55 * ease(684, 740, s);
    } else if (s >= 1040 && s < 7000) road.right.bar[s] = wall(T.wallR);
  }
  // Interpolate the same banked cross-sections as the road mesh, including
  // at the fractional stations used for thin lines and pit-box markings.
  const pos = P.pos;
  P.pos = (r, d, out) => {
    const p = pos(r, d, out), i = p.i, j = (i + 1) % T.N, f = wrap(r) / T.ds - i;
    const bank = k => Math.sin(T.camber[k]) * Math.min(Math.abs(d), T.halfWidth[k] + 2.5);
    p.h += Math.sign(d) * ((1 - f) * bank(i) + f * bank(j));
    return p;
  };
  road.finish();
  for (const side of [1, -1]) {
    const left = side === 1, p = left ? road.left : road.right;
    const wall = left ? T.wallL : T.wallR, kerb = left ? T.kerbL : T.kerbR;
    const runoff = left ? T.runoffL : T.runoffR, armco = left ? T.armcoL : T.armcoR;
    T.edges[side] = { wall };
    for (let i = 0; i < T.N; i++) {
      const s = station(T, i);
      wall[i] = p.bar[s];
      kerb[i] = types[p.shape[s]] || 0;
      runoff[i] = p.runoff[s] === SURF.GRAVEL ? 1 : p.runoff[s] === SURF.ASPHALT ? 3 : 0;
      // The paved merge is an active lane, clear of the runoff tyre stacks.
      if (!left && ((s >= 200 && s <= 740) || (s >= 912 && s < road.exit.end))) runoff[i] = 0;
      armco[i] = left ? +(s < 368 || s > 1084) : +(s < 260 || s >= road.exit.enduranceGate);
    }
  }
  T.surfaceAt = (T, S, i, d, f) => {
    const s = station(T, i, f), code = T.ardennes.at(s, -d, 'code');
    if (code !== SURF.KERB) return S[compounds[code]];
    const shape = (d > 0 ? T.ardennes.left : T.ardennes.right).shape[Math.floor(s)];
    return shape === 'saw' ? S.kerbHigh : shape === 'entry' ? S.kerbFlat : shape === 'exit' ? S.kerbExit : S.kerb;
  };
  T.contactHeight = (T, i, f, d) => T.ardennes.at(station(T, i, f), -d, 'lift');
  T.kerbPitch = () => 1; // one flute per metre of the survey
  T.contactIncludesVerge = true;
  P.wallD = 9.5;
  P.laneD = 13.7;
  P.edgeD = T.halfWidth[(T.length + P.e0) / T.ds] - 1.35;
  const entry = P.lat;
  configurePit(T, entry);
  let endurance;
  T.forGrid = classes => {
    if (classes.every(id => id === 'formA' || id === 'formB')) return T;
    if (!endurance) {
      const ardennes = road.withEnduranceExit(), wallR = T.wallR.slice();
      for (let s = ardennes.exit.join; s < ardennes.exit.end; s += T.ds) wallR[(s - start) / T.ds] = ardennes.right.bar[s];
      endurance = { ...T, ardennes, wallR, edges: { ...T.edges, [-1]: { wall: wallR } },
        pit: { ...P, entryGap: new Uint8Array(T.N) } };
      configurePit(endurance, entry);
    }
    return endurance;
  };
}

function configurePit(T, entry) {
  const P = T.pit, exit = T.ardennes.exit;
  P.exitPath = exit;
  P.bendEnd = exit.join - start;
  P.lim1 = (exit.long ? exit.enduranceGate : exit.join) - start;
  P.x0 = (exit.long ? exit.merge : exit.join) - start;
  P.x1 = (exit.long ? exit.end : exit.gpEnd) - start;
  P.lat = r => r < P.nose1 ? entry(r) : exit.lateral(r + start);
  // Approach the Bus Stop on the normal braking line, then stay right
  // instead of following the second apex. Both the AI and blue arrows
  // sample this path before the pit assist takes over.
  P.entryTarget = r => {
    if (r >= P.e0) return P.side * P.lat(r);
    const u = wrap(r) / T.ds, i = Math.floor(u);
    const d = T.rl.alpha[i] + (T.rl.alpha[(i + 1) % T.N] - T.rl.alpha[i]) * (u - i);
    return d + (P.side * P.edgeD - d) * ease(P.e0 - 55, P.e0, r);
  };
  // The ideal line is solved after the road. Build this variant on demand
  // and keep the two event layouts independent of the cached main line.
  P.guideEnd = P.x1 + 100;
  let guide;
  P.exitLine = () => {
    if (guide) return guide;
    const offset = T.rl.alpha.slice();
    for (let i = (P.lim1 - 80) / T.ds; i * T.ds < P.guideEnd; i++) {
      const r = i * T.ds;
      const weight = ease(P.lim1 - 80, P.lim1 - 20, r) * (1 - ease(P.x1, P.guideEnd, r));
      offset[i] += (P.side * P.lat(Math.max(r, P.lim1)) - offset[i]) * weight;
    }
    guide = lineFromOffsets(T, offset);
    guide.release = { i: P.lim1 / T.ds, speed: P.speed };
    return guide;
  };
  P.lanePos = (r, offset = 0, out = {}) => {
    if (r < P.nose1 || r >= P.bendEnd) return P.pos(r, -P.lat(r) - offset, out);
    const p = exit.point(r + start, offset);
    out.x = p.x; out.y = -p.z; out.h = p.y; out.i = Math.floor(r / T.ds);
    return out;
  };
  P.bounds = r => ({ wallL: -exit.divider(r + start) - .5, wallR: exit.outer(r + start) });
  // Do not draw a cross-wall where the divider ends and the outside
  // guardrail takes over. The actual blend onto Kemmel is farther uphill.
  const gaps = [P.nose1, exit.enduranceGate - start];
  if (!exit.long) gaps.push(P.x0);
  for (const r of gaps) P.entryGap.fill(1, r / T.ds - 1, r / T.ds + 1);
  P.clearance = pitClearance(T);
}

// Terrain vertices and both forest passes query the same pit footprint.
// Index short sections locally, so distant woodland pays just one lookup.
function pitClearance(T) {
  const P = T.pit;
  const cells = new Map();
  const key = (x, y) => Math.floor(x / 32) * 1024 + Math.floor(y / 32);
  function add(p, radius) {
    p.radius = radius;
    for (let x = -32; x <= 32; x += 32) for (let y = -32; y <= 32; y += 32) {
      const k = key(p.x + x, p.y + y);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
    }
  }
  for (let r = P.e0; r <= P.x1; r += 4) add(P.lanePos(r), r < P.nose1 ? 14 : 10);
  const exit = P.exitPath;
  for (let s = exit.join; s <= exit.merge; s += 4) {
    add(P.pos(s - start, -exit.outer(s)), 11);
    if (s >= exit.enduranceGate) add(P.pos(s - start, -exit.divider(s) / 2), 16);
  }
  for (let r = P.nose0; r < P.nose1; r += 4) {
    const outer = T.ardennes.right.bar[r + start];
    if (outer > P.laneD + 13) add(P.pos(r, 13 - outer), 14);
  }
  add(P.pos(824 - start, -16), 18);
  return (x, y, pad = 0) => {
    const list = cells.get(key(x, y));
    let closest, dist = Infinity;
    if (list) for (const p of list) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < dist && d <= (p.radius + pad) ** 2) { closest = p; dist = d; }
    }
    return closest;
  };
}

export const ardennes = {
  id: 'ardennes', name: 'Rainbell Rise', country: 'Ardennes, Belgium',
  blurb: '7.004 km through the forest by day or night. Plunge into the valley, climb blind over the crest, sweep through the fast double left and thread the final chicane.',
  surveyLength: n, surveyPoint, shapeRoad, finishRoad, width: 12.6, lineMargin: 1.7,
  trialRollBack: start - 192 + 100, // 100 m before the first Bus Stop apex
  elev: SPA_ELEVATION, elevSmooth: 1, kerbZones: [], wallCurvCap: true,
  sectorMetres: [2687 - start, 5493 - start],
  aiCornerPace,
  drsMetres: [{ detect: 668, start: 1515, end: 2220 }, { detect: 6455, start: 6745, end: 195 }],
  // Count down to turn-in in lap metres. Linked bends share an approach.
  // Stay left of both pit exits on the descent and the entry at the chicane.
  brakingBoards: [
    { turn: 1, at: 240, side: 1, max: 200 },    // La Source
    { turn: 3, at: 960, side: 1, max: 100 },    // Eau Rouge / Raidillon
    { turn: 5, at: 2270, side: 1, max: 200 },   // Les Combes
    { turn: 7, at: 2510, side: 1, max: 50 },    // Malmedy
    { turn: 8, at: 2860, side: 1, max: 150 },   // Bruxelles
    { turn: 9, at: 3160, side: -1, max: 100 },
    { turn: 10, at: 3660, side: -1, max: 150 }, // Pouhon
    { turn: 12, at: 4340, side: 1, max: 150 },  // Fagnes
    { turn: 14, at: 4790, side: 1, max: 150 },  // Stavelot
    { turn: 15, at: 5000, side: 1, max: 50 },
    { turn: 17, at: 6030, side: -1, max: 100, setback: 8 }, // beyond the paved runoff at Blanchimont
    { turn: 18, at: 6610, side: 1, max: 200 },  // Bus Stop
  ],
  pitSpec: {
    side: -1, e0: 192 - start, e1: 252 - start, nose0: 262 - start, nose1: 740 - start,
    lim0: -175, lim1: 912 - start, x0: 912 - start, x1: 1020 - start, exitLaneD: 13.25,
    boxes: Array.from({ length: 10 }, (_, k) => -148 + 26 * k),
  },
  stands: [],
  scenery: 'ardennes', time: 'day',
};
