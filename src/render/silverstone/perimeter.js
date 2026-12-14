import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, lin } from '../batch.js';
import { barrier, fenceFine, contactStrip, tyreWall } from '../detail.js';
import { ribbon, ribbonWall, profileStrip, camberY } from '../ribbons.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { boardNumber } from '../textures.js';

// Painted boards, also used on the trusses spanning the course.
export function sign(text, base = '#131921', ink = '#fafafa') {
  const [c, g] = cnv(1024, 128);
  g.fillStyle = base; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    const x = 35 + i * 34;
    g.moveTo(x, 100); g.lineTo(x + 49, 28); g.lineTo(x + 77, 28); g.lineTo(x + 28, 100);
    g.fillStyle = ['#ed2534', '#ffffff', '#2677cb'][i]; g.fill();
  }
  g.font = 'italic 900 96px Arial, sans-serif';
  g.fillStyle = ink; g.textAlign = 'center';
  g.fillText(text, 585, 98, 770);
  return canvasTex(c, { repeat: true });
}

export function silverstoneSign(root) {
  return root.userData.silverstoneSign ??= sign('THE AIRFIELD');
}

function impactTexture() {
  const [c, g] = cnv(1024, 128), rnd = rng(1950);
  for (let i = 0; i < 8; i++) {
    const x = i * 128;
    g.fillStyle = i < 4 ? '#cf1834' : '#ecece9'; g.fillRect(x, 0, 128, 128);
    const roll = g.createLinearGradient(x, 0, x + 128, 0);
    for (const [t, a] of [[0, 0.6], [0.05, 0.15], [0.12, 0], [0.9, 0], [1, 0.45]]) {
      roll.addColorStop(t, 'rgba(15,14,16,' + a + ')');
    }
    g.fillStyle = roll; g.fillRect(x, 0, 128, 128);
    for (const y of [14, 108]) {
      g.fillStyle = '#0003'; g.fillRect(x, y, 128, 4);
      g.fillStyle = '#fff5'; g.fillRect(x, y + 3, 128, 1);
    }
  }
  for (let j = 0; j < 800; j++) {
    g.fillStyle = 'rgba(24,21,19,' + rnd() * 0.19 + ')';
    g.fillRect(rnd() * 1024, 128 - rnd() ** 2 * 118, 1 + rnd() ** 3 * 52, rnd() * 2);
  }
  return canvasTex(c, { repeat: true });
}

function markers(root, T, steel) {
  const B = new Batch(), boards = new Map();
  // Place the Vale boards opposite the entry lane and keep the paved
  // escapes clear. The other distances point to the start of turn-in.
  for (const [turn, side, count] of [[264, 1, 2], [748, 1, 3], [1790, -1, 4],
    [2900, 1, 3], [3450, -1, 2], [4860, 1, 3], [5370, 1, 3]]) {
    for (let n = 50; n <= count * 50; n += 50) {
      if (!boards.has(n)) boards.set(n, new THREE.MeshStandardMaterial({ map: boardNumber(String(n)), vertexColors: true }));
      const i = Math.round((turn - n) / T.ds), e = T.edges[side];
      const d = side * Math.min(e.wall[i] - 1, Math.max(T.halfWidth[i] + 4.7, e.paved[i] + 1.5));
      const pt = T.pit.pos(i * T.ds, d);
      B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2 - side * 0.14)
        .setPosition(pt.x, pt.h + camberY(T, i, d), -pt.y));
      for (const x of [-0.52, 0.52]) B.box(steel, 0.06, 1.1, 0.06, x, 0.4, -0.09, { color: lin('#54585a'), skip: 'b' });
      B.box(steel, 1.55, 1.1, 0.1, 0, 1.04, -0.06, { color: lin('#1d2024') });
      B.quad(boards.get(n), [-0.74, 0.52, 0], [0.74, 0.52, 0], [0.74, 1.56, 0], [-0.74, 1.56, 0]);
    }
  }
  B.flush(root);
}

