// Each bay joins the next on a radial column line, so the upper deck,
// stairs and roof fan out together through Turn 1.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { getVenue, venueFlush } from '../grandstand.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';

const white = lin('#eeeede'), silver = lin('#bcbfc0'), iron = lin('#67737a');
const dark = lin('#252d39'), navy = lin('#132e50'), red = lin('#bb2738');

// Signed lap metres at the ends, lower rows, optional penthouse rows.
// The terraces face the other way, across pit road. The east straight
// between the two Vistas stays open to the campground and tree line.
const banks = [
  [['STAND J', -519, -392, 35], ['STAND H', -385, -268, 31], ['STAND C', -262, -144, 26, 16]],
  [['PADDOCK', -140, 140, 28, 21], ['STAND A', 144, 333, 27, 18], ['STAND B', 337, 493, 29, 19]],
  [['STAND E', 497, 695, 30, 19], ['SOUTHWEST VISTA', 702, 947, 40]],
  [['SOUTH TERRACE', 970, 1096, 24], ['SOUTHEAST VISTA', 1114, 1483, 36]],
  [['NORTHEAST VISTA', -1485, -1044, 38]],
  [['NORTH VISTA', -1031, -900, 32], ['NORTHWEST VISTA', -886, -526, 40]],
  [['PIT ROAD TERRACE', 440, 82, 23], ['TOWER TERRACE', -340, -443, 29]],
];
const titles = [...banks.flat().map(([title]) => title), 'INDIANAPOLIS'];
const atlasRows = titles.length + 1;

function signs(night) {
  const [canvas, g] = cnv(1024, 128 * atlasRows);
  titles.forEach((title, row) => {
    const y = row * 128;
    g.fillStyle = '#102843';
    g.fillRect(0, y, 1024, 128);
    g.fillStyle = '#f7f7f1';
    g.font = 'italic 900 88px Arial';
    g.textAlign = 'center';
    g.fillText(title, 512, y + 94, 706);
    for (let k = 0; k < 6; k++) for (let r = 0; r < 4; r++) {
      if ((r + k) % 2) continue;
      g.fillStyle = k < 2 ? '#d33948' : '#eeeeda';
      for (const x of [20, 876]) g.fillRect(x + k * 21 + (3 - r) * 4, y + 22 + r * 21, 21, 21);
    }
  });
  // Four pleated fans drape across the penthouse rail over the grid.
  const y = 128 * titles.length + 3;
  for (let x = 128; x < 1024; x += 256) {
    const rings = ['#ae2335', '#fbf4de', '#12284a', '#fbf4de', '#ae2335'];
    rings.forEach((color, i) => {
      g.fillStyle = color;
      g.beginPath(); g.arc(x, y, 120 - 23 * i, 0, Math.PI); g.fill();
    });
    for (let k = 0; k < 24; k++) {
      const a = Math.PI * k / 24;
      g.fillStyle = 'rgba(0,0,0,.18)';
      g.beginPath(); g.moveTo(x, y); g.arc(x, y, 120, a, a + .05); g.fill();
    }
  }
  const map = canvasTex(canvas);
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .76, alphaTest: .45,
    ...(night && { emissiveMap: map, emissive: 0x8d95a2 }) });
}

// The slope under each row carries the bleacher seat pans and two half-aisles.
// It stays visible looking straight down in Bird's Eye.
function bleachers() {
  const [canvas, g] = cnv(1024, 256), random = rng(1911);
  g.fillStyle = '#363a40';
  g.fillRect(0, 0, 1024, 256);
  const coats = ['#7c828f', '#a5a5a7', '#514f5a', '#903a40', '#334965', '#c6b994', '#4e5562'];
  for (let y = 0; y < 256; y += 64) {
    for (const x of [0, 980]) {
      for (const step of [y, y + 32]) {
        g.fillStyle = '#aba9a4';
        g.fillRect(x, step, 44, 30);
        g.fillStyle = '#e5c25e';
        g.fillRect(x, step + 25, 44, 4);
      }
    }
    for (let x = 48; x < 978; x += 31) {
      g.fillStyle = '#131922';
      g.fillRect(x, y + 6, 30, 47);
      g.fillStyle = coats[Math.floor(random() * coats.length)];
      g.fillRect(x + 1, y + 7, 28, 28);
      g.fillStyle = '#aaaeb2';
      g.fillRect(x, y + 3, 30, 6);
    }
  }
  return new THREE.MeshStandardMaterial({ map: canvasTex(canvas, { repeat: true }), vertexColors: true, roughness: .88 });
}

// The endpoints use the same normals for both adjoining bays. Keep the
// structural steel level within each section even over the bank transition.
function column(T, s, inside, base) {
  const d = inside ? 34 : -17.5;
  const a = T.pit.pos(s, d), b = T.pit.pos(s, d + Math.sign(d));
  return (y, z) => [a.x + z * (b.x - a.x), y + base, -a.y - z * (b.y - a.y)];
}

