// The rail can double back across the same track normal. Keep the actual
// polyline, including a short length of the ordinary Armco at each join.
function barrier(T, { points, side, start, end }, margin) {
  const N = T.N, wrap = i => ((i % N) + N) % N;
  const wall = i => {
    const k = wrap(i), d = side * T.edges[side].wall[k];
    return { x: T.x[k] + T.nx[k] * d, y: T.y[k] + T.ny[k] * d };
  };
  const path = [];
  for (let i = start - margin; i < start; i++) path.push(wall(i));
  if (points) path.push(...points);
  else for (let i = start; i <= end; i++) path.push(wall(i));
  for (let i = end + 1; i <= end + margin; i++) path.push(wall(i));
  const rails = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    rails.push({ x: a.x, y: a.y, tx: dx / len, ty: dy / len, len });
  }

  // The closest point pair is either a rounded end against a panel, or
  // a rail post against the long side of the car.
  function contact({ X, Y, psi }, radius, halfLength) {
    const c = Math.cos(psi), s = Math.sin(psi);
    let pen = 1e-7, nx, ny;
    for (const offset of [-halfLength, halfLength]) {
      const x = X + c * offset, y = Y + s * offset;
      let best = Infinity, dx, dy, panel;
      for (const r of rails) {
        const u = x - r.x, v = y - r.y;
        const m = Math.max(0, Math.min(r.len, u * r.tx + v * r.ty));
        const a = u - r.tx * m, b = v - r.ty * m, d2 = a * a + b * b;
        if (d2 < best) { best = d2; dx = a; dy = b; panel = r; }
      }
      if (best > (radius + halfLength) ** 2) continue;
      // Use the side of the nearest panel only. Testing every extended
      // half-plane would push cars across the open end of a return wall.
      const sign = side * (dy * panel.tx - dx * panel.ty) > 0 ? 1 : -1;
      const d = Math.sqrt(best);
      if (radius + sign * d > pen) {
        pen = radius + sign * d;
        nx = d > 1e-8 ? sign * dx / d : -side * panel.ty;
        ny = d > 1e-8 ? sign * dy / d : side * panel.tx;
      }
    }
    for (const r of path) {
      const dx = r.x - X, dy = r.y - Y;
      if (Math.abs(dx * c + dy * s) >= halfLength) continue;
      const d = dy * c - dx * s;
      if (radius - Math.abs(d) > pen) {
        pen = radius - Math.abs(d);
        const sign = d < 0 ? -1 : 1;
        nx = -s * sign; ny = c * sign;
      }
    }
    return nx == null ? null : { nx, ny, pen };
  }
  return { side, contact };
}

// Precompute the barycentric transform and the gradient of each runoff
// triangle so car height and slope follow the same surface as the renderer.
function surfaceFaces({ vertices, triangles }) {
  // Along the straight continuation of the Nouvelle Chicane the nearest
  // point on the racing surface jumps by nearly 40 m between the two apexes.
  // Extend the road stations on the seam across each face instead. The far
  // edge takes a distance-weighted average of the adjoining road stations.
  const indices = vertices.map(a => {
    if (a.i != null) return a.i;
    let total = 0, sum = 0;
    for (const p of vertices) if (p.i != null) {
      const d2 = (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
      const w = 1 / (d2 * d2);
      total += w; sum += w * p.i;
    }
    return sum / total;
  });
  return triangles.map(([i, j, k]) => {
    const a = vertices[i], b = vertices[j], c = vertices[k];
    const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
    const area = bx * cy - by * cx;
    const ux = cy / area, uy = -cx / area, vx = -by / area, vy = bx / area;
    const gx = ux * (b.h - a.h) + vx * (c.h - a.h);
    const gy = uy * (b.h - a.h) + vy * (c.h - a.h);
    return { a, ux, uy, vx, vy, gx, gy, i: indices[i], j: indices[j], k: indices[k] };
  });
}

export function initEscapeContact(T, escapes) {
  const zones = { 1: new Array(T.N), [-1]: new Array(T.N) };
  const margin = Math.ceil(8 / T.ds);
  for (const bay of escapes) {
    const zone = { barrier: barrier(T, bay, 2 * margin), faces: bay.triangles ? surfaceFaces(bay) : [] };
    for (let k = bay.start - margin; k <= bay.end + margin; k++) {
      zones[bay.side][((k % T.N) + T.N) % T.N] = zone;
    }
  }
  T.projectRunoff = (pr, body) => {
    const zone = zones[pr.d > 0 ? 1 : -1][pr.i];
    if (!zone || !pr.d) return;
    pr.barrier = zone.barrier;
    if (Math.abs(pr.d) < T.halfWidth[pr.i] - .5) return;
    for (const f of zone.faces) {
      const dx = body.X - f.a.x, dy = body.Y - f.a.y;
      const u = f.ux * dx + f.uy * dy, v = f.vx * dx + f.vy * dy;
      if (u < -1e-8 || v < -1e-8 || u + v > 1 + 1e-8) continue;
      const index = f.i + u * (f.j - f.i) + v * (f.k - f.i);
      const raw = Math.floor(index), frac = index - raw;
      const i = ((raw % T.N) + T.N) % T.N, j = (i + 1) % T.N;
      const mix = a => a[i] + frac * (a[j] - a[i]);
      pr.i = i; pr.f = frac; pr.s = (i + frac) * T.ds;
      pr.h = mix(T.h); pr.wallL = mix(T.wallL); pr.wallR = mix(T.wallR);
      pr.tx = mix(T.tx); pr.ty = mix(T.ty); pr.nx = -pr.ty; pr.ny = pr.tx;
      pr.d = zone.barrier.side * Math.hypot(body.X - mix(T.x), body.Y - mix(T.y));
      pr.runoffH = f.a.h + dx * f.gx + dy * f.gy;
      pr.grade = f.gx * T.tx[pr.i] + f.gy * T.ty[pr.i];
      pr.camber = Math.atan(f.gx * T.nx[pr.i] + f.gy * T.ny[pr.i]);
      break;
    }
  };
}
