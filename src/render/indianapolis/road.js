// Low side of the banking, apron, pit concrete and the oval's retaining walls.
import * as THREE from 'three';
import { Batch, lin, splitForCulling } from '../batch.js';
import { camberY, ribbon, profileStrip } from '../ribbons.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { fenceFine, barrier } from '../detail.js';
import { grass, concrete } from '../textures.js';
import { grassSurface, runoffSurface } from '../surface.js';

// A yard of exposed brick continues across pit road to the Pagoda plaza.
// Nine courses of alternating bond, with worn edges and two polished bands.
export function yardOfBricks() {
  const [c, g] = cnv(128, 4096), rand = rng(1909);
  g.fillStyle = '#64544e';
  g.fillRect(0, 0, c.width, c.height);
  for (let col = 0; col < 9; col++) {
    const x = col * 14;
    for (let y = col % 2 ? -13 : 0; y < c.height; y += 26) {
      const v = Math.floor(rand() * 45);
      g.fillStyle = 'rgb(' + (136 + v) + ',' + (62 + v) + ',' + (42 + v) + ')';
      g.fillRect(x + 1, y + 1, 13, 25);
      g.fillStyle = 'rgba(255,215,154,.28)';
      g.fillRect(x + 1, y + 1, 13, 1.5);
      g.fillRect(x + 1, y + 1, 1.5, 25);
      g.fillStyle = 'rgba(56,33,26,.13)';
      for (let i = 0; i < 18; i++) g.fillRect(x + 12 * rand(), y + 23 * rand(), 2, 2);
    }
  }
  for (const y of [2940, 3110]) {
    const rub = g.createLinearGradient(0, y - 52, 0, y + 52);
    rub.addColorStop(0, 'rgba(10,8,7,0)'); rub.addColorStop(.5, 'rgba(10,8,7,.38)'); rub.addColorStop(1, 'rgba(10,8,7,0)');
    g.fillStyle = rub; g.fillRect(0, y - 52, 128, 104);
  }
  return canvasTex(c, { aniso: 16 });
}

export function buildOvalEdges(root, T, asp, sc) {
  const run = runoffSurface(asp);
  const verge = grassSurface(grass(sc.grass, sc.dry), { base: sc.grass, dry: sc.dry, stripe: .08, stripeW: 5 });
  const slab = new THREE.MeshStandardMaterial({ map: concrete(), color: 0xb1aeaa, roughness: .86 });
  const edge = i => T.halfWidth[i], toe = i => edge(i) + 2.5;
  const paving = i => T.edges[1].paved[i];
  const fastLane = i => Math.min(19.6, paving(i));
  const strip = (mat, d0, d1, mask) => {
    const mesh = new THREE.Mesh(ribbon(T, { d0, d1, mask, compact: true, uScale: 1 / 7, vScale: 7 }), mat);
    mesh.receiveShadow = true; root.add(mesh);
  };
  // Separate ribbons at the bottom of the bank so the pavement folds
  // exactly where the physics flattens out. Pit stalls are on concrete.
  strip(run, i => -edge(i), i => -T.wallR[i]);
  strip(run, edge, toe);
  strip(run, toe, fastLane, i => fastLane(i) > toe(i));
  strip(slab, fastLane, paving, i => paving(i) > fastLane(i));
  strip(verge, paving, i => T.wallL[i], i => T.wallL[i] > paving(i));
  retainingWalls(root, T);
  return { run, verge, slab };
}

