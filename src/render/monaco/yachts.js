// Port Hercule. Draw a vessel once per design, then instance it at the individual
// berths. Local X runs forward from the swim platform, local Z is starboard.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { coast, pontoons } from './coast.js';
import { rng } from '../scenery_textures.js';

const white = lin(0xf7f7ef), steel = lin(0xb8c3c5), rubber = lin(0x25313a);
const teak = lin(0xceac88), glass = lin(0x3b5967), navy = lin(0x16345b);
const red = lin(0xe42236), blue = lin(0x4780a2);
const graphite = lin(0x35424e), silver = lin(0x8499a5), tint = lin(0x101e2b), reflection = lin(0x42647a);

// Join two rows of half-widths, mirrored about the centreline. The waterline,
// deck and roof can each have their own taper, slope and overhang.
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

// Dimensions in metres, with roof heights measured from the waterline.
// Only the longest hull has a second enclosed deck.
const yachts = [
  { min: 20, length: 22, beam: 5.25, deck: 1.4, paint: navy,
    cabin: { aft: 4.7, fore: 15.1, width: 2.06, roof: 3.03, rake: 3.85 } },
  { min: 25, length: 30, beam: 6.85, deck: 1.78, paint: white,
    cabin: { aft: 6.8, fore: 20.9, width: 2.82, roof: 3.68, rake: 4.65 } },
  { min: 35, length: 41, beam: 8.2, deck: 2.07, paint: silver, plumb: true,
    cabin: { aft: 9.4, fore: 27.1, width: 3.44, roof: 4.18, rake: 4.1 } },
  { min: 47, length: 54, beam: 9.8, deck: 2.38, paint: white,
    cabin: { aft: 10.3, fore: 40, width: 4.34, roof: 4.65, rake: 3.5, thickness: .44 },
    bridge: { aft: 16.4, fore: 31.7, width: 3.37, roof: 6.7, rake: 4.2 } },
];
const tender = { length: 14, beam: 4.1 };

