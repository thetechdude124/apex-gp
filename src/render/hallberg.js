// Hallberg lives in a wooded valley. The banks begin beyond the fencing.
// Keep the pit campus level and leave open sightlines at the hairpin.
import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import { boardNumber } from './textures.js';
import { camberY } from './ribbons.js';
import { floodlightBatch } from './floodlights.js';
import { getVenue, venueFlush } from './grandstand.js';
import { cnv, canvasTex } from './scenery_textures.js';
import { glazingTex } from './venue_textures.js';
import { addPerson } from './figures.js';
import { keepTree, terrainGrid, bridgeMetres, mainPosts, forestPosts, roadLight } from './hallbergLandscape.js';

const smooth = THREE.MathUtils.smoothstep;
export const waldring = {
  grass: [79, 104, 56], terrain: [65, 84, 48], dry: .22, hills: 96, fields: .28,
  kinds: ['spruce', 'pine', 'beech', 'spruce', 'oak'], count: 11500,
  tightForest: true, town: false, keepTree, terrainGrid,
  ground(T, x, y, h, outside) {
    const bank = smooth(outside, 7, 52) * (1 - smooth(outside, 72, 165));
    const forest = smooth(y, 105, 335) * (.65 + .35 * Math.sin(x * .018 + y * .013));
    const ridge = Math.exp(-(((x + 640) / 240) ** 2 + ((y - 1280) / 450) ** 2));
    return h + bank * forest * 15 + ridge * smooth(outside, 60, 245) * 116;
  },
};

const green = lin('#113f39'), cream = lin('#f0eee4'), timber = lin('#975736');
const charcoal = lin('#283132'), concrete = lin('#c7c4b8'), red = lin('#ce3829');

function brakingBoards(root, T, m, night) {
  const B = new Batch(), faces = new Map();
  for (const { at, side, max } of T.def.brakingBoards) {
    for (let n = 50; n <= max; n += 50) {
      if (!faces.has(n)) {
        const map = boardNumber(String(n));
        const face = new THREE.MeshStandardMaterial({ map, vertexColors: true });
        if (night) {
          face.emissiveMap = map;
          face.emissive.setHex(0xaaaaa4);
        }
        faces.set(n, face);
      }
      const s = at - n, i = Math.round(s / T.ds);
      const wall = side === 1 ? T.wallL[i] : T.wallR[i];
      const d = side * Math.min(T.width / 2 + 4, wall - 1.2);
      // On the linked bends the driver approaches from around the previous corner.
      const o = T.pit.pos(s, d), approach = T.pit.pos(s - 40, 0);
      const yaw = Math.atan2(approach.x - o.x, o.y - approach.y);
      B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(o.x, o.h + camberY(T, i, d), -o.y));
      for (const x of [-.48, .48]) B.box(m.steel, .06, 1.3, .06, x, .5, -.09, { color: concrete });
      B.box(m.paint, 1.52, 1.28, .09, 0, 1.4, -.045, { color: charcoal, skip: 'f' });
      B.quad(faces.get(n), [-.76, .76, 0], [.76, .76, 0], [.76, 2.04, 0], [-.76, 2.04, 0]);
    }
  }
  B.flush(root, venueFlush(m));
}

function floodlights(root, T, m) {
  const B = new Batch(), lamps = floodlightBatch(B, m, true);
  const posts = root.userData.lightPosts = [];
  for (const [s, side] of [...mainPosts, ...forestPosts]) {
    const i = Math.round((s + T.length) % T.length / T.ds) % T.N;
    const d = (side > 0 ? T.wallL[i] : T.wallR[i]) + 3.4;
    const x = T.x[i] + T.nx[i] * side * d, z = -T.y[i] - T.ny[i] * side * d;
    posts.push([x, z]);
    lamps.mast(T, i, side, d, x, root.userData.terrainHeight?.(x, z) ?? T.h[i], z);
  }
  // The pit building sits on a level slab even though the track slopes.
  const P = T.pit, d = P.garageD - 3;
  const base = P.pos((P.boxes[0] + P.boxes.at(-1)) / 2, 0).h;
  for (let k = 0; k < P.boxes.length; k += 2) {
    const o = P.pos(P.boxes[k], d);
    const frame = new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[o.i], T.tx[o.i]) - .32)
      .setPosition(o.x, base, -o.y);
    B.setFrame(frame);
    B.beam(m.steel, [0, 9.6, 0], [0, 14, 0], .19, { color: concrete });
    B.beam(m.steel, [0, 9.6, -2], [0, 13, 0], .13, { color: concrete });
    lamps.fixture(frame, 14, d);
  }
  B.flush(root, () => ({ cast: false, receive: false }));
  lamps.addFlares(root);
}

