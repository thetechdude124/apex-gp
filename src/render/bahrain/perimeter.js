import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, lin, splitForCulling } from '../batch.js';
import { barrier, fenceFine, contactStrip, tyreWall } from '../detail.js';
import { ribbon, ribbonWall, profileStrip, camberY } from '../ribbons.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { boardNumber } from '../textures.js';

// A single repeat of the dark blue pit straight hoarding. Drawn at the
// aspect ratio of the panel so the wordmark also fits a bridge fascia.
function panel(air) {
  const [c, g] = cnv(1024, 128);
  g.fillStyle = air ? '#0c2442' : '#9f1232';
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = air ? '#e2bd7f' : '#fff9f1';
  g.textAlign = 'center';
  g.font = air ? 'bold 92px Georgia, serif' : 'italic 900 94px Arial, sans-serif';
  g.fillText(air ? 'G U L F   A I R' : 'B A H R A I N', 556, 96, 694);
  if (air) {
    for (let k = 0; k < 5; k++) {
      g.beginPath(); g.moveTo(55 + k * 17, 20 + k * 17);
      g.lineTo(184, 36 + k * 10); g.lineTo(175, 46 + k * 10); g.fill();
    }
  } else {
    g.beginPath(); g.moveTo(96, 14);
    for (let k = 0; k < 5; k++) {
      g.lineTo(163, 14 + k * 20); g.lineTo(147, 24 + k * 20); g.lineTo(163, 34 + k * 20);
    }
    g.lineTo(96, 114); g.fill();
  }
  return canvasTex(c, { repeat: true });
}

function impactPanels() {
  const [c, g] = cnv(1024, 128), random = rng(125);
  for (let i = 0; i < 8; i++) {
    const x = i * 128;
    g.fillStyle = i < 4 ? '#d32132' : '#edeae1'; g.fillRect(x, 0, 128, 128);
    const shade = g.createLinearGradient(x, 0, x + 128, 0);
    shade.addColorStop(0, '#15151a99'); shade.addColorStop(0.06, '#ffffff25');
    shade.addColorStop(0.85, '#ffffff00'); shade.addColorStop(1, '#14141677');
    g.fillStyle = shade; g.fillRect(x, 0, 128, 128);
    for (const dx of [11, 117]) for (const y of [20, 96]) {
      g.fillStyle = '#161413a0'; g.beginPath(); g.arc(x + dx, y, 3.5, 0, 7); g.fill();
      g.fillStyle = '#bcb9af'; g.fillRect(x + dx - 1, y - 2, 3, 3);
    }
  }
  for (let i = 0; i < 52; i++) {
    g.fillStyle = 'rgba(21,17,18,0.10)';
    g.fillRect(random() * 1024, 38 + random() * 70, random() * 130, 1 + random() * 3);
  }
  return canvasTex(c, { repeat: true });
}

// Galvanised W-beam. Each four-metre section has a lap joint with two
// rows of domed bolts. The folded profile itself is geometry.
function guardrail() {
  const [c, g] = cnv(1024, 80), R = rng(4731);
  g.fillStyle = '#c7c9c9'; g.fillRect(0, 0, 1024, 80);
  for (let i = 0; i < 1200; i++) {
    g.fillStyle = R() < 0.6 ? '#29251612' : '#ffffff18';
    g.fillRect(R() * 1024, R() * 80, R() * 65, 1);
  }
  g.fillStyle = '#676866'; g.fillRect(27, 0, 3, 80);
  g.fillStyle = '#fbfbf6'; g.fillRect(30, 0, 2, 80);
  for (const x of [42, 68, 555]) for (const y of [17, 62]) {
    g.fillStyle = '#616668'; g.beginPath(); g.arc(x, y + 2, 5, 0, 7); g.fill();
    g.fillStyle = '#f0f1f1'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
  }
  return canvasTex(c, { repeat: true });
}

function tyreTops() {
  const [c, g] = cnv(1024, 128);
  g.fillStyle = '#141314'; g.fillRect(0, 0, 1024, 128);
  for (let k = 0; k < 8; k++) {
    const x = k * 128 + 64;
    const tyre = g.createRadialGradient(x, 64, 29, x, 64, 64);
    for (const [t, color] of [[0, '#09090a'], [0.14, '#27262a'], [0.25, '#48474b'],
      [0.7, '#39383a'], [0.92, '#4b4a49'], [1, '#181719']]) tyre.addColorStop(t, color);
    g.fillStyle = tyre; g.beginPath(); g.arc(x, 64, 63, 0, 7); g.fill();
    g.fillStyle = '#232327'; g.fillRect(x - 64, 60, 128, 8);
  }
  return canvasTex(c, { repeat: true });
}

