// Port Hercule. Draw a vessel once per design, then instance it at the individual
// berths. Local X runs forward from the swim platform, local Z is starboard.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { pontoons } from './coast.js';
import { rng } from '../scenery_textures.js';

const white = lin(0xf7f7ef), steel = lin(0xb8c3c5), rubber = lin(0x25313a);
const teak = lin(0xceac88), glass = lin(0x3b5967), navy = lin(0x16345b);
const red = lin(0xe42236), blue = lin(0x4780a2);
const graphite = lin(0x35424e), silver = lin(0x8499a5), tint = lin(0x101e2b), reflection = lin(0x42647a);

// A loft of successive half-beams. The two chines and the waterline have
// different offsets, taper and sheer at the stem, unlike a scaled extrusion.
function strake(B, mat, bottom, top, color, deck, upper = color) {
  const finish = { colors: [color, color, upper, upper] };
  for (let i = 1; i < top.length; i++) {
    const a = top[i - 1], b = top[i], c = bottom[i - 1], d = bottom[i];
    const mirror = ([x, y, z]) => [x, y, -z];
    B.quad(mat, c, d, b, a, finish);
    B.quad(mat, mirror(d), mirror(c), mirror(a), mirror(b), finish);
    if (deck) {
      B.quad(mat, a, b, mirror(b), mirror(a), { color: deck });
      B.quad(mat, d, c, mirror(c), mirror(d), { color: white });
    }
    if (i === 1) B.quad(mat, mirror(c), c, a, mirror(a), finish);
    if (i === top.length - 1) B.quad(mat, d, mirror(d), mirror(b), b, finish);
  }
}

// Each design has its own dimensions in metres. For each cabin, specify
// the aft edge of its roof, back wall, windscreen foot, half-beam and rake.
const yachts = [
  { // Sport coupe
    min: 20, length: 22, beam: 5.6, deck: 1.85, rise: 2.12, paint: navy,
    cabins: [[3.4, 5.3, 16.2, 2.22, 3.7]],
  },
  { // Flybridge cruiser
    min: 25, length: 30, beam: 6.85, deck: 2.25, rise: 2.43, paint: white,
    cabins: [[1.8, 6.4, 21.6, 2.8, 3.2]],
  },
  { // Fast displacement yacht with a plumb bow
    min: 35, length: 41, beam: 8.25, deck: 2.85, rise: 2.57, paint: silver, plumb: true,
    cabins: [[2.6, 7.6, 30.3, 3.45, 3.6], [8.3, 13, 25.7, 2.91, 4.2]],
  },
  { // Tri-deck with an open aft terrace behind the wheelhouse
    min: 47, length: 54, beam: 10, deck: 3.35, rise: 2.82, paint: white,
    cabins: [[2.2, 8.6, 37.4, 4.18, 2.3], [7.3, 13, 32.5, 3.68, 2.7], [15.8, 20, 28.9, 2.98, 1.65]],
  },
];
const tender = { length: 14, beam: 4.1 };

