// Open grandstand on the front stretch. The seating follows the oval even
// where the race course has already turned away into the infield.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { addPerson } from '../figures.js';
import { flagMaterial, flagMesh, venueFlush } from '../grandstand.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { concreteTex, crowdStrips, glazingTex, seatTex } from '../venue_textures.js';

const white = lin('#edf0ed'), silver = lin('#b4bfc5'), steel = lin('#627181');
const dark = lin('#222936'), navy = lin('#103878'), amber = lin('#ffcb44');

// Retain the international flags and fly the Stars and Stripes over the
// press box and at regular intervals along the grandstand.
function flagsAtlas(map) {
  const [c, g] = cnv(1024, 128);
  g.drawImage(map.image, 0, 0, 1024, 128);
  for (const x of [128, 640]) {
    for (let r = 0; r < 13; r++) {
      g.fillStyle = r % 2 ? '#ffffff' : '#b42130';
      g.fillRect(x, r * 128 / 13, 128, 10);
    }
    g.fillStyle = '#213969'; g.fillRect(x, 0, 60, 69);
    g.fillStyle = '#ffffff';
    for (let r = 0; r < 9; r++) for (let k = 0; k < 6 - r % 2; k++) {
      g.fillRect(x + 3 + k * 10 + (r % 2) * 5, 2 + r * 7.6, 3.5, 3.5);
    }
  }
  return canvasTex(c);
}

// The checkerboard of coloured seats shows through between groups of fans.
// Tint the individual mouldings on the existing tip-up seat texture once.
function seating() {
  const map = seatTex();
  const [c, g] = cnv(2048, 256), random = rng(1959);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) g.drawImage(map.image, col * 512, row * 128);
  }
  g.globalCompositeOperation = 'multiply';
  const palette = ['#ef2428', '#133784', '#ffce18', '#ff8933', '#f9f9ec', '#36a356'];
  for (let j = 0; j < 4; j++) for (let k = 0; k < 32; k++) {
    g.fillStyle = palette[Math.floor(random() * palette.length)];
    g.fillRect(k * 64, j * 64, 64, 64);
  }
  return new THREE.MeshStandardMaterial({ map: canvasTex(c, { repeat: true }), vertexColors: true });
}

// Share a sign atlas between the starter's box, suite balconies and the
// three bays of the media centre.
function fascia(night) {
  const [c, g] = cnv(1024, 512);
  const names = ['PELICAN', 'KERBSTONE GP', 'MERIDIAN', 'NORDLINE'];
  for (let j = 0; j < names.length; j++) {
    g.save();
    g.translate(0, j * 128);
    g.fillStyle = ['#10387e', '#b51c2c', '#151c2a', '#085584'][j];
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = j === 2 ? '#ffb849' : '#fffef4';
    g.font = 'italic 900 108px Arial, sans-serif';
    g.textAlign = 'center';
    g.save();
    g.translate(512, 0);
    if (j === 0) g.scale(1.32, 1);
    g.fillText(names[j], 0, 102, j === 0 ? 560 : 744);
    g.restore();
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#ffce20', '#ee3036', '#48a052', '#eceef6'][i];
      for (const x of [0, 900]) {
        g.beginPath();
        g.moveTo(x + i * 22, 128); g.lineTo(x + i * 22 + 38, 0);
        g.lineTo(x + i * 22 + 56, 0); g.lineTo(x + i * 22 + 18, 128); g.fill();
      }
    }
    g.restore();
  }
  const map = canvasTex(c);
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, emissiveMap: map,
    emissive: 0xffffff, emissiveIntensity: night ? .56 : 0 });
}

const label = (row, u = 0, v = 1) => [u, .75 - row / 4 + .004, v, 1 - row / 4 - .004];

