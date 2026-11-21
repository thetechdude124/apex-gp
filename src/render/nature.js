// Painted (procedural) textures for the things that read as "cartoon" when they are low-poly:
// trees, the crowd, clouds. Everything is drawn to canvases at load time.
import * as THREE from 'three';
import { treeAtlas } from './scenery_textures.js';

function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

function finish(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  return t;
}

// ---------------------------------------------------------------- trees
// world.js asks for a texture per species and then a geometry for it. The texture is a foliage
// atlas (side view + two crown views from above, see scenery_textures.js) and the geometry is a
// small volume of cards: three upright ones through the trunk and a few tilted ones inside the
// crown, so a tree has depth from the cockpit and is not a cross from the air. Normals are those
// of the crown as a rounded mass, which is what lets foliageMaterial() light one side of a tree.
let lastKind = 'oak';
export function treeTexture(kind) {
  const a = treeAtlas(kind);
  lastKind = a.kind;
  return { map: a.map, w: a.w, h: a.h };
}

function crownOf(kind, w, h) {
  const p = treeAtlas(kind).spec;
  if (p.wide) return { c: [0, h * (1 - p.cy), 0], r: [p.rx * w, p.ry * h, p.rx * w], base: h * (1 - p.cy - p.ry) };
  if (p.palm) return { c: [0, h * 0.66, 0], r: [w * 0.5, h * 0.2, w * 0.5], base: h * 0.5 };
  return { c: [0, h * 0.42, 0], r: [w * 0.45, h * 0.6, w * 0.45], base: h * (p.bare ?? 0.1) };
}