const step = .8, rise = .446;
function seating(B, m, p, y, z, rows, covered, random, entrances = []) {
  const back = z + rows * step, top = y + rows * rise;
  const shade = covered ? .6 : .93;
  B.quad(m.benches, p(1, y, z), p(0, y, z), p(0, top, back), p(1, top, back),
    { uv: [0, 0, 1, rows / 4], color: [shade, shade, shade] });
  B.quad(m.sheet, p(0, y - .12, z), p(1, y - .12, z), p(1, top - .12, back), p(0, top - .12, back),
    { uv: [0, 0, 4, rows / 5], color: iron });
  for (let i = 0; i < rows; i++) {
    const u = random(), v = Math.floor(random() * 4) / 4;
    const h = y + rise * i + .23, d = z + step * i + .35;
    const light = (.91 + random() * .18) * (1 - (1 - shade) * i / rows);
    const shift = i >= 8 && i < 13;
    const a = shift && entrances[0] ? .105 : .044, b = shift && entrances[1] ? .895 : .956;
    B.quad(m.crowd, p(b, h, d), p(a, h, d), p(a, h + 1.19, d + .17), p(b, h + 1.19, d + .17),
      { uv: [u, v + .003, u + (random() < .5 ? -1 : 1), v + .247], color: [light, light, light] });
  }
  // Galvanised rail down the aisle and a second rail over the parapet.
  const rail = r => p(0, y + 1 + r * rise, z + r * step);
  if (entrances[0]) {
    B.beam(m.paint, rail(0), rail(8), .068, { color: silver });
    B.beam(m.paint, rail(13), rail(rows), .068, { color: silver });
    const h = y + 8 * rise, d = z + 8 * step, roof = h + 5 * rise;
    B.quad(m.paint, p(.1, h, d), p(-.1, h, d), p(-.1, roof, d), p(.1, roof, d), { color: dark });
    B.quad(m.sheet, p(.1, roof, d), p(-.1, roof, d), p(-.1, roof, d + 4), p(.1, roof, d + 4), { color: silver });
    B.beam(m.paint, p(-.1, roof, d), p(.1, roof, d), .22, { color: red });
    for (const u of [-.1, .1]) {
      B.quad(m.sheet, p(u, h, d), p(u, roof, d), p(u, roof, d + 4), p(u, roof - .12, d + 4), { color: silver });
      B.beam(m.paint, p(u, h, d), p(u, roof, d), .26, { color: white });
    }
  } else B.beam(m.paint, rail(0), rail(rows), .068, { color: silver });
  for (let r = 0; r < rows; r += 6) {
    if (r === 12 && entrances[0]) continue;
    const h = y + rise * r, d = z + step * r;
    B.beam(m.paint, p(0, h, d), p(0, h + 1, d), .06, { color: silver });
  }
  B.beam(m.paint, p(0, y + .98, z), p(1, y + .98, z), .075, { color: white });
  for (const u of [0, .25, .5, .75]) B.beam(m.paint, p(u, y, z), p(u, y + .98, z), .068, { color: silver });
  B.quad(m.sheet, p(1, top - .2, back), p(0, top - .2, back), p(0, top + 1.21, back), p(1, top + 1.21, back),
    { color: silver, uv: [0, 0, 4, .37] });
}

function penthouse(B, m, p, top, depth, night, index, last) {
  const back = depth + 1, front = -1.9, y = top + 3.7;
  // Cantilevered white corrugated canopy with roof lights, truss webs
  // and a thin red pinstripe along the leading edge.
  B.quad(m.sheet, p(1, y + 1.9, front), p(0, y + 1.9, front), p(0, y, back), p(1, y, back),
    { uv: [0, 0, 4, depth / 4], color: white });
  if (index % 2 === 0) {
    B.quad(m.paint, p(.74, y + 1.56, front * .8 + back * .2), p(.26, y + 1.56, front * .8 + back * .2),
      p(.26, y + .42, front * .2 + back * .8), p(.74, y + .42, front * .2 + back * .8), { color: lin('#b6c7ce') });
  }
  B.quad(m.sheet, p(1, y + 1.03, front), p(0, y + 1.03, front), p(0, y + 1.9, front), p(1, y + 1.9, front),
    { color: white, uv: [0, 0, 4, .22] });
  B.beam(m.paint, p(0, y + 1, front), p(1, y + 1, front), .17, { color: red });
  B.beam(m.paint, p(0, y, back), p(1, y, back), .22, { color: silver });
  for (const u of last ? [0, .5, 1] : [0, .5]) {
    B.beam(m.paint, p(u, -4, back), p(u, y, back), .43, { color: silver });
    B.beam(m.paint, p(u, -4, 5.6), p(u, y + 1.9 * (back - 5.6) / (back - front), 5.6), .24, { color: white });
    B.beam(m.paint, p(u, y - .1, back), p(u, y + 1.8, front), .17, { color: white });
    B.beam(m.paint, p(u, y - 2.45, back), p(u, y + 1.03, front), .19, { color: white });
    const web = k => p(u, k % 2 ? y - 2.45 + 3.48 * k / 6 : y - .1 + 1.9 * k / 6, back + (front - back) * k / 6);
    for (let j = 0; j < 6; j++) B.beam(m.paint, web(j), web(j + 1), .13, { color: silver });
    B.beam(m.paint, p(u, y - 6, back), p(u, y - 1.47, back - 6.7), .2, { color: silver });
  }
  if (night) {
    B.beam(m.paint, p(.38, y + .64, front + .5), p(.62, y + .64, front + .5), .65, { color: dark });
    B.quad(m.glow, p(.61, y + .43, front + .09), p(.39, y + .43, front + .09),
      p(.39, y + .9, front + .09), p(.61, y + .9, front + .09), { color: [2.6, 2.5, 2.4] });
  }
}

