// Trackside scenery pass. world.js lays out the circuit and places trees and stands;
// this module (called from buildPitLane, straight after the world is built) turns them into
// finished scenery: lit, volumetric trees with level of detail and undergrowth along the fences,
// structured grandstands with a crowd, and the furniture of a race venue (marshal posts, camera
// towers, big screens, floodlights, hoardings). Sim (x, y, h) maps to three (x, h, -y).
import * as THREE from 'three';
import { treeGeometry, foliageMaterial, foliageLight } from './nature.js';
import { treeAtlas, bushAtlas, rng } from './scenery_textures.js';
import { StandBatch, getVenue } from './grandstand.js';
import { buildPaddock } from './pitbuilding.js';
import { buildFurniture } from './furniture.js';
import { cfg } from '../options.js';

// Detail follows the graphics preset chosen for the session (?q= in test links):
//   near: metres from the centre line inside which trees get the full card volume and cast shadows
//   lines / scrub: share of the extra tree belt and of the undergrowth that is planted
const QUALITY = { low: { near: 55, lines: 0.45, scrub: 0.4 }, med: { near: 80, lines: 0.8, scrub: 0.8 }, high: { near: 105, lines: 1, scrub: 1 } };
const CAST_TREES = 50; // only trees this close to the road can throw a shadow onto it
function sceneryQuality() {
  let q = null;
  try { q = new URLSearchParams(location.search).get('q') || cfg.get('quality'); } catch (e) { /* defaults */ }
  return QUALITY[q] || QUALITY.high;
}

// nearest centre-line sample to a point (sim coords), via a coarse grid
export function nearestFn(T) {
  const cell = 40, map = new Map(), key = (a, b) => a * 100003 + b;
  for (let i = 0; i < T.N; i += 3) {
    const k = key(Math.floor(T.x[i] / cell), Math.floor(T.y[i] / cell));
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  }
  return (x, y, reach = 2) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    let best = 1e18, bi = -1;
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) {
      const arr = map.get(key(cx + a, cy + b));
      if (arr) for (const i of arr) { const d = (x - T.x[i]) ** 2 + (y - T.y[i]) ** 2; if (d < best) { best = d; bi = i; } }
    }
    return { i: bi, dist: bi < 0 ? 1e9 : Math.sqrt(best) };
  };
}

