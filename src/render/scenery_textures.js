// Painted textures for everything that stands beside the track: foliage atlases (trees, bushes),
// the grandstand crowd, cladding, glazing and screens. All procedural, drawn once and cached.
import * as THREE from 'three';

export function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
export function rng(seed) { let s = (seed % 2147483646) + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export function canvasTex(c, { repeat = false, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// A cut-out texture straight from the canvas pixels (not premultiplied). Transparent texels take
// the average colour of the opaque ones, so mipmaps never bleed a dark or white fringe into the
// edge of a leaf or a head.
export function cutoutTex(c, { repeatX = false, aniso = 4 } = {}) {
  const W = c.width, H = c.height;
  const src = c.getContext('2d').getImageData(0, 0, W, H).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < src.length; i += 16) if (src[i + 3] > 200) { r += src[i]; g += src[i + 1]; b += src[i + 2]; n++; }
  n = Math.max(1, n); r /= n; g /= n; b /= n;
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const so = (H - 1 - y) * W * 4, d0 = y * W * 4; // flip: row 0 of a data texture is v = 0
    for (let x = 0; x < W; x++) {
      const s = so + x * 4, d = d0 + x * 4, a = src[s + 3];
      if (a < 48) { out[d] = r; out[d + 1] = g; out[d + 2] = b; } else { out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2]; }
      out[d + 3] = a;
    }
  }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso;
  if (repeatX) t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const LUMK = 1.55; // foliage is painted as albedo: the light is added per vertex at run time
const hsl = (h, s, l) => `hsl(${h.toFixed(0)},${cl(s, 0, 100).toFixed(0)}%,${cl(l * LUMK, 1, 92).toFixed(1)}%)`;

// ---------------------------------------------------------------- foliage painting
// A crown is a set of leaf clusters (spheres with depth). Every leaf is a small dab shaded by
// where it sits on its cluster and how deep in the crown it is, drawn back to front: gaps show
// dark interior and branches, the rim breaks up into single leaves against the sky.
function paintClusters(g, R, clusters, o) {
  const dabs = [];
  let zMin = 1e9, zMax = -1e9;
  for (const c of clusters) { zMin = Math.min(zMin, c.z - c.r); zMax = Math.max(zMax, c.z + c.r); }
  for (const c of clusters) {
    const n = Math.round(c.r * c.r * (o.density ?? 0.55));
    for (let k = 0; k < n; k++) {
      const a = R() * 6.2832, rr = Math.pow(R(), 0.62);
      const nx = Math.cos(a) * rr, ny = Math.sin(a) * rr, nz = Math.sqrt(Math.max(0, 1 - rr * rr));
      const back = R() < 0.3 ? -1 : 1; // some leaves on the far side of the cluster: seen through the gaps
      const j = (c.jit ?? 0) * c.r;
      dabs.push([c.x + nx * c.r + (R() - 0.5) * j, c.y + ny * c.r * (c.sq ?? 0.82) + (R() - 0.5) * j, c.z + back * nz * c.r, nx, ny, back * nz, c.tone ?? 1]);
    }
  }
  dabs.sort((p, q) => p[2] - q[2]);
  const { hue, sat, lum, leaf = 4.2, top = 0, bot = 1 } = o;
  for (const d of dabs) {
    const [x, y, z, , ny, nz, tone] = d;
    const dep = (z - zMin) / (zMax - zMin + 1e-6);
    const up = cl(0.5 - ny * 0.6 + nz * 0.12);                      // top of each cluster catches the sky
    const crown = cl(1.05 - 0.4 * (y - top) / (bot - top + 1e-6));  // the crown as a whole is brighter on top
    let L = lum * (0.5 + 0.62 * up) * crown * (0.42 + 0.58 * dep) * (0.8 + 0.4 * R()) * tone;
    let H = hue + (R() - 0.5) * (o.hueVar ?? 16), S = sat + (R() - 0.5) * 10;
    if (R() < (o.fresh ?? 0.05) && up > 0.55) { L *= 1.2; H -= 7; S += 4; } // new growth / leaves turned to the light
    g.fillStyle = hsl(H, S, L);
    const len = leaf * (0.7 + 0.7 * R());
    g.beginPath(); g.ellipse(x, y, len, len * (o.thin ?? 0.5), R() * 3.1416, 0, 6.2832); g.fill();
  }
}

function limb(g, x0, y0, x1, y1, w0, w1, col, lit) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, px = -dy / l, py = dx / l;
  g.fillStyle = col;
  g.beginPath(); g.moveTo(x0 + px * w0, y0 + py * w0); g.lineTo(x1 + px * w1, y1 + py * w1); g.lineTo(x1 - px * w1, y1 - py * w1); g.lineTo(x0 - px * w0, y0 - py * w0); g.fill();
  if (lit) { // lit left edge of the bark
    g.fillStyle = lit;
    g.beginPath(); g.moveTo(x0 - px * w0, y0 - py * w0); g.lineTo(x1 - px * w1, y1 - py * w1); g.lineTo(x1 - px * w1 * 0.3, y1 - py * w1 * 0.3); g.lineTo(x0 - px * w0 * 0.3, y0 - py * w0 * 0.3); g.fill();
  }
}
function barkTexture(g, R, x, y0, y1, w, dark) {
  g.strokeStyle = dark; g.lineWidth = 1;
  for (let k = 0; k < (y0 - y1) * 0.5; k++) { const yy = y1 + R() * (y0 - y1), xx = x + (R() * 2 - 1) * w; g.globalAlpha = 0.25 + R() * 0.3; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + (R() - 0.5) * 2, yy + 5 + R() * 12); g.stroke(); }
  g.globalAlpha = 1;
}