function terraces(B, mats, p, bay, random) {
  const { paint, seat, crowd, glass, signs } = mats;
  const panel = (mat, y, top, z, color, uv) => B.quad(mat, p(10, y, z), p(-10, y, z),
    p(-10, top, z), p(10, top, z), { color, uv });
  const floor = (y, z0, z1, color) => B.quad(paint, p(-10, y, z1), p(10, y, z1),
    p(10, y, z0), p(-10, y, z0), { color });
  const end = Math.abs(bay) === 27, press = Math.abs(bay) <= 5;
  const line = (y, z, thick, color) => B.beam(paint, p(-10, y, z), p(10, y, z), thick, { color });
  function tier(y, z, n, rise) {
    const rear = z + n * .86, top = y + n * rise;
    for (let i = 0; i < n; i++) {
      const h = y + i * rise, d = z + i * .86;
      const u = Math.floor(random() * 32) / 32, v = (i % 4) / 4;
      floor(h, d, d + .86, steel);
      B.quad(seat, p(8.4, h, d + .86), p(-10, h, d + .86),
        p(-10, h + rise, d + .86), p(8.4, h + rise, d + .86), { uv: [u, v, u + 37 / 32, v + .25] });
      // Stair up the end of each row, with a contrasting concrete nosing.
      B.quad(paint, p(10, h, d + .86), p(8.4, h, d + .86),
        p(8.4, h + rise, d + .86), p(10, h + rise, d + .86), { colors: [silver, silver, white, white] });
      if (random() > .8 - Math.abs(bay) * .016) continue;
      const strip = Math.floor(random() * 4) / 4;
      B.quad(crowd, p(8.4, h + .31, d + .56), p(-10, h + .31, d + .56),
        p(-10, h + 1.46, d + .56), p(8.4, h + 1.46, d + .56),
        { uv: [u, strip + .004, u + 37 / 32, strip + .246] });
    }
    line(y + 1, z, .075, silver);
    B.beam(paint, p(9.2, y + 1, z), p(9.2, top + 1, rear), .07, { color: silver });
    for (let i = 0; i <= n; i += 4) {
      const h = y + i * rise, d = z + i * .86;
      B.beam(paint, p(9.2, h - .1, d), p(9.2, h + 1, d), .07, { color: silver });
    }
    // Steel rakers and the continuous underside close the stepped decks.
    B.beam(paint, p(-10, y - .5, z), p(-10, top - .5, rear), .52, { color: silver });
    B.quad(paint, p(-10, y - .25, z), p(10, y - .25, z), p(10, top - .25, rear), p(-10, top - .25, rear),
      { color: steel });
    if (end) {
      const x = Math.sign(bay) * 10;
      B.beam(paint, p(x, y, z), p(x, top, rear), .85, { color: white });
    }
  }

  panel(mats.conc, -8, 3, 0, silver, [0, 0, 5, 2.75]);
  line(3, 0, .22, navy);
  floor(3, 0, 1, silver);
  tier(3, 1, 20, .45);

  // Walkway and windowed suites below the club level.
  floor(12, 18.2, 21, silver);
  panel(glass, 12, 15.4, 21, undefined, [0, 0, 2.5, 1]);
  B.quad(paint, p(-10, 15.4, 20), p(10, 15.4, 20), p(10, 15.4, 21), p(-10, 15.4, 21), { color: steel });
  panel(paint, 15.4, 16, 20, white);
  floor(16, 20, 22, silver);
  line(15.4, 20, .23, navy);
  tier(16, 22, 16, .55);

  floor(24.8, 35.76, 38, silver);
  panel(signs, 24.8, 27.6, 38, undefined, label((bay + 28) % 4));
  line(27.7, 38, .22, white);
  floor(27.8, 38, 39, silver);
  tier(27.8, 39, press ? 8 : 16, .6);
  if (press) {
    floor(32.6, 45.88, 58, steel);
    for (const y of [32.6, 36.6]) {
      panel(glass, y, y + 3.65, 47, undefined, [0, 0, 2.5, 1]);
      line(y + 3.8, 47, .42, white);
    }
    for (const x of [-10, 0]) B.beam(paint, p(x, 32.6, 46.84), p(x, 40.6, 46.84), .32, { color: silver });
    B.quad(paint, p(-10, 40.6, 46), p(10, 40.6, 46), p(10, 40.6, 47), p(-10, 40.6, 47), { color: steel });
    if (Math.abs(bay) <= 1) panel(signs, 40.6, 45.6, 46, undefined, label(0, (1 - bay) / 3, (2 - bay) / 3));
    else panel(paint, 40.6, 45.6, 46, navy);
    for (const y of [40.6, 45.6]) line(y, 46, .33, white);
    floor(45.6, 46, 58, silver);
    B.quad(glass, p(-10, 32.6, 58), p(10, 32.6, 58), p(10, 45.6, 58), p(-10, 45.6, 58), { uv: [0, 0, 2.5, 3] });
    for (const y of [32.6, 45.6]) line(y, 58, .44, white);
    if (Math.abs(bay) === 5) {
      const x = Math.sign(bay) * 10, [a, b] = bay > 0 ? [58, 46] : [46, 58];
      B.quad(paint, p(x, 32.6, a), p(x, 32.6, b), p(x, 45.6, b), p(x, 45.6, a), { color: white });
    }
  } else {
    floor(37.4, 52.76, 56, silver);
    panel(paint, 37.4, 38.7, 56, white);
    line(38.7, 56, .22, navy);
  }
}

