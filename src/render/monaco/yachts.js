// Port Hercule. Draw a vessel once per design, then instance it at the individual
// berths. Local X runs forward from the swim platform, local Z is starboard.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { pontoons } from './coast.js';
import { rng } from '../scenery_textures.js';

const white = lin(0xf7f7ef), steel = lin(0xb8c3c5), rubber = lin(0x25313a);
const teak = lin(0xceac88), glass = lin(0x3b5967), navy = lin(0x16345b);
const storeys = [2, 1, 2, 3];
const red = lin(0xe42236), blue = lin(0x4780a2);

// A loft of successive half-beams. The two chines and the waterline have
// different offsets, taper and sheer at the stem, unlike a scaled extrusion.
function strake(B, mat, bottom, top, color, deck) {
  for (let i = 1; i < top.length; i++) {
    const a = top[i - 1], b = top[i], c = bottom[i - 1], d = bottom[i];
    const mirror = ([x, y, z]) => [x, y, -z];
    B.quad(mat, c, d, b, a, { color });
    B.quad(mat, mirror(d), mirror(c), mirror(a), mirror(b), { color });
    if (deck) {
      B.quad(mat, a, b, mirror(b), mirror(a), { color: deck });
      B.quad(mat, d, c, mirror(c), mirror(d), { color: white });
    }
    if (i === 1) B.quad(mat, mirror(c), c, a, mirror(a), { color });
    if (i === top.length - 1) B.quad(mat, d, mirror(d), mirror(b), b, { color });
  }
}