// A steel face on retaining concrete, cable fence and returned top.
// The inside wall opens completely behind the pit stalls.
function retainingWalls(root, T) {
  const concrete = new THREE.MeshStandardMaterial({ map: barrier(), roughness: .87, side: THREE.DoubleSide });
  const steel = new THREE.MeshStandardMaterial({ color: 0xe9e8e1, roughness: .58, metalness: .16 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x124a8a, roughness: .6 });
  const net = root.userData.pitFenceMap = fenceFine();
  const wire = new THREE.MeshStandardMaterial({
    map: net, side: THREE.DoubleSide, transparent: true, depthWrite: false, alphaTest: .025, roughness: .67,
  });
  const structure = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .46, roughness: .56 });
  const B = new Batch({ uv: false }), grey = lin(0x646b72), zinc = lin(0x999c9c);
  for (const side of [-1, 1]) {
    const outer = side < 0;
    const d = i => outer ? -T.wallR[i] : T.wallL[i];
    const mask = outer ? null : i => {
      const r = T.pit.rel(i * T.ds);
      return r < -425 || r > 402;
    };
    const section = (mat, profile, uLen = 8) => {
      const g = profileStrip(T, { side, d, profile, mask, compact: true, uLen });
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = mat !== wire;
      mesh.castShadow = mat === concrete;
      if (mat === wire) { mesh.renderOrder = 3; mesh.userData.noAO = true; }
      root.add(mesh);
    };
    const gap = outer ? .34 : 0;
    section(concrete, [[gap, -.32, 0], [gap, 1.19, 1], [gap + .43, 1.19, .68], [gap + .43, -4.4, -3]]);
    if (outer) {
      section(steel, [[0, -.1, 0], [0, .97, .9], [.34, .97, 1]]);
      section(blue, [[.33, 1.02, 0], [.33, 1.17, 1]]);
    }
    const post = gap + .17, high = outer ? 5.35 : 3.58;
    const profile = [[post, 1.18, 0], [post, high, (high - 1.18) / 1.7]];
    if (outer) profile.push([post - .46, 6.27, 3.06], [post - 1.27, 6.84, 3.65]);
    section(wire, profile, 1.7);
    for (let i = 0; i < T.N; i += 3) {
      if (mask && !mask(i)) continue;
      const offset = d(i) + side * post;
      const p = [T.x[i] + offset * T.nx[i], T.h[i] + camberY(T, i, offset), -T.y[i] - offset * T.ny[i]];
      B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i])).setPosition(...p));
      B.box(structure, .115, high - 1.1, .14, 0, (high + 1.1) / 2, 0, { color: grey, skip: 'tb' });
      if (!outer) continue;
      B.beam(structure, [0, high, 0], [0, 6.27, .46], .106, { color: grey });
      B.beam(structure, [0, 6.27, .46], [0, 6.84, 1.27], .096, { color: zinc });
      B.box(structure, .042, .98, .028, 0, .48, post, { color: zinc, skip: 'tb' });
    }
  }
  const [posts] = B.flush(root, () => ({ cast: true, receive: false }));
  root.remove(posts);
  root.add(splitForCulling(posts, 4));
}

// Twin continuous lines through T4 and the warm-up lane. Open both ends
// into a taper at the track edge and hatch the islands beside the barrels.
export function markPitRoad(P, line, bar, yellow) {
  const green = new THREE.Color(0x18d885);
  const open = r => (P.lat(r) - P.edgeD) / (P.laneD - P.edgeD);
  const edge = r => 7.62 + (P.laneD + P.laneHalf - 7.62) * open(r);
  const inside = r => 7.62 + (P.laneD - P.laneHalf - 7.62) * open(r);
  line(P.e0, P.x1, edge, .2, yellow);
  line(P.e0, P.x1, inside, .19);
  bar(P.lim0, 13, 20, .9);
  bar(P.lim1, 13, 20, 1, green);
  for (const [nose, dir] of [[P.nose0, -1], [P.nose1, 1]]) {
    for (let k = 0; k < 9; k++) {
      const a = nose + dir * (5 + 6 * k);
      const slope = r => 12.9 - (r - a) * dir * (1 - k / 12);
      line(Math.min(a, a + dir * 3.5), Math.max(a, a + dir * 3.5), slope, .38);
    }
  }
  // Keep the painted refuge on the far side of the fast lane.
  for (const [a, b] of [[-380, -340], [-66, -20], [30, 324]]) {
    line(a, b, 25.7, .15);
    for (let r = a; r < b - 4; r += 4) line(r, r + 3.5, s => 20 + (s - r) * 1.6, .23);
  }
}
