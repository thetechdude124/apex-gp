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

export function buildSilverstonePit(root, T, lane, concrete) {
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

  // Continue the concrete divider into the pit wall without a projecting
  // nose. Turn the opposite wall back towards race control.
  const count = bp.rows.length - 1, length = bp.rows[count].s;
  function row(p) {
    const at = (d, h) => [p.x - p.nx * d, p.h + h, -p.y + p.ny * d];
    return { at, left: p.left, right: p.right, s: p.s };
  }
  let a = row(bp.rows[0]);
  for (let k = 1; k <= count; k++) {
    const b = row(bp.rows[k]);
    B.quad(lane, a.at(a.left, -.007), a.at(a.right, -.007), b.at(b.right, -.007), b.at(b.left, -.007));
    for (const side of [-1, 1]) {
      const x = side < 0 ? a.left : a.right, y = side < 0 ? b.left : b.right;
      const u = x + side * 2 * P.wallHalf, v = y + side * 2 * P.wallHalf;
      const uv = [a.s / 5, 0, b.s / 5, 1];
      B.quad(wall, a.at(x, -.12), b.at(y, -.12), b.at(y, 1.05), a.at(x, 1.05), { uv });
      B.quad(wall, b.at(v, -2.7), a.at(u, -2.7), a.at(u, 1.05), b.at(v, 1.05), { uv });
      B.quad(wall, a.at(x, 1.05), b.at(y, 1.05), b.at(v, 1.05), a.at(u, 1.05), { uv });
      if (k === 1 || (side === 1 && k === count)) {
        const end = k === 1 ? a : b, d = k === 1 ? x : y, e = k === 1 ? u : v;
        B.quad(wall, end.at(d, -.12), end.at(e, -.12), end.at(e, 1.05), end.at(d, 1.05));
      }
      stripe(a.at, b.at, side * 3.1, side * 3.1);
      // A low red and white strip picks out the inside radius. Keep the
      // top of the barrier visible from the grandstand and overhead.
      if (side === 1 && b.s > length - 62) {
        B.quad(paint, a.at(x - .01, .72), b.at(y - .01, .72), b.at(y - .01, 1.01), a.at(x - .01, 1.01),
          { color: k % 2 ? lin('#c62231') : white });
      }
      // Reflective tabs on the outside of the bend.
      if (side === -1 && b.s > length - 50 && k % 3 === 0) {
        const tag = a.at(x + .035, .78);
        B.box(paint, .12, .22, .12, ...tag, { color: amber });
      }
    }
    a = b;
  }

  // Return the wall into the race control plinth at the same grade as
  // the entrance. This also closes the back of the apron above the bank.
  const back = road(P.e1), d = P.apronD;
  B.quad(wall, back(d, -2.7), back(d + 18, -2.7), back(d + 18, 1.05), back(d, 1.05), { uv: [0, 0, 4, 1] });
  const cap = road(P.e1 + .55);
  B.quad(wall, back(d, 1.05), back(d + 18, 1.05), cap(d + 18, 1.05), cap(d, 1.05), { uv: [0, 0, 4, .12] });
  B.quad(wall, cap(d, 0), cap(d + 18, 0), cap(d + 18, 1.05), cap(d, 1.05), { uv: [0, 0, 4, 1] });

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
  panel(P.entryEnd - .02, P.lat(P.entryEnd) - bp.halfW - P.wallHalf);
  panel(P.nose1 + .02, P.wallD);
  const meshes = B.flush(root, mat => ({ cast: mat === wall }));
  return meshes.find(mesh => mesh.material === lane);
}
