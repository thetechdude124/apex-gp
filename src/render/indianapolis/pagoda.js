// The yard of bricks crosses the plaza at x = 0. The front of the building
// looks west (-z) over pit lane. All four faces of the pylon share one feed.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { flagMesh, getVenue, venueFlush } from '../grandstand.js';
import { canvasTex, cnv } from '../scenery_textures.js';

const limestone = lin('#e4dece'), white = lin('#f5f4ed'), navy = lin('#142541');
const bronze = lin('#c19a58'), steel = lin('#78858c'), green = lin('#13463f');
const dark = lin('#1d2328'), brick = lin('#995039');

function checkers(g, x, y, w, h, size) {
  g.fillStyle = '#fcfbf6';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#10151f';
  for (let j = 0; j < h / size; j++) for (let i = j % 2; i < w / size; i += 2)
    g.fillRect(x + i * size, y + j * size, size, size);
}

function signage(night) {
  const [c, g] = cnv(1024, 256);
  g.textAlign = 'center';
  for (const [i, title] of ['TINDERBOX', 'VICTORY CIRCLE'].entries()) {
    const y = i * 128;
    g.fillStyle = i ? '#104037' : '#101f38';
    g.fillRect(0, y, 1024, 128);
    g.fillStyle = '#deb871';
    g.fillRect(0, y + 6, 1024, 5);
    g.fillRect(0, y + 117, 1024, 5);
    for (const x of [16, 912]) checkers(g, x, y + 16, 96, 96, 24);
    g.font = 'italic 900 96px Arial';
    g.fillStyle = '#fffcf0';
    g.fillText(title, 512, y + 99, 760);
  }
  const map = canvasTex(c);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: night ? 0xffffff : 0, emissiveIntensity: .82 });
}

