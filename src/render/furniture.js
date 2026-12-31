// The furniture of a race venue, placed by rule around any circuit: marshal posts with light
// panels, camera towers, giant screens, advertising hoardings, spectator enclosures behind the
// fences, floodlight masts, service vehicles and marquees. Also dresses the start gantry and the
// sponsor bridge that world.js builds as plain boxes. Batched per lap sector for culling.
import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import { getVenue, venueFlush } from './grandstand.js';
import { addPerson } from './figures.js';
import { screenTex } from './venue_textures.js';

const STEEL = lin('#3a3f47'), STEEL_L = lin('#b4bac1'), DARK = lin('#111317'), WHITE = lin('#e9eaec'), ORANGE = lin('#e2601c'), RED = lin('#c8102e'), CONC = lin('#b4b7bb');

// open lattice mast: four chords and zig-zag bracing
export function lattice(B, mat, cx, cz, w, y0, y1, col, step = 1.6, t = 0.11) {
  const h = w / 2, n = Math.max(1, Math.round((y1 - y0) / step)), dy = (y1 - y0) / n;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(mat, t, y1 - y0, t, cx + sx * h, (y0 + y1) / 2, cz + sz * h, { color: col, skip: 'tb' });
  const c = [[-h, -h], [h, -h], [h, h], [-h, h]];
  for (let k = 0; k < n; k++) for (let f = 0; f < 4; f++) {
    const a = c[f], b = c[(f + 1) % 4], ya = y0 + k * dy, yb = ya + dy, flip = (k + f) % 2;
    B.beam(mat, [cx + a[0], flip ? yb : ya, cz + a[1]], [cx + b[0], flip ? ya : yb, cz + b[1]], t * 0.6, { color: col });
    B.beam(mat, [cx + a[0], yb, cz + a[1]], [cx + b[0], yb, cz + b[1]], t * 0.6, { color: col });
  }
}
// box truss spanning along z between z0 and z1, centred on x, between heights y0 and y1
export function trussZ(B, mat, x, w, y0, y1, z0, z1, col, step = 1.7, t = 0.12) {
  const h = w / 2, n = Math.max(1, Math.round(Math.abs(z1 - z0) / step)), dz = (z1 - z0) / n, zm = (z0 + z1) / 2, L = Math.abs(z1 - z0);
  for (const sx of [-h, h]) for (const y of [y0, y1]) B.box(mat, t, t, L, x + sx, y, zm, { color: col });
  for (let k = 0; k <= n; k++) {
    const z = z0 + k * dz;
    for (const sx of [-h, h]) B.box(mat, t * 0.6, y1 - y0, t * 0.6, x + sx, (y0 + y1) / 2, z, { color: col, skip: 'tb' });
    B.box(mat, w, t * 0.6, t * 0.6, x, y1, z, { color: col }); B.box(mat, w, t * 0.6, t * 0.6, x, y0, z, { color: col });
    if (k < n) for (const sx of [-h, h]) B.beam(mat, [x + sx, k % 2 ? y1 : y0, z], [x + sx, k % 2 ? y0 : y1, z + dz], t * 0.55, { color: col });
  }
}