// The light map covers the full circuit. For cars, barriers and wet paint,
// keep just the two nearest pools of direct light active. Each stays fixed
// in world space and fades out before the light is reused at the next span.
function localLights(root, T) {
  const count = 2 * Math.round(T.length / 84), step = T.length / count;
  const sources = Array.from({ length: count }, (_, i) => {
    const s = i * step, o = T.pit.pos(s, i % 2 ? -8 : 8);
    return { position: new THREE.Vector3(o.x, o.h + 28, -o.y), intensity: 300 * roadLight(T, s) };
  });
  const lights = [0, 1].map(() => new THREE.PointLight(0xe8f0ff, 0, 68));
  root.add(...lights);
  root.userData.updateFloodlights = s => {
    const f = s / step, start = Math.floor(f);
    for (let i = start; i <= start + 1; i++) {
      const lamp = lights[i & 1], source = sources[(i + count) % count];
      lamp.position.copy(source.position);
      lamp.intensity = source.intensity * (1 - smooth(Math.abs(f - i), .45, 1));
    }
  };
}

function nightLighting(root, T, venue, board, { surfaces, grid, finish }) {
  const m = venue.mats;
  venue.floodlights = true;
  floodlights(root, T, m);
  localLights(root, T);
  m.exteriorGlass = m.glass;
  m.glass = m.glass.clone();
  m.glass.map = glazingTex(.65);
  for (const [mat, tint] of [[board, 0xe4eae2], [m.glass, 0xe4b67f], [m.crowd, 0x999488]]) {
    mat.emissiveMap = mat.map;
    mat.emissive.setHex(tint);
  }

  // One strip of light follows the whole lap, including the start/finish seam.
  // The road and pit apron both use distance along the circuit for their V axis.
  const peak = 5.25, data = new Uint8Array(T.N * 4);
  for (let i = 0; i < T.N; i++) {
    const v = Math.min(1, roadLight(T, i * T.ds) / peak) * 255;
    data.set([v, v * .97, v * .9, 255], i * 4);
  }
  const map = new THREE.DataTexture(data, 1, T.N);
  map.wrapT = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.offset.y = .5 / T.N;
  map.needsUpdate = true;
  venue.lightPavement = (mat, metresPerTile, strength = 1) => {
    mat.lightMap = map.clone();
    mat.lightMap.repeat.y = metresPerTile / T.length;
    mat.lightMapIntensity = peak * strength;
  };
  venue.lightPavement(surfaces.track, 7, .88);
  venue.lightPavement(surfaces.run, 7, .78);
  venue.lightPavement(surfaces.line, 12);
  venue.lightPavement(surfaces.verge, 14, .32);
  // The grid and chequered stripe have local UVs. Sample the pit straight.
  venue.lightPavement(grid, 0);
  venue.lightPavement(finish, 0);
}

function circuitBoard() {
  const [canvas, g] = cnv(2048, 192);
  g.fillStyle = '#103d39';
  g.fillRect(0, 0, 2048, 192);
  g.fillStyle = '#246057';
  for (let x = -80; x < 2048; x += 110) {
    g.beginPath();
    g.moveTo(x, 192); g.lineTo(x + 150, 30 + 68 * Math.cos(x)); g.lineTo(x + 260, 192);
    g.fill();
  }
  for (const x of [94, 1946]) {
    g.fillStyle = '#f8f6e8';
    for (const y of [28, 59, 90]) {
      const w = y * .44 + 22;
      g.beginPath(); g.moveTo(x - w, y + 56); g.lineTo(x, y); g.lineTo(x + w, y + 56); g.fill();
    }
    g.fillRect(x - 7, 128, 14, 37);
  }
  g.fillStyle = '#102f30'; g.fillRect(205, 0, 1638, 192);
  g.fillStyle = '#ed4734';
  g.fillRect(205, 0, 23, 192); g.fillRect(1820, 0, 23, 192);
  g.textAlign = 'center'; g.fillStyle = '#fffefa';
  g.font = 'italic 900 142px Arial';
  g.fillText('HALLBERG', 631, 147, 755);
  g.font = '500 136px Arial';
  g.fillText('WALDRING', 1412, 145, 735);
  return new THREE.MeshStandardMaterial({ map: canvasTex(canvas), vertexColors: true, roughness: .64 });
}

