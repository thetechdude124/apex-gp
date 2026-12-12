// Hallberg lives in a wooded valley. The banks begin beyond the fencing.
// Keep the pit campus level and leave open sightlines at the hairpin.
import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import { getVenue, venueFlush } from './grandstand.js';
import { cnv, canvasTex } from './scenery_textures.js';
import { addPerson } from './figures.js';
import { keepTree, terrainGrid } from './hallbergLandscape.js';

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

export function buildHallbergVenue(root, T) {
  const m = getVenue(root).mats, board = circuitBoard();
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
  place(2392, 1, 0, B => footbridge(B, m, board, 40));
  place(1316, 1, 36, B => lodge(B, m, board, 7));
  place(2946, -1, 40, B => lodge(B, m, board, 4));
}
