export const SURF = { ROAD: 0, KERB: 1, ASPHALT: 2, GRASS: 3, GRAVEL: 4 };
import { ArdennesExit } from './ardennesExit.js';
import { crossfall } from './ardennesSurvey.js';

/**
 * Ardennes's road book. Each s interval is half-open. Widths and wall *faces* are
 * absolute distances from the centre; all the other widths start at the
 * previous strip. Everything is planned once, before solving the racing line.
 * The wheel sampler is independent of the renderer.
 */

function fill(a, keys) {
  for (let j = 1; j < keys.length; j++) {
    const[s, v] = keys[j - 1],
      [end, target] = keys[j];
    for (let i = s; i < end; i++) a[i] = v + (target - v) * ((i - s) / (end - s));
  }
}

// Width between the painted edges / 2. The shared pit kit requires a straight
// edge along its entire apron. Retain room for a grid on the endurance straight.
// prettier-ignore
const WIDTH = [
  [0,6],[165,6],[187,6.5],[205,7.35],[800,7.35],[827,7.7],[846,7.35],
  [880,6],[940,5.45],[990,6],[1090,6],[1190,5.25],[1450,5.25],
  [1500,5.55],[1560,5.35],[1670,5.25],[1750,5.4],[1900,5.2],
  [2740,5.4],[2840,5.75],[2900,5.4],[3000,5.25],[3200,5.25],
  [3400,5.1],[3490,5.65],[3550,5.65],[3640,5.1],[3700,5.3],
  [3820,5.3],[4170,5.15],[4240,5.45],[4480,5.35],[4600,5.15],
  [4830,5.15],[4920,5.6],[5020,5.2],[5160,5.55],[5260,5.15],
  [5380,5.4],[5510,5.3],[5720,5.2],[6160,5.25],[6500,5.1],
  [6620,5.4],[6730,5.4],[6850,6.1],[6930,6],[7004,6],
];

// Cross-sections from the valley, the Kemmel cut, the track connections at
// Les Combes and No Name, the broad Double Gauche and the old karting loop.
// The normal offset still passes through Track's cusp and proximity limits.
// prettier-ignore
const LEFT = [
  [0,13],[106,15],[180,31],[200,39],[230,12],[256,11],[294,24],
  [350,17],[384,10.7],[662,10.7],[698,17],[780,17],[809,21],
  [830,36],[855,32],[990,29],[1070,25],[1180,22],[1400,22],
  [1470,21],[1510,13],[1555,34],[1600,39],[1660,29],[1710,20],
  [1790,31],[1910,12],[2050,10],[2670,10.5],[2800,15],[2860,39],
  [2900,27],[2950,12],[3040,14],[3120,43],[3170,32],[3245,13],
  [3390,12],[3460,33],[3520,38],[3610,32],[3695,16],[3745,20],
  [3855,17],[4025,12],[4200,11],[4310,12],[4600,13],[4790,15],
  [4900,24],[4960,51],[5040,28],[5100,11],[5350,12],[5410,32],
  [5550,28],[5660,42],[5740,30],[5990,27],[6130,22],[6215,12],
  [6560,12],[6790,11],[7004,13],
];
// prettier-ignore
const RIGHT = [
  [0,12],[168,12],[190,10],[216,18],[244,26],[270,21],[375,20],
  [660,20],[791,10],[835,10],[906,13],[1040,12],[1110,10],
  [1470,10],[1510,14],[1550,11],[1660,11],[1725,29],[1780,36],
  [1860,30],[1950,12],[2180,11],[2770,11],[2860,15],[2910,24],
  [2960,40],[3030,33],[3140,14],[3360,13],[3520,12],[3630,14],
  [3700,18],[3740,32],[3790,21],[3900,12],[4180,13],[4250,38],
  [4300,56],[4390,53],[4480,47],[4580,35],[4710,33],[4860,14],
  [4960,12],[5030,26],[5100,44],[5190,18],[5250,12],[5450,12],
  [5710,11],[6150,11],[6240,21],[6350,26],[6590,27],[6680,39],
  [6850,25],[6920,13],[7004,12],
];

