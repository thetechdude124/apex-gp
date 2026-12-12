import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { profileStrip, ribbonWall, camberY, ribbon } from '../ribbons.js';
import { barrier, fenceFine, tyreWall, contactStrip } from '../detail.js';
import { boardNumber } from '../textures.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';

// Hoarding runs in lap order. Kept in one atlas for the entire perimeter,
// with a plain green retaining wall in the descent through the park.
const panels = [
  [455, '#151c27', '#ffffff', 'aws'], [664, '#033e43', '#ffffff', 'crypto.com'],
  [920, '#203676', '#ffffff', 'BARILLA'], [1510, '#078d89', '#ffffff', 'aramco'],
  [1670, '#14191b', '#ffffff', 'TAG HEUER'], [2190, '#087241', '#ffffff', 'Heineken   ★   0.0'],
  [2510, '#54132e', '#fbf6ec', 'QATAR AIRWAYS'], [2750, '#b82328', '#ffffff', 'Lenovo'],
  [3220, '#141d32', '#f7f4e9', '✴ MSC'], [3560, '#292139', '#ffffff', 'LOUIS VUITTON'],
  [4200, '#ffdb05', '#db1827', 'PIRELLI'], [4400, '#1769b4', '#ffffff', 'AMERICAN EXPRESS'],
  [4550, '#54132e', '#ffffff', 'QATAR AIRWAYS'], [4910, '#151c27', '#ffffff', 'aws'],
];

export function signage(root) {
  if (root.userData.imolaSigns) return root.userData.imolaSigns;
  const [c, g] = cnv(1024, 128 * panels.length);
  panels.forEach(([, bg, fg, label], i) => {
    g.save(); g.translate(0, 128 * i);
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
    g.fillStyle = fg; g.textAlign = 'center';
    const n = label.length < 8 ? 2 : 1;
    g.font = label === 'PIRELLI' ? 'italic 1000 88px Arial' :
      label === 'aws' ? 'bold 82px Arial' : label.length > 10 ? 'bold 73px Georgia' : 'bold 86px Arial';
    for (let k = 0; k < n; k++) {
      const x = (k + 0.5) * 1024 / n;
      g.fillText(label, x, label === 'aws' ? 76 : 93, 890 / n);
      if (label === 'aws') {
        g.strokeStyle = '#f69a20'; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 80, 83);
        g.quadraticCurveTo(x, 126, x + 82, 80); g.lineTo(x + 68, 78); g.stroke();
      }
    }
    g.fillStyle = '#0002'; g.fillRect(0, 0, 3, 128);
    g.restore();
  });
  root.userData.imolaSigns = canvasTex(c, { repeat: true });
  return root.userData.imolaSigns;
}

export function panelUV(m) {
  const i = panels.findIndex(p => m < p[0]);
  return [1 - (i + 0.986) / panels.length, 1 - (i + 0.014) / panels.length];
}

function cushions() {
  const [c, g] = cnv(1024, 128), random = rng(1953);
  for (let k = 0; k < 8; k++) {
    const x = 128 * k;
    g.fillStyle = k < 4 ? '#d02232' : '#e7e5db'; g.fillRect(x, 0, 128, 128);
    const light = g.createLinearGradient(x, 0, x + 128, 0);
    for (const [at, shade] of [[0, '#17121888'], [0.08, '#ffffff33'], [0.9, '#ffffff00'], [1, '#20181177']]) light.addColorStop(at, shade);
    g.fillStyle = light; g.fillRect(x, 0, 128, 128);
    for (const y of [22, 100]) for (const u of [8, 120]) {
      g.fillStyle = '#26262a'; g.beginPath(); g.arc(x + u, y, 3, 0, 7); g.fill();
    }
  }
  g.fillStyle = '#261f1720';
  for (let i = 0; i < 56; i++) g.fillRect(random() * 1024, random() * 84 + 25, random() * 165, random() * 4);
  return canvasTex(c, { repeat: true });
}