// Enclosed pedestrian bridge on the descending straight. Its supports
// and both access towers are outside the catch fences.
function footbridge(B, m, board, span) {
  const a = span / 2;
  B.box(m.steel, 4.1, .55, span, 0, 6.85, 0, { color: charcoal });
  B.box(m.glass, 3.55, 3.05, span, 0, 8.6, 0, { color: lin('#9fb6bd'), uv: .15 });
  B.box(m.sheet, 4.5, .28, span + .5, 0, 10.25, 0, { color: green });
  B.box(m.paint, 4.55, .13, span + .6, 0, 10.11, 0, { color: cream });
  for (const side of [-1, 1]) {
    const z = side * a;
    B.box(m.conc, 5.9, 12, 5.7, 0, 3.8, z, { color: concrete });
    B.box(m.glass, 6, 8.3, 4.8, 0, 5.8, z, { uv: .14 });
    for (let i = -4; i <= 4; i++) B.box(m.clad, 6.2, 9.6, .23, 0, 5.3, z + i * .57, { color: timber });
    B.box(m.paint, 6.7, .42, 6.6, 0, 10.27, z, { color: green });
    for (let k = 0; k < 12; k++) {
      const z0 = span * (k / 12 - .5), z1 = z0 + span / 12;
      B.box(m.steel, .15, 3.06, .14, 1.83 * side, 8.58, z0, { color: charcoal });
      B.beam(m.steel, [side * 1.88, k % 2 ? 7 : 10, z0], [side * 1.88, k % 2 ? 10 : 7, z1], .19, { color: charcoal });
    }
    const x = side * 2.12, width = 14.6 * side;
    B.box(m.paint, .14, 2.98, 29.5, side * 2.03, 8.2, 0, { color: charcoal });
    B.quad(board, [x, 6.8, width], [x, 6.8, -width], [x, 9.6, -width], [x, 9.6, width]);
    for (const zc of [-10, 0, 10]) B.box(m.glow, .24, .07, 3, side * 1.5, 6.55, zc, { color: [1.45, 1.35, 1.15] });
  }
}

// Timber clubhouse on the hill and a smaller trackside terrace above T8.
function lodge(B, m, board, bays) {
  const a = 2.4 * bays;
  B.box(m.conc, 2 * a + 1, 6, 11, 0, .45, 0, { color: concrete });
  B.box(m.clad, 2 * a, 4.8, 10.2, 0, 5.7, 0, { color: timber });
  B.box(m.paint, 2 * a + 1, .38, 13.4, 0, 3.53, .9, { color: cream });
  B.box(m.paint, 2 * a + 1, .76, .24, 0, 3.34, 7.55, { color: green });
  B.quad(board, [-8, 2.83, 7.7], [8, 2.83, 7.7], [8, 4.35, 7.7], [-8, 4.35, 7.7]);
  for (let k = 0; k < bays; k++) {
    const x = -a + 2.4 + k * 4.8;
    B.box(m.glass, 4.35, 3, .14, x, 5.7, 5.13, { uv: .19 });
    B.box(m.glass, 4.3, 2.55, .12, x, 1.75, 5.51, { uv: .14 });
    B.box(m.paint, .21, 7.8, .24, x - 2.4, 3.9, 7.14, { color: charcoal });
    for (const dx of [-1.1, 0, 1.1]) B.box(m.paint, .1, 3.1, .14, x + dx, 5.7, 5.2, { color: charcoal });
    for (const dx of [-1.1, 1.1]) {
      addPerson(B, m.paint, k % 2 ? 'idle' : 'hips', x + dx, 3.75, 6.4, dx * .3, { suit: k % 3 ? '#335b68' : '#be3f34', lid: '#e6dfd0' });
    }
    B.box(m.glow, 2.55, .08, .16, x, 7.55, 6.1, { color: [1.1, .92, .65] });
  }
  B.box(m.paint, .21, 7.8, .24, a, 3.9, 7.14, { color: charcoal });
  for (const y of [4.1, 4.48, 4.86]) B.box(m.steel, a * 2, .08, .08, 0, y, 7.18, { color: charcoal });
  for (const s of [-1, 1]) {
    B.box(m.sheet, 2 * a + 3, .32, 9.1, 0, 9.14, s * 4.15, { color: charcoal, rx: .39 * s });
    B.box(m.paint, 2 * a + 3, .19, .14, 0, 7.49, 8.34 * s, { color: red });
    B.quad(m.clad, [s * a, 7.76, 7.6 * s], [s * a, 7.76, -7.6 * s], [s * a, 10.74, -.01 * s], [s * a, 10.74, .01 * s], { color: timber });
    B.box(m.clad, 1.35, 3.25, 1.55, s * (a - 3), 10.32, -2.3, { color: concrete });
    B.box(m.paint, 1.6, .23, 1.8, s * (a - 3), 12.01, -2.3, { color: charcoal });
  }
}

export function buildHallbergVenue(root, T, options) {
  const venue = getVenue(root), m = venue.mats, board = circuitBoard();
  brakingBoards(root, T, m, options.night);
  if (options.night) nightLighting(root, T, venue, board, options);
  // Build in local frames so existing tree, marshal and camera placement
  // can use the building footprints, including balcony and roof overhangs.
  const place = (s, side, distance, build) => {
    const g = new THREE.Group(), B = new Batch();
    const o = T.pit.pos(s, side * distance);
    g.position.set(o.x, o.h, -o.y);
    g.rotation.y = Math.atan2(T.ty[o.i], T.tx[o.i]) + (side < 0 ? Math.PI : 0);
    build(B);
    B.flush(g, venueFlush(m));
    root.add(g);
  };
  place(bridgeMetres, 1, 0, B => footbridge(B, m, board, 40));
  place(1316, 1, 36, B => lodge(B, m, board, 7));
  place(2946, -1, 40, B => lodge(B, m, board, 4));
}