const concrete = [[0, -0.06, 0], [0.12, 0.35, 0.28], [0.15, 1.09, 0.97], [0.52, 1.09, 1], [0.54, -3.6, 0]];
const energy = [[0.14, -0.08, 0], [0, 0.13, 0.1], [0, 1.02, 0.93], [0.09, 1.1, 1], [0.62, 1.1, 1]];
const fence = [[0.44, 0.94, 0], [0.44, 3.55, 2.61], [-0.22, 4.31, 3.62]];
const rail = [[0.05, 0, 0], [0, 0.075, 0.24], [0.05, 0.16, 0.5], [0, 0.245, 0.76], [0.05, 0.32, 1]];

// Reference marks before turn-in. No automatic braking detection at the
// second part of 1–2 or 9–10, where it would put signs on the apex.
function markers(root, T) {
  const B = new Batch(), steel = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4 });
  const turns = [[548, 1, 200], [1336, 1, 150], [2078, 1, 100], [2538, -1, 100],
    [3260, -1, 150], [3926, 1, 100], [4736, 1, 150]];
  const boards = new Map();
  for (const [turn, side, max] of turns) for (let n = 50; n <= max; n += 50) {
    if (!boards.has(n)) boards.set(n, new THREE.MeshStandardMaterial({ map: boardNumber(String(n)), vertexColors: true }));
    const i = Math.round((turn - n) / T.ds), edge = T.edges[side];
    const d = side * Math.min(edge.wall[i] - 1.1, T.halfWidth[i] + 4.8);
    const pos = T.pit.pos(i * T.ds, d);
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2 - side * 0.18)
      .setPosition(pos.x, pos.h + camberY(T, i, d), -pos.y));
    for (const x of [-0.51, 0.51]) B.box(steel, 0.055, 1.26, 0.06, x, 0.55, -0.09, { color: lin('#60656c') });
    B.box(steel, 1.52, 1.28, 0.09, 0, 1.4, -0.05, { color: lin('#1e2329') });
    B.quad(boards.get(n), [-0.73, 0.79, 0], [0.73, 0.79, 0], [0.73, 2.01, 0], [-0.73, 2.01, 0]);
  }
  B.flush(root);
}