// broadleaf side view in a square region (ox, oy, S)
function broadleafSide(g, R, ox, oy, S, p) {
  const cx = ox + S / 2, base = oy + S;
  const crownCy = oy + S * p.cy, rx = S * p.rx, ry = S * p.ry;
  const forkY = crownCy + ry * (p.fork ?? 0.55);
  limb(g, cx, base, cx + (p.lean ?? 0) * S, forkY, p.tw, p.tw * 0.62, p.bark, p.barkLit);
  barkTexture(g, R, cx + (p.lean ?? 0) * S * 0.3, base, base - (base - forkY) * 0.5, p.tw * 0.6, p.barkDark);
  // root flare
  g.fillStyle = p.bark; g.beginPath(); g.moveTo(cx - p.tw * 1.9, base); g.quadraticCurveTo(cx - p.tw, base - 8, cx - p.tw * 0.9, base - 30); g.lineTo(cx + p.tw * 0.9, base - 30); g.quadraticCurveTo(cx + p.tw, base - 8, cx + p.tw * 1.9, base); g.fill();
  const clusters = [];
  const n = p.clusters, lx = (p.lean ?? 0) * S;
  for (let k = 0; k < n; k++) {
    // many small clusters, most toward the outside of the crown: a lobed, broken outline with
    // sky holes, and a shaded hollow underneath where the branches show
    const a = R() * 6.2832, rr = k % 5 === 0 ? R() * 0.45 : 0.45 + R() * 0.45;
    const low = Math.sin(a) > 0.35;
    const r = rx * (0.15 + R() * 0.12) * (low ? 0.8 : 1);
    let x = cx + lx + Math.cos(a) * rr * (rx - r * 0.8), y = crownCy + Math.sin(a) * rr * (ry - r * 0.6) * (low ? 0.9 : 1);
    x = Math.max(ox + r * 1.1 + 4, Math.min(ox + S - r * 1.1 - 4, x)); y = Math.max(oy + r * 0.95 + 4, y);
    clusters.push({ x, y, r, z: (R() * 2 - 1) * rx * 0.7, sq: 0.78, tone: 0.86 + R() * 0.3, jit: 0.55 });
  }
  // main branches reach for the clusters
  for (let k = 0; k < n; k += 3) { const c = clusters[k]; limb(g, cx + lx, forkY + 8, c.x, c.y, p.tw * 0.36, 1.2, p.bark, null); }
  paintClusters(g, R, clusters, { ...p.leafs, top: crownCy - ry, bot: crownCy + ry });
}