// Height of world.js's terrain grid at a three-space (x, z), read back from its mesh. Returns
// null when the terrain cannot be recognised (callers then fall back to the road height).
function terrainSampler(root) {
  let mesh = null;
  for (const o of root.children) {
    const m = o.userData?.apexTerrain ? o.children[0] : o;
    if (!m || !m.isMesh || m.isInstancedMesh || !m.geometry.index || !m.geometry.attributes.color || !m.material.vertexColors) continue;
    if (m.geometry.attributes.position.count > 20000 && (!mesh || m.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = m;
  }
  if (!mesh) return null;
  const p = mesh.geometry.attributes.position.array, n = p.length / 3;
  const sx = p[3] - p[0];
  if (!(sx > 0.5)) return null;
  let nx = 1;
  while (nx < n && p[nx * 3] > p[(nx - 1) * 3]) nx++;
  const ny = n / nx;
  if (!Number.isInteger(ny) || ny < 2) return null;
  const x0 = p[0], z0 = p[2], sz = p[nx * 3 + 2] - p[2];
  if (!(Math.abs(sz) > 0.5)) return null;
  return (x, z) => {
    const fx = (x - x0) / sx, fz = (z - z0) / sz;
    if (!(fx >= 0 && fz >= 0 && fx < nx - 1 && fz < ny - 1)) return null;
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, a = (iz * nx + ix) * 3 + 1;
    const h00 = p[a], h10 = p[a + 3], h01 = p[a + nx * 3], h11 = p[a + nx * 3 + 3];
    return h00 + (h10 - h00) * u + (h01 - h00) * v + (h00 - h10 - h01 + h11) * u * v;
  };
}

// oriented footprints of the structures already standing under root (stands, bridges, buildings)
function footprints(groups) {
  const out = [], tmp = new THREE.Box3(), rel = new THREE.Matrix4();
  for (const g of groups) {
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), box = new THREE.Box3();
    if (g.userData.footprint) box.copy(g.userData.footprint);
    g.traverse((m) => {
      if (!m.isMesh) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(tmp.copy(m.geometry.boundingBox).applyMatrix4(rel.multiplyMatrices(inv, m.matrixWorld)));
    });
    if (!box.isEmpty()) out.push({ inv, box });
  }
  const v = new THREE.Vector3();
  return (x, y, z, pad = 3) => {
    for (const f of out) {
      v.set(x, y, z).applyMatrix4(f.inv);
      if (v.x > f.box.min.x - pad && v.x < f.box.max.x + pad && v.z > f.box.min.z - pad && v.z < f.box.max.z + pad) return true;
    }
    return false;
  };
}

// Extra trees in the belt just behind the fences: world.js keeps its trees well back and leaves
// big clearings, so on wooded circuits the track would run through open grass. These close the
// woods in around the road (and line the desert straights with palms).
function treeLines(T, ctx, kinds) {
  const sc = T.def.scenery;
  const dens = { waldring: 0.88, ardennes: 0.85, forest: 0.75, alpine: 0.55, med: 0.42, catalan: 0.42, desert: 0, sakhir: 0 }[sc] ?? 0.4;
  const out = Object.fromEntries(kinds.map((k) => [k, []]));
  const R = rng(31337 + T.N), N = T.N;
  const vn = (x, y) => { // smooth value noise for glades
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u + (h(xi, yi + 1) - h(xi, yi)) * v + (h(xi, yi) - h(xi + 1, yi) - h(xi, yi + 1) + h(xi + 1, yi + 1)) * u * v;
  };
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (x, y, kind, s) => {
    if (ctx.woodland && !ctx.woodland(x, y)) return;
    const nr = ctx.nearest(x, y);
    const j = nr.i; if (j < 0) return;
    const lat = (x - T.x[j]) * T.nx[j] + (y - T.y[j]) * T.ny[j];
    if (nr.dist < (lat > 0 ? T.wallL[j] : T.wallR[j]) + 6.5) return;
    const gy = (ctx.height && ctx.height(x, -y)) ?? T.h[j] - 0.45;
    if (ctx.blocked(x, gy, -y, 6)) return;
    const v = 0.8 + R() * 0.36;
    out[kind].push({ d: nr.dist, m: new THREE.Matrix4().compose(new THREE.Vector3(x, gy - 0.25, -y), q.setFromEuler(e.set(0, R() * Math.PI, 0)), new THREE.Vector3(s, s * (0.9 + R() * 0.22), s)), c: new THREE.Color(v, v * (0.96 + R() * 0.08), v * 0.94) });
  };
  const step = Math.max(1, Math.round(5 / T.ds));
  if (sc === 'desert' || sc === 'sakhir') { // palm avenues along the straights
    const kind = kinds[0];
    const avenues = T.def.palms;
    for (let i = 0; i < N; i += Math.round((avenues ? 23 : 16) / T.ds)) {
      if (avenues && !avenues.some(([a, b]) => i * T.ds >= a && i * T.ds <= b)) continue;
      let k = 0; for (let a = -10; a <= 10; a += 5) k += Math.abs(T.kappa[(i + a + N) % N]);
      if (k / 5 > 1 / 700) continue;
      for (const side of [1, -1]) { const d = side * ((side === 1 ? T.wallL[i] : T.wallR[i]) + (avenues ? 13 : 7)); add(T.x[i] + T.nx[i] * d, T.y[i] + T.ny[i] * d, kind, 0.85 + R() * 0.3); }
    }
    return out;
  }
  for (let i = 0; i < N; i += step) for (const side of [1, -1]) {
    const wall = side === 1 ? T.wallL[i] : T.wallR[i];
    for (let rep = 0; rep < 3; rep++) {
      if (R() > dens * ctx.q.lines) continue;
      const d = side * (wall + 8.5 + Math.pow(R(), 1.25) * 62), along = (R() - 0.5) * T.ds * step;
      const x = T.x[i] + T.nx[i] * d + T.tx[i] * along, y = T.y[i] + T.ny[i] * d + T.ty[i] * along;
      if (vn(x * 0.009 + 3.1, y * 0.009 + 7.7) < 0.36 + (0.85 - dens) * 0.35) continue; // glades
      add(x, y, kinds[Math.floor(R() * kinds.length)], 0.65 + R() * 0.75);
    }
  }
  return out;
}

// Four quadrants limit the added draws when Ardennes is seen from above.
const foliageCell = (x, z) => (x < 0 ? 0 : 1) + (z < 0 ? 0 : 2);
function foliageGroup(groups, key) {
  if (!groups.has(key)) groups.set(key, []);
  return groups.get(key);
}

function upgradeTrees(root, T, ctx) {
  const layout = root.userData.treeSpots;
  if (!layout) return;
  delete root.userData.treeSpots;
  const { spots, tint, cell } = layout;
  const kinds = Object.keys(spots).filter(kind => spots[kind].length);
  if (!kinds.length) return;
  foliageLight.bind(ctx.scene, tint);
  const lightHook = renderer => foliageLight.update(renderer);
  const extra = T.id === 'aerodrome' || T.id === 'indianapolis' || T.id === 'suzuka' ? {} : treeLines(T, ctx, kinds);
  const m = new THREE.Matrix4(), c = new THREE.Color(), pos = new THREE.Vector3();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), scale = new THREE.Vector3();
  for (const kind of kinds) {
    const cast = new Map(), near = new Map(), far = new Map();
    // Partition large forests so cameras can cull whole stands of distant
    // trees. Keep the original indices for scale, colour and belt transforms.
    const group = (d, x, z) => {
      const groups = d < CAST_TREES ? cast : d < ctx.q.near ? near : far;
      if (T.ardennes) return foliageGroup(groups, foliageCell(x, z));
      if (groups !== far && ctx.sections) return foliageGroup(groups, ctx.sections(x, z));
      const key = groups === far && cell ? Math.floor(x / cell) + ',' + Math.floor(z / cell) : 0;
      return foliageGroup(groups, key);
    };
    const trees = spots[kind];
    for (let i = 0; i < trees.length; i++) {
      const [x, y, z] = trees[i];
      if (!ctx.blocked(x, y, z, 4)) group(ctx.nearest(x, -z, 4).dist, x, z).push(i);
    }
    const belt = extra[kind] || [];
    for (let i = 0; i < belt.length; i++) {
      const p = belt[i].m.elements;
      group(belt[i].d, p[12], p[14]).push(trees.length + i);
    }
    const { map, w, h } = treeAtlas(kind);
    const mat = foliageMaterial(map, { alphaTest: 0.38 });
    const geometries = [];
    let depth;
    const build = (list, lod, shadow = false) => {
      if (!list.length) return;
      geometries[lod] ??= treeGeometry(w, h, kind, lod);
      const mesh = new THREE.InstancedMesh(geometries[lod], mat, list.length);
      list.forEach((i, j) => {
        if (i >= trees.length) {
          const tree = belt[i - trees.length];
          mesh.setMatrixAt(j, tree.m);
          mesh.setColorAt(j, tree.c);
          return;
        }
        const [x, y, z, s, rotation, k = i] = trees[i];
        m.compose(pos.set(x, y, z), q.setFromEuler(e.set(0, rotation, 0)), scale.set(s, s * (0.9 + (k % 7) * 0.035), s));
        const v = 0.78 + ((k * 37) % 23) / 23 * 0.4;
        mesh.setMatrixAt(j, m);
        mesh.setColorAt(j, c.setRGB(v, v * (0.96 + (k % 5) * 0.02), v * 0.94));
      });
      mesh.onBeforeRender = lightHook;
      if (shadow) {
        mesh.castShadow = true;
        depth ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.38 });
        mesh.customDepthMaterial = depth;
      }
      mesh.userData.noAO = true;
      mesh.computeBoundingSphere();
      root.add(mesh);
    };
    for (const list of cast.values()) build(list, 0, true);
    for (const list of near.values()) build(list, 0);
    for (const list of far.values()) build(list, 1);
  }
}