// Modelled millimetres, not laser measurements. The steps across a precast
// block turn a small rib at the lip into a deeper flute towards the back.
// Each has a different exit slope; the fast cuts are deliberately shallow.
export const KERB_X = [0, 0.08, 0.22, 0.43, 0.66, 0.81, 0.91, 1];
// prettier-ignore
const CAST = {
  entry:[0,  5, 11, 16, 18, 17, 11, 0],
  climb:[0,  6, 14, 22, 29, 32, 25, 0],
  apex:[0,  8, 22, 37, 46, 51, 42, 0],
  saw:[0,  7, 19, 35, 52, 66, 59, 0],
  exit:[0,  5, 12, 19, 25, 23, 14, 0],
  double:[0,  7, 18, 27, 22, 43, 36, 0],
};

// prettier-ignore
const KERBS_L = [
  [121,199,1.35,'entry'],[224,269,1.55,'saw'],
  [838,992,1.72,'exit'],[1467,1526,1.6,'climb'],[1577,1758,1.72,'climb'],
  [2735,2832,1.25,'entry'],[2905,2987,1.55,'saw'],[3011,3074,1.32,'entry'],
  [3114,3220,1.65,'double'],[3374,3440,1.24,'entry'],[3566,3648,1.56,'exit'],
  [3726,3773,1.49,'apex'],[4210,4295,1.55,'climb'],[4435,4560,1.43,'climb'],
  [4837,4901,1.22,'entry'],[4934,5036,1.58,'exit'],[5060,5170,1.5,'apex'],
  [5318,5365,1.22,'entry'],[5399,5555,1.66,'exit'],[5698,6152,1.74,'double'],
  [6617,6694,1.52,'climb'],
];
// prettier-ignore
const KERBS_R = [
  [173,200,1.48,'saw'],[810,862,1.38,'apex'],
  [1523,1673,1.52,'climb'],[1761,1858,1.86,'double'],
  [2824,2907,1.54,'saw'],[2956,3023,1.62,'exit'],[3068,3143,1.45,'apex'],
  [3403,3589,1.55,'apex'],[3645,3717,1.24,'entry'],[3765,3857,1.65,'exit'],
  [4114,4210,1.31,'entry'],[4332,4485,1.72,'exit'],[4574,4677,1.77,'double'],
  [4898,5012,1.46,'apex'],[5166,5236,1.67,'exit'],[5350,5445,1.5,'apex'],
  [5549,5748,1.4,'climb'],[6692,6809,1.68,'exit'],
];

// [start, end, sealed shoulder beyond kerb, outer strip].
// Especially important at Pouhon and Blanchimont: asphalt *before* the gravel.

// prettier-ignore
const STRIPS_L = [
  [108,245,1.4,'asphalt'],[245,278,1,'asphalt'],[278,363,.85,'gravel'],
  [363,851,1,'asphalt'],[851,995,.6,'gravel'],
  [1521,1895,.45,'asphalt'],
  [2826,3001,.85,'asphalt'],[3061,3246,.65,'gravel'],[3440,3644,7,'gravel'],
  [3682,3980,1,'asphalt'],[4886,5040,1.3,'gravel'],[5381,5776,.85,'gravel'],
  [5776,6206,9.7,'gravel'],
];
// prettier-ignore
const STRIPS_R = [
  [201,263,.85,'asphalt'],[263,805,.75,'asphalt'],[805,1000,1.2,'asphalt'],
  [1000,2030,.9,'asphalt'],[2822,2916,.8,'gravel'],
  [2916,3070,1.5,'gravel'],[3070,3158,1,'asphalt'],[3718,3882,.75,'asphalt'],
  [4215,4790,11.6,'gravel'],[4790,4901,1.4,'asphalt'],[5005,5241,1.1,'gravel'],
  [5749,5905,.75,'asphalt'],[6256,6912,6.4,'gravel'],
];

export class ArdennesEdge {
  constructor(t, side) {
    const left = side < 0;
    this.kerb = left ? t.kerbL : t.kerbR;
    this.runoff = left ? t.runoffL : t.runoffR;
    this.bar = left ? t.barrierL : t.barrierR;
    this.shape = new Array(t.n);
    this.ramp = new Float32Array(t.n);
    this.paved = new Float32Array(t.n).fill(0.38);
    this.gravelEnd = new Float32Array(t.n);
    for (const[a, b, w, shape] of left ? KERBS_L : KERBS_R) {
      for (let i = a; i <= b; i++) {
        this.shape[i] = shape;
        const factor = Math.min(1, (i - a) / 4, (b - i) / 4);
        this.kerb[i] = factor * w;
        this.ramp[i] = factor;
        this.paved[i] = 0.38 + factor * 0.83;
      }
    }
    if (!left)
      fill(this.paved,[
        [132, 0.38],
        [180, 4.1],
        [194, 3.85],
        [201, 0.38],
      ]);
    for (const[a, b, w, surface] of left ? STRIPS_L : STRIPS_R) {
      this.paved.fill(w, a, b);
      this.runoff.fill(surface === 'gravel' ? SURF.GRAVEL : SURF.ASPHALT, a, b);
    }
  }

