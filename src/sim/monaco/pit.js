// The pits on Quai Albert Ier are on the right, but the garages face the
// harbour. A driver turns LEFT out of the fast lane to reach a box.
import { lineFromOffsets } from '../trackgen.js';

export const pitSpec = {
  side: -1, customWalls: true, followApron: true, releaseAtLimit: true,
  e0: -396, entryEnd: -376, nose0: -376, e1: -355, lim0: -355,
  laneD: 26.4, boxD: 21.35, garageD: 29.4, turnIn: 20,
  boxes: Array.from({ length: 10 }, (_, k) => -200 + 17 * k),
  lim1: 8, nose1: 20, x0: 20, x1: 250,
};

const mix = (a, b, t) => a + (b - a) * t;
function ease(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The normals through Noghès intersect before reaching the other
// carriageway. Fit the independent roads in plan view with cubic Beziers,
// sampling in equal road metres. Match the tangents at the two joins.
function branch(P, start, end, controls, headLen, tailLen) {
  const at = r => P.pos(r, -P.lat(r));
  const a = at(start), b = at(end), before = at(start - 1), after = at(end + 1);
  function handle(p, q, len) {
    const scale = len / Math.hypot(p.x - q.x, p.y - q.y);
    return [p.x + scale * (p.x - q.x), p.y + scale * (p.y - q.y)];
  }
  const pts = [[a.x,a.y], handle(a,before,headLen), ...controls, handle(b,after,tailLen), [b.x,b.y]];
  const dense = [{ x: a.x, y: a.y, s: 0 }];
  for (let i = 0; i < pts.length - 1; i += 3) {
    for (let k = 1; k <= 120; k++) {
      const t = k/120, u = 1-t, p = dense.at(-1);
      const coord = j => u**3*pts[i][j] + 3*u*u*t*pts[i+1][j] + 3*u*t*t*pts[i+2][j] + t**3*pts[i+3][j];
      const x = coord(0), y = coord(1);
      dense.push({ x, y, s: p.s + Math.hypot(x - p.x, y - p.y) });
    }
  }
  const length = dense.at(-1).s, n = Math.ceil(length);
  const rows = [];
  for (let k = 0, j = 0; k <= n; k++) {
    const s = length * k/n;
    while (j < dense.length - 2 && s > dense[j+1].s) j++;
    const p = dense[j], q = dense[j+1], t = (s-p.s)/(q.s-p.s);
    const x = mix(p.x, q.x, t), y = mix(p.y, q.y, t);
    const f = k/n;
    const h = mix(a.h, b.h, f*f*(3-2*f)) - (after.h-b.h)*(end-start)*f*f*(1-f);
    rows.push({ x, y, h });
  }
  for (let i = 0; i <= n; i++) {
    const p = rows[i-1] ?? before, q = rows[i+1] ?? after, m = Math.hypot(q.x-p.x, q.y-p.y);
    // Match the entire cross-section at each seam, including both walls.
    const join = i < n / 2 ? start : end;
    const c = at(join), edge = P.pos(join, -P.lat(join)-1);
    const blend = ease(0, 8, Math.min(i, n-i));
    rows[i].rx = mix(edge.x-c.x, (q.y - p.y)/m, blend);
    rows[i].ry = mix(edge.y-c.y, (p.x - q.x)/m, blend);
  }
  // The shortcut across Noghès is shorter than the racing line. Absorb
  // the difference in the middle of the bend so a metre at the speed
  // gate or on the service apron is also a metre in world coordinates.
  const distance = end - start;
  return {
    point(r, offset, out) {
      const s = r-start + (length-distance)*ease(.18,.82,(r-start)/distance);
      const k = n*s/length, i = Math.min(n-1, Math.floor(k)), t = k-i;
      const p = rows[i], q = rows[i+1];
      out.x = mix(p.x, q.x, t) + offset * mix(p.rx, q.rx, t);
      out.y = mix(p.y, q.y, t) + offset * mix(p.ry, q.ry, t);
      out.h = mix(p.h, q.h, t);
      return out;
    },
  };
}

function exitGuide(T) {
  const P = T.pit;
  const alpha = T.rl.alpha.slice(), x = T.x.slice(), y = T.y.slice(), h = T.h.slice();
  for (let k = Math.floor(-50/T.ds); k*T.ds < P.guideEnd; k++) {
    const i = (k+T.N)%T.N, r = k*T.ds, p = P.lanePos(r);
    const t = ease(-50, -16, r) * (1 - ease(P.x1, P.guideEnd, r));
    // Use the actual route to calculate the speed profile through the exit.
    x[i] += t * (p.x - T.x[i] + P.lat(r) * T.nx[i]);
    y[i] += t * (p.y - T.y[i] + P.lat(r) * T.ny[i]);
    h[i] = mix(T.h[i], p.h, t);
    alpha[i] = mix(alpha[i], -P.lat(r), t);
  }
  const path = lineFromOffsets({ ...T, x, y }, alpha);
  path.h = h;
  path.release = { i: Math.round(P.lim1 / T.ds), speed: P.speed };
  return path;
}

export function finishPit(T) {
  const { pit: P, ds, length, N } = T;
  const paved = T.edges[-1].paved;
  const idx = r => Math.round((r < 0 ? length + r : r) / ds) % N;
  // The ends of the gaps are shared vertices with the Armco and pavement.
  for (const name of ['e0','entryEnd','x0','x1']) P[name] = P.rel(idx(P[name])*ds);
  P.nose0 = P.entryEnd;
  P.nose1 = P.x0;
  P.boxSide = 1;
  P.laneHalf = 3;
  P.wallHalf = .25;
  P.wallD = 17.5;
  P.takeoverAtLimit = true;
  const start = idx(P.e0), split = idx(P.entryEnd), join = idx(P.x0), end = idx(P.x1);
  const forkD = paved[split] + P.laneHalf, exitD = paved[join] + P.laneHalf;
  P.edgeD = paved[start] - P.laneHalf;
  // FIA 2025 Monaco Race Director's Event Notes, 08_MON. On the shared
  // straight the pit car runs just inside the track edge. The paths
  // diverge across the painted island before rejoining up Beau Rivage.
  // Fit offsets and their slopes so the pit car takes a larger radius
  // than a parallel offset of the racing line would allow.
  const line = [[P.x0, exitD, -.24], [56, 4.1, 0], [145, 4.1, 0],
    [171, 6.44, .313], [185, 10.86, .215], [196, 11.67, -.002],
    [208, 10.66, -.162], [229, 4.09, -.227], [P.x1, paved[end]-P.laneHalf, 0]];
  function shared(r) {
    if (r >= P.x1) return line.at(-1)[1];
    let i = 1;
    while (r > line[i][0]) i++;
    const [a, p, u] = line[i-1], [b, q, v] = line[i], t = (r-a)/(b-a);
    return mix(p, q, t*t*(3-2*t)) + (b-a)*t*(1-t)*(u*(1-t)-v*t);
  }
  P.lat = r => {
    if (r <= P.e0) return P.edgeD;
    if (r < P.entryEnd) return mix(P.edgeD, forkD, ((r-P.e0)/(P.entryEnd-P.e0)) ** 1.5);
    if (r < P.e1) return mix(forkD, P.laneD, ease(P.entryEnd, P.e1-4, r));
    if (r <= P.lim1) return P.laneD;
    if (r < P.x0) return mix(P.laneD, exitD, ease(P.lim1, P.x0, r));
    return shared(r);
  };
  // The speed gates stand on the bends, not at the ends of the garages.
  // FIA pit lane drawing (23 May 2025) and race telemetry, laps 19–20.
  const first = -210, last = -34;
  const entry = branch(P, P.entryEnd, first, [
    [224.6, 274.4], [224.3, 281], [224, 287.6],
    [226, 296], [221, 302], [216, 308],
    [194.3, 322], [182, 337], [175.8, 344.5],
  ], 7.9, 31);
  const exit = branch(P, last, P.x0, [], 22, 16);
  P.lanePos = (r, offset = 0, out = {}) => {
    if (r > P.entryEnd && r < first) return entry.point(r, offset, out);
    if (r > last && r < P.x0) return exit.point(r, offset, out);
    return P.pos(r, -P.lat(r)-offset, out);
  };
  // Bounds relative to the fast lane, including the opening for the boxes.
  P.leftWidth = r => P.laneHalf + (P.laneD - P.wallD - P.wallHalf - P.laneHalf)
    * ease(first-25, first, r) * (1 - ease(last-5, last+17, r));
  P.dividerAt = r => r >= P.lim0 && r <= P.lim1 ? P.laneD - P.leftWidth(r) - P.wallHalf : null;
  P.onEntry = (r, d) => r >= P.e0 && r < P.entryEnd && d > T.halfWidth[idx(r)] && Math.abs(d - P.lat(r)) < P.laneHalf;
  P.entryTarget = r => {
    if (r >= P.e0) return -P.lat(r);
    const i = (length + r)/ds, j = Math.floor(i);
    return mix(mix(T.rl.alpha[j], T.rl.alpha[(j+1)%N], i-j), -P.edgeD, ease(P.e0-45, P.e0, r));
  };
  P.zone.fill(0); P.wall.fill(0);
  P.apronZone = new Uint8Array(N);
  for (let k = start; k < end+N; k++) {
    const i = k%N, r = P.rel(i*ds);
    P.entryGap[i] = P.zone[i] = 1;
    if ((i < split && i >= start) || (i >= join && i < end)) {
      // Only cars actually leaving the pits may take the shortcut on
      // the inside of the raised T1 island (handled via exitLane).
      if (r < 171) P.apronZone[i] = 1;
      T.wallR[i] = Math.max(paved[i], P.lat(r) + P.laneHalf);
    } else P.wall[i] = 1;
  }

  // Invert the road cross sections. The first few are oblique at the
  // fork. Projecting perpendicular to the lane there would briefly send
  // cars left of centre back onto the other side of the divider.
  function projectLane(body, r) {
    const a = {}, b = {}, c = {};
    let nx, ny, d, grade;
    for (let k = 0; k < 5; k++) {
      P.lanePos(r, 0, a);
      P.lanePos(r, -1, b);
      nx = b.x - a.x; ny = b.y - a.y;
      const dx = body.X - a.x, dy = body.Y - a.y;
      // Around the island, two cars abreast have quite different
      // distances to travel per metre of lap station. Differentiate
      // at the actual offset, including the rotation of the normal.
      const local = (dx*nx + dy*ny)/(nx*nx + ny*ny);
      const offset = Math.max(-P.laneHalf, Math.min(P.laneHalf, local));
      P.lanePos(r + .25, -offset, c);
      const tx = c.x-a.x-offset*nx, ty = c.y-a.y-offset*ny;
      const along = tx*ny - ty*nx;
      const step = (dx*ny - dy*nx)*.25/along;
      if (Math.abs(step) < .0001 || k === 4) {
        d = local - P.lat(r);
        grade = (c.h - a.h)/Math.hypot(tx, ty);
        break;
      }
      r += step;
    }
    const s = r < 0 ? r+length : r, i = Math.floor(s/ds);
    const mid = P.lat(r);
    return { r, s, i, f: s/ds-i, d, h:a.h, grade, nx, ny, tx: ny, ty: -nx,
      wallL: -mid + P.leftWidth(r), wallR: mid + P.laneHalf };
  }
  const approach = P.entryEnd - P.e0;
  const len = P.e1 - P.e0;
  const splitU = approach/len;
  const fraction = r => (r-P.e0)/len;
  const station = u => P.e0 + u*len;
  // A reset on the bypass uses pit stationing, even where there is no
  // one-to-one projection onto a cross section of the racing surface.
  P.placeEntry = (r, d) => {
    if (r <= P.entryEnd || r >= first || Math.abs(d+P.lat(r)) > P.laneHalf) return null;
    const off = -d-P.lat(r), a = P.lanePos(r, off), b = P.lanePos(r+.25, off);
    return { ...a, psi: Math.atan2(b.y-a.y,b.x-a.x), u: r <= P.lim0 ? fraction(r) : null };
  };
  const M = Math.ceil(len);
  const bp = P.bypass = {
    M, len, split: splitU, halfW: P.laneHalf,
    tx: new Float64Array(M+1), ty: new Float64Array(M+1),
    x: new Float64Array(M+1), y: new Float64Array(M+1), h: new Float64Array(M+1),
    sample(u, d = 0, out) { return P.lanePos(station(u), d, out); },
    project(X, Y, road, hint) {
      const r = P.rel(road.s);
      if (hint == null) {
        const atGate = Math.abs(r - P.lim0) <= 5 && Math.abs(-road.d - P.laneD) < P.laneHalf;
        if (!atGate && !P.onEntry(r, -road.d)) return null;
      }
      const prev = hint == null ? r : station(hint);
      if (prev < P.entryEnd && r < P.entryEnd) {
        if (!P.onEntry(r, -road.d)) return null;
        return { ...road, u: fraction(r), wallR: P.lat(r)+P.laneHalf };
      }
      const q = projectLane({ X, Y }, prev);
      if (q.r < P.entryEnd - .25 || q.r > P.lim0+2) return null;
      q.u = Math.min(1, fraction(q.r));
      return q;
    },
  };
  for (let i = 0; i <= M; i++) {
    const r = station(i/M), a = P.lanePos(r-.5), b = P.lanePos(r+.5);
    const p = P.lanePos(r);
    bp.x[i] = p.x; bp.y[i] = p.y; bp.h[i] = p.h;
    const d = Math.hypot(b.x-a.x,b.y-a.y);
    bp.tx[i] = (b.x-a.x)/d; bp.ty[i] = (b.y-a.y)/d;
  }
  P.projectExit = (body, r, road) => {
    if (r >= P.x1 || r < P.lim1-2 || (r >= P.x0 && road.d >= -2)) return road;
    const q = projectLane(body, r);
    // In the shared section use the street's walls on both sides. Keep
    // projecting onto its interpolated normals. A nearest-chord search
    // otherwise skips nearly 2 m of timing at the inside of Sainte Dévote.
    if (q.r >= P.x0) {
      if (Math.abs(road.s - q.r) > T.ds) return road;
      const at = arr => mix(arr[q.i], arr[q.i+1], q.f);
      q.wallL = at(T.wallL);
      q.wallR = at(T.wallR);
      q.grade = at(T.grade);
    }
    return q;
  };
  // Network snapshots carry the owner's station and plan coordinates,
  // not the road height. Use both to identify the correct branch even
  // after a dropped packet, without capturing cars on the adjacent road.
  P.remoteLane = (body, r) => {
    const entering = r >= P.entryEnd && r < first;
    if (!entering && !(r >= last && r < P.x1)) return null;
    const p = P.lanePos(r);
    if (Math.hypot(body.X-p.x, body.Y-p.y) > 12) return null;
    const q = projectLane(body, r);
    if (q.d > q.wallL || q.d < -q.wallR) return null;
    // Beyond the merge the racing surface is common. Only use a pit
    // projection for a car unambiguously past the edge of the street.
    if (q.r >= P.x0 && (-q.d <= T.halfWidth[q.i] + .5 || Math.abs(q.r-r) > 6)) return null;
    if (entering) q.u = Math.min(1, fraction(q.r));
    return q;
  };
  P.guideEnd = P.x1 + 65;
  P.exitLine = () => exitGuide(T);
}