export function buildPerimeter(root, T) {
  const mat = options => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...options });
  const wallMat = mat({ map: barrier(), roughness: 0.85 });
  const steel = mat({ color: 0xa6a9aa, metalness: 0.58, roughness: 0.52 });
  const beam = mat({ map: guardrail(), metalness: 0.48, roughness: 0.58 });
  const support = mat({ vertexColors: true, metalness: 0.3, roughness: 0.59 });
  const net = mat({ map: fenceFine(), transparent: true, depthWrite: false, roughness: 0.7 });
  const blocks = mat({ map: impactPanels(), roughness: 0.71 });
  const tyres = mat({ map: tyreWall(), roughness: 0.92 });
  const tops = mat({ map: tyreTops(), roughness: 0.85 });
  const backing = mat({ color: 0x202123, roughness: 0.92 });
  const ads = [true, false].map(air => mat({ map: panel(air), roughness: 0.55 }));
  const contact = new THREE.MeshBasicMaterial({ color: 0x000000, map: contactStrip(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const zinc = lin('#787e85'), amber = lin('#ff9a22');
  const B = new Batch({ uv: false });
  const rails = [], cables = [], backs = [];
  const add = (g, material, cast = false) => {
    if (!g.index.count) return;
    if (!material.map) g.deleteAttribute('uv');
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true; mesh.castShadow = cast;
    if (material === net) { mesh.renderOrder = 3; mesh.userData.noAO = true; }
    root.add(material === beam ? splitForCulling(mesh, 3) : mesh);
  };
  for (const side of [1, -1]) {
    const { wall, gravel, paved } = T.edges[side];
    const pit = i => side === T.pit.side && T.pit.zone[i];
    const impact = i => !pit(i) && wall[i] > 22 && (gravel[i] - paved[i] > 3 || paved[i] > 21);
    const armco = i => !pit(i) && !impact(i) && i * T.ds > 705 && i * T.ds < 4700 && wall[i] <= 20;
    const plain = i => !armco(i) && !impact(i);
    const strip = (mask, uLen, ...profiles) =>
      profileStrip(T, { side, d: i => side * wall[i], profiles, mask, uLen, compact: true });
    // Collision distance always refers to the leading face, including
    // when the concrete is recessed behind two rows of energy absorbers.
    add(strip(plain, side * 8, concrete), wallMat, true);
    add(strip(impact, 8, energy), blocks, true);
    add(strip(armco, 8, [[0.33, -3.6, 0], [0.33, 0.16, 0.2], [0.62, 0.16, 0.25]]), wallMat);
    // Keep the upper layers first, as in the overhead camera's depth sort.
    // Distant strips can land at the same depth in Bird's Eye.
    const tiers = [0.82, 0.48, 0.14].map(h => rail.map(([x, y, v]) => [x, y + h, v]));
    rails.push(strip(armco, 4, ...tiers));
    add(strip(null, 1.1, fence), net);
    cables.push(strip(null, 5, [[-0.23, 4.27, 0], [-0.23, 4.32, 1]], [[0.42, 3.51, 0], [0.42, 3.57, 1]]));
    add(ribbon(T, { d0: i => side * wall[i], d1: i => side * (wall[i] - 1.1), y: () => 0.009 }), contact);

    // A second line of strapped tyre bundles rises above the impact panels.
    add(strip(impact, 5.2, [[0.64, 0, 0], [0.64, 1.36, 1]]), tyres);
    add(strip(impact, 5.2, [[0.64, 1.36, 0], [1.31, 1.36, 1]]), tops);
    backs.push(strip(impact, 4, [[1.31, 1.36, 1], [1.31, 1.07, 0]],
      [[0.62, 1.09, 0], [1.44, 1.09, 1], [1.44, -3.6, 0]]));
    const campaigns = [
      [[0, 320], [1110, 1270], [3160, 3270], [4820, 5412]],
      [[385, 520], [1460, 1560], [2300, 2470], [3830, 3960], [4510, 4710]],
    ];
    campaigns.forEach((ranges, k) => {
      const mask = i => plain(i) && !pit(i) && ranges.some(([a, b]) => i * T.ds >= a && i * T.ds < b);
      add(ribbonWall(T, i => side * (wall[i] - 0.015), 0.1, 1.09, side * 8, 1, mask, true), ads[k]);
    });

    // Integrate distance along the actual perimeter. On the outside of
    // the T1 fan, fence length per centreline sample can exceed 10 m.
    let until = 0, post = 0;
    const at = (i, x, y) => {
      const d = side * (wall[i] + x);
      return [T.x[i] + T.nx[i] * d, T.h[i] + camberY(T, i, d) + y, -T.y[i] - T.ny[i] * d];
    };
    for (let i = 0; i < T.N; i++) {
      const j = (i + 1) % T.N;
      const a = at(i, 0.48, -0.14), b = at(j, 0.48, -0.14);
      const len = Math.hypot(a[0] - b[0], a[2] - b[2]);
      while (until < len) {
        const p = (x, y) => {
          const u = at(i, x, y), v = at(j, x, y);
          return u.map((value, k) => value + (v[k] - value) * until / len);
        };
        B.beam(support, p(0.48, -0.14), p(0.48, 3.57), 0.105, { color: zinc });
        B.beam(support, p(0.48, 3.57), p(-0.19, 4.35), 0.095, { color: zinc });
        if (armco(i)) B.beam(support, p(0.14, 0), p(0.14, 1.14), 0.16, { color: zinc });
        if (post % 5 === 0) B.box(support, 0.17, 0.29, 0.17, ...p(0.4, 1.58), { color: amber });
        post++; until += 5;
      }
      if (i % 450 === 449) B.flush(root, () => ({ cast: false }));
      until -= len;
    }
  }
  B.flush(root, () => ({ cast: false }));
  // Combine matching opaque layers across both sides. Cull the much denser
  // three-tier guardrails by region, including in the shadow passes.
  add(mergeGeometries(rails), beam, true);
  add(mergeGeometries(cables), steel);
  add(mergeGeometries(backs), backing);
  markers(root, T);
  root.userData.pitFenceMap = net.map;
  root.userData.panelMaps = ads.map(ad => ad.map);
}