  // Bring both open ends of each trap back up to the surrounding ground.
  bedScale(i) {
    return this.runoff[i - 1] === SURF.GRAVEL && this.runoff[i] === SURF.GRAVEL ? 1 : 0;
  }

  finish(t) {
    for (let i = 0; i < t.n; i++) {
      const edge = t.halfWidth[i] + this.kerb[i];
      const wall = this.bar[i];
      // Taper the gravel bed into the escape pavement, including where the
      // common barrier solver has had to pull the wall in on the next bend.
      const sealed = this.paved[i];
      this.paved[i] = Math.min(wall, edge + sealed);
      if (this.runoff[i] === SURF.GRAVEL) {
        const end = wall - 1.8;
        const taper = Math.min(1, Math.max(0, (end - edge) / (sealed + 4)));
        this.paved[i] = Math.min(end, edge + sealed * taper);
        this.gravelEnd[i] = end;
      }
    }
  }
}

// Piecewise-linear serration, sampled by the triangles AND the suspension.
export const FLUTE = [0, 0.24, 0.74, 1];
const WAVE = [-1, -0.25, 1, -1];
function sample(xs, ys, x) {
  let k = 1;
  while (k < xs.length - 1 && xs[k] < x) k++;
  return ys[k - 1] + (ys[k] - ys[k - 1]) * ((x - xs[k - 1]) / (xs[k] - xs[k - 1]));
}

export function blockHeight(shape, u, phase) {
  return 0.001 * sample(KERB_X, CAST[shape], u) * (1 + 0.19 * sample(FLUTE, WAVE, phase));
}

export const BED_X = [0, 0.07, 0.37, 0.8, 1];
export const BED_Y = [0, -0.025, -0.059, -0.046, 0];

// GeoBuilder splits every quad along its first-to-third vertex. Interpolate
// the same triangle in (s, lateral) coordinates. A varying width moves the
// diagonal. In particular, at a kerb tip one of the two triangles disappears.
function facet(xs, ys, u, f, w0, w1, r0, r1) {
  let k = 1;
  while (k < xs.length - 1 && xs[k] < u) k++;
  const start = ys[k - 1],
    end = ys[k],
    width = w0 * (1 - f) + w1 * f;
  const d = (width * (u - xs[k - 1])) / (xs[k] - xs[k - 1]) - f * w1;
  const along = start * r0 * (1 - f) + end * r1 * f;
  return along + (end - start) * (d > 0 ? (d * r0) / (w0 || 1) : (d * r1) / (w1 || 1));
}

function interpolateBlock(p, i, f, u) {
  const k = f < FLUTE[1] ? 0 : f < FLUTE[2] ? 1 : 2;
  const start = FLUTE[k],
    end = FLUTE[k + 1];
  const width = (t) => p.kerb[i] + (p.kerb[i + 1] - p.kerb[i]) * t;
  const scale = (j) => (p.ramp[i] + (p.ramp[i + 1] - p.ramp[i]) * FLUTE[j]) * (1 + 0.19 * WAVE[j]) * 0.001;
  return facet(KERB_X, CAST[p.shape[i]], u, (f - start) / (end - start), width(start), width(end), scale(k), scale(k + 1));
}

