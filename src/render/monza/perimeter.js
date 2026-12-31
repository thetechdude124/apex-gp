import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { barrier, contactStrip, fenceFine, tyreWall } from '../detail.js';
import { camberY, profileStrip, ribbon } from '../ribbons.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';

// The bridges and fences share one sheet. A short gap between runs leaves
// the silver rails visible and keeps each end of the lettering intact.
const panels = [
  ['POPLAR', '#152339', '#ffffff'], ['TYREX', '#ffdc05', '#c90a24'],
  ['ORBITAL', '#141921', '#ffffff'], ['MERIDIAN AIR', '#581530', '#fffafa'],
  ['Isvind   0.0', '#036644', '#ffffff'], ['Zentriq', '#b0192b', '#ffffff'],
  ['NOVERA', '#173895', '#ffffff'], ['POPLAR PARK', '#152339', '#ffffff'],
];
// Start, end, panel row in the atlas. Rows wrap at the timing line.
const runs = [
  [0, 298, 0], [392, 594, 1], [688, 820, 1],
  [1040, 1310, 4], [1502, 1736, 2], [1930, 2110, 5],
  [2180, 2340, 6], [2450, 2615, 3], [2720, 2930, 4],
  [3190, 3390, 0], [3430, 3570, 1], [3710, 3940, 6],
  [4130, 4350, 2], [4530, 4780, 3], [4880, 5100, 4],
  [5200, 5410, 7], [5430, 5793, 0],
];

export function signage(root) {
  if (root.userData.monzaSigns) return root.userData.monzaSigns;
  const [canvas, g] = cnv(1024, 128 * panels.length);
  panels.forEach(([label, base, ink], row) => {
    g.save();
    g.translate(0, 128 * row);
    g.fillStyle = base; g.fillRect(0, 0, 1024, 128);
    if (row === 0 || row === 7) {
      for (const x of [30, 874]) ['#02935a', '#fffffa', '#e21932'].forEach((colour, j) => {
        const a = x + j * 30;
        g.fillStyle = colour;
        g.beginPath();
        g.moveTo(a, 104); g.lineTo(a + 30, 24); g.lineTo(a + 57, 24); g.lineTo(a + 27, 104);
        g.fill();
      });
    }
    g.fillStyle = ink; g.textAlign = 'center';
    g.font = row === 3 ? 'bold 84px Georgia' : (row < 2 ? 'italic ' : '') + '900 94px Arial';
    const count = row === 1 || row === 5 ? 2 : 1;
    for (let i = 0; i < count; i++) g.fillText(label, (i + .5) * 1024 / count, 97, (row === 7 ? 684 : 844) / count);
    g.fillStyle = '#0003'; g.fillRect(0, 0, 2, 128); g.fillRect(0, 122, 1024, 6);
    g.restore();
  });
  root.userData.monzaSigns = canvasTex(canvas, { repeat: true });
  return root.userData.monzaSigns;
}

function uvRow(row) {
  return [1 - (row + .97) / panels.length, 1 - (row + .03) / panels.length];
}

export function panelUV(s) {
  return uvRow(runs.find(([, end]) => s < end)?.[2] ?? 0);
}

function absorbers(colours) {
  const [canvas, g] = cnv(1024, 128), random = rng(1922);
  for (let x = 0; x < 1024; x += 128) {
    g.fillStyle = colours[Math.floor(x * colours.length / 1024)]; g.fillRect(x, 0, 128, 128);
    const seam = g.createLinearGradient(x, 0, x + 128, 0);
    for (const [u, colour] of [[0, '#140f1899'], [.055, '#fff2'], [.85, '#fff0'], [1, '#16141d88']]) {
      seam.addColorStop(u, colour);
    }
    g.fillStyle = seam; g.fillRect(x, 0, 128, 128);
    for (const y of [17, 112]) for (const dx of [10, 118]) {
      g.fillStyle = '#1c191977'; g.beginPath(); g.arc(x + dx, y, 4, 0, 7); g.fill();
      g.fillStyle = '#aeafab'; g.fillRect(x + dx - 2, y - 2, 4, 3);
    }
  }
  g.fillStyle = '#16131620';
  for (let n = 0; n < 90; n++) g.fillRect(random() * 1024, 40 + random() * 80, random() * 85, random() * 4);
  return canvasTex(canvas, { repeat: true });
}