export function buildPerimeter(root, T) {
  const mat = props => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...props });
  const concrete = mat({ map: barrier(), roughness: 0.87 });
  const rail = mat({ color: 0xb6bbc0, metalness: 0.54, roughness: 0.47 });
  const steel = mat({ vertexColors: true, metalness: 0.44, roughness: 0.58 });
  steel.userData.noUV = true;
  const net = mat({ map: fenceFine(), transparent: true, depthWrite: false });
  root.userData.pitFenceMap = net.map;
  const rubber = mat({ map: tyreWall(), roughness: 0.92 });
  const dark = mat({ color: 0x26282b, roughness: 0.91 });
  const blocks = mat({ map: impactTexture(), roughness: 0.64 });
  const banners = [
    [mat({ map: silverstoneSign(root) }), [[0, 160], [2230, 2350], [2620, 2720], [5670, 5891]]],
    [mat({ map: sign('GRAND PRIX', '#143861') }), [[1340, 1520], [2560, 2620], [3190, 3280], [4420, 4590]]],
  ];
  const occlusion = new THREE.MeshBasicMaterial({ map: contactStrip(), color: 0, transparent: true,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -1 });
  const add = (g, m, cast = false) => {
    if (!g.index.count) return;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    if (m === net) { mesh.renderOrder = 3; mesh.userData.noAO = true; }
    root.add(mesh);
  };
  for (const side of [1, -1]) {
    const { wall, gravel, paved, open } = T.edges[side];
    const pit = i => side === T.pit.side && T.pit.zone[i];
    const closed = i => !open[i] && (side !== T.pit.side || !T.pit.entryGap[i]);
    const line = i => side * wall[i];
    const impact = i => closed(i) && !pit(i) && (gravel[i] - paved[i] > 1 || paved[i] > 20);
    const signAt = i => banners.find(([, intervals]) => intervals.some(([a, b]) => i * T.ds >= a && i * T.ds < b));
    const armco = i => closed(i) && !impact(i) && !pit(i) && !signAt(i) && i * T.ds > 220 && i * T.ds < 5660;
    const plain = i => closed(i) && !armco(i) && !impact(i);
    // Offset zero is the collision face, including on the red and white
    // absorbers. The tyre packs sit behind, never in front of that face.
    const sweep = (profile, mask, uLen) => profileStrip(T,
      { side, d: line, profile, mask, uLen, compact: true, uv: !!uLen });
    const strip = (profile, material, mask, uLen, cast) => add(sweep(profile, mask, uLen), material, cast);
    strip([[0, -0.1, 0], [0, 0.23, 0.23], [0.1, 1.12, 0.95], [0.49, 1.12, 1], [0.49, -3.6, 0]],
      concrete, plain, 8, true);
    strip([[0, -0.12, 0], [0, 1.02, 0.92], [0.07, 1.1, 1], [0.72, 1.1, 1]], blocks, impact, 8, true);
    strip([[0.72, -0.2, 0], [0.72, 1.42, 1]], rubber, impact, 5.3);
    strip([[0.72, 1.42, 0], [1.52, 1.42, 1], [1.52, -3.6, 0]], dark, impact);
    strip([[0.2, -0.1, 0], [0.2, 0.12, 0.2], [0.55, 0.12, 0.25], [0.55, -3.6, 0]], concrete, armco, 6);
    // Merge top to bottom so distant rails retain their draw order when
    // depth values tie. Keep cables separate as only the rails cast shadows.
    const rails = [0.8, 0.46, 0.12].map(y => sweep([[0.08, y, 0], [0, y + 0.07, 0.2],
      [0.065, y + 0.16, 0.5], [0, y + 0.26, 0.8], [0.08, y + 0.33, 1]], armco));
    add(mergeGeometries(rails), rail, true);
    for (const campaign of banners) {
      const visible = i => plain(i) && signAt(i) === campaign && !pit(i);
      add(ribbonWall(T, line, 0.14, 1.13, side * 8, 1, visible, true), campaign[0]);
    }
    strip([[0.44, 1.08, 0], [0.44, 3.88, 2.8], [-0.21, 4.64, 3.8]], net, closed, 1.12);
    const cables = [4.64, 3.88, 2.48].map(y => {
      const x = y > 4 ? -0.21 : 0.44;
      return sweep([[x, y - 0.014, 0], [x, y + 0.014, 1]], closed);
    });
    add(mergeGeometries(cables), rail);
    add(ribbon(T, { d0: line, d1: i => line(i) - side * 1.3, y: () => 0.006, mask: closed, compact: true }), occlusion);

    // Space uprights by actual fence length through the large escape fans.
    const B = new Batch(), zinc = lin('#7a8187'), orange = lin('#fa7928');
    const foot = i => {
      const d = line(i) + side * 0.48;
      return [T.x[i] + d * T.nx[i], T.h[i] + camberY(T, i, d), -T.y[i] - d * T.ny[i]];
    };
    let distance = 0, post = 0;
    for (let i = 0; i < T.N; i++) {
      if (!closed(i)) { distance = 0; continue; }
      const a = foot(i), b = foot((i + 1) % T.N), len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      // Finish exposed runs at a post, with a closed end on the barrier.
      const next = (i + 1) % T.N;
      if (!pit(i) && (open[(i + T.N - 1) % T.N] || open[next])) {
        const k = open[next] ? next : i;
        const [x, y, z] = foot(k);
        const point = (d, h) => [x + T.nx[k] * side * d, y + h, z - T.ny[k] * side * d];
        const depth = impact(i) ? 1.04 : .08, top = impact(i) ? 1.4 : 1.1;
        B.quad(steel, point(-.48, -.3), point(depth, -.3), point(depth, top), point(-.48, top), { color: zinc });
        if (k === next) {
          B.beam(steel, point(0, -.17), point(0, 3.91), .096, { color: zinc });
          B.beam(steel, point(0, 3.88), point(-.65, 4.67), .09, { color: zinc });
        }
      }
      for (; distance < len; distance += 5) {
        const [x, y, z] = a.map((v, j) => v + (b[j] - v) * distance / len);
        const point = (off, h) => [x + T.nx[i] * side * off, y + h, z - T.ny[i] * side * off];
        B.beam(steel, point(0, -0.17), point(0, 3.91), 0.096, { color: zinc });
        B.beam(steel, point(0, 3.88), point(-0.65, 4.67), 0.09, { color: zinc });
        if (armco(i)) B.box(steel, 0.15, 1.18, 0.15, ...point(-0.31, 0.54), { color: zinc });
        if (++post % 8 === 0) B.box(steel, 0.2, 0.32, 0.2, ...point(-0.04, 1.67), { color: orange });
      }
      distance -= len;
      if (i % 400 === 399) B.flush(root, () => ({ cast: false }));
    }
    B.flush(root, () => ({ cast: false }));
  }
  markers(root, T, steel);
}