// lod 0: full card volume (near the track). lod 1: two upright cards and a cap (distant forest).
export function treeGeometry(w, h, kind = lastKind, lod = 0) {
  const A = treeAtlas(kind), p = A.spec, cr = crownOf(kind, w, h);
  const pos = [], uv = [], nor = [], col = [], idx = [];
  const vert = (x, y, z, u, v, shade) => {
    // normal of the crown as one rounded mass, leaning up (the sky lights the top of everything)
    let nx = (x - cr.c[0]) / cr.r[0], ny = (y - cr.c[1]) / cr.r[1] + 0.35, nz = (z - cr.c[2]) / cr.r[2];
    const l = Math.hypot(nx, ny, nz) || 1;
    pos.push(x, y, z); uv.push(u, v); nor.push(nx / l, ny / l, nz / l); col.push(shade, shade, shade);
    return pos.length / 3 - 1;
  };
  // inside and underneath the crown is darker than its top and rim
  const shadeAt = (x, y, z) => {
    const t = Math.max(0, Math.min(1, (y - cr.base) / (h - cr.base + 1e-6)));
    const rim = Math.min(1, Math.hypot(x, z) / (cr.r[0] + 1e-6));
    return 0.66 + 0.26 * t + 0.14 * rim;
  };
  const hw = w / 2, nU = lod === 0 ? 2 : 1, nV = 1; // two columns: the sunny half of a card is brighter than the other
  const ups = lod === 0 ? [0, Math.PI / 3, (2 * Math.PI) / 3] : [0, Math.PI / 2];
  for (const a of ups) {
    const ca = Math.cos(a), sa = Math.sin(a), o = pos.length / 3;
    for (let j = 0; j <= nV; j++) for (let i = 0; i <= nU; i++) {
      const fx = i / nU, fy = j / nV, x = (fx * 2 - 1) * hw, y = fy * h;
      vert(x * ca, y, x * sa, fx * A.sideU, fy, shadeAt(x * ca, y, x * sa));
    }
    for (let j = 0; j < nV; j++) for (let i = 0; i < nU; i++) { const q = o + j * (nU + 1) + i; idx.push(q, q + 1, q + nU + 2, q, q + nU + 2, q + nU + 1); }
  }
  // tilted crown card: centre (cx, cy, cz), half size s, tipped by `tilt` away from the stem toward azimuth az
  const card = (cx, cy, cz, s, tilt, az, which, spin = 0) => {
    const o = pos.length / 3, u0 = which ? A.clumpU0 : A.clumpU0, u1 = A.clumpU1, v0 = which ? 0 : 0.5, v1 = which ? 0.5 : 1;
    const ct = Math.cos(tilt), st = Math.sin(tilt), ca = Math.cos(az), sa = Math.sin(az), cs = Math.cos(spin), ss = Math.sin(spin);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => {
      const lx0 = a * s, lz0 = b * s, lx = lx0 * cs - lz0 * ss, lz = lx0 * ss + lz0 * cs;
      // tip about the local z axis (outer edge drops), then turn to the azimuth
      const tx = lx * ct, ty = -lx * st, x = tx * ca - lz * sa, z = tx * sa + lz * ca;
      vert(cx + x, cy + ty, cz + z, [u0, u1, u1, u0][k], [v0, v0, v1, v1][k], shadeAt(cx + x, cy + ty, cz + z));
    });
    idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
  };
  // shallow four-sided dome (or, with a negative rise, a drooping whorl): the same top view
  // folded down from its centre, so it has a profile from the side as well as from above
  const dome = (cx, cy, cz, s, rise, which, spin = 0) => {
    const u0 = A.clumpU0, u1 = A.clumpU1, v0 = which ? 0 : 0.5, v1 = which ? 0.5 : 1, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    const P = (a, b, y, u, v) => { const x = (a * cs - b * sn) * s, z = (a * sn + b * cs) * s; return vert(cx + x, cy + y, cz + z, u, v, Math.min(1.05, shadeAt(cx + x, cy + y, cz + z) + 0.04)); };
    const c = P(0, 0, rise, um, vm);
    const e = [P(1, 0, 0, u1, vm), P(0, 1, 0, um, v1), P(-1, 0, 0, u0, vm), P(0, -1, 0, um, v0)];
    const k = [P(1, 1, -rise * 0.35, u1, v1), P(-1, 1, -rise * 0.35, u0, v1), P(-1, -1, -rise * 0.35, u0, v0), P(1, -1, -rise * 0.35, u1, v0)];
    for (let q = 0; q < 4; q++) idx.push(c, k[q], e[q], c, e[(q + 1) % 4], k[q]);
  };
  const [rx, ry] = cr.r, cy = cr.c[1];
  if (p.wide && lod === 0) {
    const flat = ry / h < 0.2; // umbrella pine: one wide parasol
    if (flat) {
      dome(0, cy + ry * 0.1, 0, rx * 0.98, ry * 0.75, 0);
      for (let k = 0; k < 2; k++) { const az = k * 3.14 + 0.5; card(Math.cos(az) * rx * 0.42, cy + ry * 0.45, Math.sin(az) * rx * 0.42, rx * 0.5, 0.2, az, 1, k); }
    } else {
      for (let k = 0; k < 3; k++) { const az = k * 2.094 + 0.4; card(Math.cos(az) * rx * 0.36, cy + ry * (0.05 + 0.2 * k), Math.sin(az) * rx * 0.36, rx * 0.74, 0.42, az, k % 2, k * 1.3); }
      dome(0, cy + ry * 0.45, 0, rx * 0.66, ry * 0.4, 1, 0.8);
    }
  } else if (p.wide) {
    card(0, cy + ry * 0.35, 0, rx * 0.9, 0, 0, 0);
  } else if (p.palm) {
    if (lod === 0) dome(0, h * 0.64, w * 0.03, w * 0.48, h * 0.07, 0); else card(0, h * 0.675, w * 0.03, w * 0.48, 0, 0, 0);
  } else if (p.column) {
    if (lod === 0) { card(0, h * 0.3, 0, w * 0.2, 0, 0, 0); card(0, h * 0.62, 0, w * 0.17, 0, 0, 1, 1); }
  } else {
    // conifer whorls: wide near the ground, small near the top, boughs drooping from the stem
    const prof = (f) => p.width * (p.profile ? p.profile(f) : 0.08 + 0.92 * Math.pow(f, 0.85));
    if (lod === 0) [0.36, 0.7].forEach((f, k) => { const y = h * (p.bare + (1 - p.bare) * (1 - f)); dome(0, y, 0, hw * prof(f) * 1.02, h * 0.07, k % 2, k * 0.9); });
    else card(0, h * (p.bare + (1 - p.bare) * 0.55), 0, hw * prof(0.45) * 1.02, 0, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.userData.apexTree = { kind, w, h, lod };
  return g;
}

// ---------------------------------------------------------------- lit foliage
// Cards cannot use the standard lit material (their real normals are useless), so foliage is an
// unlit material with its own lighting worked out per vertex from the crown normals: wrapped
// sunlight on one side, sky from above, bounce from below, plus a slow sway in the wind.
// One set of uniforms is shared by every foliage material; `foliageLight.update(scene)` (called
// from the meshes' onBeforeRender) keeps it in step with the sun and the weather.
export const foliageLight = {
  uniforms: { uFolSun: { value: new THREE.Vector3(0.5, 0.7, 0.5) }, uFolSunCol: { value: new THREE.Color(1.1, 1.05, 0.95) }, uFolSky: { value: new THREE.Color(0.5, 0.56, 0.62) }, uFolGnd: { value: new THREE.Color(0.2, 0.22, 0.14) }, uFolTime: { value: 0 } },
  sun: null, hemi: null, tint: new THREE.Color(0.78, 0.8, 0.76), frame: -1,
  bind(scene, tint) {
    this.sun = scene.children.find((o) => o.isDirectionalLight) || null;
    this.hemi = scene.children.find((o) => o.isHemisphereLight) || null;
    if (tint) this.tint.copy(tint);
    this.frame = -1;
  },
  update(renderer) {
    const f = renderer.info.render.frame;
    if (f === this.frame) return;
    this.frame = f;
    const u = this.uniforms, s = this.sun;
    u.uFolTime.value = (performance.now() / 1000) % 1000;
    if (s) {
      u.uFolSun.value.copy(s.position).sub(s.target.position);
      if (u.uFolSun.value.lengthSq() < 1e-6) u.uFolSun.value.set(0.4, 0.8, 0.4);
      u.uFolSun.value.normalize();
      u.uFolSunCol.value.copy(s.color).multiplyScalar((s.intensity / Math.PI) * 1.05);
    }
    // ambient: the world's tint for unlit things carries the time of day (grey when overcast, warm at sunset)
    const k = 0.62 + (this.hemi ? this.hemi.intensity * 0.5 : 0.1);
    u.uFolSky.value.copy(this.tint).multiplyScalar(k);
    u.uFolGnd.value.copy(this.tint).multiplyScalar(k * 0.36);
  },
};

export function foliageMaterial(map, { alphaTest = 0.4, sway = 1, color = 0xffffff, vertexColors = true } = {}) {
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors, color });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, foliageLight.uniforms);
    sh.vertexShader = 'uniform vec3 uFolSun; uniform vec3 uFolSunCol; uniform vec3 uFolSky; uniform vec3 uFolGnd; uniform float uFolTime; varying vec3 vFolLit;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        mat3 folM = mat3(instanceMatrix);
        vec3 folO = instanceMatrix[3].xyz;
      #else
        mat3 folM = mat3(modelMatrix);
        vec3 folO = modelMatrix[3].xyz;
      #endif
      vec3 folN = normalize(folM * normal);
      float folD = clamp((dot(folN, uFolSun) + 0.4) / 1.4, 0.0, 1.0);
      vFolLit = uFolSunCol * (folD * folD) + mix(uFolGnd, uFolSky, folN.y * 0.5 + 0.5);
      float folH = max(0.0, position.y);
      float folW = ${sway.toFixed(2)} * 0.006 * folH;
      transformed.x += folW * sin(uFolTime * 1.3 + folO.x * 0.21 + folO.z * 0.13 + position.y * 0.4);
      transformed.z += folW * cos(uFolTime * 1.1 + folO.x * 0.17 - folO.z * 0.19 + position.y * 0.35);`);
    sh.fragmentShader = 'varying vec3 vFolLit;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vFolLit;');
  };
  mat.customProgramCacheKey = () => `foliage:${sway}`;
  return mat;
}

// a packed grandstand seen from the track: rows of heads and shoulders
export function crowdTexture(rows = 16) {
  const W = 1024, H = 512;
  const [c, g] = cnv(W, H);
  const R = rng(4242);
  const shirts = ['#c9ccd2', '#e6e3dc', '#8d1f24', '#b3262c', '#1d2f55', '#27477f', '#20242b', '#3a3f48', '#d9b32c', '#5d7a4a', '#b9642a', '#6c5a8a', '#7f8791', '#f1efe9', '#a33'];
  const skins = ['#e6b99a', '#d9a887', '#c48f6c', '#a8744f', '#7c5236', '#f0cbb0'];
  const rh = H / rows;
  g.fillStyle = '#3b3f46'; g.fillRect(0, 0, W, H);
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    g.fillStyle = '#2b2e34'; g.fillRect(0, y0, W, rh);               // shadowed step
    g.fillStyle = '#4a4f58'; g.fillRect(0, y0 + rh - 5, W, 5);       // step edge
    for (let x = 4 + R() * 6; x < W - 8; x += 13 + R() * 4) {
      if (R() < 0.07) { g.fillStyle = '#565c66'; g.fillRect(x - 5, y0 + rh * 0.45, 11, rh * 0.4); continue; } // empty seat
      const sh = shirts[Math.floor(R() * shirts.length)], sk = skins[Math.floor(R() * skins.length)];
      const up = R() < 0.06 ? -6 : 0; // someone standing
      g.fillStyle = sh;
      g.beginPath(); g.roundRect(x - 6, y0 + rh * 0.42 + up, 12.5, rh * 0.52 - up, 4); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + 1.5, y0 + rh * 0.42 + up, 5, rh * 0.52 - up);
      g.fillStyle = sk;
      g.beginPath(); g.arc(x, y0 + rh * 0.30 + up, 4.4, 0, 7); g.fill();
      if (R() < 0.45) { g.fillStyle = ['#111', '#c22', '#fff', '#224', '#3a2a1e'][Math.floor(R() * 5)]; g.beginPath(); g.arc(x, y0 + rh * 0.26 + up, 4.5, Math.PI, 0); g.fill(); } // cap / hair
      if (R() < 0.03) { g.fillStyle = ['#c22', '#fff', '#fd0', '#27f'][Math.floor(R() * 4)]; g.fillRect(x + 4, y0 + 1, 13, 9); } // flag
    }
  }
  const t = finish(c);
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.userData.apexCrowd = true; // lets grandstand.js find the plain stands and rebuild them
  return t;
}

function fbmGrid(size, seed, oct = 6) {
  const R = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const cells = 4 << o, grid = new Float32Array(cells * cells).map(() => R()), cs = size / cells;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const gx = x / cs, gy = y / cs, x0 = Math.floor(gx), y0 = Math.floor(gy);
      const fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const G = (i, j) => grid[(j % cells) * cells + (i % cells)];
      const a = G(x0, y0), b = G(x0 + 1, y0), c2 = G(x0, y0 + 1), d = G(x0 + 1, y0 + 1);
      out[y * size + x] += amp * (a + (b - a) * sx + (c2 - a) * sy + (a - b - c2 + d) * sx * sy);
    }
    tot += amp; amp *= 0.52;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

// tileable cloud deck: cover 0..1 (0.35 = fair weather cumulus, 0.8 = overcast)
export function cloudTexture(cover = 0.4) {
  const S = 1024;
  const n = fbmGrid(S, 91, 7), n2 = fbmGrid(S, 17, 5);
  const [c, g] = cnv(S, S);
  const img = g.createImageData(S, S);
  // broken cumulus on clear days (crisper edges, bright tops), a soft continuous deck when overcast
  const lo = 0.64 - cover * 0.3, hi = lo + 0.1 + cover * 0.12;
  for (let i = 0; i < S * S; i++) {
    let a = (n[i] - lo) / (hi - lo);
    a = Math.max(0, Math.min(1, a)); a = a * a * (3 - 2 * a);
    const shade = 0.8 + 0.2 * Math.min(1, Math.max(0, (n2[i] - 0.3) * 2.2)) - a * 0.2 * cover;
    img.data[i * 4] = img.data[i * 4 + 1] = 255 * shade; img.data[i * 4 + 2] = 255 * Math.min(1, shade * 1.03);
    img.data[i * 4 + 3] = a * 235;
  }
  g.putImageData(img, 0, 0);
  const t = finish(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