// conifer side view in a region (ox, oy, W, H): whorls of drooping boughs around a straight stem
function coniferSide(g, R, ox, oy, W, H, p) {
  const cx = ox + W / 2, base = oy + H, topY = oy + H * 0.015;
  const stemTop = topY + 8;
  limb(g, cx, base, cx, stemTop, p.tw, 1.0, p.bark, p.barkLit);
  barkTexture(g, R, cx, base, oy + H * 0.5, p.tw * 0.7, p.barkDark);
  const y0 = topY + 4, y1 = oy + H * (1 - p.bare);
  const tiers = p.tiers;
  const boughs = [];
  for (let t = 0; t < tiers; t++) {
    const f = (t + 0.5) / tiers, y = y0 + (y1 - y0) * Math.pow(f, 0.92);
    const half = W * 0.5 * p.width * (p.profile ? p.profile(f) : 0.08 + 0.92 * Math.pow(f, 0.85));
    const nb = 5 + Math.round(f * 6);
    for (let b = 0; b < nb; b++) {
      const a = (b / nb) * 6.2832 + R() * 0.7 + t;
      boughs.push({ y: y + (R() - 0.5) * (y1 - y0) / tiers * 0.7, len: half * (0.72 + 0.4 * R()), ca: Math.cos(a), sa: Math.sin(a), f });
    }
  }
  boughs.sort((a, b) => a.sa - b.sa);
  for (const b of boughs) {
    const L = b.len * b.ca, droop = (p.droop ?? 0.32) * b.len * (0.6 + 0.6 * b.f);
    const dep = b.sa * 0.5 + 0.5;
    const steps = Math.max(4, Math.round(b.len / 3.2));
    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      const bx = cx + L * u, by = b.y + droop * u * u - (p.lift ?? 0.1) * b.len * u * (1 - u) * 2;
      const spread = (2.5 + b.len * 0.085) * (1.15 - 0.6 * u);
      const nn = 3 + Math.round(spread * 0.9);
      for (let q = 0; q < nn; q++) {
        const ox2 = (R() * 2 - 1) * spread * 1.2, oy2 = (R() * 2 - 1) * spread;
        const upSide = oy2 < 0 ? 1 : 0;
        let Lm = p.lum * (0.5 + 0.45 * dep) * (0.62 + 0.62 * upSide) * (0.85 + 0.3 * R()) * (1.08 - 0.3 * b.f);
        let hue = p.hue + (R() - 0.5) * 14;
        if (u > 0.85 && R() < 0.5) { Lm *= 1.25; hue -= 8; } // paler tips
        g.strokeStyle = hsl(hue, p.sat + (R() - 0.5) * 8, Lm);
        g.lineWidth = 1.3 + R() * 1.3;
        const nl = 3.5 + R() * 4.5, dir = Math.sign(L || 1);
        g.beginPath(); g.moveTo(bx + ox2, by + oy2); g.lineTo(bx + ox2 + dir * nl * (0.5 + 0.5 * Math.abs(b.ca)), by + oy2 + nl * 0.75); g.stroke();
      }
    }
  }
  // leader
  for (let k = 0; k < 26; k++) { g.strokeStyle = hsl(p.hue - 6, p.sat, p.lum * 1.15); g.lineWidth = 1.4; const yy = topY + R() * 22; g.beginPath(); g.moveTo(cx, yy); g.lineTo(cx + (R() - 0.5) * 9, yy + 5 + R() * 5); g.stroke(); }
}

// crown seen from above: a leafy disc (broadleaf) or a whorl of boughs (conifer)
function clumpTop(g, R, ox, oy, S, p, conifer) {
  const cx = ox + S / 2, cy = oy + S / 2;
  if (!conifer) {
    const cls = [];
    for (let k = 0; k < 9; k++) { const a = (k / 8) * 6.2832 + R(), rr = k === 0 ? 0 : S * (0.2 + R() * 0.1); cls.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr, r: S * (0.16 + R() * 0.07), z: R() * 20, sq: 1 }); }
    paintClusters(g, R, cls, { ...p.leafs, lum: p.leafs.lum * 1.0, top: oy - S, bot: oy + S * 2, density: 0.5 });
  } else {
    const nb = 9;
    for (let b = 0; b < nb; b++) {
      const a = (b / nb) * 6.2832 + R() * 0.4, len = S * (0.36 + R() * 0.11);
      for (let s = 1; s <= 22; s++) {
        const u = s / 22, bx = cx + Math.cos(a) * len * u, by = cy + Math.sin(a) * len * u, spread = S * 0.085 * (1.1 - 0.75 * u);
        for (let q = 0; q < 9; q++) {
          const px = -Math.sin(a), py = Math.cos(a), w = (R() * 2 - 1) * spread;
          g.strokeStyle = hsl(p.hue + (R() - 0.5) * 14, p.sat, p.lum * (0.75 + 0.5 * R()) * (0.8 + 0.4 * u) * (1.15 - Math.abs(w) / (spread + 1) * 0.35));
          g.lineWidth = 1.3 + R() * 1.2;
          g.beginPath(); g.moveTo(bx + px * w, by + py * w); g.lineTo(bx + px * w + Math.cos(a) * 5 + px * Math.sign(w) * 3, by + py * w + Math.sin(a) * 5 + py * Math.sign(w) * 3); g.stroke();
        }
      }
    }
  }
}