// Use the length of each individual run along the wall. The outside wall
// at Rettifilo, for example, travels much further than the road centre.
function hoarding(batch, mat, side, point, start, end, row, bottom = .11, top = 1.08) {
  const [v0, v1] = uvRow(row), strip = [];
  let length = 0;
  for (let i = start; i <= end; i++) {
    const low = point(i, bottom), high = point(i, top);
    if (strip.length) {
      const prev = strip.at(-1).low;
      length += Math.hypot(prev[0] - low[0], prev[2] - low[2]);
    }
    strip.push({ low, high, u: length });
  }
  if (length < 5) return;
  const repeats = Math.round(length / (8 * (top - bottom))) / length;
  for (let i = 1; i < strip.length; i++) {
    const a = strip[side > 0 ? i - 1 : i], b = strip[side > 0 ? i : i - 1];
    batch.quad(mat, a.low, b.low, b.high, a.high, { uv: [side * a.u * repeats, v0, side * b.u * repeats, v1] });
  }
}

export function buildMonzaPerimeter(root, T) {
  buildPerimeter(root, T, {
    boards: signage(root), runs, colours: ['#e9e8e1', '#cd2233'],
    railAt: s => s > 450 && s < 5290,
  });
}

// Eight-row sponsor atlas shared by the wall, bridge and pit-divider signs.
export function buildPerimeter(root, T, { boards, runs, colours, railAt, onBridge }) {
  const material = opts => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...opts });
  const concrete = material({ map: barrier(), roughness: .89 });
  const steel = material({ color: 0xa9afb3, metalness: .55, roughness: .42 });
  const mesh = material({ map: fenceFine(), transparent: true, depthWrite: false });
  const posts = material({ vertexColors: true, metalness: .32, roughness: .64 });
  const pads = material({ map: absorbers(colours), roughness: .78 });
  const tyres = material({ map: tyreWall(), roughness: .96 });
  const rubber = material({ color: 0x28282c, roughness: .93 });
  const signs = material({ map: boards, vertexColors: true, roughness: .63 });
  const shade = new THREE.MeshBasicMaterial({ color: 0, map: contactStrip(), transparent: true,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  root.userData.pitFenceMap = mesh.map;
  const zinc = lin('#848a90'), orange = lin('#ff7021'), B = new Batch({ uv: false }), ads = new Batch();
  const add = (geo, mat, cast = false) => {
    if (!geo.index.count) return;
    const obj = new THREE.Mesh(geo, mat);
    obj.castShadow = cast; obj.receiveShadow = true;
    if (mat === mesh) { obj.userData.noAO = true; obj.renderOrder = 3; }
    root.add(obj);
  };
  // Below the red and white hazard stripe on the track side of the divider.
  const P = T.pit;
  hoarding(ads, signs, P.side, (s, h) => {
    const p = P.pos(s, P.side * (P.wallD - .32));
    return [p.x, p.h + h, -p.y];
  }, Math.ceil(P.nose0) + 3, Math.floor(P.nose1) - 3, 0, .05, .7);

  for (const side of [1, -1]) {
    const { wall, gravel, paved, shiftX, shiftY } = T.edges[side];
    const path = shiftX ? { ...T, x: T.x.map((v, i) => v + shiftX[i]), y: T.y.map((v, i) => v + shiftY[i]) } : T;
    const d = i => side * wall[i];
    const pit = i => side === P.side && P.zone[i];
    const trap = i => !pit(i) && (gravel[i] - paved[i] > 1 || paved[i] > 24);
    const rail = i => !trap(i) && !pit(i) && railAt(i * T.ds);
    const sweep = (mat, mask, uLen, cast, ...profiles) => add(profileStrip(path, {
      side, d, profiles, mask, uLen, compact: true, uv: !!uLen,
    }), mat, cast);
    // The simulation's wall is the first point of contact. The tyre packs,
    // concrete footing and return of the guardrail all sit behind that line.
    // End the rear skirt at the deck on spans with a road below.
    const wallSection = depth => [[0, -.2, 0], [0, .22, .21], [.1, 1.1, .97], [.54, 1.1, 1], [.54, depth, 0]];
    sweep(concrete, i => !rail(i) && !trap(i) && !onBridge?.(i * T.ds), 8, true, wallSection(-3));
    if (onBridge) sweep(concrete, i => onBridge(i * T.ds), 8, true, wallSection(-.2));
    sweep(pads, trap, 8, true, [[0, -.16, 0], [0, 1.04, .94], [.08, 1.1, 1], [.8, 1.1, 1]]);
    sweep(tyres, trap, 5, false, [[.79, -.1, 0], [.79, 1.42, 1]]);
    sweep(rubber, trap, 0, false, [[.79, 1.42], [1.54, 1.42], [1.54, -3]]);
    sweep(concrete, rail, 8, false, [[.21, .14, .17], [.21, -3, 0]]);
    sweep(steel, rail, 0, true, ...[.12, .46, .8].map(h => [[.08, h], [0, h + .07], [.06, h + .17], [0, h + .25], [.08, h + .33]]));
    sweep(mesh, null, 1.1, false, [[.52, 1, 0], [.52, 3.61, 2.61], [-.2, 4.47, 3.73]]);
    sweep(steel, null, 0, false, [[.51, 3.58], [.51, 3.63]], [[-.2, 4.44], [-.2, 4.49]]);
    add(ribbon(path, { d0: d, d1: i => d(i) - side, y: () => .005 }), shade);

    const point = (station, height, offset = -.032) => {
      const i = station % T.N, u = d(i) + side * offset;
      return [path.x[i] + T.nx[i] * u, T.h[i] + camberY(T, i, u) + height, -path.y[i] - T.ny[i] * u];
    };
    for (const [a, b, row] of runs) {
      const first = Math.ceil(a / T.ds), end = Math.min(T.N, Math.floor(b / T.ds));
      // Keep the absorbers exposed at the gravel traps and the pit apron clear.
      let start = first;
      for (let i = first; i <= end; i++) if (i === end || trap(i) || pit(i)) {
        const stop = trap(i) || pit(i) ? i - 1 : i;
        if (stop > start) hoarding(ads, signs, side, point, start, stop, row);
        start = i + 1;
      }
    }

    // Follow the real spacing of the posts around the escape roads, where
    // a single cross-section can span several bays of the catch fence.
    let gap = 0, count = 0;
    for (let i = 0; i < T.N; i++) {
      const a = point(i, 0, .56), b = point(i + 1, 0, .56);
      const len = Math.hypot(a[0] - b[0], a[2] - b[2]);
      for (; gap < len; gap += 4.5) {
        const at = (x, y) => {
          const u = point(i, y, x), v = point(i + 1, y, x);
          return u.map((n, j) => n + (v[j] - n) * gap / len);
        };
        B.beam(posts, at(.56, -.3), at(.56, 3.63), .098, { color: zinc });
        B.beam(posts, at(.56, 3.59), at(-.2, 4.5), .09, { color: zinc });
        if (rail(i)) B.beam(posts, at(.15, -.3), at(.15, 1.08), .16, { color: zinc });
        if (++count % 10 === 0) B.box(posts, .16, .42, .2, ...at(.45, 1.56), { color: orange });
      }
      gap -= len;
      if (i % 400 === 399) B.flush(root, () => ({ cast: false }));
    }
    B.flush(root, () => ({ cast: false }));
  }
  ads.flush(root, () => ({ cast: false }));
}
