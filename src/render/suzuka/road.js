import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { buildProfiledRoad } from '../santerno/road.js';
import { buildPerimeter } from '../monza/perimeter.js';
import { camberY } from '../ribbons.js';

// A single repeating sheet for the three sizes of barrier boards, race
// control, bridge fascia and wheel hub. The circuit mark is a rising sun.
const panels = [
  ['KITSUNE', '#f9f8f2', '#142b47'], ['AKARI', '#d0142b', '#fffdf4'],
  ['ORBITAL', '#172741', '#f1f5fd'], ['TYREX', '#ffdc0a', '#d42632'],
  ['AOBA', '#097760', '#ffffff'], ['ZENTRIQ', '#15227c', '#ffffff'],
  ['KITSUNE CROSSING', '#132336', '#fffdf4'], ['MIE  •  JAPAN', '#f8f8f2', '#152039'],
];
const runs = [
  [0, 140, 0], [236, 370, 1], [647, 770, 1], [880, 1040, 4],
  [1170, 1380, 5], [1510, 1700, 2], [1830, 1960, 3], [2010, 2120, 3],
  [2300, 2450, 7], [2500, 2680, 0], [2840, 3040, 4], [3260, 3460, 1],
  [3520, 3730, 3], [4020, 4240, 2], [4310, 4540, 2], [4720, 4880, 5],
  [4910, 5050, 5], [5120, 5280, 1], [5390, 5500, 0], [5500, 5807, 6],
];

export const panel = (row, repeats = 1) => ({ uv: [0, 1 - (row + .97) / 8, repeats, 1 - (row + .03) / 8] });
export function boards(root) {
  if (root.userData.kitsuneBoards) return root.userData.kitsuneBoards;
  const [c, g] = cnv(1024, 1024);
  panels.forEach(([text, bg, fg], i) => {
    const y = 128 * i;
    g.fillStyle = bg;
    g.fillRect(0, y, 1024, 128);
    for (const x of [89, 935]) {
      if (i === 0 || i >= 6) {
        g.fillStyle = '#e8213a';
        g.beginPath(); g.arc(x, y + 64, 42, 0, Math.PI * 2); g.fill();
        g.fillStyle = bg;
        for (let j = 0; j < 3; j++) g.fillRect(x - 43, y + 75 + j * 9, 86, 3 + j);
      } else {
        g.fillStyle = fg;
        for (const dx of [-28, 0, 28]) {
          g.beginPath(); g.moveTo(x + dx - 25, y + 100); g.lineTo(x + dx + 4, y + 28);
          g.lineTo(x + dx + 21, y + 28); g.lineTo(x + dx - 8, y + 100); g.fill();
        }
      }
    }
    g.fillStyle = fg; g.textAlign = 'center';
    g.font = 'italic 900 99px Arial'; g.fillText(text, 512, y + 99, 714);
    g.fillStyle = '#0002'; g.fillRect(0, y, 3, 128); g.fillRect(0, y + 120, 1024, 8);
  });
  return root.userData.kitsuneBoards = canvasTex(c, { repeat: true });
}

function kerbPaint() {
  const [c, g] = cnv(512, 512), random = rng(1962);
  for (let k = 0; k < 4; k++) {
    const y = k * 128;
    g.fillStyle = k % 2 ? '#eeeae0' : '#de2234';
    g.fillRect(0, y, 512, 128);
    g.fillStyle = '#06865e'; g.fillRect(435, y, 77, 128);
    g.fillStyle = '#eeeae0'; g.fillRect(426, y, 9, 128);
    g.fillStyle = '#17181260'; g.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 17000; i++) {
    g.fillStyle = random() < .6 ? '#2b241e37' : '#ffffe33a';
    g.fillRect(512 * random(), 512 * random(), random() * 3, 1 + 17 * random() ** 6);
  }
  return canvasTex(c, { repeat: true });
}