const BARK = { bark: '#4b3d31', barkLit: 'rgba(190,160,125,0.28)', barkDark: '#231a13' };
const SPEC = {
  // w, h in metres; atlas W x H px; side = region of the side view; clumps = two top views
  oak: { w: 12.5, h: 12.5, AW: 1024, wide: true, tw: 14, cy: 0.4, rx: 0.47, ry: 0.36, fork: 0.5, clusters: 46, ...BARK, leafs: { hue: 96, sat: 31, lum: 28, leaf: 4.6, hueVar: 16, density: 0.5 } },
  beech: { w: 15, h: 15, AW: 1024, wide: true, tw: 8.5, cy: 0.37, rx: 0.34, ry: 0.35, fork: 0.7, clusters: 44, bark: '#6d665e', barkLit: 'rgba(225,220,205,0.3)', barkDark: '#3a352f', leafs: { hue: 100, sat: 30, lum: 28, leaf: 3.8, hueVar: 16, fresh: 0.06 } },
  umbrella: { w: 14, h: 14, AW: 1024, wide: true, tw: 7.5, cy: 0.2, rx: 0.47, ry: 0.17, fork: 0.9, lean: 0.03, clusters: 34, bark: '#5a4334', barkLit: 'rgba(215,160,110,0.3)', barkDark: '#2a1d14', leafs: { hue: 96, sat: 30, lum: 27, leaf: 3.4, thin: 0.32, hueVar: 12 } },
  pine: { w: 7.5, h: 15, AW: 512, conifer: true, tw: 6.5, tiers: 13, width: 0.9, bare: 0.2, droop: 0.2, lift: 0.22, bark: '#5a4232', barkLit: 'rgba(210,150,100,0.3)', barkDark: '#281c14', hue: 112, sat: 26, lum: 25, profile: (f) => 0.1 + 0.9 * Math.pow(f, 0.7) * (1 - 0.25 * Math.pow(f, 6)) },
  spruce: { w: 10, h: 20, AW: 512, conifer: true, tw: 7, tiers: 19, width: 0.94, bare: 0.06, droop: 0.42, lift: 0.05, bark: '#3d3027', barkLit: 'rgba(170,140,110,0.2)', barkDark: '#1c1510', hue: 128, sat: 27, lum: 21 },
  cypress: { w: 7, h: 14, AW: 512, column: true, tw: 5, ...BARK, leafs: { hue: 118, sat: 26, lum: 21, leaf: 2.8, thin: 0.4, hueVar: 12, density: 0.75 } },
  palm: { w: 8, h: 12, AW: 512, palm: true },
};

