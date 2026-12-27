import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { terrainGrid } from '../hallbergLandscape.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { panelUV, signage } from './perimeter.js';

const smooth = THREE.MathUtils.smoothstep;

export const monzaLandscape = {
  grass: [85, 112, 52], terrain: [70, 95, 47], dry: .32, hills: 7, fields: .08,
  kinds: ['oak', 'beech'], count: 9400, treeCell: 840, tightForest: true, town: false,
  terrainGrid, treeBelts: avenues,
  // A warm early September afternoon with a little haze over the park.
  day: { elev: 45, az: -32, sun: 4.4, hemi: .69, cover: .26, soft: .12, fogD: .00048 },
};

// Dense broadleaf crowns close over both sides of the Lesmos and the
// descent to Serraglio. Break the line for spectator access and the pits.
function avenues(T, spots, heightAt, blocked) {
  const random = rng(1955);
  for (const [start, end, depth] of [[730, 1650, 3], [1690, 1870, 2], [1910, 3348, 4],
    [3391, 3550, 5], [3640, 3880, 2], [3930, 4470, 3], [4550, 5110, 2],
    [295, 622, 5], [5140, 5350, 3]]) {
    for (const side of [1, -1]) for (let row = 0; row < depth; row++) {
      const edge = T.edges[side];
      for (let s = start; s < end; s += 7 + 4 * random()) {
        const i = Math.round(s / T.ds), d = side * (edge.wall[i] + 7 + row * 11 + 5 * random());
        const x = T.x[i] + (edge.shiftX?.[i] ?? 0) + d * T.nx[i];
        const y = T.y[i] + (edge.shiftY?.[i] ?? 0) + d * T.ny[i];
        if (blocked(x, y)) continue;
        const { h, i: j, dist, lat } = heightAt(x, y);
        // A return leg can lie much closer than the sample that planted it.
        if (dist < T.edges[lat > 0 ? 1 : -1].wall[j] + 6) continue;
        const kind = random() < .54 ? 'oak' : 'beech';
        // The older trees behind the bank stand well above the guardrail.
        const scale = 1.08 + .62 * random() + (s > 3380 && s < 3460 ? .32 : 0);
        spots[kind].push([x, h - .4, -y, scale, Math.PI * random()]);
      }
    }
  }
}

// Weathered expansion joints, old lane stripes and lichen on the concrete.
function bankingMap() {
  const [c, g] = cnv(768, 512), random = rng(1961);
  g.fillStyle = '#a49e91'; g.fillRect(0, 0, 768, 512);
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 768; x += 192) {
      g.fillStyle = random() < .5 ? '#21201b16' : '#fffcea14'; g.fillRect(x, y, 192, 128);
      g.strokeStyle = '#3939318a'; g.lineWidth = 2; g.strokeRect(x, y, 192, 128);
    }
  }
  g.fillStyle = '#fffee196';
  for (const y of [18, 170, 337, 484]) g.fillRect(0, y, 768, 5);
  for (let i = 0; i < 6400; i++) {
    g.fillStyle = random() < .57 ? '#453a3024' : '#fff8e62a';
    g.fillRect(768 * random(), 512 * random(), 1 + 22 * random() ** 5, 2 * random());
  }
  g.fillStyle = '#45512c42';
  for (let i = 0; i < 800; i++) {
    g.fillRect(768 * random(), (i % 2 ? 512 : 0) + (i % 2 ? -1 : 1) * 44 * random() ** 3, 42 * random(), 3);
  }
  return canvasTex(c, { repeat: true });
}

// Narrow the abandoned approach into a service drive behind the Alta
// Velocità tribunes. Its far end opens onto the hospitality forecourt.
function accessRoad(T, B, stone, start, u0, v0, clear, heightAt) {
  const tx = T.tx[0], ty = T.ty[0], asphalt = lin('#686762'), edge = lin('#bcb9ab');
  let left = start(7), right = start(-7);
  for (let i = 1; i <= 72; i++) {
    const v = THREE.MathUtils.lerp(v0, 225, i / 72);
    const u = 54 + (u0 - 54) * Math.exp((v - v0) / 18) + 18 * smooth(417 - v, 0, 116);
    const w = 3.4 + 3.6 * (1 - smooth(v0 - v, 0, 46)) + 8 * smooth(312 - v, 0, 32);
    const x = ty * u + tx * v, y = ty * v - tx * u;
    clear.push({ x, y, r: w + 5 });
    const point = d => {
      const px = x - d * ty, py = y + d * tx;
      return [px, heightAt(px, py).h + .12, -py];
    };
    const a = point(w), b = point(-w);
    B.quad(stone, left, a, b, right, { color: asphalt });
    B.beam(stone, left, a, .22, { color: edge });
    B.beam(stone, right, b, .22, { color: edge });
    left = a; right = b;
  }
}