// Ride-height-scale relief, below the resolution of the DTM. Model the apron
// joints and compressions separately from the long grade. No per-lap RNG.
function undulation(s) {
  const seams = [
    [154, 0.005],
    [783, 0.008],
    [1495, -0.009],
    [1701, 0.006],
    [2806, 0.005],
    [3372, 0.009],
    [3923, -0.006],
    [4218, 0.008],
    [4841, -0.008],
    [5350, 0.005],
    [5877, 0.006],
    [6622, -0.007],
  ];
  const out = new Float32Array(s);
  // Small longitudinal undulations in the older pavement. Whole cycles
  // close through the lap seam. Reduce the amplitude on the relaid areas.
  for (let i = 0; i < s; i++) {
    const phase = (i * 2 * Math.PI) / s;
    const scale = (i > 755 && i < 905) || (i > 1482 && i < 1958) || (i > 5695 && i < 5808) ? 0.45 : 1;
    out[i] = scale * (0.0015 * Math.sin(phase * 368) + 0.0009 * Math.sin(phase * 947) + 0.0005 * Math.cos(phase * 1399));
  }
  for (const[at, h] of seams) {
    for (let d = -10; d <= 10; d++) out[at + d] += h * Math.cos(d * 0.95) * Math.exp((-d * d) / 15);
  }
  return out;
}

export class ArdennesSurface {
  constructor(t, shared) {
    this.t = t;
    this.right = new ArdennesEdge(t, 1);
    this.left = shared?.left ?? new ArdennesEdge(t, -1);
    this.bumps = shared?.bumps ?? undulation(t.n);
    if (shared) return;
    fill(t.halfWidth, WIDTH);
    for (let i = 0; i < t.n; i++) {
      t.bank[i] = crossfall(i / t.n);

    }
  }

  wallTargets(left, right) {
    fill(left, LEFT);
    fill(right, RIGHT);
  }

  finish() {
    this.exit = new ArdennesExit(this.t, false);
    this.left.finish(this.t);
    this.right.finish(this.t);
  }

  // Only the right wall and its openings change. The left side, elevation,
  // racing lines and spatial index can be shared across simultaneous races.
  withEnduranceExit() {
    const t = { ...this.t, barrierR: this.right.bar.slice(), kerbR: this.right.kerb.slice(), runoffR: this.right.runoff.slice() };
    const road = new ArdennesSurface(t, this);
    road.exit = new ArdennesExit(t, true, this.exit.climb);
    road.right.finish(t);
    return road;
  }

  // A single lookup for surface type, tyre-mark height and wheel contact.
  // Longitudinal material changes happen at integer rows. Interpolate the
  // edges within a row, including the taper of the first and last blocks.
  at(s, lateral, mode) {
    const t = this.t,
      w = t.wrap(s),
      i = Math.floor(w),
      j = (i + 1) % t.n,
      f = w - i;
    const a = Math.abs(lateral),
      p = lateral < 0 ? this.left : this.right;
    const hw = t.halfWidth[i] + f * (t.halfWidth[j] - t.halfWidth[i]);
    const code = mode === 'code';
    if (a <= hw) return code ? SURF.ROAD : 0;
    const kw = p.kerb[i] + f * (p.kerb[j] - p.kerb[i]);
    if (a <= hw + kw && kw > 0) {
      if (code) return SURF.KERB;
      const ramp = p.ramp[i] + f * (p.ramp[j] - p.ramp[i]);
      const u = (a - hw) / kw;
      const y = interpolateBlock(p, i, f, u);
      return mode === 'rib' ? y - ramp * 0.001 * sample(KERB_X, CAST[p.shape[i]], u) : y;
    }
    if (mode === 'rib') return 0;
    if (lateral > 0 && w >= this.exit.enduranceGate && w < this.exit.merge) {
      const grass = a > this.exit.outer(w) || (a > this.exit.grassStart(w) && a < this.exit.divider(w));
      return code ? (grass ? SURF.GRASS : SURF.ASPHALT) : 0;
    }
    const ro = p.runoff[i];
    const same = ro === p.runoff[j];
    const paved = same ? p.paved[i] + f * (p.paved[j] - p.paved[i]) : p.paved[i];
    if (a <= paved || ro === SURF.ASPHALT) return code ? SURF.ASPHALT : 0;
    if (ro === SURF.GRAVEL) {
      const end = same ? p.gravelEnd[i] + f * (p.gravelEnd[j] - p.gravelEnd[i]) : p.gravelEnd[i];
      if (a < end) {
        if (code) return SURF.GRAVEL;
        const w0 = p.gravelEnd[i] - p.paved[i],
  w1 = same ? p.gravelEnd[j] - p.paved[j] : w0;
        return facet(BED_X, BED_Y, (a - paved) / (end - paved), f, w0, w1, p.bedScale(i), p.bedScale(j));
      }
    }
    return code ? SURF.GRASS : 0;
  }

}
