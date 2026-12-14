import * as THREE from 'three';
import { BED_X, BED_Y, blockHeight, FLUTE, KERB_X, SURF } from '../../sim/ardennes/ardennesSurface.js';
import { VALLEY } from './ardennesValley.js';
import { camberY } from '../ribbons.js';
import * as TX from '../textures.js';
import { gravelSurface, grassSurface, runoffSurface, stripeSurface } from '../surface.js';

export function valleySample(x, z, cover = false) {
  const u = THREE.MathUtils.clamp(x / 40 + 30, 0, 59.999);
  const v = THREE.MathUtils.clamp(z / 40 + 30, 0, 59.999);
  const col = Math.floor(u), row = Math.floor(v), index = col + row * 61;
  const value = i => cover ? (VALLEY[i] & 7) / 7 : (VALLEY[i] >> 3) * 2;
  const along = i => THREE.MathUtils.lerp(value(i), value(i + 1), u - col);
  return THREE.MathUtils.lerp(along(index), along(index + 61), v - row);
}

const red = 2,
  yellow = 3,
  turquoise = 4,
  bare = 0;
// prettier-ignore
const fans = [
  {side:-1,colours:[red,bare,red,yellow],keys:[[116,0,0],[142,0,5],[175,0,7],[193,0,14],[212,0,5],[244,0,0]]},
  {side:1,colours:[turquoise],keys:[[132,0,0],[185,0,4],[194,0,4],[201,0,0]]},
  {side:-1,kerbAt:1581,colours:[red,bare,red,red,bare,yellow,yellow,bare,yellow],
    keys:[[1526,0,0],[1546,.06,10],[1556,.08,14],[1566,.1,17],[1578,.2,18.5],[1592,.3,19],[1606,.25,18.4],[1617,.18,16.8],[1626,.1,14],[1635,.05,10],[1665,0,0]]},
  {side:-1,colours:[turquoise],
    keys:[[1660,13,0],[1704,7,6],[1742,4,10],[1804,0,10],[1850,0,6],[1895,0,0]]},
  {side:1,kerbAt:1765,colours:[yellow,bare,yellow,red,red,bare,red],
    keys:[[1699,0,0],[1732,.1,6],[1750,.15,8.6],[1766,.2,10.8],[1780,.15,12],[1792,.1,12.5],[1800,.1,12.1],[1810,.08,10.5],[1820,.05,7.6],[1840,0,0]]},
];