function support(B, mats, p, bay, flags) {
  const { paint, glass } = mats, press = Math.abs(bay) <= 5;
  for (const [z, height] of [[19, 12], [36, 25], [53, press ? 33 : 37]]) {
    B.beam(paint, p(-10, -8, z), p(-10, height, z), .73, { color: steel });
    B.beam(paint, p(-10, height - 1, z), p(10, height - 1, z), .6, { color: silver });
    B.beam(paint, p(-10, 2, z), p(10, height - 1, z), .38, { color: steel });
    B.beam(paint, p(10, 2, z), p(-10, height - 1, z), .38, { color: steel });
  }
  for (const [y, rear, column] of [[12, 31, 19], [24.8, 46, 36], [press ? 32.6 : 37.4, 56, 53]]) {
    B.quad(paint, p(-10, y, rear), p(10, y, rear), p(10, y + 2, rear), p(-10, y + 2, rear), { color: silver });
    B.beam(paint, p(-10, y, column), p(-10, y, rear), .6, { color: white });
    B.beam(paint, p(-10, y - 5, column), p(-10, y, rear), .4, { color: steel });
  }
  // Five large entrances on the boulevard side. Their colours continue
  // all the way up the paired escalator towers.
  const gate = Math.round(bay / 11);
  if (Math.abs(bay - 11 * gate) <= 1) {
    const stripe = [navy, lin('#b81c34'), amber, lin('#1d846e'), navy][gate + 2];
    const h = 31, z = 70 - 7 * Math.abs(bay - 11 * gate);
    const mid = p(0, h / 2 - 4, (z + 54) / 2);
    const a = p(-10, 0, z), b = p(10, 0, z);
    const ry = Math.atan2(a[2] - b[2], b[0] - a[0]);
    B.box(glass, 20, h + 8, z - 54, ...mid, { ry, uv: .15, skip: 'b' });
    for (const y of [7, 14, 21, 28, 31]) B.beam(paint, p(-10, y, z), p(10, y, z), .8, { color: stripe });
    for (const x of [-9, 9]) B.beam(paint, p(x, -8, z), p(x, h, z), 1.3, { color: white });
    if (bay === gate * 11) {
      B.quad(mats.signs, p(-9, 22.8, z + .42), p(9, 22.8, z + .42), p(9, 26.2, z + .42), p(-9, 26.2, z + .42),
        { uv: label(gate === 0 ? 0 : (gate + 4) % 3 + 1) });
    }
    B.box(paint, 20, .66, 8, ...p(0, 1, z + 3), { color: stripe, topColor: silver, ry });
    for (const x of [-7, 7]) B.beam(paint, p(x, -8, z + 5), p(x, 1, z + 5), .9, { color: white });
  }
  if (bay % 2 === 0) {
    const h = press ? 45.6 : 38.7, [x, y, z] = p(0, h + 5.3, 56);
    B.tube(paint, [x, y - 5.5, z], [x, y, z], .065, 5, { color: silver });
    flags.push({ x, y, z, w: 3.15, h: 1.8, k: (bay + 26) / 2 });
  }
}