const ATLAS = new Map();
// kinds: pine, oak, umbrella, cypress, palm, spruce, beech
export function treeAtlas(kind) {
  if (ATLAS.has(kind)) return ATLAS.get(kind);
  const p = SPEC[kind] || SPEC.oak;
  const AW = p.AW, AH = 512, SW = p.wide ? 512 : 256; // side view width
  const [c, g] = cnv(AW, AH);
  const R = rng(kind.length * 7919 + kind.charCodeAt(0) * 131);
  if (p.wide) broadleafSide(g, R, 0, 0, 512, p);
  else if (p.conifer) coniferSide(g, R, 0, 0, 256, 512, p);
  else if (p.column) {
    limb(g, 128, 512, 128, 440, p.tw, p.tw * 0.8, p.bark, p.barkLit);
    const cls = [];
    for (let k = 0; k < 26; k++) {
      const v = k / 25, y = 30 + v * 440, hw = 40 * Math.sin(Math.min(1, v * 1.2 + 0.1) * Math.PI * 0.84) + 5;
      cls.push({ x: 128 + (R() * 2 - 1) * hw * 0.35, y, r: hw * (0.8 + R() * 0.25), z: R() * 30, sq: 1.5 });
    }
    paintClusters(g, R, cls, { ...p.leafs, top: 0, bot: 480 });
  } else if (p.palm) {
    // ringed trunk with a gentle curve
    for (let k = 0; k < 70; k++) {
      const v = k / 69, x = 128 + Math.sin(v * 1.3) * 20, y = 512 - v * 345, w = 8.5 - v * 3.2;
      g.fillStyle = k % 2 ? '#75624c' : '#5c4a39'; g.fillRect(x - w, y - 5.5, w * 2, 6);
      g.fillStyle = 'rgba(235,210,170,0.16)'; g.fillRect(x - w, y - 5.5, w * 0.7, 6);
    }
    const tx = 128 + Math.sin(1.3) * 20, ty = 166;
    const fr = [];
    for (let f = 0; f < 19; f++) fr.push({ a: -Math.PI * (0.0 + (f / 18)) + (R() - 0.5) * 0.2, d: R() });
    fr.sort((a, b) => a.d - b.d);
    for (const { a, d } of fr) {
      const len = 100 + R() * 26, droop = 50 + R() * 50;
      const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len * 0.72 + droop * (Math.abs(Math.cos(a)) * 0.9 + 0.2);
      const mx = tx + Math.cos(a) * len * 0.6, my = ty + Math.sin(a) * len * 0.98;
      for (let s = 1; s <= 30; s++) {
        const t = s / 30, u = 1 - t;
        const px = u * u * tx + 2 * u * t * mx + t * t * ex, py = u * u * ty + 2 * u * t * my + t * t * ey;
        const ll = 21 * Math.sin(Math.PI * Math.min(1, t + 0.1)) + 3;
        for (const sd of [-1, 1]) {
          g.strokeStyle = hsl(82 + R() * 20, 36 + R() * 10, (15 + R() * 10) * (0.6 + 0.6 * d) * (sd < 0 ? 1.15 : 0.9));
          g.lineWidth = 2.1;
          g.beginPath(); g.moveTo(px, py); g.lineTo(px + sd * 5.5 - 1, py + ll * (sd < 0 ? 1 : 0.8)); g.stroke();
        }
      }
    }
    g.fillStyle = '#5b4a2c'; g.beginPath(); g.arc(tx, ty + 3, 10, 0, 7); g.fill();
  }
  // top views
  if (p.palm) {
    for (let v = 0; v < 2; v++) {
      const cx = SW + 128, cy = v * 256 + 128;
      for (let f = 0; f < 13; f++) {
        const a = (f / 13) * 6.2832 + R() * 0.3, len = 100 + R() * 22;
        for (let s = 2; s <= 30; s++) {
          const t = s / 30, px = cx + Math.cos(a) * len * t, py = cy + Math.sin(a) * len * t, ll = 17 * Math.sin(Math.PI * Math.min(1, t + 0.08)) + 2;
          for (const sd of [-1, 1]) {
            g.strokeStyle = hsl(82 + R() * 20, 38, 19 + R() * 11); g.lineWidth = 2.1;
            g.beginPath(); g.moveTo(px, py); g.lineTo(px - Math.sin(a) * sd * ll + Math.cos(a) * 5, py + Math.cos(a) * sd * ll + Math.sin(a) * 5); g.stroke();
          }
        }
      }
    }
  } else {
    const pp = p.conifer ? p : p;
    clumpTop(g, R, SW, 0, 256, pp, !!p.conifer);
    clumpTop(g, R, SW, 256, 256, pp, !!p.conifer);
  }
  const map = cutoutTex(c);
  map.userData.apexTreeKind = kind;
  map.userData.shared = true;
  const out = { map, w: p.w, h: p.h, kind, sideU: SW / AW, clumpU0: SW / AW, clumpU1: (SW + 256) / AW, spec: p };
  ATLAS.set(kind, out);
  return out;
}

// Low shrubs for the undergrowth: four variants in a 512 x 256 atlas (two per row).
let BUSH = null;
export function bushAtlas() {
  if (BUSH) return BUSH;
  const [c, g] = cnv(512, 256);
  const R = rng(5150);
  const looks = [
    { hue: 98, sat: 30, lum: 25, leaf: 3.6 }, { hue: 88, sat: 32, lum: 27, leaf: 3.2, fresh: 0.08 },
    { hue: 110, sat: 26, lum: 22, leaf: 3.0, thin: 0.36 }, { hue: 82, sat: 30, lum: 28, leaf: 2.6, thin: 0.3, fresh: 0.08 },
  ];
  looks.forEach((lk, k) => {
    const ox = (k % 4) * 128, cls = [];
    for (let q = 0; q < 9; q++) {
      const a = Math.PI + (q / 8) * Math.PI, rr = q === 0 ? 0 : 0.3 + R() * 0.25;
      cls.push({ x: ox + 64 + Math.cos(a) * rr * 52, y: 206 + Math.sin(a) * rr * 130 * (0.5 + 0.5 * (k % 2)), r: 20 + R() * 12, z: R() * 30, sq: 0.9 });
    }
    cls.push({ x: ox + 40, y: 232, r: 22, z: 20 }, { x: ox + 88, y: 232, r: 22, z: 22 }, { x: ox + 64, y: 236, r: 22, z: 30 });
    g.save(); g.beginPath(); g.rect(ox + 1, 0, 126, 256); g.clip();
    paintClusters(g, R, cls, { ...lk, top: 60, bot: 256, density: 0.6 });
    g.restore();
  });
  BUSH = cutoutTex(c);
  BUSH.userData.shared = true;
  return BUSH;
}