function paintFan(i, fan, start, end, nextStart, nextEnd, band) {
  const { keys, colours } = fan;
  let k = 1;
  while (keys[k][0] <= i) k++;
  const [s, inner, width] = keys[k - 1],
    [t, outer, span] = keys[k];
  function boundary(row, f, a, b) {
    const u = (row - s) / (t - s);
    return Math.min(b, a + inner + (outer - inner) * u + f * (width + (span - width) * u));
  }
  let a = start,
    b = nextStart;
  for (let n = 0; n <= colours.length; n++) {
    const c = boundary(i, n / colours.length, start, end),
      d = boundary(i + 1, n / colours.length, nextStart, nextEnd);
    if (c > a || d > b) band(a, c, b, d, n ? colours[n - 1] : 0);
    a = c;
    b = d;
  }
  if (a < end || b < nextEnd) band(a, end, b, nextEnd, 0);
}
// Each profile row follows the metre survey. The first-to-third diagonal is
// the same one used by ArdennesSurface.facet when a wheel crosses a tapered block.
export function buildArdennesRoad(root, T, asp, sc) {
  const ardennes = T.ardennes, book = ardennes.t, exit = ardennes.exit;
  const run = runoffSurface(asp), gravel = gravelSurface(TX.gravel());
  const verge = grassSurface(TX.mowedGrass(sc.grass, sc.dry), { base: sc.grass, dry: sc.dry });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74 });
  const stripe = stripeSurface();
  const colors = [0x989997, 0xf4f4ee, 0xcb281e, 0xf3c12b, 0x368b85].map(c => new THREE.Color(c));
  const batches = new Map();
  function strip(mat, color, rows, cols, point, flip = false) {
    if (!batches.has(mat)) batches.set(mat, { pos: [], uv: [], rgb: [], idx: [] });
    const { pos, uv, rgb, idx } = batches.get(mat);
    const base = pos.length / 3, w = cols.length;
    for (const r of rows) for (const c of cols) {
      const p = point(r, c);
      pos.push(p.x, p.y, p.z);
      if (mat === stripe) uv.push(c + .5, 0);
      else if (mat !== paint) uv.push(p.x / 7, p.z / 7);
      if (mat === paint || mat === stripe) colors[color].toArray(rgb, rgb.length);
    }
    for (let r = 1; r < rows.length; r++) for (let k = 1; k < w; k++) {
      const a = base + (r - 1) * w + k - 1, b = a + 1, c = b + w, d = a + w;
      if (flip) idx.push(a, c, b, a, d, c);
      else idx.push(a, b, c, a, c, d);
    }
  }
  function flush() {
    for (const [mat, batch] of batches) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(batch.pos, 3));
      if (batch.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
      if (batch.rgb.length) g.setAttribute('color', new THREE.Float32BufferAttribute(batch.rgb, 3));
      g.setIndex(batch.idx);
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      root.add(mesh);
    }
    batches.clear();
  }
  // Each metre already has independent vertices. Batch both shoulders in
  // short stretches so unseen corners can be culled and indices stay 16-bit.
  for (let i = 0; i < book.n; i++) {
    if (i && i % 1024 === 0) flush();
    for (const side of [-1, 1]) {
      const p = side < 0 ? ardennes.left : ardennes.right;
      const j = book.wrap(i + 1), next = p.runoff[i] === p.runoff[j] ? j : i;
      const pos = (f, offset, lift = 0) => {
        const d = -side * offset;
        const u = book.wrap(i + f - 560) / T.ds, k = Math.floor(u), l = (k + 1) % T.N;
        const mix = (a, b) => a + (b - a) * (u - k);
        return new THREE.Vector3(mix(T.x[k] + d*T.nx[k], T.x[l] + d*T.nx[l]),
          mix(T.h[k] + camberY(T, k, d), T.h[l] + camberY(T, l, d)) + lift,
          -mix(T.y[k] + d*T.ny[k], T.y[l] + d*T.ny[l]));
      };
      const kerb = p.kerb[i] + p.kerb[j] > 0;
      if (kerb) strip(paint, 2 + (Math.floor(i / 2) % 2), FLUTE, KERB_X, (f, u) => {
        const mix = a => a[i] + (a[j] - a[i]) * f;
        return pos(f, mix(book.halfWidth) + u * mix(p.kerb), blockHeight(p.shape[i], u, f) * mix(p.ramp));
      }, side < 0);
      const start = book.halfWidth[i] + p.kerb[i], end = book.halfWidth[j] + p.kerb[j];
      const band = (a, b, c, d, color, mat = color ? paint : run) => {
        // Banking stops at the shoulder. A single wide triangle from the
        // track to the garages would bury parts of the painted lines.
        if (side === 1 && i >= 201 && i < exit.end && (mat === run || mat === verge)) {
          const u = Math.min(b, book.halfWidth[i] + 2.5), v = Math.min(d, book.halfWidth[j] + 2.5);
          if (u > a && v > c && (u < b || v < d)) {
            strip(mat, color, [0, 1], [0, 1], (f, k) => pos(f, f ? (k ? v : c) : (k ? u : a)));
            a = u; c = v;
          }
        }
        strip(mat, color, [0, 1], [0, 1], (f, k) => pos(f, f ? (k ? d : c) : (k ? b : a)), side < 0);
      };
      const asphalt = p.runoff[i] === SURF.ASPHALT;
      const a = p.paved[i], b = p.paved[next];
      let from = asphalt ? p.bar[i] : a, to = asphalt ? p.bar[j] : b;
      if (side === 1 && (j === exit.start || (!exit.long && j === exit.join))) to = from;
      if (side === 1 && j === exit.enduranceGate) to = exit.divider(j);
      const climb = side === 1 && i >= exit.enduranceGate && i < exit.merge;
      if (climb) {
        from = exit.grassStart(i);
        to = exit.grassStart(j);
      }
      const fan = fans.find(z => z.side === side && i >= z.keys[0][0] && i < z.keys.at(-1)[0]);
      if (fan) {
        // Ease the entire fan around the upcoming kerb. Following the
        // four-metre kerb tip directly kinks every stripe at once.
        const shoulder = r => book.halfWidth[r] + (fan.kerbAt
          ? p.kerb[fan.kerbAt] * THREE.MathUtils.smoothstep(r, fan.kerbAt - 40, fan.kerbAt)
          : p.kerb[r]);
        const u = shoulder(i), v = shoulder(j);
        if (u > start || v > end) band(start, u, end, v, 0);
        paintFan(i, fan, u, from, v, to, band);
      } else band(start, from, end, to, 0);
      if (climb) {
        // An open island between the two roads, then a narrower verge
        // outside the white line. The asphalt in between is laid below.
        if (from < exit.divider(i) || to < exit.divider(j))
          band(from, exit.divider(i), to, exit.divider(j), 0, verge);
        band(exit.outer(i), p.bar[i] + .5, exit.outer(j), p.bar[j] + .5, 0, verge);
      }
      if (p.runoff[i] === SURF.GRAVEL) {
        from = p.gravelEnd[i]; to = p.gravelEnd[next];
        strip(gravel, 0, [0, 1], BED_X, (f, u) =>
          pos(f, f ? b + (to - b) * u : a + (from - a) * u, BED_Y[BED_X.indexOf(u)] * p.bedScale(f ? j : i)), side < 0);
      }
      if (!asphalt) band(from, p.bar[i] + .5, to, p.bar[j] + .5, 0, verge);
    }
  }
  flush();
  const P = T.pit, w = exit.width;
  const profile = [[0, -3], [0, 1.05], [.36, 1.05], [.36, -3]];
  const lineAt = (rows, point, offset, color = 1, width = .2) =>
    strip(stripe, color, rows, [-.5, .5], (r, u) => point(r, offset(r) + u * width / .2, .018));

  // The main pit wall curls around the island, carrying a single lane.
  // At the end of the bend one side becomes the downhill debris fence.
  const bend = (s, d, h = 0) => {
    const p = exit.point(s, d);
    p.y += h;
    return p;
  };
  const stations = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const arc = stations(exit.start, exit.join);
  strip(run, 0, arc, [-w, w], bend);
  for (const side of [-1, 1]) {
    strip(paint, 0, arc, profile, (s, [x, y]) => bend(s, side * (w + x), y), side < 0);
    lineAt(arc, bend, () => side * (w - .55));
  }
  // Cover the final two metres at discontinuities in the perimeter mesh.
  const joinWall = (s, d) => strip(paint, 0, [s - T.ds, s], profile, (r, [x, y]) =>
    book.point(r, (r === s ? d : book.barrierR[r]) + x, y));
  joinWall(exit.start, P.laneD + w);
  if (!exit.long) joinWall(exit.join, exit.gpD - w);
  joinWall(exit.enduranceGate, exit.divider(exit.enduranceGate));

  const downhill = (r, d, h) => book.point(r, d, h);
  for (let s = exit.join; s < exit.merge; s++) {
    const rows = [s, s + 1];
    const garages = s >= 1110 && s < 1440;
    strip(run, 0, rows, [0, 1], (r, k) => book.point(r, k ? exit.outer(r) + (garages ? 1 : 0) : exit.divider(r)));
    if (s < exit.enduranceGate) strip(paint, 0, rows, profile, (r, [x, y]) =>
      book.point(r, exit.outer(r) + x, garages && y > 0 ? .08 : y));
    // The old pit straight remains a service road in a Formula session.
    lineAt(rows, downhill, r => exit.divider(r) + exit.inset(r));
    lineAt(rows, downhill, r => exit.divider(r) + 2 * exit.downhillWidth(r) - exit.inset(r),
      s >= 1050 && s < exit.enduranceGate ? yellow : 1);
  }
  if (!exit.long) {
    // Tie the outer wall back to the continuous divider at both ends.
    for (const s of [exit.join, exit.enduranceGate]) {
      const d = exit.divider(s), span = exit.outer(s) - d;
      const inward = s === exit.join ? 1 : -1;
      strip(paint, 0, [d, d + span + .36], profile,
        (a, [x, y]) => book.point(s + inward * x, a, y), inward > 0);
      const cap = [[-.01, .48], [-.01, 1.06], [.37, 1.06], [.37, .48]];
      for (let i = 0; i < 10; i++) {
        const panel = [d + span * i / 10, d + span * (i + 1) / 10];
        strip(paint, i % 2 ? red : 1, panel, cap, (a, [x, y]) => book.point(s + inward * x, a, y), inward > 0);
      }
    }
  }

  function pitLine(a, b, offset, color = 1, width = .2) {
    lineAt(stations(a, b), (r, d, h) => book.point(r + 560, d, h), offset, color, width);
  }
  const roadEdge = r => book.halfWidth[r + 560] - .1;
  const half = w - .55;
  // Peel away from the existing edge at the tip of the painted runoff.
  const split = P.e0 + 9;
  pitLine(split, P.lim0, r => THREE.MathUtils.lerp(roadEdge(r), P.lat(r) + half,
    THREE.MathUtils.smoothstep(r, split, split + 12)), 1, .32);
  pitLine(P.lim0, P.nose1, () => P.laneD + half, yellow);
  const entry = r => THREE.MathUtils.lerp(roadEdge(r), P.laneD - half, THREE.MathUtils.smoothstep(r, P.e1 - 32, P.e1));
  pitLine(P.e1 - 32, P.lim0, entry, 1, .32);
  pitLine(P.lim0, P.nose1, () => P.laneD - half);

  // Paint only the open merge. On the downhill straight the outside
  // stripe follows the actual wall and blends into the track edge.
  const clearance = exit.long ? exit.downhillWidth(exit.merge) - exit.inset(exit.merge) : half;
  let opening = P.x0;
  while (opening < P.x1 && P.lat(opening) - clearance > roadEdge(opening)) opening++;
  pitLine(P.x0, opening, r => Math.max(roadEdge(r), P.lat(r) - clearance));
  if (exit.long) {
    pitLine(P.x0, P.x1, r => THREE.MathUtils.lerp(P.lat(r) + clearance, roadEdge(r),
      THREE.MathUtils.smoothstep(r, opening, P.x1)));
  } else {
    pitLine(P.x0, P.x1, r => exit.divider(r + 560) - .55 - .1 * THREE.MathUtils.smoothstep(r, opening, P.x1));
  }
  flush();
  return { run, gravel, verge, kerb: paint };
}
