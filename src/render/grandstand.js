// Grandstands with structure: stepped terraces in blocks split by stair aisles, plastic seats,
// a crowd of upright people strips (one per row, so rows overlap with parallax), vomitories,
// railings, a cantilever truss roof on back columns, fascia, ad boards and flags.
// A stand is built in its own frame: x along the track, y up, +z away from the track.
import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import * as VT from './venue_textures.js';
import * as DT from './detail.js';
import { foliageLight } from './nature.js';

// One set of venue materials per session (they are disposed with the world).
export function venueMats(bannerMap) {
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const m = {
    conc: std({ map: VT.concreteTex(), roughness: 0.92 }),
    steel: std({ metalness: 0.55, roughness: 0.45 }),
    paint: std({ roughness: 0.6 }),                                  // painted metal / plastic, colour from the vertices
    sheet: std({ map: VT.sheetTex(), roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
    clad: std({ map: VT.claddingTex(), roughness: 0.55, metalness: 0.1 }),
    glass: std({ map: VT.glazingTex(), roughness: 0.08, metalness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), // glazing lies a few centimetres off its wall: from across the circuit the depth buffer cannot tell them apart without help
    seat: std({ map: VT.seatTex(), roughness: 0.55 }),
    crowd: std({ map: VT.crowdStrips(), roughness: 1, alphaTest: 0.5, alphaToCoverage: true }),
    banner: std({ map: bannerMap ?? DT.banners(), roughness: 0.55 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), // lamps, LEDs
  };
  m.flag = flagMaterial();
  return m;
}
export function getVenue(root) {
  if (!root.userData.apexVenue) root.userData.apexVenue = { mats: venueMats(root.userData.barrierBannerMap) };
  return root.userData.apexVenue;
}
// Indoor surfaces (garage interiors): lit by their own strip lights, not by the sun, which would
// otherwise pour through the walls wherever the shadow map does not reach. Unlit material with
// a soft top-down shade worked out from the normals.
export function indoorMaterial() {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vIndoor;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 inN = normalize(mat3(modelMatrix) * normal);
      vIndoor = 0.56 + 0.3 * inN.y + 0.12 * abs(inN.x) + 0.06 * abs(inN.z);`);
    sh.fragmentShader = 'varying float vIndoor;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vIndoor;');
  };
  mat.customProgramCacheKey = () => 'apexindoor';
  return mat;
}
// shadow / AO flags per venue material, for Batch.flush
export const venueFlush = (mats) => (mat) => (mat === mats.crowd ? { cast: false, receive: true, noAO: true } : mat === mats.glow ? { cast: false, receive: false } : mat === mats.seat || mat === mats.banner ? { cast: false } : {});

// flags wave: aWave = (distance from the pole 0..1, phase)
export function flagMaterial() {
  const mat = new THREE.MeshStandardMaterial({ map: VT.flagAtlas(), side: THREE.DoubleSide, roughness: 0.8 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFolTime = foliageLight.uniforms.uFolTime;
    sh.vertexShader = 'uniform float uFolTime; attribute vec2 aWave;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float fw = aWave.x;
      transformed.z += sin(fw * 7.0 - uFolTime * 6.0 + aWave.y) * 0.17 * fw;
      transformed.y += (cos(fw * 5.0 - uFolTime * 4.3 + aWave.y) * 0.05 - fw * 0.22) * fw;`);
  };
  mat.customProgramCacheKey = () => 'apexflag';
  return mat;
}
// flags: [{ x, y, z, w, h, k }] poles' tops in the local frame; the cloth flies toward +x
export function flagMesh(flags, mat) {
  const pos = [], uv = [], nor = [], wave = [], idx = [], S = 6;
  flags.forEach((f, q) => {
    const o = pos.length / 3, u0 = (f.k % 8) / 8, ph = q * 1.7;
    for (let i = 0; i <= S; i++) for (const t of [0, 1]) {
      const a = i / S;
      pos.push(f.x + a * f.w, f.y - t * f.h, f.z); nor.push(0, 0.3, -1); uv.push(u0 + a / 8 * 0.98 + 0.001, 1 - t); wave.push(a, ph);
    }
    for (let i = 0; i < S; i++) { const a = o + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aWave', new THREE.Float32BufferAttribute(wave, 2)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat);
  mesh.onBeforeRender = (renderer) => foliageLight.update(renderer);
  mesh.userData.noAO = true;
  return mesh;
}

const SEAT_SETS = [['#c9ccd1', '#b3262c', '#c9ccd1', '#27477f'], ['#27477f', '#d8d9dc', '#27477f', '#d8d9dc'], ['#b3262c', '#d8d9dc', '#e0b82e', '#d8d9dc'], ['#3d6b4a', '#d8d9dc', '#3d6b4a', '#c9ccd1']];
const CONC = lin('#b4b7bb'), CONC_D = lin('#8b8f95'), CONC_L = lin('#c9ccd0'), STEEL = lin('#3a3f47'), STEEL_L = lin('#aab0b7'), DARK = lin('#101216'), YEL = lin('#d9b21a'), ROOF = lin('#e4e6e8'), ROOF_U = lin('#7d838b');

// spec: { len, rows, rowD, rowH, y0, covered, foot, accent, seats (index into SEAT_SETS), seed, fill }
export function buildStand(mats, spec) {
  const { len, rows = 16, rowD = 0.85, rowH = 0.48, y0 = 1.4, covered = true, foot = 3.5, seed = 1 } = spec;
  const accent = lin(spec.accent || '#b3262c'), accent2 = lin(spec.accent2 || '#e8e9eb');
  const seatCols = SEAT_SETS[(spec.seats ?? seed) % SEAT_SETS.length].map(lin);
  let s0 = seed * 7919 + 13;
  const R = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
  const B = new Batch(), L = len / 2, D = rows * rowD, y1 = y0 + rows * rowH;
  const g = new THREE.Group();
  const nB = Math.max(1, Math.round(len / 15)), aisle = 1.3, bl = (len - (nB + 1) * aisle) / nB;
  const blocks = []; // [xa, xb]
  for (let k = 0; k < nB; k++) { const xa = -L + aisle + k * (bl + aisle); blocks.push([xa, xa + bl]); }
  const aisles = []; // centres
  for (let k = 0; k <= nB; k++) aisles.push(-L + aisle / 2 + k * (bl + aisle));

  // ---- terraces, seats, crowd
  for (let r = 0; r < rows; r++) {
    const yr = y0 + r * rowH, z0 = r * rowD, z1 = z0 + rowD;
    const shade = covered ? 1 - 0.4 * Math.pow(r / rows, 1.3) : 1 - 0.08 * (r / rows);
    const cs = [CONC[0] * shade, CONC[1] * shade, CONC[2] * shade];
    B.quad(mats.conc, [-L, yr, z1], [L, yr, z1], [L, yr, z0], [-L, yr, z0], { uv: [0, 0, len / 4, rowD / 4], color: cs });
    blocks.forEach(([xa, xb], k) => {
      const sc = seatCols[(k + (r >= rows * 0.55 ? 1 : 0)) % seatCols.length], v0 = (r % 2) * 0.5;
      B.quad(mats.seat, [xb, yr, z1 - 0.02], [xa, yr, z1 - 0.02], [xa, yr + rowH, z1 - 0.02], [xb, yr + rowH, z1 - 0.02], { uv: [xb / 4, v0, xa / 4, v0 + 0.5], color: [sc[0] * shade, sc[1] * shade, sc[2] * shade] });
      if (spec.fill !== undefined && R() > spec.fill) return; // a thinly sold row
      const strip = Math.floor(R() * 4), off = Math.floor(R() * 32) * 0.5, flip = R() < 0.5, zc = z0 + 0.52, yb = yr + 0.4;
      const ua = (xa + off) / 16, ub = (xb + off) / 16, sh2 = shade * (0.92 + R() * 0.16);
      B.quad(mats.crowd, [xb, yb, zc], [xa, yb, zc], [xa, yb + 1.15, zc], [xb, yb + 1.15, zc], { uv: flip ? [ua, strip / 4 + 0.004, ub, (strip + 1) / 4 - 0.004] : [ub, strip / 4 + 0.004, ua, (strip + 1) / 4 - 0.004], color: [sh2, sh2, sh2], normal: [0, 0.45, -0.89] });
    });
    for (const ax of aisles) {
      B.quad(mats.conc, [ax + aisle / 2, yr, z1 - 0.01], [ax - aisle / 2, yr, z1 - 0.01], [ax - aisle / 2, yr + rowH, z1 - 0.01], [ax + aisle / 2, yr + rowH, z1 - 0.01], { uv: [0, 0, aisle / 4, rowH / 4], color: [CONC_D[0] * shade, CONC_D[1] * shade, CONC_D[2] * shade] });
      B.quad(mats.conc, [ax - aisle / 2, yr + 0.006, z0 + 0.09], [ax + aisle / 2, yr + 0.006, z0 + 0.09], [ax + aisle / 2, yr + 0.006, z0], [ax - aisle / 2, yr + 0.006, z0], { uv: [0, 0, 0.1, 0.02], color: [YEL[0] * shade, YEL[1] * shade, YEL[2] * shade] });
    }
  }
  // ---- shell: front wall with ad boards, sides, back
  const skip = spec.buriedFoot ? 'b' : '';
  B.box(mats.conc, len, y0 + foot, 0.3, 0, (y0 - foot) / 2, -0.15, { color: CONC_L, skip });
  B.quad(mats.banner, [L, 0.12, -0.315], [-L, 0.12, -0.315], [-L, y0 - 0.06, -0.315], [L, y0 - 0.06, -0.315], { uv: [0, 0, len / 56, 1] });
  B.box(mats.paint, len, 0.07, 0.34, 0, y0 - 0.02, -0.15, { color: accent });
  for (const sx of [-1, 1]) {
    const x = sx * L, a = [x, -foot, 0], b = [x, -foot, D + 0.4], c = [x, y1 + 1.15, D + 0.4], d = [x, y0 + 1.05, 0];
    if (sx > 0) B.quad(mats.conc, a, b, c, d, { uv: [0, 0, D / 4, (y1 + foot) / 4], color: CONC }); else B.quad(mats.conc, b, a, d, c, { uv: [0, 0, D / 4, (y1 + foot) / 4], color: CONC });
    if (sx > 0) B.quad(mats.conc, b, a, d, c, { uv: [0, 0, D / 4, (y1 + foot) / 4], color: CONC_D }); else B.quad(mats.conc, a, b, c, d, { uv: [0, 0, D / 4, (y1 + foot) / 4], color: CONC_D });
    B.beam(mats.steel, [x, y0 + 1.1, 0], [x, y1 + 1.2, D + 0.4], 0.07, { color: STEEL_L });
  }
  B.box(mats.clad, len, y1 + 1.2 + foot, 0.4, 0, (y1 + 1.2 - foot) / 2, D + 0.2, { color: accent2, uv: 0.25, skip });
  B.box(mats.paint, len + 0.1, 0.9, 0.44, 0, y1 * 0.62, D + 0.2, { color: accent });
  // front parapet rail and aisle handrails
  B.box(mats.steel, len, 0.06, 0.06, 0, y0 + 1.02, -0.2, { color: STEEL_L });
  B.box(mats.steel, len, 0.04, 0.04, 0, y0 + 0.55, -0.2, { color: STEEL_L });
  for (let x = -L; x <= L + 0.01; x += 2.6) B.box(mats.steel, 0.05, 1.05, 0.05, x, y0 + 0.52, -0.2, { color: STEEL_L, skip: 'b' });
  for (const ax of aisles.slice(1, -1)) {
    B.beam(mats.steel, [ax, y0 + 0.95, 0.4], [ax, y1 + 0.95 - rowH, D - 0.5], 0.05, { color: STEEL_L });
    for (let r = 0; r < rows; r += 4) B.box(mats.steel, 0.045, 0.95, 0.045, ax, y0 + r * rowH + 0.47, r * rowD + 0.45, { color: STEEL_L, skip: 'b' });
  }
  // vomitories: tunnel mouths in every other aisle
  if (rows >= 12) aisles.slice(1, -1).forEach((ax, k) => {
    if (k % 2) return;
    const r0 = 4, yv = y0 + r0 * rowH, zv = r0 * rowD + 0.2, dv = 3.9 * rowD, wv = aisle + 1.5;
    B.box(mats.conc, wv, 2.5, dv, ax, yv + 1.25, zv + dv / 2, { color: CONC_L, skip: 'b' });
    B.quad(mats.paint, [ax + aisle / 2 + 0.2, yv + 0.05, zv - 0.01], [ax - aisle / 2 - 0.2, yv + 0.05, zv - 0.01], [ax - aisle / 2 - 0.2, yv + 2.15, zv - 0.01], [ax + aisle / 2 + 0.2, yv + 2.15, zv - 0.01], { color: DARK });
    B.box(mats.steel, wv, 0.05, 0.05, ax, yv + 3.45, zv, { color: STEEL_L });
    for (const sx of [-1, 1]) B.box(mats.steel, 0.05, 0.95, 0.05, ax + sx * wv / 2, yv + 2.97, zv, { color: STEEL_L });
  });

  // ---- roof: back columns carry cantilever trusses, sheet on purlins
  const flags = [];
  if (covered) {
    const zb = D + 0.75, zf = -2.4, yb = y1 + 3.4, yf = yb + 0.085 * (zb - zf);
    const nT = Math.max(2, Math.round(len / 9));
    const top = (f) => [zb + (zf - zb) * f, yb + (yf - yb) * f], bot = (f) => [D + 0.6 + (zf + 0.4 - D - 0.6) * f, yb - 2.5 + (yf - 0.35 - yb + 2.5) * f];
    for (let k = 0; k <= nT; k++) {
      const x = -L + 0.5 + (k * (len - 1.0)) / nT;
      B.box(mats.steel, 0.4, yb + foot, 0.4, x, (yb - foot) / 2, D + 0.62, { color: STEEL, skip: 'tb' });
      B.beam(mats.steel, [x, yb, zb], [x, yf, zf], 0.17, { color: STEEL });
      B.beam(mats.steel, [x, yb - 2.5, D + 0.6], [x, yf - 0.35, zf + 0.4], 0.15, { color: STEEL });
      const P = 6;
      for (let i = 1; i < P; i++) {
        const f = i / P, t = top(f), b = bot(f), formB = (i + 1) / P, t2 = top(Math.min(1, formB));
        B.beam(mats.steel, [x, t[1], t[0]], [x, b[1], b[0]], 0.09, { color: STEEL });
        if (i < P - 1) B.beam(mats.steel, [x, b[1], b[0]], [x, t2[1], t2[0]], 0.08, { color: STEEL });
      }
      B.beam(mats.steel, [x, yb - 2.5, D + 0.6], [x, top(1 / P)[1], top(1 / P)[0]], 0.08, { color: STEEL });
      // floodlight bar under the front edge
      if (k % 2 === 0) { B.box(mats.paint, 1.3, 0.22, 0.3, x, yf - 0.55, zf + 0.9, { color: DARK }); B.quad(mats.glow, [x + 0.6, yf - 0.67, zf + 0.78], [x - 0.6, yf - 0.67, zf + 0.78], [x - 0.6, yf - 0.67, zf + 1.02], [x + 0.6, yf - 0.67, zf + 1.02], { color: [1.6, 1.55, 1.4] }); }
      if (spec.floodlights && k % 4 === 0) {
        B.box(mats.steel, .14, .75, .14, x, yf - .52, zf, { color: STEEL });
        B.box(mats.paint, 3.6, .9, .35, x, yf - 1, zf, { color: DARK, rx: -.55 });
        for (const dx of [-1.26, -.42, .42, 1.26]) {
          B.box(mats.glow, .74, .65, .08, x + dx, yf - 1.12, zf - .19, { color: [4.4, 4.2, 3.9], rx: -.55 });
        }
      }
      if (k % 2 === 1 || nT < 4) flags.push({ x, y: yf + 3.6, z: zf + 0.1, w: 2.2, h: 1.35, k: k + seed });
      if (k % 2 === 1 || nT < 4) B.tube(mats.steel, [x, yf, zf + 0.1], [x, yf + 3.7, zf + 0.1], 0.045, 5, { color: STEEL_L });
    }
    const xr = L + 1.2;
    B.quad(mats.sheet, [-xr, yb + 0.12, zb + 0.7], [xr, yb + 0.12, zb + 0.7], [xr, yf + 0.12, zf - 0.35], [-xr, yf + 0.12, zf - 0.35], { uv: [0, 0, (xr * 2) / 4, (zb - zf + 1) / 4], color: ROOF });
    B.quad(mats.sheet, [xr, yb + 0.06, zb + 0.7], [-xr, yb + 0.06, zb + 0.7], [-xr, yf + 0.06, zf - 0.35], [xr, yf + 0.06, zf - 0.35], { uv: [0, 0, (xr * 2) / 4, (zb - zf + 1) / 4], color: ROOF_U });
    for (let i = 0; i <= 5; i++) { const t = top(i / 5); B.box(mats.steel, len + 1.6, 0.12, 0.12, 0, t[1] - 0.02, t[0], { color: STEEL }); }
    // seen from above: translucent rooflight strips over every other bay, a gutter along the back
    for (let k = 0; k < nT; k += 2) {
      const xa = -L + 0.5 + ((k + 0.25) * (len - 1.0)) / nT, xb = -L + 0.5 + ((k + 0.75) * (len - 1.0)) / nT, t0 = top(0.12), t1 = top(0.82);
      B.quad(mats.paint, [xa, t0[1] + 0.16, t0[0]], [xb, t0[1] + 0.16, t0[0]], [xb, t1[1] + 0.16, t1[0]], [xa, t1[1] + 0.16, t1[0]], { color: lin('#9fb3bf') });
    }
    B.box(mats.paint, xr * 2, 0.16, 0.5, 0, yb + 0.18, zb + 0.45, { color: lin('#8d9299') });
    B.box(mats.paint, xr * 2 + 0.1, 0.6, 0.16, 0, yf - 0.12, zf - 0.4, { color: accent });
    B.box(mats.paint, xr * 2 + 0.1, 0.14, 0.18, 0, yf + 0.2, zf - 0.4, { color: accent2 });
    B.box(mats.paint, xr * 2 + 0.1, 0.5, 0.16, 0, yb - 0.1, zb + 0.74, { color: accent2 });
    for (const sx of [-1, 1]) B.beam(mats.paint, [sx * xr, yb - 0.1, zb + 0.7], [sx * xr, yf - 0.1, zf - 0.35], 0.14, { color: accent2, t2: 0.5 });
  } else if (!spec.customRoof) {
    // open stand: flag poles and lighting masts along the back
    const nP = Math.max(2, Math.round(len / 22));
    for (let k = 0; k <= nP; k++) {
      const x = -L + 1 + (k * (len - 2)) / nP;
      B.tube(mats.steel, [x, y1 + 1.2, D + 0.2], [x, y1 + 6.4, D + 0.2], 0.06, 5, { color: STEEL_L });
      flags.push({ x, y: y1 + 6.3, z: D + 0.2, w: 2.4, h: 1.45, k: k + seed });
    }
    B.box(mats.steel, len, 0.06, 0.06, 0, y1 + 2.25, D + 0.05, { color: STEEL_L });
    for (let x = -L; x <= L + 0.01; x += 2.6) B.box(mats.steel, 0.05, 1.1, 0.05, x, y1 + 1.72, D + 0.05, { color: STEEL_L, skip: 'b' });
  }
  B.flush(g, venueFlush(mats));
  if (flags.length) g.add(flagMesh(flags, mats.flag));
  return g;
}

// Finds the plain stands world.js built (a raked plane with the crowd texture) and puts a
// structured stand in each one's place.
export class StandBatch {
  constructor(T) { this.T = T; }
  adopt(root) {
    const olds = root.children.filter((o) => o.isGroup && o.children.some((m) => m.isMesh && m.material?.map?.userData?.apexCrowd));
    if (!olds.length) return;
    const { mats, floodlights } = getVenue(root);
    olds.forEach((old, k) => {
      const deck = old.children.find((m) => m.material?.map?.userData?.apexCrowd);
      const p = deck.geometry.attributes.position.array;
      const len = Math.abs(p[3] - p[0]), y0 = p[1], y1 = p[7], out = Math.sign(p[8]) || 1, depth = Math.abs(p[8]);
      const rows = Math.max(6, Math.round(depth / 0.85));
      const st = buildStand(mats, { len, rows, rowD: depth / rows, rowH: (y1 - y0) / rows, y0, covered: true, floodlights, foot: this.T.def.stands ? 8 : 3.5, seed: k + 1, accent: ['#b3262c', '#1f4a8c', '#b3262c', '#2c6e49'][k % 4] });
      const holder = new THREE.Group();
      holder.position.copy(old.position); holder.quaternion.copy(old.quaternion);
      if (out < 0) st.rotation.y = Math.PI;
      holder.add(st);
      holder.userData.apexStand = { len };
      root.add(holder);
      root.remove(old);
      old.traverse((m) => { if (m.geometry) m.geometry.dispose(); });
    });
  }
}
