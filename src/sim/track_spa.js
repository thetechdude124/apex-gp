// The survey wraps at the Bus Stop approach. The race clock wraps 560 m later.
// Survey lateral offsets point right, opposite to the simulator's normal.
import { Vector3 } from '../../vendor/three/build/three.module.js';
import { SPA_LINE } from './spa/spaLine.js';
import { SPA_ELEVATION } from './spa/spaSurvey.js';
import { SpaSurface, SURF } from './spa/spaSurface.js';

const n = 7004, start = 560;
const wrap = s => (s + n) % n;
const station = (T, i, f = 0) => wrap(start + T.ds * (i + f));
const types = { apex: 1, saw: 2, double: 3, exit: 4, entry: 5, climb: 6 };
const compounds = ['track', 'kerb', 'runoff', 'grass', 'gravel'];

function surveyPoint(s) {
  const u = wrap(s + start) / 4, k = Math.floor(u), t = u - k;
  function coord(axis) {
    const at = j => SPA_LINE[(2 * (k + j) + axis + SPA_LINE.length) % SPA_LINE.length];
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
      return new Vector3(p.x, p.h - Math.sin(this.bank[s]) * Math.min(d, this.halfWidth[s] + 2.5) + lift, -p.y);
    },
    right(s) {
      const i = wrap(s - start) / T.ds;
      return new Vector3(-T.nx[i], -Math.sin(this.bank[s]), T.ny[i]);
    },
  };
  const road = T.spa = new SpaSurface(book);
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
  const road = T.spa, P = T.pit;
  // Transfer the game's curvature and clearance limits back to the metre mesh.
  for (let s = 0; s < n; s++) {
    const i = Math.floor(wrap(s - start) / T.ds), j = (i + 1) % T.N;
    const wall = a => s % 2 ? (a[i] + a[j]) / 2 : a[i];
    road.left.bar[s] = wall(T.wallL);
    // Generic pit widening starts before the Bus Stop. Keep the inside
    // barrier on the survey through T18, then open the apron after T19.
    if (s >= 205 && s < 300) {
      const f = (s - 205) / 95;
      road.right.bar[s] += (43 - road.right.bar[s]) * f * f * (3 - 2 * f);
    } else if (s >= 300 && s < 740) road.right.bar[s] = 43;
    else if (s >= 1040 && s < 7000) road.right.bar[s] = wall(T.wallR);
  }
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
      armco[i] = left ? +(s < 368 || s > 1084) : +(s < 260 || s > 1495);
    }
  }
  T.surfaceAt = (T, S, i, d, f) => {
    const s = station(T, i, f), code = road.at(s, -d, 'code');
    if (code !== SURF.KERB) return S[compounds[code]];
    const shape = (d > 0 ? road.left : road.right).shape[Math.floor(s)];
    return shape === 'saw' ? S.kerbHigh : shape === 'entry' ? S.kerbFlat : shape === 'exit' ? S.kerbExit : S.kerb;
  };
  T.contactHeight = (T, i, f, d) => road.at(station(T, i, f), -d, 'lift');
  T.kerbPitch = () => 1; // one flute per metre of the survey
  T.contactIncludesVerge = true;
  const exit = road.exit, lat = P.lat, lane = P.lanePos;
  P.wallD = 9.5;
  P.laneD = 13.7;
  P.exitPath = exit;
  const pos = P.pos;
  P.pos = (r, d, out) => {
    const p = pos(r, d, out);
    const lateral = Math.min(Math.abs(d), T.halfWidth[p.i] + 2.5);
    p.h += Math.sin(T.camber[p.i]) * Math.sign(d) * lateral;
    return p;
  };
  P.lat = r => r < P.nose1 ? lat(r) : exit.lateral(r + start);
  P.lanePos = (r, offset = 0, out = {}) => {
    if (r < P.nose1 || r > P.x0) return lane(r, offset, out);
    const p = exit.point(r + start, offset);
    out.x = p.x; out.y = -p.z; out.h = p.y; out.i = Math.floor(r / T.ds);
    return out;
  };
  // Leave the end of the La Source divider open for the merge.
  P.entryGap.fill(1, P.x0 / T.ds - 1, P.x0 / T.ds + 2);
}

export const spa = {
  id: 'spa', name: 'Circuit de Spa-Francorchamps', country: 'Stavelot, Belgium',
  blurb: 'The 7.004 km Belgian GP course by day or night. Climb Raidillon, sweep through Pouhon and thread the Bus Stop chicane.',
  surveyLength: n, surveyPoint, shapeRoad, finishRoad, width: 12.6, lineMargin: 2.2,
  elev: SPA_ELEVATION, elevSmooth: 1, kerbZones: [], wallCurvCap: true,
  sectorMetres: [2687 - start, 5493 - start],
  drsMetres: [{ detect: 668, start: 1515, end: 2220 }, { detect: 6455, start: 6745, end: 195 }],
  pitSpec: {
    side: -1, e0: 192 - start, e1: -200, nose0: 380 - start, nose1: 740 - start,
    lim0: -175, lim1: 145, x0: 912 - start, x1: 1020 - start, exitLaneD: 12.5,
    boxes: Array.from({ length: 10 }, (_, k) => -148 + 26 * k),
  },
  stands: [],
  scenery: 'ardennes', time: 'day', timeLabel: 'Spa',
  timeOptions: [
    { value: 'day', label: 'Day', detail: 'Ardennes sun', icon: '☀' },
    { value: 'night', label: 'Night', detail: '24h endurance', icon: '☽' },
  ],
};
