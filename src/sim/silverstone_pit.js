// Sim coordinates. Positive offsets here are to the right, towards the Wing.
import { project } from './trackgen.js';

function ease(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Fit the inside of Abbey in track coordinates. Stations give distance,
// lateral offset and lateral slope. The last tangent is parallel to Farm.
function departure(P) {
  const knots = [
    [P.nose1, P.laneD, 0], [222, P.laneD, 0], [248, 20.7, 0.29],
    [272, 27.9, 0.26], [297, 32.6, 0.11], [318, 33.7, 0],
    [346, 32, -0.12], [P.x0, P.exitLaneD, -0.22],
    [414, 16.7, -0.28], [444, 8.7, -0.22], [P.x1, P.edgeD, 0],
  ];
  return r => {
    if (r >= P.x1) return P.edgeD;
    const j = knots.findIndex(row => row[0] > r);
    const [a, x, m] = knots[j - 1], [b, y, n] = knots[j];
    const t = (r - a) / (b - a);
    return x + (y - x) * ease(0, 1, t) + (b - a) * t * (1 - t) * (m * (1 - t) - n * t);
  };
}

// Cross sections of the road from the split to the Wing. Blend the
// normals into the track at both ends so even the outside edges match.
function shortcut(T, split, apron) {
  const { pit: P } = T, bp = P.bypass;
  const length = bp.len * (1 - bp.split), count = Math.ceil(length / 1.25);
  bp.rows = Array.from({ length: count + 1 }, (_, k) => {
    const s = length * k / count;
    const p = bp.sample(bp.split + s / bp.len);
    const join = s < length / 2 ? P.entryEnd : P.e1;
    const blend = 1 - ease(0, 10, Math.min(s, length - s));
    if (blend > 0) {
      const a = P.pos(join, -P.lat(join)), b = P.pos(join, -P.lat(join) - 1);
      p.x += blend * (a.x - p.x);
      p.y += blend * (a.y - p.y);
      p.h += blend * (a.h - p.h);
      p.nx += blend * (a.x - b.x - p.nx);
      p.ny += blend * (a.y - b.y - p.ny);
    }
    const left = -bp.halfW + (P.wallD + P.wallHalf - P.laneD + bp.halfW) * ease(length - 36, length, s);
    const right = bp.halfW + (P.apronD - P.laneD - bp.halfW) * Math.max(0, (s - length + 8) / 8) ** 2;
    return { x: p.x, y: p.y, h: p.h, nx: p.nx, ny: p.ny, left, right, s };
  });

  // The first solid object beyond the grass at Club is the back of the
  // pit divider. Intersect it with each road normal once at build time.
  const edge = T.edges[P.side], divider = edge.divider = new Float64Array(T.N);
  const face = bp.rows.map(p => [p.x - (p.left - 2 * P.wallHalf) * p.nx, p.y - (p.left - 2 * P.wallHalf) * p.ny]);
  divider[split] = P.lat(P.entryEnd) - bp.halfW - 2 * P.wallHalf;
  divider[apron] = P.wallD - P.wallHalf;
  for (let i = split + 1; i < apron; i++) {
    const along = ([x, y]) => (x - T.x[i]) * T.tx[i] + (y - T.y[i]) * T.ty[i];
    let prev = along(face[0]);
    for (let j = 1; j < face.length; j++) {
      const next = along(face[j]);
      if (prev * next <= 0 && prev !== next) {
        const f = prev / (prev - next);
        const x = face[j - 1][0] * (1 - f) + face[j][0] * f - T.x[i];
        const y = face[j - 1][1] * (1 - f) + face[j][1] * f - T.y[i];
        const d = -x * T.nx[i] - y * T.ny[i];
        if (d > T.halfWidth[i] && (!divider[i] || d < divider[i])) divider[i] = d;
      }
      prev = next;
    }
  }
}

export function pitJunctions(T) {
  const { pit: P, ds, length } = T, bp = P.bypass;
  const split = Math.round((length + P.entryEnd) / ds);
  const apronIndex = Math.round((length + P.e1) / ds);
  const apron = apronIndex * ds - length;
  P.entryEnd = split * ds - length;
  P.mergeStart = 436;
  P.guideEnd = P.x1;
  P.wallHalf = .28;
  P.apronD = P.laneD + bp.halfW + 3.9;
  // Up to the fork the driver can still enter from the track. Project the
  // centre of the lane onto each road normal so assistance starts exactly
  // where the car crossed the line, even on a late entry.
  const join = Math.floor((length + P.e0) / ds);
  const approach = new Float64Array(split - join + 1);
  let hint = join;
  for (let q = 0; q <= bp.M; q++) {
    const s = bp.len * q / bp.M;
    if (s > 167) break;
    const road = project(T, bp.x[q], bp.y[q], hint);
    const t = ease(83, 167, s);
    bp.h[q] = road.h + t * (bp.h[q] - road.h);
    while (hint <= split && hint * ds <= road.s) {
      const dx = bp.x[q] - T.x[hint], dy = bp.y[q] - T.y[hint];
      const back = (dx * T.tx[hint] + dy * T.ty[hint]) / (bp.tx[q] * T.tx[hint] + bp.ty[q] * T.ty[hint]);
      approach[hint - join] = -((dx - back * bp.tx[q]) * T.nx[hint] + (dy - back * bp.ty[q]) * T.ny[hint]);
      if (hint === split) bp.split = q / bp.M - back / bp.len;
      hint++;
    }
  }
  // Online drivers steer the shortcut themselves. Invert the same
  // distance mapping used by lanePos when projecting them for timing.
  bp.station = (u, r) => u <= bp.split ? r
    : P.entryEnd + (P.e1 - P.entryEnd) * (u - bp.split) / (1 - bp.split);
  const depart = departure(P);
  P.lat = r => {
    if (r >= P.nose1) return depart(r);
    if (r < P.e0) return P.edgeD;
    if (r <= P.entryEnd) {
      const row = (length + r) / ds - join, k = Math.min(split - join - 1, Math.floor(row));
      return approach[k] + (row - k) * (approach[k + 1] - approach[k]);
    }
    return P.laneD;
  };
  P.lanePos = (r, extra = 0, out = {}) => {
    if (r > P.entryEnd && r < P.e1) {
      const u = (r - P.entryEnd) / (P.e1 - P.entryEnd);
      return bp.sample(bp.split + u * (1 - bp.split), extra, out);
    }
    const d = -(P.lat(r) + extra);
    const p = P.pos(r, d, out);
    if (r > P.nose1) {
      const f = r / ds - p.i;
      const bank = i => Math.max(d, -T.halfWidth[i] - 2.5) * Math.sin(T.camber[i]);
      p.h += (1 - f) * bank(p.i) + f * bank(p.i + 1);
    }
    return p;
  };

  shortcut(T, split, apronIndex);
  // The exit stays clear of furniture, but it is a separate road. A car on
  // a flying lap must still respect the right edge all the way around Abbey.
  P.apronZone = P.zone.slice();
  P.apronZone.fill(0, Math.ceil(P.nose1 / ds), Math.floor(T.N / 2));

  // The track-side verge ends at the bypass. At the Wing its concrete
  // divider continues as the pit wall. No second fence across either join.
  for (let i = 0; i < T.N; i++) {
    const r = P.rel(i * ds);
    P.entryGap[i] = r >= P.entryEnd && r < P.lim1;
    if (r > P.mergeStart) P.zone[i] = 0;
    if (r >= apron && r <= P.nose1) P.wall[i] = 1;
    if (r >= P.e0 - 42 && r <= P.entryEnd) {
      const margin = 3 * (1 - ease(P.e0, P.e0 + 42, r));
      const d = P.lat(r) + bp.halfW + margin;
      T.wallR[i] += (d - T.wallR[i]) * ease(P.e0 - 42, P.e0, r);
    } else if (r > P.entryEnd && r < P.entryEnd + 35) {
      T.wallR[i] = 11 + 7 * ease(P.entryEnd, P.entryEnd + 35, r);
    } else if (r >= -224 && r < apron) {
      const base = P.wallD + 3 * (1 - ease(-224, -152, r));
      const face = T.edges[P.side].divider[i];
      T.wallR[i] = face ? Math.min(base, face + P.wallHalf) : base;
    } else if (r >= apron && r <= 448) {
      // Leave room behind race control, draw in behind the exit road,
      // then open out into the gravel trap on the outside of Farm.
      const outside = P.lat(r) + 6.5;
      const start = P.apronD;
      const yard = start + (50 - start) * ease(P.e1, -148, r);
      const d = yard + (outside - yard) * ease(173, 225, r);
      T.wallR[i] = d + (T.wallR[i] - d) * ease(370, 448, r);
    }
  }
}

// During the exit there are two ribbons of tarmac with mown grass between
// them. Keep the same bounds for the road mesh and the wheel contacts.
export function exitBands(T, e) {
  const { pit: P, ds } = T;
  const inner = e.inner = e.paved.slice(), outer = e.outer = e.paved.slice();
  for (let i = Math.floor(P.nose1 / ds); i * ds < P.x1; i++) {
    const r = i * ds, d = P.lat(r), w = T.halfWidth[i];
    const shoulder = w + 0.45 + 3.6 * ease(363, 424, r);
    const lane = d + 4.3;
    // First narrow the paved apron. The island starts beyond the nose.
    const right = lane + (e.wall[i] - lane) * (1 - ease(P.nose1, 235, r));
    const left = d - 4.3;
    const edge = Math.max(shoulder, left + (shoulder - left) * ease(224, 260, r));
    const merge = ease(406, 450, r);
    const farm = e.paved[i];
    e.paved[i] = edge + (farm - edge) * merge;
    inner[i] = Math.max(e.paved[i], left);
    // Round off the point where the exit meets the Farm runoff.
    const overlap = Math.max(0, 3 - Math.abs(inner[i] - right));
    outer[i] = Math.max(inner[i], right) + overlap * overlap / 12;
    e.gravel[i] = Math.max(outer[i], e.gravel[i]);
  }
}
