// Silverstone's Vale shortcut and the separate exit road through Abbey.
// Rows are measured to the driver's right, relative to the racing surface
// on the circuit and relative to the fast lane on the independent road.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';

const white = lin('#f5f5f5'), amber = lin('#f3b91f'), dark = lin('#25282a');

export function markSilverstoneLane(T, ln, bar, yellow) {
  const P = T.pit, left = P.laneD - 3.1, right = P.laneD + 3.1;
  ln(P.e1, P.lim1, left);
  ln(P.lim0, P.lim1, right, .18, yellow);
  for (const r of [P.lim0, P.lim1]) bar(r, left, right, .5);
}

function clubInfield(T, rows, road) {
  // Stitch the whole infield to the outside of the Vale gravel and the
  // edge of the Club runoff. Cross sections break up long triangles on
  // the slope. Each pair is a circuit station and metres from the fork.
  const { pit: P } = T, bp = P.bypass;
  const { gravel, paved } = T.edges[P.side];
  const count = rows.length - 1, length = bp.rows[count].s;
  const positions = [], indices = [];
  const knots = [[5300, 38], [5350, 93], [5394, 144], [5422, 202],
    [5530, 254], [5610, 310], [5700, 321], [T.length + P.e1, length]];
  let i0 = bp.first + 1, k0 = 0;
  for (const [s, m] of knots) {
    const i1 = Math.min(bp.last - 1, Math.round(s / T.ds)), k1 = Math.round(m / length * count);
    const points = [];
    for (let i = i0; i <= i1; i++) {
      const edge = road(i * T.ds - T.length);
      points.push(edge(gravel[i], gravel[i] > paved[i] ? -.01 : -.01 * Math.min(1, (paved[i] - T.halfWidth[i]) * 2)));
    }
    for (let k = k1; k >= k0; k--) points.push(rows[k].grass);
    const outline = points.map(([x, , z]) => new THREE.Vector2(x, -z));
    const start = positions.length / 3;
    for (const p of points) positions.push(...p);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(outline, [])) {
      indices.push(start + i, start + j, start + k);
    }
    i0 = i1;
    k0 = k1;
  }
  const patch = new THREE.BufferGeometry();
  patch.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  patch.setIndex(indices);
  return patch;
}

