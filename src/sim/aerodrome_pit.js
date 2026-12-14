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
function shortcut(T, apron) {
  const { pit: P } = T, bp = P.bypass;
  const length = bp.len * (1 - bp.split), count = Math.ceil(length / 1.25);
  bp.rows = Array.from({ length: count + 1 }, (_, k) => {
    const s = length * k / count;
    const p = bp.sample(bp.split + s / bp.len);
    const join = s < length / 2 ? P.entryEnd : P.e1;
    const blend = 1 - ease(0, 10, Math.min(s, length - s));
    if (blend > 0) {
      const a = P.pos(join, -P.lat(join)), b = P.pos(join, -P.lat(join) - 1);
      // Snap just the joint. Pulling neighbouring rows towards the same
      // point folds the inner edge as the cross section rotates.
      if (k === 0 || k === count) Object.assign(p, a);
      p.nx += blend * (a.x - b.x - p.nx);
      p.ny += blend * (a.y - b.y - p.ny);
    }
    const left = -bp.halfW + (P.wallD + P.wallHalf - P.laneD + bp.halfW) * ease(length - 36, length, s);
    const right = bp.halfW + (P.apronD - P.laneD - bp.halfW) * Math.max(0, (s - length + 8) / 8) ** 2;
    return { x: p.x, y: p.y, h: p.h, nx: p.nx, ny: p.ny, left, right, s };
  });

  // Open verges all the way to the Wing. Only the last part of the
  // turn has a divider, where the two roads come alongside each other.
  bp.wallStart = count - Math.round(20 / length * count);
  bp.bounds = (u, centre) => {
    const row = Math.max(0, (u - bp.split) / (1 - bp.split) * count);
    const k = Math.min(count - 1, Math.floor(row)), f = row - k;
    const a = bp.rows[k], b = bp.rows[k + 1];
    const left = -centre - a.left - f * (b.left - a.left);
    const right = centre + a.right + f * (b.right - a.right);
    return { wallL: k < bp.wallStart ? Infinity : left, wallR: Infinity,
      pavedL: u < bp.split ? Infinity : left, pavedR: right };
  };

  // Project just that return onto the racing side of the pit wall.
  const edge = T.edges[P.side], divider = edge.divider = new Float64Array(T.N);
  const face = bp.rows.slice(bp.wallStart).map(p =>
    [p.x - (p.left - 2 * P.wallHalf) * p.nx, p.y - (p.left - 2 * P.wallHalf) * p.ny]);
  divider[apron] = P.wallD - P.wallHalf;
  for (let i = apron - Math.ceil(30 / T.ds); i < apron; i++) {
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
  bp.first = split;
  bp.last = apronIndex;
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
    if (s > 365) break;
    // Keep the entry on the same gentle downslope as the Vale escape.
    // A single Hermite arc between the endpoints dips below this field.
    const slope = bp.h[bp.M] + .0096 * (370 - s);
    if (s >= 170) {
      bp.h[q] = slope + ease(235, 365, s) * (bp.h[q] - slope);
      continue;
    }
    const road = project(T, bp.x[q], bp.y[q], hint);
    bp.h[q] = road.h + ease(95, 170, s) * (slope - road.h);
    while (hint <= split && hint * ds <= road.s) {
      const dx = bp.x[q] - T.x[hint], dy = bp.y[q] - T.y[hint];
      const back = (dx * T.tx[hint] + dy * T.ty[hint]) / (bp.tx[q] * T.tx[hint] + bp.ty[q] * T.ty[hint]);
      approach[hint - join] = -((dx - back * bp.tx[q]) * T.nx[hint] + (dy - back * bp.ty[q]) * T.ny[hint]);
      if (hint === split) bp.split = q / bp.M - back / bp.len;
      hint++;
    }
  }
  // Drivers steer the shortcut themselves. Invert the same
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

  shortcut(T, apronIndex);
  // The exit stays clear of furniture, but it is a separate road. A car on
  // a flying lap must still respect the right edge all the way around Abbey.
  P.apronZone = P.zone.slice();
  P.apronZone.fill(0, Math.ceil(P.nose1 / ds), Math.floor(T.N / 2));

  // The fork opens at the first diverging line. Keep the near shoulder
  // short so it cannot extend through the grass onto the entry road.
  for (let i = 0; i < T.N; i++) {
    const r = P.rel(i * ds);
    P.entryGap[i] = r >= P.e0 - 26 && r < P.lim1;
    if (r > P.mergeStart) P.zone[i] = 0;
    if (r >= apron && r <= P.nose1) P.wall[i] = 1;
    if (r >= P.e0 - 42 && r <= P.entryEnd) {
      const margin = 3 * (1 - ease(P.e0, P.e0 + 42, r));
      const d = P.lat(r) + bp.halfW + margin;
      T.wallR[i] += (d - T.wallR[i]) * ease(P.e0 - 42, P.e0, r);
    } else if (r > P.entryEnd && r < P.entryEnd + 55) {
      T.wallR[i] = 12 + 5 * ease(P.entryEnd, P.entryEnd + 55, r);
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
