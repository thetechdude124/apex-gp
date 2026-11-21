// Iconic trackside architecture for Circuit de Spa-Francorchamps:
//   - Raidillon / Eau Rouge Gold 3 hillside grandstand perched above the climb
//   - Historic stepped Endurance pit lane & opposite downhill grandstand (La Source -> Eau Rouge)
//   - Eau Rouge stream culvert & bridge parapets at the compression trough
//   - Pouhon amphitheatre viewing terraces & Les Combes spectator bank
//   - Kemmel Straight & Blanchimont overhead steel-truss circuit bridges
// Sim (x, y, h) maps to Three.js (x, h, -y).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

function bridgeBannerTexture(title, sub) {
  return canvasTex(1024, 160, (g, W, H) => {
    g.fillStyle = '#14171d'; g.fillRect(0, 0, W, H);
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

export function buildSpaLandmarks(root, T, { crowdMat, standMat, roofMat }) {
  const clearZones = []; // { x, y, r } in sim coords so trees stay clear of landmarks
  const mats = getVenue(root).mats;
  let standSeed = 0;
  const idxAt = (m) => Math.round((((m % T.length) + T.length) % T.length) / T.ds) % T.N;
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x262a31, metalness: 0.65, roughness: 0.4 });
  const redAccent = new THREE.MeshStandardMaterial({ color: 0xc2151f, roughness: 0.55 });

  // Helper: place a raked covered grandstand anchored deep into sloped terrain
  const addHillStand = ({ m, side, len, rows = 18, extraD = 8, yLift = 0, covered = true, tiltWithGrade = true }) => {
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
    const rowD = 0.88, depth = rows * rowD, L = len / 2;
    // structured stand (terraces, crowd, truss roof) on a deep footing so a slope never undercuts it
    const st = buildStand(mats, { len, rows, rowD, rowH: 0.54, y0: 2.0, covered, foot: 13, accent: '#c2151f', accent2: '#e9e2c8', seats: standSeed % 2 ? 2 : 0, seed: 20 + standSeed++ });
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

  // 1. Iconic Raidillon / Eau Rouge Hillside Grandstand (Gold 3) overlooking the blind crest
  addHillStand({ m: 1090, side: 1, len: 138, rows: 20, extraD: 7, yLift: 3.5, covered: true, tiltWithGrade: true });

  // 2. Historic Endurance Pit Complex (stepped downhill from La Source toward Eau Rouge)
  {
    const steps = 7, segLen = 36, depth = 13;
    const startM = 372, stepM = 37;
    const CL = lin('#d6d8db'), CD = lin('#9da2a9'), DK = lin('#14161a'), RD = lin('#b91824'), YL = lin('#f0c419'), WH = lin('#eceded'), SL = lin('#b4bac1');
    for (let k = 0; k < steps; k++) {
      const m = startM + k * stepM;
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
    addHillStand({ m: 515, side: 1, len: 148, rows: 14, extraD: 6.5, yLift: 1.8, covered: true, tiltWithGrade: true });
  }

  // 3. Eau Rouge Stream Culvert & Bridge Parapets (at the compression trough ~898 m)
  {
    const i = idxAt(898);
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
  addHillStand({ m: 3745, side: -1, len: 115, rows: 12, extraD: 7.5, yLift: 2.2, covered: false, tiltWithGrade: false });
  addHillStand({ m: 3925, side: -1, len: 105, rows: 12, extraD: 7.5, yLift: 2.2, covered: false, tiltWithGrade: false });
  addHillStand({ m: 2290, side: 1, len: 96, rows: 12, extraD: 7.5, yLift: 1.5, covered: true, tiltWithGrade: false });

  // 5. Iconic Overhead Steel-Truss Track Bridges (Kemmel Straight & Blanchimont approach)
  const addBridge = (m, title, sub) => {
    const i = idxAt(m);
    const span = T.wallL[i] + T.wallR[i] + 5;
    const centerD = (T.wallL[i] - T.wallR[i]) / 2;
    const g = new THREE.Group();
    const wx = T.x[i] + T.nx[i] * centerD, wy = T.y[i] + T.ny[i] * centerD;
    g.position.copy(V(wx, wy, T.h[i]));
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);

    const bTex = bridgeBannerTexture(title, sub);
    const faceMat = new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.48, vertexColors: true });
    const B = new Batch(), ST = lin('#2a2e35'), CN = lin('#b9bcc0'), RD = lin('#c2151f');
    // enclosed footbridge: banner along each side, a strip of windows above it, a box truss around it
    B.box(mats.paint, 3.0, 0.3, span, 0, 7.2, 0, { color: lin('#8d9299') });
    for (const sx of [-1, 1]) {
      const x = sx * 1.52, a = [x, 7.35, sx * span / 2], b = [x, 7.35, -sx * span / 2];
      B.quad(faceMat, a, b, [b[0], 9.3, b[2]], [a[0], 9.3, a[2]], { uv: [0, 0, 1, 1] });
      B.quad(mats.glass, [a[0], 9.3, a[2]], [b[0], 9.3, b[2]], [b[0], 10.3, b[2]], [a[0], 10.3, a[2]], { uv: [0, 0.4, span / 8, 0.8] });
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
  addBridge(5610, 'APEX GRAND PRIX', 'BLANCHIMONT · BELGIUM');

  return { clearZones };
}