function dressGantry(root, T, mats) {
  const g = root.children.find((o) => o.isGroup && o.userData.lamps);
  if (!g) return;
  for (const m of g.children) if (m.isMesh && m.geometry.type === 'BoxGeometry' && (m.geometry.parameters.height === 9 || m.geometry.parameters.height === 1.6)) m.visible = false;
  const B = new Batch(), zt = T.width / 2 + 2.6;
  const [left, right] = T.id === 'aerodrome' ? [-T.wallL[0] - 1.4, T.pit.wallD + .7]
    : (T.id === 'santerno' || T.id === 'monza' || T.id === 'suzuka') ? [-T.wallL[0] - 1.4, T.pit.wallD] : [-zt, zt];
  for (const z of [left, right]) {
    lattice(B, mats.steel, 0, z, 1.2, 0, 9.5, STEEL);
    B.box(mats.conc, 1.9, 0.5, 1.9, 0, 0.25, z, { color: CONC, skip: 'b' });
    B.box(mats.glow, 0.24, 0.24, 0.24, 0, 9.75, z, { color: [2.4, 1.3, 0.2] });
  }
  trussZ(B, mats.steel, 0, 1.2, 7.55, 9.25, left, right, STEEL);
  // light panel behind the five lamp pods, sponsor boards along the rest of the span
  B.box(mats.paint, 0.14, 2.2, 6.7, -0.28, 8.0, 0, { color: DARK });
  B.box(mats.paint, 0.2, 0.12, 6.9, -0.3, 9.16, 0, { color: lin('#d9dcdf') });
  for (const z of [left, right]) {
    const s = Math.sign(z), za = s * 3.5, zb = z - s * 0.7, z0 = Math.min(za, zb), z1 = Math.max(za, zb);
    B.quad(mats.banner, [-0.64, 7.7, z0], [-0.64, 7.7, z1], [-0.64, 9.1, z1], [-0.64, 9.1, z0], { uv: [s * 0.1 + 0.25, 0, s * 0.1 + 0.25 + (z1 - z0) / 56, 1] });
  }
  B.quad(mats.banner, [0.64, 7.7, right - 0.7], [0.64, 7.7, left + 0.7], [0.64, 9.1, left + 0.7], [0.64, 9.1, right - 0.7], { uv: [0.5, 0, 0.5 + (right - left - 1.4) / 56, 1] });
  B.flush(g, venueFlush(mats));
}

function dressBridge(root, T, mats) {
  const g = root.children.find((o) => o.isGroup && o.children.some((m) => m.isMesh && Array.isArray(m.material) && m.geometry.type === 'BoxGeometry'));
  if (!g || g.userData.lamps) return;
  const board = g.children.find((m) => Array.isArray(m.material));
  const span = board.geometry.parameters.width || board.geometry.parameters.depth;
  for (const m of g.children) if (m !== board && m.isMesh) m.visible = false;
  const B = new Batch(), zt = span / 2 + 0.6;
  for (const s of [-1, 1]) {
    lattice(B, mats.steel, 0, s * zt, 2.2, -2, 10.4, STEEL, 2.0, 0.16);
    B.box(mats.conc, 3.2, 3, 3.2, 0, -1.0, s * zt, { color: CONC });
  }
  trussZ(B, mats.steel, 0, 2.5, 7.0, 10.1, -zt, zt, STEEL, 2.4, 0.15);
  B.box(mats.paint, 2.3, 0.14, span, 0, 7.12, 0, { color: lin('#8d9299') });
  B.flush(g, venueFlush(mats));
}