// Shrubs and saplings in the strip behind the fences, thickest where the woods come close.
function undergrowth(root, T, ctx) {
  const sc = T.def.scenery, sandy = sc === 'desert' || sc === 'sakhir';
  const lush = { ardennes: 1.0, forest: 0.9, alpine: 0.75, med: 0.6, catalan: 0.55, desert: 0.14, sakhir: 0.08 }[sc] ?? 0.5;
  const R = rng(9917 + T.N);
  const N = T.N, looks = Array.from({ length: 4 }, () => new Map());
  const counts = [0, 0, 0, 0];
  const noise = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
  const stepI = Math.max(1, Math.round(2.2 / T.ds));
  for (let i = 0; i < N; i += stepI) {
    for (const side of [1, -1]) {
      const wall = side === 1 ? T.wallL[i] : T.wallR[i];
      // patches: runs of hedge and scrub close behind the fence, then open grass
      const patch = 0.55 * noise(Math.floor(i * T.ds / 60), side * 3.1) + 0.45 * noise(Math.floor(i * T.ds / 22), side * 7.7);
      if (patch > lush * 0.8 || R() > ctx.q.scrub) continue;
      const nHere = 1 + (R() < lush ? 1 : 0) + (R() < lush * 0.5 ? 1 : 0);
      for (let q = 0; q < nHere; q++) {
        const d = side * (wall + 2.4 + Math.pow(R(), 2.2) * 9), along = (R() - 0.5) * T.ds * stepI;
        const x = T.x[i] + T.nx[i] * d + T.tx[i] * along, y = T.y[i] + T.ny[i] * d + T.ty[i] * along;
        if (ctx.woodland && !ctx.woodland(x, y)) continue;
        const nr = ctx.nearest(x, y);
        const j = nr.i, lat = (x - T.x[j]) * T.nx[j] + (y - T.y[j]) * T.ny[j];
        if (nr.dist < (lat > 0 ? T.wallL[j] : T.wallR[j]) + 2.2) continue; // another piece of track is closer
        const hh = ctx.height ? ctx.height(x, -y) : null;
        const gy = hh ?? T.h[i] - 0.45;
        if (ctx.blocked(x, gy, -y, 2.5)) continue;
        const scale = 0.4 + Math.pow(R(), 2) * 0.75, rotation = R() * 6.283, look = Math.floor(R() * 4);
        // Scale and tint use the original ordinal within each atlas variant.
        const cell = T.ardennes ? foliageCell(x, -y) : ctx.sections?.(x, -y) ?? 0;
        const group = foliageGroup(looks[look], cell);
        group.push([x, gy - 0.1, -y, scale, rotation, counts[look]++]);
      }
    }
  }
  if (!counts.some(Boolean)) return;
  // two upright cards and a tilted cap; the four looks sit side by side in the atlas
  const map = bushAtlas();
  const mat = foliageMaterial(map, { alphaTest: 0.4, sway: 2.2, color: sandy ? 0xb9a57c : 0xd6dccf });
  const W = 2.5, H = 2.35, V1 = 0.47;
  for (let look = 0; look < 4; look++) {
    if (!counts[look]) continue;
    const pos = [], uv = [], nor = [], col = [], idx = [], u0 = look / 4 + 0.004, u1 = (look + 1) / 4 - 0.004;
    const quad = (pts, vs, sh) => { const o = pos.length / 3; pts.forEach((p, k) => { pos.push(...p); const l = Math.hypot(p[0], (p[1] - H * 0.2) * 1.2 + 0.6, p[2]) || 1; nor.push(p[0] / l, ((p[1] - H * 0.2) * 1.2 + 0.6) / l, p[2] / l); uv.push([u0, u1, u1, u0][k], vs[k]); col.push(sh[k], sh[k], sh[k]); }); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (const a of [0.2, 1.25, 2.3]) { const cx = Math.cos(a) * W / 2, cz = Math.sin(a) * W / 2; quad([[-cx, 0, -cz], [cx, 0, cz], [cx, H, cz], [-cx, H, -cz]], [0, 0, V1, V1], [0.62, 0.62, 1, 1]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    for (const mine of looks[look].values()) {
      const mesh = new THREE.InstancedMesh(g, mat, mine.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
      mine.forEach(([x, y, z, s, rot, k], j) => {
        m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, rot, 0)), new THREE.Vector3(s * (0.9 + (k % 5) * 0.08), s, s * (0.9 + (k % 3) * 0.1)));
        mesh.setMatrixAt(j, m);
        const v = 0.8 + ((k * 53) % 29) / 29 * 0.36;
        mesh.setColorAt(j, c.setRGB(v, v * (0.95 + (k % 4) * 0.03), v * 0.9));
      });
      mesh.onBeforeRender = (renderer) => foliageLight.update(renderer);
      mesh.userData.noAO = true;
      mesh.computeBoundingSphere();
      root.add(mesh);
    }
  }
}

// Called once per session from buildPitLane, before the pit complex is added.
export function upgradeScenery(root, T) {
  const scene = root.parent;
  if (!scene) return;
  const ctx = { scene, sections: root.userData.treeSpots?.sections, woodland: root.userData.woodland, nearest: nearestFn(T), height: root.userData.terrainHeight ?? terrainSampler(root), q: sceneryQuality() };
  if (T.id === 'indianapolis') {
    // The oval has its own paddock, spectator decks and explicit tree lots.
    ctx.blocked = () => false;
    return upgradeTrees(root, T, ctx);
  }
  // grandstands first: the simple ones world.js built are replaced in place
  new StandBatch(T).adopt(root);
  if (T.pit) buildPaddock(root, T, getVenue(root).mats, ctx.height);
  const fpBlocked = footprints(root.children.filter((o) => o.isGroup && o.visible && !o.userData?.apexTerrain));
  const bp = T.pit && T.pit.bypass;
  ctx.blocked = (x, y, z, pad = 3) => {
    if (T.pit?.clearance?.(x, -z, pad + 3)) return true;
    if (fpBlocked(x, y, z, pad)) return true;

    if (root.userData.lightPosts?.some(([mx, mz]) => (x - mx) ** 2 + (z - mz) ** 2 < (pad + 1) ** 2)) return true;
    if (bp) {
      const sy = -z, r2 = (bp.halfW + pad + 4.5) ** 2;
      for (let q = 0; q <= bp.M; q += 3) if ((x - bp.x[q]) ** 2 + (sy - bp.y[q]) ** 2 < r2) return true;
      const endP = bp.sample(1.0, 10, {});
      if ((x - endP.x) ** 2 + (sy - endP.y) ** 2 < 24 * 24) return true;
    }
    return false;
  };
  const clear = ctx.clear = [];
  buildFurniture(root, T, ctx);
  const baseBlocked = ctx.blocked;
  if (clear.length) ctx.blocked = (x, y, z, pad = 3) => baseBlocked(x, y, z, pad)
    || clear.some(c => (x - c.x) ** 2 + (-z - c.y) ** 2 < c.r ** 2);
  upgradeTrees(root, T, ctx);
  if (T.id !== 'aerodrome') undergrowth(root, T, ctx);
}

export { treeAtlas };