function stand(T, B, m, random, night, [name, start, end, rows, upper]) {
  const bays = Math.round(Math.abs(end - start) / 17), inside = end < start;
  const base = !inside && Math.min(Math.abs(start), Math.abs(end)) > 490 ? 3.1 : 0;
  const cols = Array.from({ length: bays + 1 }, (_, k) => column(T, start + (end - start) * k / bays, inside, base));
  const foot = inside ? 2.75 : 2.4, depth = step * rows, top = foot + rise * rows;
  for (let k = 0; k < bays; k++) {
    // u spans one seating block, z measures metres from the lower parapet.
    const p = (u, y, z) => {
      const a = cols[k](y, z), b = cols[k + 1](y, z);
      return [a[0] + (b[0] - a[0]) * u, a[1], a[2] + (b[2] - a[2]) * u];
    };
    const face = (mat, y, h, d, color, uv) =>
      B.quad(mat, p(1, y, d), p(0, y, d), p(0, y + h, d), p(1, y + h, d), { color, uv });
    const mouth = i => i > 0 && i < bays && i % 3 === 1;
    seating(B, m, p, foot, 0, rows, !!upper, random, [mouth(k), mouth(k + 1)]);
    face(m.sheet, -6, foot + 6, 0, silver, [0, 0, 4, 2]);
    face(m.paint, foot - .34, .35, -.03, navy);
    // Open lattice and diagonal braces break up the silhouette of the
    // concourse from the streets behind the bleachers.
    const rear = depth - .45;
    B.beam(m.paint, p(0, -6, rear), p(0, top, rear), .38, { color: iron });
    B.beam(m.paint, p(0, -2, rear), p(1, top - .8, rear), .24, { color: silver });
    B.beam(m.paint, p(1, -2, rear), p(0, top - .8, rear), .24, { color: silver });
    B.beam(m.paint, p(0, foot - .33, 0), p(0, top - .33, depth), .35, { color: iron });
    B.beam(m.paint, p(0, top - .52, depth), p(1, top - .52, depth), .49, { color: silver });
    if (k === bays - 1) B.beam(m.paint, p(1, -6, rear), p(1, top, rear), .38, { color: iron });
    if (upper) {
      const floor = foot + 8.5;
      seating(B, m, p, floor, 5.6, upper, true, random);
      face(m.sheet, floor - 1.25, 1.87, 5.5, white, [0, 0, 4, .5]);
      face(m.paint, floor - 1.36, .18, 5.46, red);
      penthouse(B, m, p, floor + rise * upper, 5.6 + step * upper, night, k, k === bays - 1);
    }
    const center = Math.floor(bays / 2);
    if ((k - center) % 4 === 0) {
      const row = titles.indexOf(name === 'PADDOCK' && k === center ? 'INDIANAPOLIS' : name);
      face(m.signs, upper ? foot + 7.28 : foot - 1.91, 1.56, upper ? 5.42 : -.1,
        white, [0, 1 - (row + .98) / atlasRows, 1, 1 - (row + .02) / atlasRows]);
    } else if (name === 'PADDOCK' || name === 'STAND A') {
      face(m.signs, foot + 7.45, 1.8, 5.32, white, [0, 0, 1, .97 / atlasRows]);
    }
  }
}

export function buildStands(root, T, night) {
  const m = { ...getVenue(root).mats, signs: signs(night), benches: bleachers() };
  const random = rng(1909), B = new Batch();
  // Group neighbouring banks so a mirror or trackside view can cull
  // whole corners without issuing draw calls for individual rows.
  for (const bank of banks) {
    for (const spec of bank) stand(T, B, m, random, night, spec);
    B.flush(root, venueFlush(m));
  }
}
