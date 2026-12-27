// Port Hercule, the Rainier III salt-water pool and Quai Louis II.
// Placement reference © OpenStreetMap contributors (see coast.js).
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { crowdStrips } from '../venue_textures.js';
import { coast, pontoons } from './coast.js';
import { fleet } from './yachts.js';

const white = lin(0xf8f6ef), whitewash = lin(0xe8e3db), red = lin(0xd82332);
const glass = lin(0x21404d), steel = lin(0x9fa9b0), teak = lin(0xd3ae89);
const rubber = lin(0x24282d), granite = lin(0x8e8d87), bronze = lin(0x957657);
const site = (x, y, angle = 0, h = 0) => new THREE.Matrix4().makeRotationY(angle).setPosition(x, h, -y);

// A periodic wind ripple normal field. The existing sky environment supplies
// the reflected light, so the colour follows changes in weather and time.
function ripples() {
  const n = 256, random = rng(8531), data = new Uint8Array(n * n * 4);
  const wave = new Float32Array(n * n);
  for (const cells of [8, 16, 32, 64, 128]) {
    const grid = Float32Array.from({ length: cells * cells }, () => random());
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x * cells / n, v = y * cells / n;
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const row = r => grid[r * cells + i] * (1 - a) + grid[r * cells + (i + 1) % cells] * a;
      wave[y * n + x] += (row(j) * (1 - b) + row((j + 1) % cells) * b) / cells;
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const u = (wave[i] - wave[y * n + (x + 1) % n]) * 16;
    const v = (wave[i] - wave[((y + 1) % n) * n + x]) * 34;
    const k = 127 / Math.hypot(u, v, 1);
    data.set([128 + k * u, 128 + k * v, 128 + k, 255], 4 * i);
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

// Reuse the same glints on the club's glazing and the windows of the aft
// lounges. The corresponding night map only lights the occupied cabins.
function marineDetails(night) {
  const [sheet, g] = cnv(1024, 512), [lit, e] = night ? cnv(1024, 512) : [];
  const names = ['Zéphyr', 'Mistral', 'Vela', 'Riviera', 'Calypso', 'Mirage', 'Azzurra', 'Sillage'];
  g.fillStyle = '#182633'; g.fillRect(0, 0, 1024, 512);
  for (const c of night ? [g, e] : [g]) {
    c.textAlign = 'center';
    c.fillStyle = '#eddbb4';
    names.forEach((name, i) => {
      const x = i % 4 * 256, y = Math.floor(i / 4) * 96;
      c.font = 'italic 45px Georgia'; c.fillText(name, x + 128, y + 53, 228);
      c.font = '14px Arial'; c.fillText('M O N A C O', x + 128, y + 79);
    });
    c.font = 'bold 54px Georgia'; c.fillText('YACHT CLUB DE MONACO', 512, 266);
    c.fillRect(112, 279, 800, 3);
  }
  for (let i = 0; i < 12; i++) {
    const x = i * 1024 / 12;
    for (const c of night && i % 3 ? [g, e] : [g]) {
      const tint = c.createLinearGradient(x, 304, x + 12, 508);
      for (const [f, day, dusk] of [[0, '#1b2c38', '#573018'], [.4, '#7597a6', '#ffcc82'],
        [.54, '#acb9bb', '#cc9245'], [.58, '#435766', '#805632'], [1, '#203240', '#1e0e05']]) {
        tint.addColorStop(f, c === e ? dusk : day);
      }
      c.fillStyle = tint; c.fillRect(x + 3, 304, 80, 208);
      c.fillStyle = '#20242a77'; c.fillRect(x + 47, 304, 27, 208);
      c.fillStyle = '#1c2833'; c.fillRect(x, 462, 86, 6);
    }
  }
  return new THREE.MeshLambertMaterial({
    map: canvasTex(sheet, { repeat: true }),
    ...(night ? { emissiveMap: canvasTex(lit, { repeat: true }), emissive: 0xffedd2, emissiveIntensity: .83 } : {}),
  });
}

function basin(root, mat, guests, details) {
  // A single depth tint around the quays includes the hulls' contact shadows,
  // even when they are outside the game's narrow sun shadow frustum.
  const [sheet, g] = cnv(1024, 1024);
  const depth = g.createRadialGradient(400, 450, 100, 400, 450, 465);
  depth.addColorStop(0, '#206b73'); depth.addColorStop(.62, '#14586e'); depth.addColorStop(1, '#123e61');
  g.fillStyle = depth; g.fillRect(0, 0, 1024, 1024);
  g.setTransform(1, 0, 0, -1, 0, 1024);
  g.beginPath();
  for (const [x, y] of coast) g.lineTo(x, y);
  for (const width of [14, 7, 3]) {
    g.lineWidth = width; g.strokeStyle = '#04121c52'; g.stroke();
  }
  g.save(); g.translate(229, 566); g.rotate(-1.38);
  g.fillStyle = '#092031ae'; g.fillRect(-22.5, -12.5, 45, 25);
  g.restore();
  fleet(root, mat, guests, details, (x, y, yaw, length, width) => {
    g.save(); g.translate(x, y); g.rotate(yaw);
    for (const pad of [3, 1.4, .5]) {
      g.beginPath();
      g.ellipse(length * .44, 0, length * .52 + pad, width * .52 + pad, 0, 0, Math.PI * 2);
      g.fillStyle = '#09203170'; g.fill();
    }
    g.restore();
  });
  const tint = canvasTex(sheet, { aniso: 2 }), normalMap = ripples();
  tint.repeat.setScalar(12000 / 1024); tint.offset.setScalar(-6000 / 1024);
  normalMap.repeat.set(420, 940);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshStandardMaterial({
    map: tint, normalMap, roughness: .21, metalness: .27,
  }));
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = 1;
  water.receiveShadow = true;
  water.name = 'Mediterranean Sea';
  water.onBeforeRender = () => {
    const t = performance.now() * .00001;
    normalMap.offset.set(t * .24 % 1, t % 1);
  };
  root.add(water);
}

function quays(B, mat) {
  const random = rng(622);
  for (let i = 1; i < coast.length; i++) {
    const [x, y] = coast[i - 1], [u, v] = coast[i];
    const l = Math.hypot(u - x, v - y), angle = Math.atan2(v - y, u - x);
    B.setFrame(site(x, y, angle));
    B.quad(mat, [0, -.2, 0], [l, -.2, 0], [l, 1.7, 0], [0, 1.7, 0],
      { colors: [rubber, rubber, granite, granite] });
    if (y < 310 || y > 920 || x < 150) continue;
    B.box(mat, l + .17, .24, .6, l / 2, 1.65, -.1, { color: whitewash });
    for (let k = 3; k < l - 1; k += 8) {
      B.box(mat, .54, 1.05, .32, k, .88, .2, { color: rubber });
      if (random() < .62) {
        B.box(mat, .26, .44, .29, k, 1.9, -.16, { color: rubber });
        B.box(mat, .52, .12, .33, k, 2.12, -.16, { color: bronze });
      }
    }
  }
  // Floating fingers, outside the race-week mooring apron.
  for (const [x, y, u, v, width] of Object.values(pontoons)) {
    const l = Math.hypot(u - x, v - y);
    B.setFrame(site(x, y, Math.atan2(v - y, u - x)));
    B.box(mat, l, 1.24, width, l / 2, .51, 0, { color: rubber, topColor: teak });
    B.box(mat, l, .1, width + .1, l / 2, 1, 0, { color: whitewash });
    for (let i = 5; i < l; i += 11) B.box(mat, .45, .85, .38, i, 1.55, 0, { color: white, topColor: glass });
  }
}

function entrance(B, mat, lamp) {
  // The ocean-facing side of the floating breakwater is a tall parapet.
  for (const [x, y, u, v] of [[754, 438, 971, 711], [759, 847, 811, 713]]) {
    const l = Math.hypot(u - x, v - y);
    B.setFrame(site(x, y, Math.atan2(v - y, u - x)));
    B.box(mat, l, 5, 3, l / 2, 3.55, 0, { color: granite, topColor: whitewash });
    B.box(mat, l, .35, 3.4, l / 2, 6.2, 0, { color: whitewash });
    for (let i = 6; i < l - 5; i += 13) {
      B.box(mat, 1, 4.2, 3.6, i, 3.62, 0, { color: whitewash });
      B.box(mat, .16, 5.2, .16, i, 5.1, 3, { color: steel });
      B.box(lamp, .72, .32, .36, i, 7.72, 3, { color: white });
    }
  }
  for (const [x, y, color] of [[954, 707, red], [796, 717, lin(0x218767)]]) {
    B.setFrame(site(x, y));
    B.box(mat, 9, 4.8, 8, 0, 3.5, 0, { color: whitewash });
    for (const [bottom, top, r, r1, c] of [
      [5.8, 13, 3.1, 2.55, white], [13, 16, 2.55, 2.3, color], [16, 16.5, 3, 3, white],
      [16.5, 18, 1.55, 1.55, glass], [18, 19, 1.9, .3, color],
    ]) B.tube(mat, [0, bottom, 0], [0, top, 0], r, 12, { r1, color: c });
    B.box(lamp, 1.9, .48, 1.9, 0, 19.1, 0, { color });
    B.box(mat, .15, 2.9, .15, 0, 20.6, 0, { color: steel });
  }
}

// Rounded ends on the projecting terraces of the Yacht Club. The dark
// glazing is set back behind their continuous white fascias.
function terrace(B, mat, x0, x1, h, depth, r, face, top) {
  const outline = [];
  for (const side of [-1, 1]) for (let i = 0; i <= 10; i++) {
    const a = i * Math.PI / 10;
    outline.push([(side < 0 ? x0 : x1) + side * r * Math.sin(a), -side * r * Math.cos(a)]);
  }
  for (let i = 0; i < outline.length; i++) {
    const [x, z] = outline[i], [u, v] = outline[(i + 1) % outline.length];
    const a = [x, h, z], b = [u, h, v], c = [(x0 + x1) / 2, h, 0];
    B.quad(mat, a, b, [u, h - depth, v], [x, h - depth, z], { color: face });
    B.quad(mat, b, a, c, c, { color: top });
    if (depth < 1) {
      const d = [(x0 + x1) / 2, h - depth, 0];
      B.quad(mat, [x, h - depth, z], [u, h - depth, v], d, d, { color: face });
    }
  }
}

function yachtClub(B, mat, lamp, details, guests) {
  B.setFrame(site(571, 722, -1.38, 1.7));
  terrace(B, mat, -61, 58, 4.3, 5.1, 7.3, whitewash, teak);
  terrace(B, mat, 58, 63, 4.4, 5.1, 11.9, whitewash, teak);
  B.quad(details, [-23, 1.8, 7.34], [3, 1.8, 7.34], [3, 4.12, 7.34], [-23, 4.12, 7.34],
    { uv: [0, .425, 1, .614] });
  for (const [floor, lo, hi, width] of [[0, -64, 62, 10.5], [1, -58, 39, 10.1], [2, -50, 28, 9], [3, -29, 3, 7.7]]) {
    const y = 4.3 + floor * 4.1;
    terrace(B, mat, lo + 2, hi, y + 3.6, 3.6, width - 3.5, glass, glass);
    terrace(B, mat, lo, hi, y + 4.1, .61, width, white, teak);
    for (const side of [-1, 1]) {
      const a = side > 0 ? lo + 2 : hi, b = side > 0 ? hi : lo + 2, z = side * (width - 3.44);
      B.quad(details, [a, y, z], [b, y, z], [b, y + 3.46, z], [a, y + 3.46, z],
        { uv: [0, .002, Math.abs(a - b) / 23, .398] });
      if (floor < 3) for (let i = hi - 4; i > lo + 6; i -= 10) {
        B.box(mat, 2.1, .5, .8, i, y + .25, side * (width - 2.9), { color: white });
        B.box(mat, 2.1, .42, .18, i, y + .64, side * (width - 3.1), { color: white });
      }
      for (let i = lo + 2; i <= hi; i += 3.2) {
        B.box(mat, .17, 3.6, .23, i, y + 1.8, side * (width - 3.5), { color: steel });
        if (i + 5 < hi) B.box(mat, .076, 1, .076, i, y + 4.6, side * (width - .2), { color: white });
      }
      B.box(mat, hi - lo, .11, .1, (hi + lo) / 2, y + 5.1, side * (width - .2), { color: white });
      B.box(lamp, hi - lo, .09, .16, (hi + lo) / 2, y + 3.43, side * (width - .35), { color: lin(0xffe5ba) });
    }
  }
  for (const [x, y, z, w] of [[-16, 8.94, 9.78, 18], [11, 13.04, 9.8, 16], [27, 13.04, 9.8, 9], [44, 8.94, 9.78, 19]]) {
    B.quad(guests, [x, y, z], [x+w, y, z], [x+w, y+1.38, z], [x, y+1.38, z],
      { uv: [0, .253, w / 21, .496] });
  }
  // Slatted rooftop brise-soleil, raised pool terrace and the rigged flagstaff.
  for (let i = -36; i < 10; i += .93) B.box(mat, .55, .2, 10.6, i, 20.86, 0, { color: whitewash });
  B.box(mat, 12.4, .2, 6, 54, 8.5, 0, { color: white, topColor: lin(0x55cacf) });
  for (let i = 0; i < 5; i++) B.box(mat, 2.9, .35, 1.1, 51 + i * 2.1, 8.57, 4.5, { color: white, ry: .8 });
  B.tube(mat, [37, 8.35, 0], [37, 36, 0], .31, 8, { color: white, r1: .1 });
  B.box(mat, .22, .18, 17, 37, 29, 0, { color: white });
  for (const side of [-1, 1]) {
    B.beam(mat, [37, 35, 0], [37, 29, side * 8.5], .075, { color: steel });
    B.beam(mat, [37, 29, side * 8.5], [37, 12.45, side * 8.5], .065, { color: steel });
    for (let i = 0; i < 7; i++) B.box(mat, 1.7, .92, .09, 36.15, 27 - i * 1.75, side * 8.5,
      { color: [blueFlag, red, white, bronze][i % 4] });
  }
  for (const [h, color] of [[35.25, red], [33.8, white]]) B.box(mat, 4, 1.46, .09, 35, h, 0, { color });
}

const blueFlag = lin(0x245488);
function pool(B, mat) {
  B.setFrame(site(163, 510, 1.754, 3));
  B.box(mat, 56, 1.8, 23.8, 0, -.9, 0, { color: whitewash });
  B.box(mat, 50, .1, 20, 0, 0, 0, { color: lin(0x56cdd3) });
  for (let i = 0; i < 8; i++) {
    const z = (i - 3.5) * 2.5;
    B.box(mat, 46, .018, .22, 0, .061, z, { color: lin(0x207a9c) });
    for (const side of [-1, 1]) {
      B.box(mat, .18, .018, 1, side * 23, .062, z, { color: blueFlag });
      B.box(mat, .64, .68, .63, side * 25.36, .34, z, { color: white, topColor: blueFlag });
    }
    if (i < 7) B.box(mat, 50, .09, .09, 0, .11, z + 1.25, { color: i % 2 ? white : red });
  }
  // Stainless perimeter rails and the gates at the pool steps.
  for (const side of [-1, 1]) {
    const z = side * 11.68;
    for (const y of [.32, 1.04]) B.box(mat, 56, .082, .082, 0, y, z, { color: steel });
    for (let x = -28; x <= 28; x += 2) B.box(mat, .075, 1, .075, x, .5, z, { color: steel });
    for (const x of [-23, 23]) for (const d of [-.45, .45]) {
      B.box(mat, .082, .85, .08, x + d, .37, side * 10.5, { color: steel });
      B.box(mat, .082, .85, .08, x + d, .37, side * 9.8, { color: steel });
      B.box(mat, .082, .08, .75, x + d, .77, side * 10.15, { color: steel });
    }
  }
  // Three diving stages and ladder at the deep end.
  B.box(mat, 1.4, 10, 1.38, 26.8, 5, 0, { color: white });
  for (const [height, z] of [[3, -1], [5, 1], [10, 0]]) {
    B.box(mat, 5, .38, 1.78, 24.75, height, z, { color: white, topColor: blueFlag });
    for (const side of [-1, 1]) {
      B.box(mat, 2.6, .075, .075, 25.91, height + 1.14, z + side * .78, { color: steel });
      for (const x of [24.7, 27.13]) B.box(mat, .075, .92, .075, x, height + .65, z + side * .78, { color: steel });
    }
  }
  for (const z of [-.43, .43]) B.box(mat, .08, 10.5, .08, 27.68, 5.25, z, { color: steel });
  for (let i = 0; i < 30; i++) B.box(mat, .07, .075, .86, 27.68, .22 + .33 * i, 0, { color: steel });
}

// Temporary hospitality barge in the pocket behind the pool. The stepped
// decks face the corner, with spectators behind glass and a rooftop plunge pool.
function hospitality(B, mat, lamp, guests) {
  B.setFrame(site(229, 566, -1.38));
  const navy = lin(0x132b44), gold = lin(0xffb627);
  const box = (x, y, z, w, h, d, color, topColor) => B.box(mat, w, h, d, x, y, z, { color, topColor });
  box(0, .62, 0, 43, 1.73, 23, rubber, teak);
  box(26.5, 1.45, 0, 10, .25, 3.7, steel, teak);
  for (const side of [-1, 1]) box(26.5, 2.1, side * 1.82, 10, 1.05, .08, steel);
  for (let i = 0; i < 2; i++) {
    const y = 1.5 + 4.5 * i, z = 10 - 1.1 * i, w = 40 - 4 * i;
    box(0, y + 1.96, -2, w - 4, 3.96, 12, glass);
    for (let k = 0; k < 11; k++) box((w - 4) * (k / 10 - .5), y + 2, -2, .21, 4, 12.32, white);
    for (const side of [-1, 1]) {
      for (const x of [-1, 0, 1]) box(x * (w / 2 - .6), y + 1.95, side * (z - .55), .42, 4, .42, navy);
      box(0, y + .45, side * z, w, .9, .1, navy);
      box(0, y + .98, side * z, w, .08, .12, steel);
    }
    B.quad(guests, [-w/2, y + .55, z - .57], [w/2, y + .55, z - .57],
      [w/2, y + 2.07, z - .57], [-w/2, y + 2.07, z - .57],
      { uv: [0, .25 * i + .002, w / 22, .25 * i + .248] });
    box(0, y + 4.2, 0, w + 1, .62, z * 2 + 1, navy, teak);
    box(0, y + 4.19, z + .54, w, .17, .1, red);
    B.box(lamp, w, .09, .23, 0, y + 3.85, z - .74, { color: gold });
  }
  box(9, 10.79, 0, 11, .58, 6, white, lin(0x39b6c8));
  for (const z of [-6, 5]) {
    for (let i = 0; i < 4; i++) {
      const x = i * 5 - 15.6;
      box(x, 10.9, z, 3.2, .8, 1.26, white);
      box(x, 12.2, z - 1, .12, 3.4, .12, steel);
      B.tube(mat, [x, 13.52, z - 1], [x, 14.2, z - 1], 2.34, 8, { color: i % 2 ? white : red, r1: .03 });
    }
  }
  for (const x of [-17, 17]) {
    box(x, 13.5, 7.8, .12, 6, .12, white);
    box(x - 1.35, 16.05, 7.8, 2.7, .87, .11, red);
    box(x - 1.35, 15.18, 7.8, 2.7, .87, .11, white);
  }
}

export function buildHarbour(root, T, night) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .11 });
  const lamp = night ? new THREE.MeshBasicMaterial({ vertexColors: true }) : mat;
  if (night) lamp.userData.floodlamp = true;
  const guests = new THREE.MeshLambertMaterial({
    map: crowdStrips(), alphaTest: .47, side: THREE.DoubleSide,
  });
  const details = marineDetails(night);
  basin(root, mat, guests, details);
  mat.userData.noUV = true;
  const B = new Batch();
  quays(B, mat);
  entrance(B, mat, lamp);
  yachtClub(B, mat, lamp, details, guests);
  pool(B, mat);
  hospitality(B, mat, lamp, guests);
  B.flush(root, m => ({ cast: m === mat }));
}