export function buildFurniture(root, T, ctx) {
  const mats = getVenue(root).mats;
  dressGantry(root, T, mats);
  dressBridge(root, T, mats);
  const N = T.N, P = T.pit, w2 = T.width / 2, L = T.length;
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex(), toneMapped: false, color: 0xd8d8d8 });
  const CH = 5, batches = [...Array(CH)].map(() => new Batch());
  const idxAt = (m) => Math.round((((m % L) + L) % L) / T.ds) % N;
  const inPit = (i, side) => P && P.zone[i] && side === P.side;
  const wallAt = (i, side) => (side === 1 ? T.wallL[i] : T.wallR[i]);
  const m4 = new THREE.Matrix4();
  // frame for something on `side` at lateral distance d beyond the centre line: x along the track, +z toward the track
  const place = (i, side, d, yaw = 0) => {
    if (T.edges?.[side].open?.[i]) return null;
    const x = T.x[i] + T.nx[i] * side * d, y = T.y[i] + T.ny[i] * side * d;
    const nr = ctx.nearest(x, y);
    const j = nr.i, lat = (x - T.x[j]) * T.nx[j] + (y - T.y[j]) * T.ny[j];
    if (nr.dist < (lat > 0 ? T.wallL[j] : T.wallR[j]) + 0.8) return null; // would stand on another part of the track
    const gy = (ctx.height && ctx.height(x, -y)) ?? T.h[i] - 0.45;
    if (ctx.blocked(x, gy, -y, 3)) return null;
    const B = batches[Math.min(CH - 1, Math.floor((i / N) * CH))];
    B.setFrame(m4.makeRotationY(Math.atan2(T.ty[i], T.tx[i]) + (side === 1 ? 0 : Math.PI) + yaw).setPosition(x, Math.max(gy, T.h[i] - 1.2), -y));
    return B;
  };
  const sideOut = (i) => { let k = 0; for (let q = -12; q <= 12; q += 4) k += T.kappa[(i + q + N) % N]; return Math.abs(k) < 1e-3 ? (i % 2 ? 1 : -1) : -Math.sign(k); }; // outside of the corner
  const cornering = (i) => { let k = 0; for (let q = -8; q <= 8; q += 4) k += Math.abs(T.kappa[(i + q + N) % N]); return k / 5; };

  // ---- marshal posts: a sheltered platform behind the barrier, a light panel facing the cars, a marshal
  const nPost = Math.max(6, Math.round(L / 230));
  for (let k = 0; k < nPost; k++) {
    const i = idxAt((k + 0.35) * (L / nPost)), side = sideOut(i);
    if (inPit(i, side)) continue;
    const B = place(i, side, wallAt(i, side) + 2.1);
    if (!B) continue;
    B.box(mats.conc, 3.2, 0.9, 2.4, 0, 0.45, 0, { color: CONC, skip: 'b' });
    for (const [sx, sz] of [[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.1], [1.5, 1.1]]) B.box(mats.steel, 0.08, 2.4, 0.08, sx, 2.1, sz, { color: STEEL_L, skip: 'tb' });
    B.box(mats.paint, 3.4, 0.1, 2.7, 0, 3.32, 0, { color: ORANGE });
    B.box(mats.paint, 3.1, 1.15, 0.06, 0, 1.5, -1.12, { color: ORANGE });
    B.box(mats.paint, 0.06, 1.15, 2.2, -1.52, 1.5, 0, { color: WHITE });
    B.box(mats.steel, 3.1, 0.05, 0.05, 0, 1.95, 1.12, { color: STEEL_L });
    addPerson(B, mats.paint, k % 3 === 0 ? 'flag' : k % 3 === 1 ? 'idle' : 'hips', 0.4, 0.9, 0.5, 0, { suit: '#e2601c', lid: '#f1f1ef' });
    if (k % 2) addPerson(B, mats.paint, 'idle', -0.7, 0.9, 0.1, 0.5, { suit: '#e2601c', lid: '#e2601c' });
    if (k % 3 === 0) B.quad(mats.paint, [0.92, 2.42, 0.9], [1.5, 2.42, 0.9], [1.5, 2.86, 0.9], [0.92, 2.86, 0.9], { color: lin('#f2c200') }); // the flag in hand
    B.tube(mats.paint, [1.2, 0.9, -0.8], [1.2, 1.45, -0.8], 0.09, 6, { color: RED });
    // light panel on a post at the upstream corner, facing the oncoming cars
    const up = side === 1 ? -1 : 1; // local x of "upstream"
    B.tube(mats.steel, [up * 2.2, 0, 1.4], [up * 2.2, 3.4, 1.4], 0.05, 5, { color: STEEL });
    B.box(mats.paint, 0.14, 0.9, 0.9, up * 2.2, 3.0, 1.4, { color: DARK });
    const px = up * 2.2 + up * 0.075, gcol = k % 4 === 1 ? [2.4, 1.9, 0.1] : [0.15, 2.2, 0.5];
    if (up < 0) B.quad(mats.glow, [px, 2.66, 1.06], [px, 2.66, 1.74], [px, 3.34, 1.74], [px, 3.34, 1.06], { color: gcol });
    else B.quad(mats.glow, [px, 2.66, 1.74], [px, 2.66, 1.06], [px, 3.34, 1.06], [px, 3.34, 1.74], { color: gcol });
  }

  // ---- camera towers: scaffold with a platform, camera and operator; a service van at some
  const nCam = Math.max(5, Math.round(L / 520));
  for (let k = 0; k < nCam; k++) {
    const i = idxAt((k + 0.8) * (L / nCam) + 60), side = sideOut(i);
    if (inPit(i, side)) continue;
    const B = place(i, side, wallAt(i, side) + 3.6);
    if (!B) continue;
    lattice(B, mats.steel, 0, 0, 2.0, 0, 5.2, STEEL_L, 1.75, 0.07);
    B.box(mats.paint, 2.5, 0.1, 2.5, 0, 5.25, 0, { color: lin('#6a4a2c') });
    for (const [a, b] of [[[-1.2, -1.2], [1.2, -1.2]], [[1.2, -1.2], [1.2, 1.2]], [[1.2, 1.2], [-1.2, 1.2]], [[-1.2, 1.2], [-1.2, -1.2]]]) { B.beam(mats.steel, [a[0], 6.3, a[1]], [b[0], 6.3, b[1]], 0.05, { color: STEEL_L }); B.beam(mats.steel, [a[0], 5.8, a[1]], [b[0], 5.8, b[1]], 0.04, { color: STEEL_L }); }
    for (const [sx, sz] of [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]]) B.box(mats.steel, 0.05, 1.05, 0.05, sx, 5.8, sz, { color: STEEL_L });
    B.tube(mats.steel, [0.2, 5.3, 0.6], [0.2, 6.5, 0.6], 0.04, 5, { color: DARK });
    B.box(mats.paint, 0.3, 0.3, 0.75, 0.2, 6.65, 0.75, { color: DARK });
    B.tube(mats.paint, [0.2, 6.65, 1.1], [0.2, 6.65, 1.45], 0.11, 7, { color: DARK });
    addPerson(B, mats.paint, 'stand', 0.2, 5.3, 0.1, 0, { suit: '#2b2f36', lid: '#c8102e' });
    if (k % 2 === 0) { // a broadcast van parked behind
      B.box(mats.paint, 5.2, 2.2, 2.1, 0.5, 1.45, -3.6, { color: WHITE }); B.box(mats.paint, 5.22, 0.35, 2.12, 0.5, 1.2, -3.6, { color: RED, skip: 'tb' });
      B.box(mats.glass, 1.2, 0.8, 2.0, 2.52, 1.9, -3.6, { uv: 0.05, v0: 0.5 });
      for (const wx of [-1.2, 2.1]) for (const wz of [-4.55, -2.65]) B.tube(mats.paint, [wx, 0.36, wz - 0.1], [wx, 0.36, wz + 0.1], 0.36, 10, { color: DARK });
      B.tube(mats.steel, [-1.4, 2.55, -3.6], [-1.4, 5.6, -3.6], 0.04, 5, { color: STEEL_L });
    }
  }

  // ---- giant screens: one for every grandstand, across the track where there is room, else beside it
  const stands = root.children.filter((o) => o.userData.apexStand);
  stands.forEach((st, k) => {
    const nr = ctx.nearest(st.position.x, -st.position.z, 4);
    if (nr.i < 0) return;
    const lat = (st.position.x - T.x[nr.i]) * T.nx[nr.i] + (-st.position.z - T.y[nr.i]) * T.ny[nr.i], sideS = lat > 0 ? 1 : -1;
    let B = null, i = nr.i;
    if (!inPit(i, -sideS)) B = place(i, -sideS, wallAt(i, -sideS) + 5.5);
    if (!B) { i = (nr.i + Math.round((st.userData.apexStand.len / 2 + 16) / T.ds)) % N; B = inPit(i, sideS) ? null : place(i, sideS, wallAt(i, sideS) + 6, sideS === 1 ? 0.6 : -0.6); }
    if (!B) return;
    if (ctx.clear) {
      const sx = m4.elements[12], sy = -m4.elements[14];
      const fx = m4.elements[8], fy = -m4.elements[10];
      ctx.clear.push({ x: sx, y: sy, r: 12 }, { x: sx + fx * 6, y: sy + fy * 6, r: 11 });
    }
    const W = 10.5, H = 5.9, y0 = 4.2;
    for (const sx of [-W / 2 + 0.6, W / 2 - 0.6]) lattice(B, mats.steel, sx, -0.9, 1.1, 0, y0 + H, STEEL, 1.8, 0.09);
    B.box(mats.paint, W + 0.5, H + 0.5, 0.5, 0, y0 + H / 2, -0.2, { color: DARK });
    B.quad(screenMat, [-W / 2, y0, 0.06], [W / 2, y0, 0.06], [W / 2, y0 + H, 0.06], [-W / 2, y0 + H, 0.06]);
    B.quad(mats.banner, [-W / 2, y0 - 1.3, 0.06], [W / 2, y0 - 1.3, 0.06], [W / 2, y0 - 0.25, 0.06], [-W / 2, y0 - 0.25, 0.06], { uv: [(k * 3 + 1) / 16, 0, (k * 3 + 3) / 16, 1] });
  });

  // ---- advertising hoardings on posts behind the fence, on the straighter stretches
  // ---- and spectator enclosures behind a banner fence on the outside of corners
  const R = (() => { let s = 4711 + N; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const step = Math.max(1, Math.round(4 / T.ds));
  let hoardCool = 0, encl = 0;
  if (!T.edges) for (let i = 0; i < N; i += step) {
    const curv = cornering(i), m = i * T.ds;
    hoardCool -= step * T.ds;
    if (curv < 1 / 900 && hoardCool <= 0 && R() < 0.5) {
      const side = R() < 0.5 ? 1 : -1;
      if (!inPit(i, side)) {
        const B = place(i, side, wallAt(i, side) + 4.6 + R() * 2);
        if (B) {
          const W = 13, k = Math.floor(R() * 14);
          for (const sx of [-W / 2 + 0.8, 0, W / 2 - 0.8]) { B.box(mats.steel, 0.16, 5.6, 0.16, sx, 2.8, -0.25, { color: STEEL, skip: 'tb' }); B.beam(mats.steel, [sx, 0, -2.2], [sx, 4.4, -0.3], 0.1, { color: STEEL }); }
          B.box(mats.paint, W + 0.3, 3.5, 0.18, 0, 4.05, -0.1, { color: lin('#2a2d33') });
          B.quad(mats.banner, [-W / 2, 2.45, 0.0], [W / 2, 2.45, 0.0], [W / 2, 5.65, 0.0], [-W / 2, 5.65, 0.0], { uv: [k / 16, 0, (k + 2) / 16, 1] });
          hoardCool = 150 + R() * 200;
        }
      }
    }
    // enclosures: runs of fans along the fence where the cars slow down
    if (encl > 0 || (curv > 1 / 260 && R() < 0.2)) {
      if (encl <= 0) encl = 10 + Math.floor(R() * 14);
      encl--;
      const side = sideOut(i);
      if (inPit(i, side)) continue;
      const j = (i + step) % N;
      const d = wallAt(i, side) + 6.5, d2 = wallAt(j, side) + 6.5;
      const p0 = [T.x[i] + T.nx[i] * side * d, T.y[i] + T.ny[i] * side * d], p1 = [T.x[j] + T.nx[j] * side * d2, T.y[j] + T.ny[j] * side * d2];
      const nr = ctx.nearest(p0[0], p0[1]);
      const lat = (p0[0] - T.x[nr.i]) * T.nx[nr.i] + (p0[1] - T.y[nr.i]) * T.ny[nr.i];
      if (nr.dist < (lat > 0 ? T.wallL[nr.i] : T.wallR[nr.i]) + 4) continue;
      const h0 = (ctx.height && ctx.height(p0[0], -p0[1])) ?? T.h[i] - 0.45, h1 = (ctx.height && ctx.height(p1[0], -p1[1])) ?? T.h[j] - 0.45;
      if (ctx.blocked(p0[0], h0, -p0[1], 4)) continue;
      const B = batches[Math.min(CH - 1, Math.floor((i / N) * CH))].setFrame(null);
      // quads face the track: order the two ends so the normal points inward
      const a = side === 1 ? p0 : p1, b = side === 1 ? p1 : p0, ha = side === 1 ? h0 : h1, hb = side === 1 ? h1 : h0;
      const seg = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), u0 = (m / 56) % 1;
      B.quad(mats.banner, [a[0], ha - 0.1, -a[1]], [b[0], hb - 0.1, -b[1]], [b[0], hb + 1.05, -b[1]], [a[0], ha + 1.05, -a[1]], { uv: [u0, 0, u0 + seg / 56, 1] });
      const ox = T.nx[i] * side, oy = T.ny[i] * side; // outward
      for (let row = 0; row < 3; row++) {
        const o = 0.5 + row * 0.75, yb = 0.62 + row * 0.42, strip = (Math.floor(m / 4) + row) % 4, uo = ((m * 0.37 + row * 3.3) % 16) / 16;
        const sh = 0.95 - row * 0.07;
        B.quad(mats.crowd, [a[0] + ox * o, ha + yb, -(a[1] + oy * o)], [b[0] + ox * o, hb + yb, -(b[1] + oy * o)], [b[0] + ox * o, hb + yb + 1.15, -(b[1] + oy * o)], [a[0] + ox * o, ha + yb + 1.15, -(a[1] + oy * o)], { uv: [uo, strip / 4 + 0.004, uo + seg / 16, (strip + 1) / 4 - 0.004], color: [sh, sh, sh], normal: [-ox * 0.8, 0.6, oy * 0.8] });
      }
      // the bank they stand on
      const o2 = 3.2;
      B.quad(mats.conc, [a[0], ha + 0.5, -a[1]], [b[0], hb + 0.5, -b[1]], [b[0] + ox * o2, hb + 1.9, -(b[1] + oy * o2)], [a[0] + ox * o2, ha + 1.9, -(a[1] + oy * o2)], { color: lin('#5d6a48'), uv: [0, 0, seg / 4, 1] });
    }
  }

  // ---- floodlight masts along the pit straight (outside the circuit, clear of the stands;
  // skip circuits with dedicated lighting)
  if (P && !T.edges && T.id !== 'ardennes' && !root.userData.lightPosts) for (let k = 0; k < 6; k++) {
    const i = idxAt(P.e0 + 40 + k * ((P.x1 - P.e0 - 80) / 5)), side = P.side;
    const B = place(i, side, wallAt(i, side) + 3.5);
    if (!B) continue;
    B.tube(mats.steel, [0, 0, 0], [0, 21, 0], 0.26, 8, { color: STEEL_L, r1: 0.12 });
    B.box(mats.paint, 3.6, 1.6, 0.3, 0, 21.4, 0.1, { color: DARK, rx: 0.5 });
    for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) B.box(mats.glow, 0.6, 0.5, 0.08, -1.2 + a * 0.8, 21.15 + b * 0.62, 0.45 - b * 0.32, { color: [1.9, 1.85, 1.6], rx: 0.5 });
  }
  for (const B of batches) { B.setFrame(null); B.flush(root, (mat) => (mat === screenMat ? { cast: false, receive: false } : venueFlush(mats)(mat))); }
}