// Lift the sheer forward of the saloon and flare the sides from the
// waterline. Leave the aft deck flat for the terraces and swim platform.
function hull(B, mat, { length, beam, deck, paint, plumb, cabins }) {
  const profile = cabins
    ? [[0, .79], [.055, .92], [.17, .99], [.37, 1], [.58, .99],
      [.7, .935], [.81, .8], [.9, .56], [.965, .26], [1, .015]]
    : [[0, .79], [.18, .99], [.53, 1], [.78, .84], [.92, .48], [1, .015]];
  const ring = (h, width, rake) => profile.map(([x, w]) => [
    length * (x - x ** 6 * rake),
    deck * h * (1 + .32 * (Math.max(x - .57, 0) / .43) ** 2),
    beam * w * width / 2,
  ]);
  const boot = ring(.085, .93, plumb ? .006 : .064);
  const rail = ring(.93, 1, 0), lip = ring(1, 1, 0);
  strake(B, mat, ring(-.28, .74, .105), boot, rubber);
  strake(B, mat, boot, rail, paint);
  strake(B, mat, rail, lip, white, teak);

  // Flush ribbons of glass follow the hull between the chines. Cut back
  // the ends on a diagonal and leave a pier between adjacent panes.
  if (cabins) for (const side of [-1, 1]) {
    const pane = (i, h, t) => {
      const at = (j, k) => boot[j][k] + (rail[j][k] - boot[j][k]) * h;
      const along = k => at(i, k) * (1 - t) + at(i + 1, k) * t;
      return [along(0), along(1), side * (along(2) + .025)];
    };
    for (let i = 2; i <= 5; i++) {
      const a = pane(i, .42, .055), b = pane(i, .42, i === 5 ? .57 : .98);
      const c = pane(i, .65, i === 5 ? .84 : .94), d = pane(i, .65, .015);
      if (side > 0) B.quad(mat, a, b, c, d, { color: tint });
      else B.quad(mat, b, a, d, c, { color: tint });
    }
  }
  return lip;
}

function ensign(B, mat, x, y, z, length) {
  B.beam(mat, [x, y, z], [x, y + length, z], .065, { color: steel });
  for (const [dy, color] of [[0, red], [.25, white]]) {
    const p = (u, v) => [x - u * length, y + length * (1 - dy - v - .16 * u), z + (u === .4 ? .2 : -.02)];
    for (const a of [0, .4]) {
      B.quad(mat, p(a, 0), p(a, .25), p(a + .4, .25), p(a + .4, 0), { color });
      B.quad(mat, p(a, .25), p(a, 0), p(a + .4, 0), p(a + .4, .25), { color });
    }
  }
}

// Wrap the glazing and the roof brow around the front of a cabin.
function outline(aft, fore, y, w) {
  // Limit the corner radius on short, wide shapes like the swim platform.
  const r = Math.min(w, (fore - aft) * .62);
  return [[aft, y, w * .78], [aft + .26 * r, y, w], [fore - .86 * r, y, w],
    [fore - .27 * r, y, .86 * w], [fore, y, .53 * w]];
}