// The hull flares out of the water, rising gently towards a fine stem.
// Keep the back flat for the open cockpit and the bathing platform.
function hull(B, mat, { length, beam, deck, paint, plumb, cabin, bridge }) {
  const profile = cabin
    ? [[0, .8], [.09, .94], [.25, 1], [.5, 1], [.68, .93], [.81, .76], [.93, .4], [1, .01]]
    : [[0, .8], [.21, 1], [.56, .98], [.8, .8], [1, .015]];
  const rise = bridge ? .48 : .36;
  const ring = (h, width, rake) => profile.map(([x, w]) => [
    length * (x - x ** 5 * rake),
    deck * h * (1 + rise * THREE.MathUtils.smoothstep(x, .5, .94)),
    beam * w * width / 2,
  ]);
  const keel = ring(-.18, .74, .09), boot = ring(.065, .92, plumb ? .008 : .061);
  const rim = ring(1, 1, 0);
  strake(B, mat, keel, boot, rubber);
  strake(B, mat, boot, rim, paint, teak);
  if (!cabin) return;

  // Long swept hull windows on the sport boats, separate lower cabin
  // windows on the largest yacht. Interpolate along the hull facets.
  for (const side of [-1, 1]) {
    const pane = (i, h, t) => {
      const at = (j, k) => boot[j][k] + (rim[j][k] - boot[j][k]) * h;
      const along = k => at(i, k) * (1 - t) + at(i + 1, k) * t;
      return [along(0), along(1), side * (along(2) + .025)];
    };
    const glazing = (i, start, end, low, high, sweep = 0) => {
      const a = pane(i, low, start), b = pane(i, low, end);
      const c = pane(i, high, end + sweep), d = pane(i, high, start);
      if (side > 0) B.quad(mat, a, b, c, d, { color: tint });
      else B.quad(mat, b, a, d, c, { color: tint });
    };
    if (bridge) {
      for (const start of [.04, .28, .52, .76]) glazing(2, start, start + .16, .34, .55);
      glazing(3, .14, .78, .39, .56);
      glazing(4, .05, .31, .39, .54);
    } else {
      glazing(2, .17, .9, plumb ? .5 : .32, .76, .08);
      glazing(3, .04, .97, .53, .76);
      glazing(4, .03, .62, .53, .76, .34);
    }
  }
  return rim;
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

// Round the windscreen in plan and sweep the roof down to meet it.
// Each strip spans the whole cabin, including the overhang at the stern.
function outline(aft, fore, y, w, drop = 0) {
  const r = Math.min(w, (fore - aft) * .6);
  return [[aft, y, w * .8], [aft + .32 * r, y, w], [fore - 1.3 * r, y, w],
    [fore - .4 * r, y - drop * .48, .87 * w], [fore, y - drop, .5 * w]];
}

function yacht(B, mat, style, distant) {
  const design = yachts[style], { length, beam, deck, cabin, bridge } = design;
  const rim = hull(B, mat, design);
  const box = (w, h, d, x, y, z, color, topColor) =>
    B.box(mat, w, h, d, x, y, z, { color, topColor, skip: 'b' });
  const bar = (a, b, t, color = steel) => B.beam(mat, a, b, t, { color });
  const slab = (aft, fore, y, w, thickness, color, top, drop = 0) =>
    strake(B, mat, outline(aft, fore, y - thickness, w, drop),
      outline(aft + .17, fore - .27, y, w * .95, drop), color, top);

  // Two broad teak steps and a sloping transom in place of individual stairs.
  box(deck, .23, beam * .75, -.45 * deck, .35, 0, white, teak);
  for (const side of [-1, 1]) {
    const z = side * beam * .315;
    bar([-deck * .78, .42, z], [.13, deck, z], beam * .095, white);
    if (!distant) box(deck * .5, .14, beam * .125, -.25 * deck, deck * .61, z, white, teak);
  }

  function saloon({ aft, fore, width, roof, rake, thickness = .25 }, floor, overhang, top) {
    const front = fore - rake;
    const base = outline(aft, fore, floor, width);
    const brow = outline(aft + .5, front, roof - thickness + .02, width * .86, .28);
    strake(B, mat, base, brow, reflection, null, tint);
    slab(overhang, front + .55, roof, width * 1.02, thickness, white, top, .28);
    // Diagonal quarters run out into the cockpit coaming. Leave the
    // middle of the transom open so the teak deck is visible from shore.
    for (const side of [-1, 1]) {
      const z = width * side, start = overhang - 1.55;
      B.beam(mat, [start, floor + .11, z], [aft + .6, roof - .16, z * .92],
        bridge ? .41 : .26, { t2: .21, color: white });
      if (!distant) box(aft - start, .29, .2, (start + aft) / 2, floor + .145, z, white);
    }
  }

  saloon(cabin, deck, cabin.aft * .53, bridge ? teak : white);
  const { roof } = cabin;
  if (bridge) {
    saloon(bridge, roof, 12, white);
    // Compact swept radar mast above the inset wheelhouse.
    bar([19, bridge.roof, 0], [18.2, bridge.roof + .95, 0], .45, graphite);
    box(1.5, .16, 2.38, 18.5, bridge.roof + .95, 0, graphite);
    bar([18.2, bridge.roof + 1, 0], [18.1, bridge.roof + 1.6, 0], .11, graphite);
    box(4.7, .1, 4.2, 21.2, bridge.roof + .04, 0, tint);
  } else if (style === 2) {
    // An open sun deck under a thin hardtop, with air visible through it.
    for (const s of [-1, 1]) {
      bar([11.5, roof, s * 2.38], [13.5, roof + 1.66, s * 2], .26, graphite);
      bar([18.9, roof, s * 2.2], [17.8, roof + 1.66, s * 2], .11, steel);
    }
    slab(10, 20, roof + 1.77, 2.61, .17, graphite, white, .12);
    box(2.6, .46, 4.5, 16.6, roof + .23, 0, white, teak);
  } else if (style === 1) {
    // Open helm behind a low wraparound windscreen.
    strake(B, mat, outline(6.8, 13.9, roof, 2.04), outline(7.1, 12.7, roof + .24, 1.84, -.48), tint, null, glass);
    box(1.12, .35, 2.84, 8.1, roof + .41, 0, white);
  } else {
    box(4.18, .065, 2.82, 6.31, roof + .02, 0, tint);
  }
  if (distant) return;
  // The deck furniture and low rails only appear at the trackside berths.
  box(1.05, .47, beam * .62, .76, deck + .23, 0, white, teak);
  // Keep the sun pads flush with the sloping foredeck.
  const [, y0] = rim[4], [, y1] = rim[5];
  const slope = (y1 - y0) / (rim[5][0] - rim[4][0]);
  const x = length * .78, y = y0 + (x - rim[4][0]) * slope;
  for (const s of [-1, 1]) {
    B.box(mat, length * .075, .22, beam * .217, x, y + .07, s * beam * .123,
      { color: teak, topColor: white, rz: Math.atan(slope), skip: 'b' });
    let previous;
    for (const [x, y, w] of rim.slice(4)) {
      const p = [x, y + .51, s * w];
      bar([x, y, s * w], p, .045);
      if (previous) bar(previous, p, .045);
      previous = p;
    }
  }
  if (style > 0) ensign(B, mat, .38, deck, -beam * .3, 1.38);
}

function dayBoat(B, mat, sail, accent) {
  const deck = sail ? .98 : .83;
  hull(B, mat, { ...tender, deck, paint: sail ? white : accent });
  if (sail) {
    strake(B, mat, outline(3.4, 10.6, deck, 1.51), outline(4.3, 9.5, 1.43, 1.2), glass, white);
    const tip = [7, 14.4, 0];
    B.beam(mat, [7, 1.43, 0], tip, .105, { color: white });
    B.beam(mat, [1.5, 2.9, 0], [7, 2.9, 0], .23, { color: accent });
    for (const x of [.55, 13.6]) B.beam(mat, [x, 1.12, 0], tip, .04, { color: steel });
  } else {
    const hardtop = accent === navy;
    const top = hardtop ? outline(3.8, 7.6, 1.89, 1.43, .13) : outline(3.6, 8.6, 1.08, 1.45, -.51);
    strake(B, mat, outline(3.4, 9.7, deck, 1.65), top, reflection, hardtop ? white : null, tint);
    B.box(mat, 2.55, .24, 2.7, 1.89, deck + .12, 0, { color: white, skip: 'b' });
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
    for (const x of [13, 154]) B.beam(mat, [x, 8.5, 14], [x + 9 * s, 1.75, 22.25], .13, { color: rubber });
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
  // The name and saloon glazing follow the transom and the sloping back wall.
  // Keep people on the uncovered part of the aft deck, at human scale.
  function spectators(frame, { deck, beam, cabin, bridge }, scale) {
    guests.setFrame(frame);
    const name = (named++ * 5) % 8, x0 = name % 4 * .25, y0 = 1 - Math.floor(name / 4) * .1875;
    const half = beam * .16, low = deck * .61 - half * .375, high = deck * .61 + half * .375;
    guests.quad(details, [-.04, low, -half], [-.04, low, half], [-.04, high, half], [-.04, high, -half],
      { uv: [x0, y0 - .186, x0 + .249, y0] });
    function windows({ aft, roof, width, thickness = .25 }, floor) {
      const z = width * .78, u = fabric(), top = roof - thickness;
      guests.quad(details, [aft - .03, floor, -z], [aft - .03, floor, z],
        [aft + .47, top, z * .86], [aft + .47, top, -z * .86],
        { uv: [u, .004, u + .36, .396] });
    }
    windows(cabin, deck);
    if (bridge) windows(bridge, cabin.roof);
    const x = 1.42, z = beam * .24, u = fabric(), v = Math.floor(fabric() * 4) * .25;
    const top = deck + 1.82 / scale;
    guests.quad(seats, [x, deck + .29, -z], [x, deck + .29, z], [x, top, z], [x, top, -z],
      { uv: [u, v + .003, u + z / 9, v + .247] });
  }
  // Distance straight astern from a stern cleat to the quay coping stone.
  function quayReach(x, y, yaw, zOff) {
    const cx = x + zOff * Math.sin(yaw), cy = y - zOff * Math.cos(yaw);
    const dx = -Math.cos(yaw), dy = -Math.sin(yaw);
    let best = Infinity;
    for (let i = 1; i < coast.length; i++) {
      const [ax, ay] = coast[i - 1], [bx, by] = coast[i];
      const ex = bx - ax, ey = by - ay, det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-6) continue;
      const rx = ax - cx, ry = ay - cy;
      const t = (rx * ey - ry * ex) / det, u = (rx * dy - ry * dx) / det;
      if (t > .5 && t < 15 && u >= -.02 && u <= 1.02 && t < best) best = t;
    }
    return best < Infinity ? best + .22 : 4;
  }
  function berth(x, y, yaw, length) {
    let style = yachts.length - 1;
    while (style >= 0 && length < yachts[style].min) style--;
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
      for (const s of [-1, 1]) {
        const reach = quayReach(x, y, yaw, s * beam * .44 * width);
        guests.beam(mat, [0, model.deck * .94, s * beam * .36],
          [-reach / factor, 1.75 / h, s * beam * .44], .052, { color: rubber });
      }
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