export function buildCrossingRoad(root, T, asp, track, sc) {
  const surfaces = buildProfiledRoad(root, T, asp, track, sc, {
    kerbPaint, stops: [390, 537, 1994, 2155, 2608, 3515, 3680, 5104],
  });
  buildPerimeter(root, T, {
    runs, boards: boards(root), colours: ['#e8e7df', '#d51c36', '#e8e7df', '#088955'],
    onBridge: s => Math.abs(s - 4629) < 32,
    railAt: s => s > 374 && s < 5270 && Math.abs(s - 4629) > 34 && Math.abs(s - 2250) > 34,
  });
  return surfaces;
}

// The nearest road on the plan switches twice within the bore. Cut the
// ground in the lower road's frame even for vertices nearest the deck.
export function cutting(T, x, y, ground) {
  const i = Math.round(2250 / T.ds), dx = x - T.x[i], dy = y - T.y[i];
  if (Math.abs(dx) > 65 || Math.abs(dy) > 65) return ground;
  const s = Math.abs(dx * T.tx[i] + dy * T.ty[i]);
  const d = Math.abs(dx * T.nx[i] + dy * T.ny[i]);
  return Math.min(ground, T.h[i] - 1.5 + .64 * Math.max(0, d - 16, s - 34));
}

// The span follows the upper road, the two concrete abutments follow the
// lower one. All supports land on the far side of the lower catch fence.
export function bridge(root, T, m, ad) {
  const B = new Batch(), pale = lin('#c9cac3'), blue = lin('#2f5467'), grey = lin('#777e7c');
  const g = new THREE.Group();
  g.name = 'West crossover';
  const i = Math.round(4629 / T.ds), j = Math.round(2250 / T.ds);
  const deck = (s, d, h) => {
    const p = T.pit.pos(s, d);
    return [p.x, p.h + camberY(T, p.i, d) + h, -p.y];
  };
  // A ribbed underside with exposed floor beams, bearings, drain pipes
  // and a narrow return underneath the concrete shoulders.
  for (let s = 4595; s < 4663; s += 2) {
    for (const side of [-1, 1]) {
      const d = k => side * (T.edges[side].wall[T.pit.pos(k, 0).i] + .56);
      const a = (h, k) => deck(k, d(k), h);
      const p = side > 0 ? s + 2 : s, q = 2 * s + 2 - p;
      B.quad(m.conc, a(-.52, p), a(-.52, q), a(-.015, q), a(-.015, p), { color: pale });
      B.beam(m.steel, a(-.61, s), a(-.61, s + 2), .28, { color: blue });
    }
    B.quad(m.conc, deck(s, -11, -.49), deck(s, 11, -.49), deck(s + 2, 11, -.49), deck(s + 2, -11, -.49), { color: grey });
    if (s > 4607 && s < 4651) B.beam(m.steel, deck(s, -10.8, -.64), deck(s, 10.8, -.64), .27, { color: blue });
  }
  for (const d of [-8, -4, 0, 4, 8]) B.beam(m.steel, deck(4598, d, -.77), deck(4659, d, -.77), .18, { color: blue });
  for (const side of [-1, 1]) {
    const a = 4629 + 13 * side, b = 4629 - 13 * side;
    const point = (s, h) => deck(s, side * 10.96, h);
    B.quad(ad, point(a, -.67), point(b, -.67), point(b, 1.15), point(a, 1.15), panel(6, 2));
  }
  B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[j], T.tx[j])).setPosition(T.x[j], T.h[j], -T.y[j]));
  const h = T.h[i] - T.h[j] - .52;
  for (const side of [-1, 1]) {
    // Offset the heads to follow the skew of the span.
    const skew = -side * 7;
    B.box(m.conc, 31, h + 2, 2.4, skew, h / 2 - 1, side * 12.4, { color: pale, skip: 'b' });
    for (const x of [-13, -7, 0, 7, 13]) {
      B.box(m.conc, 1, h, .48, x + skew, h / 2, side * 11.06, { color: grey });
      B.tube(m.steel, [x + skew, .2, side * 10.8], [x + skew, h, side * 10.8], .11, 6, { color: pale });
    }
    for (const x of [-6, 0, 6]) B.box(m.glow, 2.8, .09, .25, x + skew * .7, h - .47, 8 * side, { color: [1.6, 1.48, 1.2] });
  }
  B.flush(g);
  root.add(g);
}