// A separate scenery mesh for the surviving parts of the 1955 high-speed
// oval. Work in metres forward (v) and right (u) from the grid. Fit the
// north arc through the road crossing so the bridge follows the bank.
function highSpeedOval(root, T, heightAt, clear) {
  const B = new Batch();
  const mat = opts => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...opts });
  const slab = mat({ map: bankingMap(), roughness: .96 }), stone = mat({ roughness: .93 });
  const iron = mat({ metalness: .44, roughness: .56 }), sign = mat({ map: signage(root) });
  stone.userData.noUV = iron.userData.noUV = true;
  const grey = lin('#9b9688'), dark = lin('#696860'), rail = lin('#4e4940'), pale = lin('#d1caba');
  const crossing = T.pit.pos(3370, 0), tx = T.tx[0], ty = T.ty[0];
  const R = 320, u = crossing.x * ty - crossing.y * tx, v = crossing.x * tx + crossing.y * ty;
  const angle = Math.acos((u - R) / R);
  const north = v - R * Math.sin(angle), south = -663, length = north - south;
  const pitch = 6;
  // Reserve the whole span of the modern road including both catch fences.
  const span = Math.max(T.wallL[crossing.i], T.wallR[crossing.i]) + 6;
  const bays = Math.ceil(span / pitch);
  const [v0, v1] = panelUV(3370);
  const start = Math.ceil((angle - 2.48) * R / pitch), end = Math.floor(((angle + 2.52) * R + length) / pitch);
  let previous;
  for (let n = start; n <= end; n++) {
    const s = n * pitch - R * angle;
    const a = (THREE.MathUtils.clamp(s, 0, length) - s) / R;
    const cu = Math.cos(a), cv = Math.sin(a);
    const U = R * (1 + cu), V = north - THREE.MathUtils.clamp(s, 0, length) + R * cv;
    const x = U * ty + V * tx, y = V * ty - U * tx;
    const dx = cu * ty + cv * tx, dy = cv * ty - cu * tx;
    if (n % 2 === 0) clear.push({ x, y, r: 16 });

    // Transition to the flat back straight. Over the underpass raise the
    // inside edge and ease the banking, leaving room for the concrete girders.
    const transition = Math.min(Math.max(-s, s - length), (n - start) * pitch, (end - n) * pitch);
    const bank = smooth(transition, 0, 155);
    const bridge = 1 - smooth(Math.abs(n) - bays, 0, 18);
    const ground = heightAt(x, y).h;
    const base = THREE.MathUtils.lerp(ground + .36, crossing.h + 7.1, bridge);
    const at = (d, lift = 0) => {
      const t = d + 7, rise = bank * (.18 * t + .022 * t * t);
      return [x + d * dx, base + rise * (1 - .46 * bridge) + lift, -y - d * dy];
    };
    const foot = d => [x + d * dx, ground - 2, -y - d * dy];
    const onSpan = Math.abs(n) < bays;
    if (n === start) accessRoad(T, B, stone, at, U, V, clear, heightAt);
    if (previous) {
      const p = previous;
      // Four facets across the concave section. Keep separate normals on
      // the slab edges and the beam underneath.
      for (let k = 0; k < 4; k++) {
        const i = -7 + 3.5 * k, j = i + 3.5;
        B.quad(slab, p(i), at(i), at(j), p(j), { uv: [(n - 1) / 4, k / 4, n / 4, (k + 1) / 4] });
        B.quad(stone, at(i, -.32), p(i, -.32), p(j, -.32), at(j, -.32), { color: dark });
      }
      for (const d of [-7, 7]) B.quad(stone, p(d), at(d), at(d, -.33), p(d, -.33), { color: grey });
      if (n > -bays && n <= bays) {
        // Soffit, deep outside fascia and longitudinal ribs. A continuous
        // band faces cars descending from Serraglio.
        B.quad(stone, p(-7, -1.32), at(-7, -1.32), at(7, -5), p(7, -5), { color: dark });
        B.quad(stone, p(-7, -.3), at(-7, -.3), at(-7, -1.33), p(-7, -1.33), { color: grey });
        B.quad(stone, p(7, -.3), at(7, -.3), at(7, -5.02), p(7, -5.02), { color: grey });
        B.quad(sign, at(7.05, -4.65), p(7.05, -4.65), p(7.05, -.78), at(7.05, -.78),
          { uv: [(bays - n) / (2 * bays), v0, (bays - n + 1) / (2 * bays), v1] });
        for (let d = -6; d <= 6; d += 3) {
          const h = crossing.h + 5.68;
          const rib = f => [f(d)[0], h, f(d)[2]];
          B.beam(stone, rib(p), rib(at), .28, { color: grey });
        }
      }
      if (bank > .03) {
        B.beam(iron, p(6.88, .55), at(6.88, .55), .24, { color: rail });
        B.beam(iron, p(6.88, .96), at(6.88, .96), .11, { color: rail });
      }
    }
    if (bank > .03) B.beam(iron, at(6.88, -.18), at(6.88, 1.05), .14, { color: rail });
    if (!onSpan && bank > .03) {
      const abutment = Math.abs(n) === bays;
      const width = abutment ? 2.2 : .48;
      B.beam(stone, foot(5.6), at(5.6, -.24), width, { color: abutment ? pale : grey });
      B.beam(stone, foot(-3.2), at(-3.2, -.24), width, { color: grey });
      B.beam(stone, foot(-3.2), at(5.6, -.56), .43, { color: dark });
      for (let i = -7; i < 7; i += 3.5) {
        B.beam(stone, at(i, -.55), at(i + 3.5, -.55), .62, { color: grey });
        if (abutment) B.quad(stone, foot(i), foot(i + 3.5), at(i + 3.5), at(i), { color: dark });
      }
    }
    previous = at;
  }
  for (const mesh of B.flush(root)) mesh.name = 'Pista di Alta Velocità';
}

export function buildMonzaPark(root, T, heightAt, treeClear) {
  highSpeedOval(root, T, heightAt, treeClear);
  // At the chicanes the closest sampled centre line can belong to either
  // turn. Protect the actual outside of the escape road against scrub.
  for (const side of [1, -1]) {
    T.edges[side].fan.forEach((row, i) => {
      if (i % 3 === 0) {
        const { x, y } = row.at(-1);
        treeClear.push({ x, y, r: 8 });
      }
    });
  }
  // scenery.js plants a second belt and low scrub after buildings and
  // garages are added. Use the same exclusions as the large canopies.
  root.userData.woodland = (x, y) => !treeClear.some(p => (x - p.x) ** 2 + (y - p.y) ** 2 < p.r ** 2);
}