// Low boards stand on the verge in pairs, including the 50 m reference
// on the way down to Acque. Don't put a board in the pit exit or gravel.
function markers(root, T) {
  const B = new Batch(), steel = new THREE.MeshStandardMaterial({ vertexColors: true });
  const boards = new Map();
  for (const [turn, max] of [[675, 200], [1310, 150], [1670, 150], [2308, 100],
    [2720, 50], [3340, 150], [4122, 150]]) {
    for (let n = 50; n <= max; n += 50) for (const side of [1, -1]) {
      const i = Math.round((turn - n) / T.ds), e = T.edges[side];
      if (e.gravel[i] > e.paved[i] + 1) continue;
      const d = side * Math.min(e.wall[i] - 1.4, T.halfWidth[i] + 3.4);
      const pt = T.pit.pos(i * T.ds, d);
      B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2 - side * 0.17)
        .setPosition(pt.x, pt.h + camberY(T, i, d), -pt.y));
      if (!boards.has(n)) boards.set(n, new THREE.MeshStandardMaterial({ map: boardNumber(String(n)), vertexColors: true }));
      B.box(steel, 1.58, 0.94, 0.23, 0, 0.45, -0.13, { color: lin('#262627') });
      B.quad(boards.get(n), [-0.78, 0, 0], [0.78, 0, 0], [0.78, 0.91, 0], [-0.78, 0.91, 0]);
    }
  }
  // Flexible marker on the back edge of the yellow right-hand kerb.
  const tip = T.pit.pos(3359, -7.82);
  const h = tip.h + camberY(T, tip.i, -7.82);
  B.setFrame(new THREE.Matrix4().makeTranslation(tip.x, h, -tip.y));
  for (let i = 0; i < 5; i++) {
    B.tube(steel, [0, i * 0.16, 0], [0, (i + 1) * 0.16, 0], 0.051, 8,
      { color: lin(i % 2 ? '#f4f4eb' : '#ec5012') });
  }
  B.flush(root);
}