function yacht(B, mat, style, distant) {
  const { length, beam, deck, rise, cabins } = yachts[style];
  const rim = hull(B, mat, yachts[style]);
  const box = (w, h, d, x, y, z, color, topColor) => B.box(mat, w, h, d, x, y, z, { color, topColor });
  const bar = (a, b, t, color = steel) => B.beam(mat, a, b, t, { color });
  const slab = (aft, fore, y, w, thickness, color, top) =>
    strake(B, mat, outline(aft, fore, y - thickness, w), outline(aft + .18, fore - .16, y, w * .97), color, top);

  // Broad, low bathing platform. Steps flank the transom name panel.
  slab(-deck * .7, .3, .52, beam * .4, .27, white, teak);
  box(.09, deck * .53, beam * .5, -.035, deck * .54, 0, graphite);
  if (!distant) {
    const steps = Math.ceil((deck - .52) / .3);
    for (const side of [-1, 1]) for (let i = 0; i < steps; i++) {
      const h = (deck - .52) * (i + 1) / steps;
      B.box(mat, .19, h, beam * .125, -.19 * (steps - i - .5), .52 + h / 2, side * beam * .323,
        { color: white, topColor: teak, skip: 'br' });
    }
  }

  for (const [floor, [aft, back, front, w, rake]] of cabins.entries()) {
    const y = deck + floor * rise, top = y + rise, terrace = floor ? cabins[floor - 1][0] + .2 : .14;
    const base = outline(back, front, y, w), sill = outline(back, front, y + .47, w);
    const brow = outline(back + .48, front - rake, top - .3, w * .92);
    strake(B, mat, base, sill, white);
    strake(B, mat, sill, brow, reflection, null, tint);
    const last = floor === cabins.length - 1;
    slab(aft, front - rake + .72, top, w + .25, .31, last && style === 2 ? graphite : white, last ? white : teak);
    for (const side of [-1, 1]) {
      // Swept pillars frame the open cockpit and carry the overhang.
      const z = w * side;
      bar([aft - .8, y, z], [aft + 1.1, top - .19, z], .24, white);
      // A broad diagonal at the back of the side glass, flush at both ends.
      const post = back + .31 * w;
      B.beam(mat, [post, y + .25, z], [post + rise, top - .21, z * .92],
        .54, { t2: .16, color: style === 2 ? silver : white });
      if (distant) continue;
      for (let x = post + rise + .8; x < front - rake - w; x += 3.1) {
        bar([x, y + .47, z], [x + .32, top - .3, z * .92], .075, graphite);
      }
      bar([terrace, y + .81, z], [post + .7, y + .81, z * .98], .06);
      bar([terrace, y, z], [terrace, y + .81, z], .06);
      box(back - terrace, .36, .12, (back + terrace) / 2, y + .18, z, white);
    }
    box(.32, .56, w * 1.98, terrace + .19, y + .28, 0, white, teak);
    if (!distant) bar([terrace, y + .81, -w], [terrace, y + .81, w], .06);
  }

  const roof = deck + rise * cabins.length;
  if (style === 0) {
    // Flush sliding sunroof on the coupe.
    slab(6, 11.8, roof + .075, 1.78, .08, graphite, tint);
  } else if (style === 1) {
    // Open helm with a short wind deflector and a floating hardtop.
    strake(B, mat, outline(9, 17.5, roof, 2.37), outline(10, 16.5, roof + .83, 2.16), tint, teak, glass);
    box(1.2, .43, 2.5, 13.7, roof + 1, 0, white, navy);
    for (const s of [-1, 1]) {
      bar([9, roof, s * 2.35], [11.4, roof + 1.94, s * 2], .23, white);
      bar([14.5, roof, s * 2], [13.6, roof + 1.94, s * 2], .1, graphite);
    }
    slab(8.3, 15.6, roof + 2.08, 2.3, .19, graphite, white);
    box(1.15, .27, 1.6, 11.6, roof + 2.21, 0, white);
  } else if (style === 2) {
    // A long, low fairing and dark skylight on the fast yacht.
    strake(B, mat, outline(12, 16.8, roof, 1.04), outline(11.5, 13.6, roof + 1.38, .52), graphite, white);
    box(.43, .21, 2.8, 12.55, roof + 1.47, 0, white);
    slab(17, 20.9, roof + .09, 1.91, .1, graphite, tint);
  } else {
    // Low radar arch with a single swept mast. Keep the domes close to
    // the roof so the wheelhouse still defines the silhouette.
    const x = 21;
    for (const s of [-1, 1]) bar([x + 1, roof, s * 1.9], [x, roof + 1.2, s * 1.35], .39, white);
    slab(x - 1, x + 1.2, roof + 1.37, 2.27, .27, white, white);
    bar([x + .44, roof + 1.32, 0], [x - .52, roof + 3, 0], .35, graphite);
    box(.32, .17, 2.58, x - .52, roof + 3, 0, white);
    if (!distant) {
      const dome = new THREE.SphereGeometry(.54, 8, 5);
      for (const s of [-1, 1]) B.geo(mat, dome, new THREE.Matrix4().makeTranslation(x, roof + 1.7, s * 1.42), white);
      dome.dispose();
    }
  }
  if (distant) return;
  // Sun pads on the foredeck, set just above the rising sheer.
  for (const s of [-1, 1]) {
    B.box(mat, length * .106, .28, beam * .235, length * .79, deck * 1.092, s * beam * .134,
      { color: teak, topColor: style === 2 ? blue : white, rz: .75 * deck / length });
    let previous;
    for (const [x, y, w] of rim.slice(4)) {
      const p = [x, y + .69, s * w];
      bar([x, y, s * w], p, .05);
      if (previous) bar(previous, p, .05);
      previous = p;
    }
  }
  if (style !== 0) ensign(B, mat, .16, deck, -beam * .29, .91 + beam * .105);
}