export function buildSilverstonePit(root, T, lane, concrete, verge) {
  const B = new Batch(), P = T.pit, bp = P.bypass;
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const wall = new THREE.MeshStandardMaterial({ map: concrete.map, vertexColors: true,
    side: THREE.DoubleSide, roughness: 0.88 });

  function road(r) {
    const p = P.pos(r, 0), i = p.i, j = (i + 1) % T.N;
    const f = (r < 0 ? r + T.length : r) / T.ds - i;
    const mix = a => a[i] + f * (a[j] - a[i]);
    const nx = mix(T.nx), ny = mix(T.ny), w = mix(T.halfWidth);
    const bank = Math.sin(mix(T.camber));
    return (d, h = 0) => [p.x - nx * d, p.h + h - Math.min(d, w + 2.5) * bank, -p.y + ny * d];
  }
  function stripe(a, b, x, y, width = 0.18, color = white) {
    const w = width / 2;
    B.quad(paint, a(x - w, .006), a(x + w, .006), b(y + w, .006), b(y - w, .006), { color });
  }
  function line(start, end, offset, width, color) {
    let a = road(start);
    for (let r = start; r < end; r++) {
      const next = Math.min(r + 1, end), b = road(next);
      stripe(a, b, offset(r), offset(next), width, color);
      a = b;
    }
  }
  // A single fork. Neither of the new edges crosses the track's edge
  // paint. The diagonal strokes are clipped to the growing refuge.
  const trackEdge = r => {
    const s = (r < 0 ? r + T.length : r) / T.ds, i = Math.floor(s);
    return THREE.MathUtils.lerp(T.halfWidth[i], T.halfWidth[i + 1], s - i) - .1;
  };
  line(P.e0 - 26, P.entryEnd, r => P.lat(r) + 3.1 + .7 * THREE.MathUtils.smoothstep(r, P.e0 - 26, P.e0)
    * (1 - THREE.MathUtils.smoothstep(r, P.e0, P.e0 + 25)));
  line(P.e0 + 41, P.entryEnd, r => Math.max(trackEdge(r) + .08, P.lat(r) - 3.1));
  for (let r = P.e0 + 45; r < P.entryEnd - 4; r += 3.5) {
    const span = P.lat(r) - 3.1 - trackEdge(r);
    const end = r + span * .63;
    if (span > .6 && end < P.entryEnd) stripe(road(r), road(end), trackEdge(r) + .16, P.lat(end) - 3.26, .38);
  }

  const count = bp.rows.length - 1, length = bp.rows[count].s;
  function row(p) {
    const at = (d, h) => [p.x - p.nx * d, p.h + h, -p.y + p.ny * d];
    const margin = Math.min(2, p.s * .12, (length - p.s) * .08);
    return { at, left: p.left, right: p.right, grass: at(p.left - margin, -.007) };
  }
  // Use the same metre scale and orientation as the surrounding field.
  // The near edge shares vertices with the asphalt, even on the bend.
  function vergeRight(a, b) {
    const h = [-.007, -.01, -.03, -.08, -.22];
    for (let i = 1; i < h.length; i++) {
      const l = 2 * (i - 1), r = 2 * i;
      B.quad(verge, a.at(a.right + l, h[i-1]), a.at(a.right + r, h[i]),
        b.at(b.right + r, h[i]), b.at(b.right + l, h[i-1]));
    }
  }
  const fork = i => ({ at: road(i * T.ds - T.length), right: T.wallR[i] });
  for (let i = Math.round((T.length + P.e0 - 26) / T.ds); i < bp.first; i++) {
    vergeRight(fork(i), fork(i + 1));
  }
  const rows = bp.rows.map(row), tip = rows[0], last = fork(bp.first - 1);
  const corner = last.at(last.right, -.01);
  B.quad(lane, corner, tip.at(tip.right, -.007), tip.at(tip.left, -.007), corner, { normal: [0, 1, 0] });
  const blue = lin('#1151aa');
  for (let k = 1; k <= count; k++) {
    const a = rows[k - 1], b = rows[k];
    B.quad(lane, a.at(a.left, -.007), a.at(a.right, -.007), b.at(b.right, -.007), b.at(b.left, -.007));
    for (const d of [-3.1, 3.1]) stripe(a.at, b.at, d, d);
    vergeRight(a, b);
    B.quad(verge, a.grass, a.at(a.left, -.007), b.at(b.left, -.007), b.grass, { normal: [0, 1, 0] });
    // Low flexible posts mark the divide, set out in the grass.
    if (k <= 18 && k % 6 === 0) {
      const post = h => b.at(b.left - 1, h);
      B.tube(paint, post(-.1), post(.88), .09, 8, { color: white });
      B.tube(paint, post(.46), post(.73), .092, 8, { color: blue });
    }
    // Club has a short return into the main pit wall at the Wing.
    if (k <= bp.wallStart) continue;
    const x = a.left, y = b.left, u = x - 2 * P.wallHalf, v = y - 2 * P.wallHalf;
    const uv = [bp.rows[k-1].s / 5, 0, bp.rows[k].s / 5, 1];
    B.quad(wall, a.at(x, -.12), b.at(y, -.12), b.at(y, 1.05), a.at(x, 1.05), { uv });
    B.quad(wall, b.at(v, -.4), a.at(u, -.4), a.at(u, 1.05), b.at(v, 1.05), { uv });
    B.quad(wall, a.at(x, 1.05), b.at(y, 1.05), b.at(v, 1.05), a.at(u, 1.05), { uv });
    if (k === bp.wallStart + 1) B.quad(wall, a.at(x, -.12), a.at(u, -.12), a.at(u, 1.05), a.at(x, 1.05));
    if (k % 3 === 0) B.box(paint, .12, .22, .12, ...a.at(x + .035, .78), { color: amber });
  }

  B.geo(verge, clubInfield(T, rows, road));

  // Concrete working strip. Widen it around the garage doors, leaving a
  // continuous black fast lane from the bend through both limiter lines.
  const apronEdge = P.laneD + 3.25;
  const end = s => P.apronD + 18 * THREE.MathUtils.smoothstep(s, P.e1, -147);
  for (let r = P.e1; r < P.lim1 + 4; r++) {
    const b = road(r), c = road(r + 1);
    B.quad(concrete, b(apronEdge, -.003), b(end(r), -.003), c(end(r + 1), -.003), c(apronEdge, -.003),
      { uv: [0, r / 5, (end(r) - apronEdge) / 5, (r + 1) / 5] });
  }
  line(P.e1, P.lim0, () => P.laneD + 3.1);
  line(P.lim1, P.x1, r => P.lat(r) + 3.1 - .2 * THREE.MathUtils.smoothstep(r, 451, P.x1));
  const inside = r => P.lat(r) - 3.1;
  line(P.lim1, P.mergeStart, inside, .2);
  // Painted separation beyond the signal, where the pit wall ends and
  // the grass island tapers in. The merge itself has broken edge paint.
  const taper = r => THREE.MathUtils.lerp(P.wallD - P.wallHalf, trackEdge(r), THREE.MathUtils.smoothstep(r, P.nose1, 256));
  line(P.nose1, 256, taper);
  for (let r = P.nose1 + 2; r < 222; r += 3.4) {
    stripe(road(r), road(r + 1.6), taper(r) + .14, inside(r + 1.6) - .14, .38);
  }
  for (let r = 420; r < P.mergeStart - 3; r += 3.4) {
    const end = r + (inside(r) - trackEdge(r)) * .6;
    stripe(road(r), road(end), inside(r) - .13, trackEdge(end) + .13, .4);
  }
  for (let r = P.mergeStart; r < P.x1 - 3; r += 6) line(r, r + 3, trackEdge, .2);

  // Reflective ends sit on the divider, clear of the racing surface.
  function panel(r, d) {
    const tip = road(r);
    for (let k = 0; k < 6; k++) {
      const h = k * .175;
      B.quad(paint, tip(d - P.wallHalf, h), tip(d + P.wallHalf, h), tip(d + P.wallHalf, h + .175), tip(d - P.wallHalf, h + .175),
        { color: k % 2 ? amber : dark });
    }
  }
  panel(P.nose1 + .02, P.wallD);
  const meshes = B.flush(root, mat => ({ cast: mat === wall }));
  const { position, uv } = meshes.find(mesh => mesh.material === verge).geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 30, -position.getZ(i) / 30);
  return meshes.find(mesh => mesh.material === lane);
}