function pylon(B, m, race) {
  const x = -63, z = 35;
  B.box(m.conc, 6, 4, 6, x, -1, z, { color: limestone });
  B.box(m.paint, 3.1, 28, 3.1, x, 14.7, z, { color: dark });
  for (const [y, h, w, color] of [[1.1, .25, 5.5, navy], [2.4, .18, 3.8, bronze], [3.55, .4, 3.6, white],
    [28.55, .4, 3.6, white], [29, .5, 3.4, navy], [29.4, .3, 3.7, bronze]]) {
    B.box(m.paint, w, h, w, x, y, z, { color });
  }
  // Readable from the grandstands, the approaches to the line and the garages.
  const [canvas, g] = cnv(256, 2048), map = canvasTex(canvas);
  const panel = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  panel.name = 'Scoring pylon';
  const corners = [[1, -1], [-1, -1], [-1, 1], [1, 1]];
  for (const [i, [a, b]] of corners.entries()) {
    const [c, d] = corners[(i + 1) % 4];
    const face = (u, v, y) => [x + 1.57 * u, y, z + 1.57 * v];
    B.box(m.steel, .13, 25, .13, ...face(a, b, 16), { color: steel });
    B.quad(panel, face(a, b, 3.7), face(c, d, 3.7), face(c, d, 28.4), face(a, b, 28.4));
  }
  // Only redraw on a change. The same tower may be visible in multiple
  // mirrors and the main view, or be culled for much of the lap.
  let lastTick, lastData;
  const amber = '#ffad37', ivory = '#fff6dc';
  const label = (text, x, y, size, color, width = 220) => {
    g.fillStyle = color;
    g.font = '900 ' + size + 'px Arial';
    g.fillText(text, x, y, width);
  };
  function refresh() {
    const tick = Math.floor((race?.time ?? 0) * 2);
    if (lastTick === tick) return;
    lastTick = tick;
    const field = race?.order ?? race?.entries ?? [], leader = field[0];
    const trial = race?.mode === 'trial';
    const lap = Math.max(0, Math.min(leader?.lap ?? 0, trial ? Infinity : race?.laps ?? 0));
    const fieldPage = !trial && field.length > 20 && tick % 16 >= 10 ? 20 : 0;
    const rows = field.slice(fieldPage, fieldPage + 20);
    const splits = [leader?.bestLap, leader?.lastLap, ...(leader?.lastSectors ?? [])];
    const caution = race?.scOut;
    const data = [lap, fieldPage, caution, trial ? splits.join() : '', rows.map(e => e.id).join()].join('|');
    if (lastData === data) return;
    lastData = data;
    g.fillStyle = '#07090c';
    g.fillRect(0, 0, 256, 2048);
    g.textAlign = 'center';
    checkers(g, 0, 0, 256, 64, 32);
    label(caution ? 'S C' : 'L A P', 128, 126, 54, caution ? '#ffdc17' : ivory);
    label(String(lap), 128, 266, 154, amber);
    if (trial && leader) {
      label(race.quali ? 'QUALIFY' : 'TIME TRIAL', 128, 380, 38, ivory);
      label('#' + (leader.number ?? '–'), 128, 537, 145, amber);
      const fmtSplit = (v) => {
        if (!v) return '–';
        const ms = Math.round(v * 1000);
        return ms < 60000 ? (ms / 1000).toFixed(3) : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(3).padStart(6, '0')}`;
      };
      ['BEST', 'LAST', 'S1', 'S2', 'S3'].forEach((name, i) => {
        label(name, 128, 740 + i * 222, 52, ivory);
        label(fmtSplit(splits[i]), 128, 830 + i * 222, 79, amber);
      });
    } else {
      label('POS', 62, 344, 44, ivory);
      label('CAR', 184, 344, 44, amber);
      rows.forEach((e, i) => {
        const y = 417 + 77 * i;
        g.fillStyle = '#1a2024';
        g.fillRect(14, y + 9, 228, 3);
        g.fillStyle = e.color ?? ivory;
        g.fillRect(110, y - 50, 10, 50);
        label(String(fieldPage + i + 1), 62, y, 65, ivory);
        label(String(e.number ?? '–'), 184, y, 74, amber);
      });
    }
    label('KERBSTONE GP', 128, 1972, 39, ivory);
    checkers(g, 0, 1984, 256, 64, 32);
    map.needsUpdate = true;
  }
  refresh();
  return { panel, refresh };
}

// The hoist and stripe proportions are independent of the flag mesh's
// aspect ratio. Use the same waving cloth shader as the grandstands.
function flags(root, m, B) {
  const [c, g] = cnv(1024, 128);
  g.drawImage(m.flag.map.image, 0, 0, 1024, 128);
  for (let i = 0; i < 13; i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#b6223d';
    g.fillRect(0, i * 128 / 13, 128, 11);
  }
  g.fillStyle = '#21365e';
  g.fillRect(0, 0, 52, 69);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6 - i % 2; j++)
    g.fillRect(3 + 8.6 * j + 4.3 * (i % 2), 3 + i * 7.3, 3, 4);
  // Tinderbox Oval venue flag: navy field, gold speed stripes, checkered
  // hoist and crimson diamond emblem.
  g.save();
  g.translate(192, 64);
  g.scale(1 / 1.55, 1);
  g.fillStyle = '#102334';
  g.fillRect(-99, -64, 198, 128);
  g.fillStyle = '#deb871';
  g.fillRect(-99, -56, 198, 8);
  g.fillRect(-99, 48, 198, 8);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) {
    g.fillStyle = (row + col) % 2 ? '#10151f' : '#fcfbf6';
    g.fillRect(-99 + col * 16, -48 + row * 24, 16, 24);
  }
  g.beginPath();
  g.moveTo(14, -38); g.lineTo(58, 0); g.lineTo(14, 38); g.lineTo(-30, 0); g.closePath();
  g.fillStyle = '#deb871';
  g.fill();
  g.beginPath();
  g.moveTo(14, -29); g.lineTo(46, 0); g.lineTo(14, 29); g.lineTo(-18, 0); g.closePath();
  g.fillStyle = '#c82333';
  g.fill();
  g.restore();
  const mat = m.flag.clone();
  mat.map = canvasTex(c);
  mat.onBeforeCompile = m.flag.onBeforeCompile;
  mat.customProgramCacheKey = m.flag.customProgramCacheKey;
  const cloth = [];
  function hoist(x, base, z, height, width, k) {
    const top = base + height;
    B.tube(m.steel, [x, base, z], [x, top, z], .085, 6, { color: white, r1: .055 });
    B.box(m.paint, .18, .22, .18, x, top, z, { color: bronze });
    cloth.push({ x, y: top - .25, z, w: width, h: width / (k ? 1.55 : 1.9), k });
  }
  hoist(0, 46, 57, 11.8, 6.5, 0);
  for (const s of [-1, 1]) {
    hoist(s * 10, 46, 51, 5.8, 3.4, 7);
    hoist(s * 5, 46, 51, 5.8, 3.4, 1);
    for (let i = 0; i < 4; i++) hoist(s * (12 + 5 * i), .1, 33, 8, 3, [7, 0, 1, 7][i]);
  }
  root.add(flagMesh(cloth, mat));
}

// Eight-sided floors with cut corners. The footprint steps in every
// two floors. Each pair of suites shares a projecting balcony and eave.
function gallery(B, m, board, floor) {
  const tier = Math.floor(floor / 2);
  const x = 29 - 4 * tier, z = 14.5 - 1.45 * tier;
  const y = 1 + floor * 4.5;
  const ring = (out, h) => {
    const a = x + out, b = z + out, c = Math.max(.2, 2.4 + .5 * out);
    return [[a-c, -b], [c-a, -b], [-a, c-b], [-a, b-c], [c-a, b], [a-c, b], [a, b-c], [a, c-b]]
      .map(([u, v]) => [u, h, 57 + v]);
  };
  function band(mat, bottom, top, color, glass = false) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, a = bottom[i], b = bottom[j];
      const panels = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.6);
      const uv = glass ? [floor / 8, 0, (floor + panels) / 8, 1] : undefined;
      B.quad(mat, a, b, top[j], top[i], { color, uv });
    }
  }
  const bottom = ring(0, y), top = ring(.26, y + 4.1);
  band(m.glass, bottom, top, lin('#9dd4ff'), true);
  for (let i = 0; i < 8; i++) B.beam(m.paint, bottom[i], top[i], .25, { color: white });
  const lip = floor % 2 ? 2.6 : .52;
  band(m.paint, top, ring(lip, y + 3.55), steel);
  band(m.paint, ring(lip, y + 3.55), ring(lip, y + 4.35), white);
  band(m.paint, ring(lip, y + 4.35), ring(lip, y + 4.5), green);
  band(m.paint, ring(lip, y + 4.5), ring(-5, y + 4.5), lin('#bdb7aa'));
  if (floor === 9) B.box(m.paint, 17, .65, 9, 0, y + 4.175, 57, { color: limestone });
  if (floor % 2) {
    // Rails follow the cut corners, including the roof observation deck.
    const rail = ring(lip - .28, y + 5.56);
    for (let i = 0; i < 8; i++) {
      const a = rail[i], b = rail[(i + 1) % 8];
      B.beam(m.steel, a, b, .08, { color: white });
      const n = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 3);
      for (let j = 0; j < n; j++) B.box(m.steel, .065, 1.08, .065,
        a[0] + (b[0] - a[0]) * j / n, y + 5.02, a[2] + (b[2] - a[2]) * j / n, { color: steel, skip: 'tb' });
    }
    const front = 57 - z - lip;
    B.box(m.glow, 2 * x - 3, .07, .09, 0, y + 3.61, front - .02, { color: [1.3, 1.08, .71] });
    band(m.paint, ring(lip - .28, y + 4.5), ring(lip - .28, y + 4.91), steel);
    if (floor < 9) {
      const v = tier / 4;
      B.quad(m.crowd, [x-3, y+4.85, front+1], [3-x, y+4.85, front+1], [3-x, y+6, front+1], [x-3, y+6, front+1],
        { uv: [0, v + .004, (x-3)/8, v + .246] });
      for (const s of [-1, 1]) {
        const u = s * (x + lip - 1), a = 57 + s * (z - 3), b = 57 - s * (z - 3);
        B.quad(m.crowd, [u, y+4.85, a], [u, y+4.85, b], [u, y+6, b], [u, y+6, a],
          { uv: [.2, v + .004, .2 + (z-3)/8, v + .246] });
      }
    }
    if (floor === 5) {
      // The end faces are visible down the straight from the grid.
      for (const side of [-1, 1]) {
        const u = side * (x + lip + .22);
        B.box(m.paint, .4, 2.52, 18, u - .22 * side, y + 4.49, 57, { color: navy });
        const a = 57 + side * 8.9, b = 57 - side * 8.9;
        B.quad(board, [u, y+3.3, a], [u, y+3.3, b], [u, y+5.68, b], [u, y+5.68, a], { uv: [0, .51, 1, .99] });
      }
    }
    if (floor === 9) {
      B.box(m.paint, 21, 2.5, .4, 0, y + 4.49, front, { color: navy });
      B.quad(board, [10.4, y+3.3, front-.22], [-10.4, y+3.3, front-.22],
        [-10.4, y+5.68, front-.22], [10.4, y+5.68, front-.22], { uv: [0, .51, 1, .99] });
    }
  }
}

function plaza(B, m, board) {
  B.box(m.conc, 74, 4, 60.5, 0, -1.95, 59.5, { color: limestone, skip: 'b' });
  B.box(m.conc, .9144, .04, 60.5, 0, .06, 59.5, { color: brick });
  B.box(m.conc, 60, 1, 30, 0, .5, 57, { color: limestone });
  for (const side of [-1, 1]) {
    // Recessed entry bays beside the lift with bronze-framed doors.
    const wing = side * 17;
    B.box(m.paint, 18.5, .38, 3.6, wing, 4.46, 41, { color: green });
    B.box(m.paint, 18.7, .15, 3.8, wing, 4.66, 41, { color: bronze });
    for (const offset of [-8.8, -3.8, 3.8, 8.8]) {
      const x = wing + offset;
      B.box(m.conc, .65, 4.32, .65, x, 2.18, 39.86, { color: limestone });
      B.box(m.conc, .85, .52, .85, x, .31, 39.86, { color: steel });
      B.box(m.glow, .92, .12, .74, x, 4.21, 39.86, { color: [1.4, 1.18, .82] });
    }
    for (let i = 0; i < 5; i++)
      B.box(m.conc, 6.4, .19 + i * .18, .62, wing, .15 + i * .09, 39.46 + .58 * i, { color: limestone });
    B.box(m.paint, 5.9, 3.36, .42, wing, 2.66, 42.25, { color: navy });
    for (const x of [-2.15, -.725, .725, 2.15]) {
      B.box(m.glass, 1.34, 2.8, .1, wing + x, 2.74, 42, { uv: .09 });
      B.box(m.paint, .91, .085, .11, wing + x, 2.08, 41.89, { color: bronze });
    }
    for (let i = -2; i <= 2; i++)
      B.box(m.paint, .11, 3.36, .12, wing + 1.45 * i, 2.66, 42, { color: bronze });
    for (let i = 0; i < 4; i++) {
      const x = side * (11 + i * 5);
      B.box(m.conc, 4.6, .58, 1.72, x, .32, 32.9, { color: limestone });
      B.box(m.paint, 4.3, .46, 1.52, x, .81, 32.9, { color: green });
      for (let k = -5; k <= 5; k++) {
        const color = (i + k) % 3 ? lin('#bf192b') : white;
        B.box(m.paint, .35, .22, .44, x + k * .37, 1.02 + .05 * Math.cos(2*k+i), 32.53,
          { color, ry: k, skip: 'b' });
      }
    }
    // A covered gallery flanks the east entrance.
    const x = side * 16;
    B.box(m.paint, 26, .45, 8, x, 5, 77, { color: green });
    B.box(m.paint, 26.3, .3, 8.3, x, 5.25, 77, { color: white });
    for (const z of [73.4, 80.6]) for (let i = -2; i <= 2; i++)
      B.box(m.conc, .62, 5, .62, x + i * 6, 2.5, z, { color: limestone });
  }
  // Victory lift, chequer tiles, and a freestanding sign on twin piers.
  B.box(m.paint, 13, .8, 8, 0, .46, 36, { color: green });
  for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) {
    const x = i - 6, z = j + 32.5;
    B.quad(m.paint, [x,.88,z+1], [x+1,.88,z+1], [x+1,.88,z], [x,.88,z], { color: (i+j)%2 ? white : dark });
  }
  for (const x of [-6.1, 6.1]) B.box(m.paint, .62, 6, .62, x, 3.7, 39, { color: navy });
  B.box(m.paint, 15.3, 1.95, .72, 0, 6, 39, { color: bronze });
  B.quad(board, [7.5,5.1,38.6], [-7.5,5.1,38.6], [-7.5,6.9,38.6], [7.5,6.9,38.6], { uv: [0,.01,1,.49] });
}

export function buildPagoda(root, T, night, race) {
  const B = new Batch(), board = signage(night);
  const m = { ...getVenue(root).mats };
  if (night) {
    m.glass = m.glass.clone();
    m.glass.emissiveMap = m.glass.map;
    m.glass.emissive.setHex(0xa3d1ff);
    m.glass.emissiveIntensity = 1.25;
  }
  plaza(B, m, board);
  for (let i = 0; i < 10; i++) gallery(B, m, board, i);
  // Elevator core, roof communications and aircraft warning lights.
  B.box(m.conc, 13, 46, 12, 0, 23.1, 69, { color: limestone });
  for (let i = -2; i <= 2; i++) B.box(m.glass, 1.8, 44, .3, i * 2.4, 22.7, 75, { uv: .2 });
  for (const x of [-5, 5]) {
    B.box(m.steel, 2, 1.2, 2, x, 46.65, 69, { color: steel });
    B.tube(m.steel, [x, 47, 69], [x, 54, 69], .12, 6, { color: steel, r1: .06 });
    for (let j = 0; j < 4; j++) B.box(m.steel, .95, .09, .1, x, 50 + j, 69, { color: white });
    B.box(m.glow, .23, .31, .23, x, 54, 69, { color: [3, .02, .01] });
  }
  flags(root, m, B);
  const { panel, refresh } = pylon(B, m, race);
  const defaults = venueFlush(m);
  const meshes = B.flush(root, mat => mat === panel ? { cast: false, receive: false } : defaults(mat));
  meshes.find(mesh => mesh.material === panel).onBeforeRender = refresh;
}