export function perimeter(root, T) {
  const mat = opts => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...opts });
  const stone = mat({ map: barrier(), roughness: 0.86 });
  const steel = mat({ color: 0xa1a4a1, metalness: 0.58, roughness: 0.48 });
  const lime = mat({ color: 0x71aa43, map: stone.map, roughness: 0.8 });
  const blocks = mat({ map: cushions(), roughness: 0.75 });
  const rubber = mat({ map: tyreWall(), roughness: 0.97 });
  const cap = mat({ color: 0x222124, roughness: 0.95 });
  const net = mat({ map: fenceFine(), transparent: true, depthWrite: false, roughness: 0.8 });
  root.userData.pitFenceMap = net.map;
  const ad = mat({ map: signage(root), roughness: 0.62 });
  const shade = new THREE.MeshBasicMaterial({ color: 0x050504, map: contactStrip(), transparent: true,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const post = mat({ vertexColors: true, metalness: 0.46, roughness: 0.58 });
  const zinc = lin('#7d8183'), orange = lin('#eb6218');
  const add = (g, m, cast = false) => {
    if (!g.index.count) return;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    if (m === net) { mesh.renderOrder = 3; mesh.userData.noAO = true; }
    root.add(mesh);
  };
  // The race direction wall is inside the paddock perimeter. Keep
  // its entry and exit ends clear for the game's guide markers.
  const pitFace = ribbonWall(T, () => T.pit.side * (T.pit.wallD - 0.34), 0.04, 1.04, -8, 1,
    i => T.pit.wall[i] && T.pit.wall[(i + 1) % T.N], true);
  const [bottom, top] = panelUV(0), tex = pitFace.attributes.uv;
  for (let k = 0; k < tex.count; k++) tex.setY(k, k % 2 ? top : bottom);
  add(pitFace, ad);

  for (const side of [1, -1]) {
    const { wall, paved, gravel, shiftX, shiftY } = T.edges[side];
    const path = !shiftX ? T : { ...T, x: T.x.map((v, i) => v + shiftX[i]), y: T.y.map((v, i) => v + shiftY[i]) };
    const pit = i => T.pit.side === side && T.pit.zone[i];
    const hill = i => side < 0 && i * T.ds > 2490 && i * T.ds < 2720;
    const trap = i => !pit(i) && !hill(i) && gravel[i] > paved[i] + 2;
    const rail = i => !pit(i) && !hill(i) && !trap(i) && i * T.ds > 414 && i * T.ds < 4430;
    const d = i => side * wall[i];
    const sweep = (profile, m, mask, uLen = 6, cast = false) =>
      add(profileStrip(path, { side, d, profile, mask, uLen, compact: true, uv: !!m.map }), m, cast);
    // Every cross-section starts at the collision face. Bury the back in
    // the bank and sit the debris screen behind the top rail.
    sweep([[0, -0.12, 0], [0.1, 0.5, 0.4], [0.12, 1.12, 1], [0.5, 1.12, 1], [0.5, -4, 0]],
      stone, i => !hill(i) && !trap(i) && !rail(i), 8, true);
    sweep([[0, -0.12, 0], [0, 1.76, 1], [0.54, 1.76, 1], [0.54, -3, 0]], lime, hill, 8, true);
    sweep([[0.42, -3.5, 0], [0.42, 0.24, 1]], stone, rail);
    for (const h of [0.1, 0.44, 0.78]) {
      sweep([[0.06, h], [0, h + 0.07], [0.068, h + 0.17],
        [0, h + 0.255], [0.06, h + 0.34]], steel, rail, 4, true);
    }
    sweep([[0.07, -0.1, 0], [0, 0.08, 0.08], [0, 1.05, 0.96], [0.09, 1.12, 1], [0.68, 1.12, 1]], blocks, trap, 8, true);
    sweep([[0.64, 0.04, 0], [0.64, 1.44, 1]], rubber, trap, 5.4);
    sweep([[0.63, 1.44], [1.4, 1.44], [1.4, -4]], cap, trap);
    sweep([[0.54, 1, 0], [0.54, 3.6, 2.6], [-0.13, 4.44, 3.69]], net, null, 1.1);
    const wires = [[0.52, 3.57], [-0.14, 4.41]].map(([x, y]) => [[x, y], [x, y + 0.045]]);
    add(profileStrip(path, { side, d, profiles: wires, uv: false }), steel);
    add(ribbon(path, { d0: d, d1: i => d(i) - side, y: () => 0.002 }), shade);
    const adverts = ribbonWall(path, i => d(i) - side * 0.028, 0.1, 1.1, side * 8, 1,
      i => !hill(i) && !pit(i) && (!trap(i) || wall[i] > 32) && (i * T.ds < 290 || i * T.ds > 518));
    // Give each segment its own UVs so different partners meet at a seam.
    const geo = adverts.toNonIndexed(), uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k += 6) {
      const [lo, hi] = panelUV(adverts.index.getX(k) / 2 * T.ds);
      for (let q = k; q < k + 6; q++) uv.setY(q, uv.getY(q) ? hi : lo);
    }
    const boards = new THREE.Mesh(geo, ad);
    boards.receiveShadow = true; root.add(boards);
    adverts.dispose();

    const B = new Batch({ uv: false });
    let gap = 0, count = 0;
    const point = (i, x, h) => {
      const u = d(i) + side * x;
      return [path.x[i] + u * T.nx[i], T.h[i] + camberY(T, i, u) + h, -path.y[i] - u * T.ny[i]];
    };
    for (let i = 0; i < T.N; i++) {
      const j = (i + 1) % T.N, a = point(i, 0.56, 0), b = point(j, 0.56, 0);
      const len = Math.hypot(a[0] - b[0], a[2] - b[2]);
      for (; gap < len; gap += 4.5) {
        const at = (x, h) => {
          const u = point(i, x, h), v = point(j, x, h);
          return u.map((value, k) => value + (v[k] - value) * gap / len);
        };
        B.beam(post, at(0.57, -0.1), at(0.57, 3.59), 0.105, { color: zinc });
        B.beam(post, at(0.57, 3.59), at(-0.14, 4.5), 0.086, { color: zinc });
        if (rail(i)) B.beam(post, at(0.14, -0.1), at(0.14, 1.08), 0.15, { color: zinc });
        if (++count % 9 === 0) B.box(post, 0.21, 0.45, 0.17, ...at(0.44, 1.6), { color: orange });
      }
      gap -= len;
      if (i % 380 === 379) B.flush(root, () => ({ cast: false }));
    }
    B.flush(root, () => ({ cast: false }));
  }
  markers(root, T);
}