function hull(B, mat, paint, length, beam, height, reverse, finish = teak) {
  const ring = (h, width, rake) => [[0, .82], [.08, .95], [.38, 1], [.63, .95],
    [.8, .76], [.91, .44], [1, .02]].map(([x, w]) => [
    length * (x + x ** 5 * rake), height * h * (1 + .4 * x ** 4), beam * w * width / 2,
  ]);
  const shoe = ring(-.25, .65, -.17), boot = ring(.16, .9, reverse ? .008 : -.1);
  const rail = ring(.92, 1, 0), lip = ring(1, 1, reverse ? -.01 : 0);
  strake(B, mat, shoe, boot, rubber);
  strake(B, mat, boot, rail, paint);
  strake(B, mat, rail, lip, white, finish);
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

// Displacement motor yachts. Tumblehome, stepped aft terraces, raked bridge,
// tender garage, boarding stair, sun awning and a radar arch with twin domes.
function yacht(B, mat, style, distant) {
  const cruiser = style === 0, paint = [white, navy, lin(0x81949c), white][style];
  const finish = [teak, white, lin(0xd6bc9f), lin(0xe0e1d8)][style];
  const rim = hull(B, mat, paint, 48, 9, 3.65, style === 2, finish);
  const box = (w, h, d, x, y, z, color, o) => B.box(mat, w, h, d, x, y, z, { color, ...o });
  const bar = (a, b, t, color = steel) => B.beam(mat, a, b, t, { color });
  box(2.15, .44, 7.3, -.9, .75, 0, white, { topColor: teak });
  box(.18, 2, 5.2, -.06, 2.05, 0, rubber);
  if (!distant) for (let i = 0; i < 7; i++) box(.26, .27, 1.25, -1.51 + .22 * i, 1.17 + .35 * i, -2.74, white, { topColor: teak });
  const levels = storeys[style];
  for (let floor = 0; floor < levels; floor++) {
    const x0 = 7 + floor * 4, x1 = [34, 36, 31, 33][style] - floor * 3, y = 3.65 + floor * 3.1, z = 3.6 - floor * .35;
    const salon = (dy, inset) => [[x0 + inset, y + dy, z - .6], [x0 + 1.4 + inset, y + dy, z],
      [x1 - 2.2 - inset, y + dy, z], [x1 - inset, y + dy, z * .68]];
    const base = salon(0, 0), sill = salon(.64, .1), windscreen = salon(2.63, cruiser ? .62 : 1.65);
    strake(B, mat, base, sill, white);
    strake(B, mat, sill, windscreen, glass);
    for (const side of [-1, 1]) {
      if (!distant) for (let x = x0 + 2; x < x1 - 4; x += 2.7) {
        bar([x, y + .64, side * z], [x + .6, y + 2.64, side * z], .12, steel);
      }
      bar([x0 - 5, y, side * z], [x0 - 3, y + 2.65, side * z], .28, white);
      if (distant) continue;
      bar([x0, y + .88, side * z], [x0 - 5.8, y + .88, side * z], .072);
      box(2.4, .62, 1, x0 - 3.5, y + .34, side * 2.1, style % 2 ? blue : white);
    }
    const roof = dy => [[x0 - 6, y + dy, z - .35], [x0 - 5, y + dy, z + .56],
      [x1 - 3, y + dy, z + .42], [x1 - .35, y + dy, z * .75]];
    strake(B, mat, roof(2.62), roof(3.1), white, finish);
    box(.22, .92, 2 * z, x0 - 5.74, y + .47, 0, white);
  }
  if (!distant) for (const side of [-1, 1]) {
    // Passenger portholes and handrail along the foredeck.
    for (let i = 0; i < 10; i++) {
      const x = 6 + i * 2.65;
      box(1.86, .52, .47, x, 2.07, side * (4.18 - Math.max(x - 18, 0) * .018), glass);
    }
    let previous;
    for (const [x, y, w] of rim.slice(3)) {
      const p = [x, y + .91, side * w];
      bar([x, y, side * w], p, .085);
      if (previous) bar(previous, p, .085);
      previous = p;
    }
  }
  // Different silhouettes above the bulwark: canvas bimini, flybridge
  // and an open foredeck with a recessed whirlpool or sun cushions.
  if (style === 1 || style === 3) {
    box(4.6, .38, 4.85, 37, 4.33, 0, white, { topColor: style === 3 ? blue : white });
  } else box(5.5, .31, 3.8, 37.1, 4.36, 0, white, { rz: .045 });
  const bridge = 3.65 + levels * 3.1;
  box(5.6, 1.2, 5.2, 21, bridge + .6, 0, white);
  box(5, .78, 5.1, 21, bridge + 1.59, 0, glass, { rz: -.057 });
  for (const side of [-1, 1]) bar([16, bridge, side * 2.4], [18, bridge + 2.6, side * 2.4], .2, white);
  box(10.5, .29, 6.15, 19, bridge + 2.5, 0, cruiser ? navy : white);
  bar([20, bridge + 2.6, 0], [18.1, bridge + 6.4, 0], .58, white);
  box(.64, .36, 5.5, 19, bridge + 4.7, 0, white);
  const dome = new THREE.IcosahedronGeometry(.91, 0);
  for (const side of [-1, 1]) {
    B.geo(mat, dome, new THREE.Matrix4().makeTranslation(19, bridge + 5.59, side * 2), white);
    bar([19, bridge + 5.9, side * 2], [19, bridge + 7.56, side * 2], .07);
  }
  box(.42, .23, 2.22, 18, bridge + 6.5, 0, rubber);
  dome.dispose();
  if (distant) return;
  ensign(B, mat, .35, 3.65, .3, 3.2);
}

function dayBoat(B, mat, sail, accent) {
  hull(B, mat, sail ? white : accent, 14, 4.1, 1.37, false);
  B.box(mat, 6.3, .73, 3.23, 6.2, 1.68, 0, { color: white });
  B.box(mat, 5.4, .75, 3.1, 6, 2.34, 0, { color: glass });
  B.box(mat, 5.9, .21, 3.29, 5.6, 2.8, 0, { color: white });
  if (sail) {
    const tip = [7, 17, 0];
    B.beam(mat, [7, 2.8, 0], tip, .15, { color: white });
    B.beam(mat, [1.5, 4, 0], [7, 4, 0], .36, { color: accent });
    for (const x of [.5, 13.6]) B.beam(mat, [x, 1.5, 0], tip, .045, { color: steel });
    for (const y of [7, 12]) B.box(mat, .1, .1, 3, 7, y, 0, { color: steel });
  } else {
    B.box(mat, 2.4, .51, 2.16, 1.77, 1.61, 0, { color: teak });
    B.box(mat, 1.12, .46, 2.35, 4.8, 3, 0, { color: steel });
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
  // Race guests stand at the rail on the aft decks, facing the circuit.
  function spectators(frame, type, scale) {
    guests.setFrame(frame);
    const name = Math.floor(fabric() * 8), x0 = name % 4 * .25, y0 = 1 - Math.floor(name / 4) * .1875;
    guests.quad(details, [-.17, 1.36, -1.76], [-.17, 1.36, 1.76], [-.17, 2.76, 1.76], [-.17, 2.76, -1.76],
      { uv: [x0, y0 - .186, x0 + .249, y0] });
    const levels = storeys[type];
    for (let floor = 0; floor < levels; floor++) {
      const deck = 3.65 + floor * 3.1, x = 1.5 + floor * 4, z = 3.34 - floor * .35;
      const v = Math.floor(fabric() * 4) * .25, u = fabric(), top = deck + 1.98 / scale;
      const sill = x + 5.55, rake = type === 0 ? .51 : 1.54;
      guests.quad(details, [sill, deck + .64, -z+.36], [sill, deck + .64, z-.36],
        [sill + rake, deck + 2.62, z-.36], [sill + rake, deck + 2.62, -z+.36],
        { uv: [u, .004, u + .36, .396] });
      guests.quad(seats, [x, deck + .39, -z], [x, deck + .39, z], [x, top, z], [x, top, -z],
        { uv: [u, v + .003, u + z / 9, v + .247] });
    }
  }
  function berth(x, y, yaw, length, type) {
    const big = type < 4, factor = length / (big ? 48 : 14);
    const width = factor * (.92 + random() * .15);
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, -y);
    const h = Math.sqrt(factor) * (.91 + .18 * random());
    m.scale(new THREE.Vector3(factor, h, width));
    const detailed = big && (x < 250 || (y > 700 && x < 544));
    designs[detailed ? type + 8 : type].push(m);
    if (detailed) {
      spectators(m, type, h);
      for (const side of [-1, 1]) guests.beam(mat, [0, 3.5, side * 3.5], [-4 / factor, 1.75 / h, side * 4.65], .075, { color: rubber });
    }
    shade(x, y, yaw, length, (big ? 9 : 4.1) * width);
  }
  // A berth row runs from a to b with bows pointing to the right of a→b.
  function row(a, b, count, length, gap, big = false) {
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
    for (let i = 0; i < count; i++) {
      const t = (i + .5) / count;
      const x = a[0] + (b[0] - a[0]) * t + gap * Math.cos(angle);
      const y = a[1] + (b[1] - a[1]) * t + gap * Math.sin(angle);
      const type = big ? Math.floor(random() * 4) : 4 + Math.floor(random() * 4);
      berth(x, y, angle, length * (.73 + .27 * random()), type);
    }
  }
  // Trim the reserved ends and keep both sides clear of the pier itself.
  function pier([x, y, u, v, width], start, end, side, count, length) {
    const l = Math.hypot(u - x, v - y);
    const at = d => [x + (u - x) * d / l, y + (v - y) * d / l];
    const a = at(start), b = at(l - end);
    row(side > 0 ? a : b, side > 0 ? b : a, count, length, width / 2 + (length > 25 ? 2.6 : 1), length > 25);
  }
  // The race-week superyacht berths, from the Nouvelle Chicane round to Tabac.
  row([202, 746], [400, 774], 15, 58, 3.7, true);
  row([411, 766], [450, 772], 4, 41, 3.5, true);
  row([470, 787], [534, 795], 5, 55, 3.8, true);
  row([156, 626], [156, 666], 4, 28, 3.4, true);
  row([165, 697], [177, 724], 3, 39, 3.4, true);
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
  row([552, 726], [563, 675], 5, 43, 4.5, true);
  row([591, 699], [573, 788], 9, 41, 4.3, true);
  row([704, 826], [731, 835], 4, 17, 2);
  row([748, 796], [782, 713], 8, 43, 4.3, true);
  row([630, 502], [620, 550], 4, 54, 4, true);
  // Out past the entrance, boats at anchor and spectators on the breakwater.
  for (const [x, y, yaw, length] of [
    [1050, 775, -.8, 64], [1117, 928, .3, 75], [1220, 645, 1.1, 45],
    [903, 858, 1.2, 31], [1096, 1083, 2.4, 32], [1380, 1190, -.6, 55],
    [1124, 455, .3, 77], [975, 361, 1.2, 58], [865, 1010, -.1, 36],
    [810, 223, -1.2, 48], [1341, 818, -.6, 86], [1252, 1010, -.3, 62],
  ]) berth(x, y, yaw, length, 2 + Math.floor(random() * 2));
  passengerShip(guests, mat, details, shade);
  guests.flush(root, () => ({ cast: false }));
  for (const [type, matrices] of designs.entries()) {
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