// The three LED faces share one image. Check once a simulated second, even
// during replays or after rewinding. Upload only when a displayed value changes.
function scoringScreen(root) {
  const [c, g] = cnv(256, 1024), map = canvasTex(c);
  let lastSecond, previous;
  const time = value => {
    if (value == null) return '—';
    const ms = Math.round(value * 1000);
    return ms < 60000 ? (ms / 1000).toFixed(3) : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(3).padStart(6, '0')}`;
  };
  function draw(race) {
    // Before the first physics step the grid is the only available order.
    const rows = (race?.order ?? race?.entries ?? []).slice(0, 12);
    const lead = rows[0], trial = race?.mode === 'trial' && rows.length === 1;
    const lap = trial ? lead.lap : Math.min(lead?.lap ?? 0, race?.laps ?? 0);
    const times = trial ? [lead.bestLap, lead.lastLap, ...lead.bestSectors] : [];
    const key = [lap, ...rows.map(e => `${e.number}:${e.color}`), ...times].join('/');
    if (previous === key) return;
    previous = key;
    g.fillStyle = '#0a0d12'; g.fillRect(0, 0, 256, 1024);
    g.textAlign = 'center';
    function text(message, x, y, size, ink, max = 238) {
      g.fillStyle = ink;
      g.font = '900 ' + size + 'px Arial, sans-serif';
      g.fillText(message, x, y, max);
    }
    const gold = '#ffba36', ice = '#e4f4ff';
    text('PELICAN', 128, 53, 51, ice);
    text('LAP', 57, 133, 44, ice);
    text(String(lap), 179, 140, 88, gold, 122);
    text('POS     CAR', 128, 196, 32, '#aec4d4');
    rows.forEach((e, i) => {
      const y = 263 + 66 * i;
      g.fillStyle = e.color ?? ice; g.fillRect(94, y - 44, 13, 42);
      text(String(i + 1), 46, y, 53, ice);
      text(String(e.number ?? '–'), 178, y, 62, gold);
    });
    const headings = ['BEST', 'LAST', 'S1', 'S2', 'S3'];
    times.forEach((t, i) => {
      text(headings[i], 128, 366 + 139 * i, 39, ice);
      text(time(t), 128, 426 + 139 * i, 55, gold);
    });
    map.needsUpdate = true;
  }
  draw();
  root.userData.updatePylon = race => {
    const second = Math.floor(race.time);
    if (second === lastSecond) return;
    lastSecond = second;
    draw(race);
  };
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

function pylon(root, T, mats) {
  const { paint } = mats, screen = scoringScreen(root);
  const B = new Batch(), at = T.pit.pos(-95, 36);
  const baseYaw = Math.atan2(T.ty[at.i], T.tx[at.i]);
  const rootFrame = new THREE.Matrix4().makeRotationY(baseYaw).setPosition(at.x, at.h, -at.y);
  const frame = new THREE.Matrix4(), edge = 1.6 * Math.sqrt(3);
  B.setFrame(rootFrame);
  // Triangular core prism: circumradius 3.2 gives flat faces at apothem 1.60 with zero corner overhang.
  const core = new THREE.CylinderGeometry(3.2, 3.2, 33, 3, 1, false, Math.PI / 3);
  B.geo(paint, core, new THREE.Matrix4().makeTranslation(0, 14.5, 0), dark);
  core.dispose();
  const trim = new THREE.CylinderGeometry(3.52, 3.52, .6, 3, 1, false, Math.PI / 3);
  for (const y of [5.6, 30.4]) B.geo(paint, trim, new THREE.Matrix4().makeTranslation(0, y, 0), white);
  trim.dispose();
  const cap = new THREE.CylinderGeometry(3.4, 3.4, .34, 3, 1, false, Math.PI / 3);
  B.geo(paint, cap, new THREE.Matrix4().makeTranslation(0, 31, 0), silver);
  cap.dispose();
  for (let k = 0; k < 3; k++) {
    frame.makeRotationY(baseYaw + k * 2 * Math.PI / 3);
    B.setFrame(frame.setPosition(at.x, at.h, -at.y));
    B.tube(paint, [-edge, -1, 1.6], [-edge, 31, 1.6], .065, 6, { color: silver });
    B.quad(screen, [-2.59, 6, 1.61], [2.59, 6, 1.61], [2.59, 30, 1.61], [-2.59, 30, 1.61]);
  }
  B.setFrame(null);
  B.flush(root, m => m === screen ? { cast: false, receive: false } : {});
}

// Local X runs down the front stretch, Z points out across the catch fence.
// world.js puts the five start light pods against the inboard end of the boom.
function startersBox(root, T, mats) {
  const { paint, signs } = mats, B = new Batch();
  const z = T.wallR[0], floor = T.bankHeight(0, -z) + 3.65;
  B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[0], T.tx[0]))
    .setPosition(T.x[0], T.h[0], -T.y[0]));
  for (const x of [-3.7, 3.7]) {
    for (const d of [z + .8, z + 3]) {
      B.box(paint, .28, floor + 5, .28, x, (floor - 5) / 2, d, { color: steel });
      B.beam(paint, [x, floor - 2, d], [x, floor, d - 1.7], .16, { color: silver });
    }
    B.box(paint, .14, 3, .14, x, floor + 1.5, z + 3, { color: white });
    B.beam(paint, [x, floor + 1.8, z + 3], [x, floor + 3, z], .12, { color: white });
    for (let i = 0; i < 3; i++) {
      B.box(paint, .08, .06, 5, x, floor + .32 + .37 * i, z + 1, { color: silver });
    }
  }
  // Ladder from the concourse and a waist-high sign on the front rail.
  for (const x of [1.6, 2.3]) B.box(paint, .07, floor + 4, .07, x, floor / 2 - 1, z + 3.55, { color: silver });
  for (let h = floor; h > -3; h -= .32) B.box(paint, .7, .05, .06, 1.95, h, z + 3.55, { color: silver });
  B.box(paint, 8, .24, 5, 0, floor - .12, z + 1, { color: silver });
  B.box(paint, 8.1, .21, 4.7, 0, floor + 3, z + 1.2, { color: white });
  B.box(paint, 8, 1, .15, 0, floor + .5, z - 1.42, { color: navy });
  B.quad(signs, [4, floor, z - 1.51], [-4, floor, z - 1.51],
    [-4, floor + 1, z - 1.51], [4, floor + 1, z - 1.51], { uv: label(0) });
  addPerson(B, paint, 'stand', -2.4, floor, z - 1, -2.5, { suit: '#e4e7ed' });
  addPerson(B, paint, 'hips', 1.6, floor, z, -2, { suit: '#eb7124' });

  B.box(paint, .5, 13, .5, 0, 3, z + 2.6, { color: steel });
  B.box(paint, .55, 1.45, 5.85, -.1, 8.04, 0, { color: dark });
  for (const x of [-.21, .21]) {
    for (const y of [7.94, 8.82]) B.beam(paint, [x, y, -2.9], [x, y, z + 2.6], .13, { color: silver });
    for (let i = 0; i < 12; i++) {
      const d = 2.85 + i * (z - .25) / 12;
      const lo = i % 2 ? 7.94 : 8.82;
      B.beam(paint, [x, lo, d], [x, 16.76 - lo, d + (z - .25) / 12], .08, { color: silver });
    }
  }
  B.flush(root);
}

export function stadium(root, T, night) {
  const O = T.oval, B = new Batch(), flags = [], random = rng(1966);
  const glass = glazingTex(night ? .58 : .12);
  const mats = {
    flags: flagMaterial(), seat: seating(), signs: fascia(night),
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65 }),
    conc: new THREE.MeshStandardMaterial({ vertexColors: true, map: concreteTex() }),
    crowd: new THREE.MeshStandardMaterial({ vertexColors: true, map: crowdStrips(), alphaTest: .5, alphaToCoverage: true }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, map: glass, roughness: .08,
      metalness: .55, emissiveMap: glass, emissive: 0xffffff, emissiveIntensity: night ? .68 : 0 }),
  };
  mats.paint.userData.noUV = true;

  // A common datum keeps every deck level. Fan the 20 m bays out between
  // neighbouring oval normals so even the very top rows join without gaps.
  const station = s => Math.round((s + O.length) / O.ds) % O.N;
  const base = O.pit.pos(0, -O.wallR[0]).h;
  for (let bay = -27; bay <= 27; bay++) {
    const a = station(bay * 20 - 10), b = station(bay * 20 + 10);
    const point = (x, y, z) => {
      const u = .5 + x / 20, d = O.wallR[a] + 8 + z, e = O.wallR[b] + 8 + z;
      return [(1 - u) * (O.x[a] - d * O.nx[a]) + u * (O.x[b] - e * O.nx[b]), base + y,
        (1 - u) * (d * O.ny[a] - O.y[a]) + u * (e * O.ny[b] - O.y[b])];
    };
    terraces(B, mats, point, bay, random);
    support(B, mats, point, bay, flags);
  }
  const stands = new THREE.Group();
  stands.name = 'Tri-oval grandstand';
  B.flush(stands, venueFlush(mats));
  mats.flags.map = flagsAtlas(mats.flags.map);
  stands.add(flagMesh(flags, mats.flags));
  root.add(stands);
  startersBox(root, O, mats);
  pylon(root, T, mats);
}
