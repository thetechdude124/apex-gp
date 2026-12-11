// Iconic trackside architecture for Circuit de Spa-Francorchamps:
//   - Raidillon / Eau Rouge Gold 3 hillside grandstand perched above the climb
//   - Historic stepped Endurance pit lane & opposite downhill grandstand (La Source -> Eau Rouge)
//   - Eau Rouge stream culvert & bridge parapets at the compression trough
//   - Pouhon amphitheatre viewing terraces & Les Combes spectator bank
//   - Kemmel Straight & Blanchimont overhead steel-truss circuit bridges
// Sim (x, y, h) maps to Three.js (x, h, -y).
import * as THREE from 'three';
import * as TX from './textures.js';
import { Batch, lin } from './batch.js';
import { buildStand, getVenue, venueFlush } from './grandstand.js';
import { trussZ } from './furniture.js';

const V = (x, y, h) => new THREE.Vector3(x, h, -y);

function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function bridgeBannerTexture(title, sub, night) {
  return canvasTex(1024, 160, (g, W, H) => {
    g.fillStyle = night ? '#0e1118' : '#14171d'; g.fillRect(0, 0, W, H);
    // Belgian tricolor accent bar along top & bottom
    g.fillStyle = '#111111'; g.fillRect(0, 0, W / 3, 12);
    g.fillStyle = '#f0c419'; g.fillRect(W / 3, 0, W / 3, 12);
    g.fillStyle = '#c8102e'; g.fillRect((2 * W) / 3, 0, W / 3, 12);
    g.fillStyle = '#c8102e'; g.fillRect(0, H - 10, W, 10);
    g.fillStyle = '#f4f4f2';
    g.font = 'italic 900 58px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(title, W / 2, H * 0.48, W - 80);
    g.fillStyle = '#f0c419';
    g.font = '700 22px "Helvetica Neue", Arial, sans-serif';
    g.fillText(sub, W / 2, H * 0.78, W - 80);
  });
}

let SPA_FLOOD_HALO = null;
function spaFloodHaloTex() {
  if (SPA_FLOOD_HALO) return SPA_FLOOD_HALO;
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  r.addColorStop(0, 'rgba(255, 250, 238, 1)');
  r.addColorStop(0.14, 'rgba(255, 240, 212, 0.78)');
  r.addColorStop(0.38, 'rgba(255, 222, 174, 0.24)');
  r.addColorStop(0.7, 'rgba(255, 198, 142, 0.05)');
  r.addColorStop(1, 'rgba(255, 190, 130, 0)');
  g.fillStyle = r; g.fillRect(0, 0, S, S);
  SPA_FLOOD_HALO = new THREE.CanvasTexture(c);
  SPA_FLOOD_HALO.colorSpace = THREE.SRGBColorSpace;
  return SPA_FLOOD_HALO;
}