function dayBoat(B, mat, sail, accent) {
  const deck = sail ? 1.15 : .96;
  hull(B, mat, { ...tender, deck, paint: sail ? white : accent });
  if (sail) {
    strake(B, mat, outline(3.4, 10.6, deck, 1.51), outline(4.3, 9.5, 1.69, 1.2), glass, white);
    const tip = [7, 16, 0];
    B.beam(mat, [7, 1.69, 0], tip, .13, { color: white });
    B.beam(mat, [1.5, 3.2, 0], [7, 3.2, 0], .29, { color: accent });
    for (const x of [.5, 13.6]) B.beam(mat, [x, 1.3, 0], tip, .042, { color: steel });
    for (const y of [7, 11]) B.box(mat, .1, .1, 2.6, 7, y, 0, { color: steel });
  } else {
    strake(B, mat, outline(2.4, 10.3, deck, 1.72), outline(3, 9.5, 1.48, 1.59), white, teak);
    strake(B, mat, outline(4, 9.5, 1.48, 1.58), outline(5, 7.5, 2.4, 1.33), reflection, tint, tint);
    if (accent === navy) {
      strake(B, mat, outline(3.7, 7.9, 2.39, 1.47), outline(4, 7.65, 2.57, 1.45), white, white);
    }
    B.box(mat, 1.9, .23, 2.75, 1.28, 1.07, 0, { color: white });
  }
}

// A visiting passenger ship alongside the Rainier III breakwater. Set
// the stern back from the entrance, leaving the fairway to the west free.
function passengerShip(B, mat, details, shade) {
  const angle = Math.atan2(272, 225);
  B.setFrame(new THREE.Matrix4().makeRotationY(angle).setPosition(749, 0, -518));
  shade(749, 518, angle, 207, 29);
  const box = (w, h, d, x, y, z, color, topColor) => B.box(mat, w, h, d, x, y, z, { color, topColor });
  const profile = (h, rake) => [[0, h, 11], [6, h, 14.5], [162, h, 14.5], [185, h, 10.4],
    [207 + rake, h + 2.3, .21]];
  strake(B, mat, profile(-1, -6), profile(1.2, -4), navy);
  strake(B, mat, profile(1.2, -4), profile(8.5, 0), white, teak);
  for (let i = 0; i < 7; i++) {
    const start = 7 + i * 4, end = 166 - (i === 6 ? 15 : i);
    const l = end - start, x = (start + end) / 2, y = 8.5 + i * 3.25, z = 13.3 - i * .25;
    box(l, 3, z * 2, x, y + 1.5, 0, white);
    box(l + 1, .45, z * 2 + 1.3, x, y + 3.05, 0, white, teak);
    for (const s of [-1, 1]) {
      const a = x - s * l / 2, b = x + s * l / 2, v = s * (z + .12);
      B.quad(details, [a, y + .5, v], [b, y + .5, v], [b, y + 2.8, v], [a, y + 2.8, v],
        { uv: [0, .002, l / 33, .399] });
      box(l, .22, .33, x, y + 1.32, v + s * .37, steel);
    }
  }
  // Recessed tenders, aft funnel, bridge wings and satellite domes.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = 31 + i * 13, z = 13.9 * s;
      box(10.6, 1.73, 2.43, x, 10.58, z, lin(0xff8618), white);
      box(7.4, .9, 2.14, x, 11.75, z, glass, white);
    }
    for (const x of [13, 154]) B.beam(mat, [x, 8.5, 14], [x + 9 * s, 1.75, 21.5], .13, { color: rubber });
  }
  box(17, 3.5, 31, 155, 27, 0, white);
  box(16.2, 1.9, 31.2, 156, 27.4, 0, glass);
  box(16, 6.8, 9, 64, 34.46, 0, navy);
  box(16.2, 1.6, 9.2, 64, 36.3, 0, red);
  box(19, 1, 10, 63, 38, 0, rubber);
  box(21, .36, 8, 103, 31.31, 0, white, blue);
  const dome = new THREE.SphereGeometry(3, 10, 7);
  for (const x of [38, 83, 129, 142]) {
    box(2.5, 2.8, 2.5, x, 32.6, 0, white);
    B.geo(mat, dome, new THREE.Matrix4().makeTranslation(x, 35.7, 0), white);
  }
  dome.dispose();
  box(.64, 11, .64, 148, 36.6, 0, white);
  box(.63, .58, 12, 148, 39.9, 0, white);
  ensign(B, mat, 1.8, 8.5, 0, 5.5);
}