export function buildSpaLandmarks(root, T, { crowdMat, standMat, roofMat, heightAt, night = false } = {}) {
  const clearZones = []; // { x, y, r } in sim coords so trees stay clear of landmarks
  const mats = getVenue(root).mats;
  let standSeed = 0;
  const idxAt = (m) => Math.round((((m % T.length) + T.length) % T.length) / T.ds) % T.N;
  const minTrackDist = (x, y) => {
    let best = 1e18;
    for (let i = 0; i < T.N; i += 4) {
      const d = (x - T.x[i]) ** 2 + (y - T.y[i]) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x262a31, metalness: 0.65, roughness: 0.4 });
  const redAccent = new THREE.MeshStandardMaterial({ color: 0xc2151f, roughness: 0.55 });

  // Helper: place a raked covered grandstand anchored deep into sloped terrain
  const addHillStand = ({ m, side, len, rows = 18, extraD = 8, yLift = 0, covered = true, tiltWithGrade = true, solar = false }) => {
    const i = idxAt(m);
    const wall = side === 1 ? T.wallL[i] : T.wallR[i];
    const base = wall + extraD;
    const wx = T.x[i] + T.nx[i] * side * base, wy = T.y[i] + T.ny[i] * side * base;
    const g = new THREE.Group();
    g.position.copy(V(wx, wy, T.h[i] + yLift));
    g.rotation.order = 'YZX';
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);
    if (tiltWithGrade) g.rotation.z = Math.atan(T.grade[i]) * 0.85;

    const out = side === 1 ? -1 : 1;
    const rowD = 0.88, rowH = 0.54, y0 = 2.0, depth = rows * rowD, L = len / 2;
    // structured stand (terraces, crowd, truss roof) on a deep footing so a slope never undercuts it
    const st = buildStand(mats, { len, rows, rowD, rowH, y0, covered, foot: 13, accent: '#c2151f', accent2: '#e9e2c8', seats: standSeed % 2 ? 2 : 0, seed: 20 + standSeed++ });
    if (solar) {
      const B = new Batch(), count = Math.ceil(len / 2);
      const rise = y0 + rows * rowH + 3.4 + .085 * (depth * .5 + .75);
      for (let k = 0; k < count; k++) {
        B.box(mats.glass, len / count - .08, .1, depth + 2, (k + .5) * len / count - L,
          rise + .48, depth / 2, { color: lin('#263344'), rx: .085 });
      }
      B.flush(st, venueFlush(mats));
    }
    if (night && covered) {
      // Warm Belgian red/gold canopy accent strip on the track-facing roof fascia at night
      const zb = depth + 0.75, zf = -2.4, yb = y0 + rows * rowH + 3.4, yf = yb + 0.085 * (zb - zf);
      const B = new Batch();
      B.box(mats.glow, len + 2.2, 0.16, 0.14, 0, yf + 0.22, zf - 0.5, { color: [2.2, 1.75, 0.45] });
      B.box(mats.glow, len + 2.2, 0.14, 0.12, 0, yf - 0.32, zf - 0.48, { color: [2.1, 0.25, 0.32] });
      B.flush(st, venueFlush(mats));
    }
    if (out < 0) st.rotation.y = Math.PI;
    g.add(st);
    g.userData.apexStand = { len };
    root.add(g);
    // clear trees across the full length of the stand
    for (let s = -L - 10; s <= L + 10; s += 20) {
      clearZones.push({
        x: wx + T.tx[i] * s + T.nx[i] * side * (depth * 0.55),
        y: wy + T.ty[i] * s + T.ny[i] * side * (depth * 0.55),
        r: Math.max(depth * 0.8, 18),
      });
    }
  };

  // Belgian GP stand footprints, in survey metres from the Bus Stop approach.
  for (const [a, b, side, rows, extraD, covered] of [
    [441, 543, 1, 25, 9, true], [695, 779, 1, 20, 7, true],
    [862, 948, 1, 17, 14, false], [972, 1080, 1, 13, 10, false],
    [1328, 1443, 1, 22, 22, true], [2042, 2182, 1, 13, 9, false],
    [2695, 2812, 1, 16, 9, false], [3406, 3450, 1, 14, 10, false],
    [3802, 3926, 1, 16, 12, false], [4208, 4314, -1, 18, 11, false],
    [4774, 4863, 1, 12, 8, false], [40, 143, 1, 20, 10, true],
  ]) addHillStand({ m: (a + b) / 2 - 560, side, len: b - a, rows, extraD, covered });
  addHillStand({ m: 1162, side: 1, len: 140, rows: 28, extraD: 12, yLift: 3.5, solar: true });

  // 2. Historic Endurance Pit Complex (stepped downhill from La Source toward Eau Rouge)
  {
    const segLen = 36, depth = 13;
    const CL = lin('#d6d8db'), CD = lin('#9da2a9'), DK = lin('#14161a'), RD = lin('#b91824'), YL = lin('#f0c419'), WH = lin('#eceded'), SL = lin('#b4bac1');
    for (const [k, m] of [575, 613, 651, 689, 759, 794, 829, 864].entries()) {
      const i = idxAt(m);
      const off = -(T.wallR[i] + 5.5 + depth / 2);
      const wx = T.x[i] + T.nx[i] * off, wy = T.y[i] + T.ny[i] * off;
      const g = new THREE.Group();
      g.position.copy(V(wx, wy, T.h[i]));
      g.rotation.y = Math.atan2(T.ty[i], T.tx[i]) + Math.PI; // +z faces the track
      const B = new Batch(), F = depth / 2, W = segLen - 0.6, bays = 6, bw = W / bays, dh = 3.6;
      B.box(mats.conc, segLen, 8, depth, 0, -4.0, 0, { color: lin('#a9adb2') });                       // foundation into the hill
      B.box(mats.clad, W, 5.2, depth - 5, 0, 2.6, -2.5, { color: CL, skip: 'b' });                     // solid rear half
      for (let q = 0; q <= bays; q++) B.box(mats.clad, 0.5, 5.2, 5, -W / 2 + q * bw, 2.6, F - 2.5, { color: CL, skip: 'b' });
      B.box(mats.clad, W, 5.2 - dh, 0.5, 0, (5.2 + dh) / 2, F - 0.25, { color: CL });
      B.box(mats.paint, W + 0.1, 0.62, 0.56, 0, 4.72, F - 0.25, { color: RD, skip: 'tb' });            // the old red and yellow fascia
      B.box(mats.paint, W + 0.1, 0.12, 0.57, 0, 4.32, F - 0.25, { color: YL, skip: 'tb' });
      for (let q = 0; q < bays; q++) {
        const x0 = -W / 2 + q * bw + 0.25, x1 = x0 + bw - 0.5, zi = F - 4.6, shut = (q * 7 + k * 3) % 5 === 0;
        B.quad(mats.paint, [x0, 0, zi], [x1, 0, zi], [x1, dh, zi], [x0, dh, zi], { color: DK });
        B.quad(mats.paint, [x0, 0.02, F], [x1, 0.02, F], [x1, 0.02, zi], [x0, 0.02, zi], { color: lin('#6f747b') });
        B.quad(mats.glow, [x0 + 0.5, dh - 0.05, F - 1.6], [x1 - 0.5, dh - 0.05, F - 1.6], [x1 - 0.5, dh - 0.05, F - 1.4], [x0 + 0.5, dh - 0.05, F - 1.4], { color: [1.8, 1.75, 1.6] });
        B.box(mats.sheet, bw - 0.5, shut ? dh : 0.7, 0.08, (x0 + x1) / 2, shut ? dh / 2 : dh - 0.35, F - 0.5, { color: SL, uv: 0.5 });  // roller shutter
        if (!shut) { B.box(mats.paint, 1.3, 1.0, 0.6, x0 + 1.2, 0.5, zi + 0.5, { color: RD }); B.box(mats.paint, 1.0, 1.4, 0.5, x1 - 1.0, 0.7, zi + 0.45, { color: lin('#2b2f36') }); }
      }
      // glazed hospitality floor, terrace rail, roof with a red edge
      B.box(mats.clad, W, 3.3, depth - 2.4, 0, 6.85, -1.2, { color: CL, skip: 'bf' });
      B.quad(mats.glass, [-W / 2, 5.25, F - 2.4], [W / 2, 5.25, F - 2.4], [W / 2, 8.5, F - 2.4], [-W / 2, 8.5, F - 2.4], { uv: [0, 0.22, W / 8, 0.985] });
      if (night) {
        // Warm 24h hospitality lounge window bays and overhanging roof soffit light bar
        for (let q = 0; q < bays; q++) {
          const wx0 = -W / 2 + q * bw + 0.55, wx1 = wx0 + bw - 1.1;
          B.quad(mats.glow, [wx0, 7.55, F - 2.36], [wx1, 7.55, F - 2.36], [wx1, 8.15, F - 2.36], [wx0, 8.15, F - 2.36], { color: [1.35, 1.12, 0.76] });
        }
        B.quad(mats.glow, [-W / 2 + 0.4, 8.48, F + 0.9], [W / 2 - 0.4, 8.48, F + 0.9], [W / 2 - 0.4, 8.48, F + 0.62], [-W / 2 + 0.4, 8.48, F + 0.62], { color: [2.2, 2.05, 1.7] });
        B.box(mats.glow, W + 0.12, 0.14, 0.1, 0, 4.32, F + 0.06, { color: [2.4, 1.9, 0.35] });
      }
      B.box(mats.paint, segLen, 0.12, depth, 0, 5.26, 0, { color: WH });
      B.box(mats.steel, W, 0.06, 0.06, 0, 6.3, F - 0.1, { color: SL });
      for (let x = -W / 2; x <= W / 2 + 0.01; x += W / 12) B.box(mats.steel, 0.05, 1.0, 0.05, x, 5.8, F - 0.1, { color: SL });
      B.box(mats.paint, segLen, 0.3, depth + 2.2, 0, 8.65, 0.4, { color: WH, botColor: CD });
      B.box(mats.paint, segLen + 0.1, 0.42, depth + 2.3, 0, 8.72, 0.4, { color: RD, skip: 'tb' });
      B.box(mats.paint, 2.2, 1.1, 1.4, -W / 4, 9.35, -3, { color: CD }); B.box(mats.paint, 1.4, 0.8, 1.4, W / 5, 9.2, -2, { color: CD });
      B.flush(g, venueFlush(mats));
      root.add(g);
      clearZones.push({ x: wx, y: wy, r: 24 });
    }
    // Opposite hillside grandstand (Gold 2) looking down over the Endurance straight toward Eau Rouge
    addHillStand({ m: 638, side: 1, len: 92, rows: 23, extraD: 10, yLift: 1.8, solar: true });
  }

  // Octagonal timing booth between the two runs of endurance garages.
  {
    const i = idxAt(1287 - 560), d = -21;
    const base = V(T.x[i] + T.nx[i] * d, T.y[i] + T.ny[i] * d, T.h[i] - .4);
    const B = new Batch(), frost = lin('#e3e1d9'), iron = lin('#252b30');
    const yaw = Math.atan2(T.ty[i], T.tx[i]);
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(base));
    B.box(mats.clad, 12, 10, 10, 0, 1, 0, { color: frost });
    for (const dir of [-1, 1]) for (let k = 0; k < 16; k++) {
      B.box(mats.steel, .34, .19, 2, dir * (6 + k * .33), 6 - k * .19, 3, { color: frost });
    }
    B.tube(mats.steel, [0, 10, 0], [0, 16, 0], .1, 6, { color: iron });
    B.box(mats.clad, 8.2, .36, 8.2, 0, 9.83, 0, { color: frost });
    for (let k = 0; k < 8; k++) {
      B.setFrame(new THREE.Matrix4().makeRotationY(yaw + k * Math.PI / 4).setPosition(base));
      for (const y of [6.25, 9.8]) B.box(mats.clad, 4.8, .5, 1.75, 0, y, 4.775, { color: frost });
      B.box(mats.glass, 4.2, 3.1, .13, 0, 8, 5.05, { color: lin('#42515a') });
      B.box(mats.steel, .17, 3.2, .2, -2.06, 8, 5.1, { color: iron });
      B.tube(mats.steel, [-2.28, 11.2, 5.5], [2.28, 11.2, 5.5], .055, 5, { color: frost });
      B.tube(mats.steel, [-2.28, 10, 5.5], [-2.28, 11.2, 5.5], .055, 5, { color: frost });
    }
    B.flush(root, venueFlush(mats));
    clearZones.push({ x: base.x, y: -base.z, r: 14 });
  }

  // Eau Rouge culvert at the compression trough
  {
    const i = idxAt(940);
    const g = new THREE.Group();
    g.position.copy(V(T.x[i], T.y[i], T.h[i]));
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);
    const stoneMat = new THREE.MeshStandardMaterial({ map: TX.concrete(), color: 0x7b7e82, roughness: 0.95 });
    const streamMat = new THREE.MeshStandardMaterial({ color: 0x3b1f18, roughness: 0.2, metalness: 0.1 }); // iron-rich reddish Eau Rouge stream!
    for (const side of [1, -1]) {
      const wall = side === 1 ? T.wallL[i] : T.wallR[i];
      const zSign = side === 1 ? -1 : 1; // sim +left = three -z
      const zOff = zSign * (wall + 1.4);
      const head = new THREE.Mesh(new THREE.BoxGeometry(16, 4.8, 1.4), stoneMat);
      head.position.set(0, -1.2, zOff); head.castShadow = true; head.receiveShadow = true; g.add(head);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.35, 1.7), redAccent);
      cap.position.set(0, 1.28, zOff); g.add(cap);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(16, 0.18, 0.18), darkSteel);
      rail.position.set(0, 1.9, zOff); g.add(rail);
    }
    // iron-tinted water strip visible down in the culvert ditch on either side
    const water = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 95), streamMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -3.1, 0);
    g.add(water);
    root.add(g);
  }

  // 4. Pouhon Hillside Amphitheatre & Les Combes Viewing Stand
  addHillStand({ m: 3925, side: -1, len: 105, rows: 12, extraD: 7.5, yLift: 2.2, covered: false, tiltWithGrade: false });

  // 5. Iconic Overhead Steel-Truss Track Bridges (Kemmel Straight & Blanchimont approach)
  const addBridge = (m, title, sub) => {
    const i = idxAt(m);
    const span = T.wallL[i] + T.wallR[i] + 5;
    const centerD = (T.wallL[i] - T.wallR[i]) / 2;
    const g = new THREE.Group();
    const wx = T.x[i] + T.nx[i] * centerD, wy = T.y[i] + T.ny[i] * centerD;
    g.position.copy(V(wx, wy, T.h[i]));
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);

    const bTex = bridgeBannerTexture(title, sub, night);
    const faceMat = new THREE.MeshStandardMaterial({
      map: bTex,
      roughness: 0.48,
      vertexColors: true,
      ...(night ? { emissiveMap: bTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.68 } : {}),
    });
    const B = new Batch(), ST = lin('#2a2e35'), CN = lin('#b9bcc0'), RD = lin('#c2151f');
    // enclosed footbridge: banner along each side, a strip of windows above it, a box truss around it
    B.box(mats.paint, 3.0, 0.3, span, 0, 7.2, 0, { color: lin('#8d9299') });
    for (const sx of [-1, 1]) {
      const x = sx * 1.52, a = [x, 7.35, sx * span / 2], b = [x, 7.35, -sx * span / 2];
      B.quad(faceMat, a, b, [b[0], 9.3, b[2]], [a[0], 9.3, a[2]], { uv: [0, 0, 1, 1] });
      B.quad(mats.glass, [a[0], 9.3, a[2]], [b[0], 9.3, b[2]], [b[0], 10.3, b[2]], [a[0], 10.3, a[2]], { uv: [0, 0.4, span / 8, 0.8] });
      if (night) {
        B.quad(mats.glow, [x + sx * 0.02, 7.22, sx * span / 2], [x + sx * 0.02, 7.22, -sx * span / 2], [x + sx * 0.02, 7.34, -sx * span / 2], [x + sx * 0.02, 7.34, sx * span / 2], { color: [2.4, 1.85, 0.35] });
        B.quad(mats.glow, [x + sx * 0.01, 9.88, sx * (span / 2 - 1)], [x + sx * 0.01, 9.88, -sx * (span / 2 - 1)], [x + sx * 0.01, 10.14, -sx * (span / 2 - 1)], [x + sx * 0.01, 10.14, sx * (span / 2 - 1)], { color: [1.4, 1.2, 0.85] });
      }
    }
    B.box(mats.sheet, 3.5, 0.16, span + 0.6, 0, 10.42, 0, { color: lin('#d9dcdf') });
    trussZ(B, mats.steel, 0, 3.3, 7.1, 10.6, -span / 2, span / 2, ST, 3.2, 0.16);
    // stair towers at each end: concrete shafts with a glazed slot, a red band and a cap
    for (const sz of [-1, 1]) {
      const z = sz * (span / 2 + 1.5);
      B.box(mats.conc, 3.8, 17, 3.4, 0, 2.6, z, { color: CN });
      for (const sx of [-1, 1]) { const x = sx * 1.92; B.quad(mats.glass, [x, 0.5, z + sx * 0.6], [x, 0.5, z - sx * 0.6], [x, 10.2, z - sx * 0.6], [x, 10.2, z + sx * 0.6], { uv: [0, 0.22, 0.15, 2.6] }); }
      B.box(mats.paint, 3.9, 0.5, 3.5, 0, 9.8, z, { color: RD, skip: 'tb' });
      B.box(mats.paint, 4.3, 0.25, 3.9, 0, 11.2, z, { color: lin('#e4e6e8') });
      clearZones.push({
        x: wx - T.nx[i] * sz * (span / 2 + 1.2),
        y: wy - T.ny[i] * sz * (span / 2 + 1.2),
        r: 12,
      });
    }
    B.flush(g, (mat) => (mat === faceMat ? { cast: false } : venueFlush(mats)(mat)));
    root.add(g);
  };

  addBridge(1345, 'SPA-FRANCORCHAMPS', 'KEMMEL STRAIGHT · ARDENNES');
  addBridge(5834, 'APEX GRAND PRIX', 'BLANCHIMONT · BELGIUM');

  // 6. 24-Hour Endurance Floodlight Towers (Pit Straight, La Source, Eau Rouge / Raidillon & key braking zones)
  // Leaves the long forest straights (Kemmel, Pouhon drop, Blanchimont) dark under moonlight & headlights.
  {
    const CH = 4;
    const batches = [...Array(CH)].map(() => new Batch());
    const POLE = lin('#cfd3d9'), POLE_D = lin('#7d838c'), HEAD = lin('#1a1d24'), LAMP_DAY = lin('#c6ccd4');
    const haloPos = [];
    const m4 = new THREE.Matrix4();
    const P = T.pit;

    const placeMast = (m, side, extra, mastH, { cols = 4, headW = 4.0, skipDistCheck = false } = {}) => {
      const i = idxAt(m);
      const wall = side === 1 ? T.wallL[i] : T.wallR[i];
      const d = side * (wall + extra);
      const wx = T.x[i] + T.nx[i] * d, wy = T.y[i] + T.ny[i] * d;
      if (!skipDistCheck && minTrackDist(wx, wy) < wall + 1.5) return;
      const gy = heightAt ? heightAt(wx, wy).h : T.h[i] - 0.3;
      const baseH = Math.max(gy - 0.4, T.h[i] - 2.2);
      const yaw = Math.atan2(T.ty[i], T.tx[i]) + (side === 1 ? 0 : Math.PI); // +z faces the track
      const normM = ((m % T.length) + T.length) % T.length;
      const B = batches[Math.min(CH - 1, Math.floor((normM / T.length) * CH))];
      B.setFrame(m4.makeRotationY(yaw).setPosition(wx, baseH, -wy));

      B.box(mats.conc, 1.3, 1.1, 1.3, 0, 0.55, 0, { color: lin('#8f949b'), skip: 'b' });
      B.tube(mats.steel, [0, 0.9, 0], [0, mastH - 1.1, 0.55], 0.28, 7, { color: POLE, r1: 0.13 });
      B.tube(mats.steel, [0, mastH - 1.1, 0.55], [0, mastH + 0.3, 1.55], 0.13, 6, { color: POLE_D, r1: 0.10 });
      B.box(mats.paint, headW, 1.5, 0.3, 0, mastH + 0.45, 1.65, { color: HEAD, rx: 0.52 });
      B.box(mats.paint, headW + 0.16, 0.14, 0.38, 0, mastH + 1.12, 1.32, { color: POLE, rx: 0.52 });

      for (let a = 0; a < cols; a++) {
        const lx = -headW * 0.38 + (a * headW * 0.76) / (cols - 1);
        for (let b = 0; b < 2; b++) {
          const ly = mastH + 0.16 + b * 0.58;
          const lz = 1.92 - b * 0.30;
          if (night) B.box(mats.glow, 0.72, 0.46, 0.08, lx, ly, lz, { color: [3.4, 3.15, 2.55], rx: 0.52 });
          else B.box(mats.paint, 0.72, 0.46, 0.08, lx, ly, lz, { color: LAMP_DAY, rx: 0.52 });
        }
      }
      if (night) {
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const lz = 2.15;
        haloPos.push(wx + sinY * lz, baseH + mastH + 0.45, -wy + cosY * lz);
      }
      clearZones.push({ x: wx, y: wy, r: 4.5 });
    };

    // Main Pit Complex tall masts behind the pit building illuminating Start/Finish & the pit lane
    if (P) {
      for (let k = 0; k < 6; k++) {
        const r = P.lim0 + 18 + k * ((P.lim1 - P.lim0 - 36) / 5);
        const i = idxAt(r);
        const wall = P.side === 1 ? T.wallL[i] : T.wallR[i];
        placeMast(r, P.side, P.garageD + 16.5 - wall, 26.5, { cols: 5, headW: 5.0, skipDistCheck: true });
      }
    }

    // Strategic 24h endurance lighting towers at La Source, Endurance Pits, Eau Rouge / Raidillon & major complexes
    const towers = [
      // Start/Finish & La Source hairpin
      [6830, 1, 3.5, 23],
      [115, 1, 3.5, 23],
      [200, -1, 3.5, 22],
      [255, -1, 3.5, 22],
      [305, 1, 3.5, 22],
      // Endurance Pits & plunge toward Eau Rouge
      [410, -1, 21, 24.5],
      [520, -1, 21, 24.5],
      [650, 1, 3.5, 21],
      [760, -1, 3.5, 21],
      // Eau Rouge & Raidillon climb
      [845, 1, 3.5, 22],
      [915, -1, 3.5, 23],
      [985, 1, 3.5, 23],
      [1085, -1, 3.5, 24],
      [1185, 1, 3.5, 23],
      // Les Combes chicane
      [2195, 1, 3.5, 21],
      [2305, -1, 3.5, 21],
      [2415, 1, 3.5, 20],
      // Bruxelles (Rivage) hairpin
      [2845, 1, 3.5, 21],
      [2945, 1, 3.5, 21],
      // Pouhon double-left
      [3630, -1, 3.5, 22],
      [3825, 1, 3.5, 22],
      [4005, -1, 3.5, 21],
      // Campus / Fagnes chicane
      [4320, 1, 3.5, 20],
      [4460, -1, 3.5, 20],
      // Stavelot / Paul Frere
      [4815, 1, 3.5, 21],
      [4970, -1, 3.5, 21],
      // Bus Stop chicane & pit entry
      [6460, 1, 3.5, 22],
      [6565, -1, 3.5, 22],
      [6670, 1, 3.5, 22],
    ];
    for (const [m, side, extra, mastH] of towers) placeMast(m, side, extra, mastH);

    for (const B of batches) { B.setFrame(null); B.flush(root, venueFlush(mats)); }

    if (night && haloPos.length) {
      const hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
      const hm = new THREE.PointsMaterial({
        map: spaFloodHaloTex(),
        size: 19,
        sizeAttenuation: true,
        color: new THREE.Color(1.45, 1.32, 1.06),
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: true,
        toneMapped: false,
      });
      const halos = new THREE.Points(hg, hm);
      halos.renderOrder = 6;
      halos.frustumCulled = false;
      halos.userData.noAO = true;
      root.add(halos);
    }
  }

  return { clearZones };
}