// All positions are the *stern*, allowing a constant clearance from each pier.
export function fleet(root, mat, seats, details, shade) {
  const random = rng(98021), designs = Array.from({ length: 12 }, () => []);
  const guests = new Batch();
  const fabric = rng(1202);
  let named = 0;
  // Place the name, lit windows and guests on the same transom and
  // terraces as the instanced hull. Guests stay the same height in metres.
  function spectators(frame, yacht, scale) {
    guests.setFrame(frame);
    const { deck, beam, cabins, rise } = yacht;
    const name = (named++ * 5) % 8, x0 = name % 4 * .25, y0 = 1 - Math.floor(name / 4) * .1875;
    const half = beam * .204, low = deck * .54 - half * .375, high = deck * .54 + half * .375;
    guests.quad(details, [-.1, low, -half], [-.1, low, half], [-.1, high, half], [-.1, high, -half],
      { uv: [x0, y0 - .186, x0 + .249, y0] });
    for (const [floor, [, back, , w]] of cabins.entries()) {
      const y = deck + floor * rise, x = floor ? cabins[floor - 1][0] + .8 : .84;
      const u = fabric(), v = Math.floor(fabric() * 4) * .25, z = w * .76;
      guests.quad(details, [back - .03, y + .47, -z], [back - .03, y + .47, z],
        [back + .45, y + rise - .3, z * .92], [back + .45, y + rise - .3, -z * .92],
        { uv: [u, .004, u + .36, .396] });
      if (floor && fabric() < .5) continue;
      const top = y + 1.91 / scale;
      guests.quad(seats, [x, y + .33, -z], [x, y + .33, z], [x, top, z], [x, top, -z],
        { uv: [u, v + .003, u + z / 9, v + .247] });
    }
  }
  function berth(x, y, yaw, length) {
    const style = yachts.findLastIndex(model => length >= model.min);
    const model = yachts[style] ?? tender;
    const factor = length / model.length;
    const width = factor * (.95 + random() * .1);
    const h = Math.sqrt(factor);
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, -y);
    m.scale(new THREE.Vector3(factor, h, width));
    const detailed = style >= 0 && (x < 250 || (y > 700 && x < 544));
    const type = style >= 0 ? style : 4 + Math.floor(random() * 4);
    designs[detailed ? type + 8 : type].push(m);
    const { beam } = model;
    if (detailed) {
      spectators(m, model, h);
      for (const s of [-1, 1]) guests.beam(mat, [0, model.deck * .94, s * beam * .36],
        [-4 / factor, 1.75 / h, s * beam * .44], .052, { color: rubber });
    }
    shade(x, y, yaw, length, beam * width);
  }
  // A berth row runs from a to b with bows pointing to the right of a→b.
  function row(a, b, gap, lengths) {
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
    for (const [i, length] of lengths.entries()) {
      const t = (i + .5) / lengths.length;
      const x = a[0] + (b[0] - a[0]) * t + gap * Math.cos(angle);
      const y = a[1] + (b[1] - a[1]) * t + gap * Math.sin(angle);
      berth(x, y, angle, length);
    }
  }
  const sizes = (count, min, max) => Array.from({ length: count }, () => min + (max - min) * random());
  // Trim the reserved ends and keep both sides clear of the pier itself.
  function pier([x, y, u, v, width], start, end, side, count, length) {
    const l = Math.hypot(u - x, v - y);
    const at = d => [x + (u - x) * d / l, y + (v - y) * d / l];
    const a = at(start), b = at(l - end);
    row(side > 0 ? a : b, side > 0 ? b : a, width / 2 + (length > 25 ? 2.6 : 1),
      sizes(count, length * .59, length));
  }
  // Pick lengths berth by berth where the circuit overlooks the water.
  row([202, 746], [400, 774], 3.7, [51, 34, 42, 22, 31, 56, 43, 36, 26, 49, 32, 24, 40, 55, 46]);
  row([411, 766], [450, 772], 3.5, [29, 39, 23, 33]);
  row([470, 787], [534, 795], 3.8, [42, 27, 53, 34, 48]);
  row([156, 626], [156, 666], 3.4, [28, 20, 24, 27]);
  row([165, 697], [177, 724], 3.4, [36, 22, 29]);
  // Quai Albert Ier and the projecting fingers of the marina.
  pier(pontoons.albert, 58, 0, 1, 10, 12);
  pier(pontoons.tribuneN, 7, 4, -1, 10, 15);
  pier(pontoons.barge, 0, 0, 1, 11, 54);
  pier(pontoons.tribuneP, 8, 2, 1, 8, 10);
  pier(pontoons.tribuneP, 8, 2, -1, 9, 13);
  pier(pontoons.antoine1, 13, 4, 1, 12, 11);
  pier(pontoons.antoine2, 10, 4, -1, 13, 12);
  pier(pontoons.ferry, 12, 10, -1, 10, 14);
  // The central fairway stays open south of the Yacht Club.
  pier(pontoons.antoine3, 12, 4, -1, 22, 15);
  pier(pontoons.antoine4, 12, 3, -1, 13, 14);
  pier(pontoons.antoine4, 12, 3, 1, 11, 19);
  pier(pontoons.antoine5, 9, 2, -1, 6, 19);
  pier(pontoons.launch, 4, 2, 1, 4, 16);
  pier(pontoons.southernMole, 6, 1, -1, 6, 21);
  row([552, 726], [563, 675], 4.5, sizes(5, 24, 43));
  row([591, 699], [573, 788], 4.3, sizes(9, 22, 41));
  row([704, 826], [731, 835], 2, sizes(4, 11, 17));
  row([748, 796], [782, 713], 4.3, sizes(8, 24, 43));
  row([630, 502], [620, 550], 4, sizes(4, 32, 54));
  // Out past the entrance, boats at anchor and spectators on the breakwater.
  for (const [x, y, yaw, length] of [
    [1050, 775, -.8, 64], [1117, 928, .3, 75], [1220, 645, 1.1, 45],
    [903, 858, 1.2, 31], [1096, 1083, 2.4, 32], [1380, 1190, -.6, 55],
    [1124, 455, .3, 77], [975, 361, 1.2, 58], [865, 1010, -.1, 36],
    [810, 223, -1.2, 48], [1341, 818, -.6, 86], [1252, 1010, -.3, 62],
  ]) berth(x, y, yaw, length);
  passengerShip(guests, mat, details, shade);
  guests.flush(root, () => ({ cast: false }));
  for (const [type, matrices] of designs.entries()) {
    if (!matrices.length) continue;
    const B = new Batch({ uv: false });
    if (type < 4 || type >= 8) yacht(B, mat, type % 4, type < 4);
    else dayBoat(B, mat, type % 2, type > 5 ? navy : blue);
    const [model] = B.flush(new THREE.Group());
    const instances = new THREE.InstancedMesh(model.geometry, mat, matrices.length);
    matrices.forEach((m, i) => instances.setMatrixAt(i, m));
    instances.name = type < 4 || type >= 8 ? 'Port Hercule · motor yacht' : 'Port Hercule · marina';
    instances.receiveShadow = true;
    root.add(instances);
  }
}
