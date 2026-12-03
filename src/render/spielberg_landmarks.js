// Iconic trackside architecture & landmarks for the Red Bull Ring (Spielberg, Styria, Austria):
//   - The Voestalpine Wing: sweeping aerodynamic silver-white F1 wing structure atop the pit complex
//   - Der Bulle vom Spielberg: monumental 18 m metallic charging bull sculpture on the infield hill
//   - Authentic Red Bull Ring grandstands (Start-Ziel, Steiermark T1, Red Bull Uphill, T3 Remus,
//     Tribüne Nord T4, Tribüne Mitte T7/8, Tribüne Ost T9 & Tribüne T10)
//   - Austrian Red-White-Red overhead steel-truss circuit bridges
// Sim (x, y, h) maps to Three.js (x, h, -y).
import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import { buildStand, getVenue, venueFlush } from './grandstand.js';
import { trussZ } from './furniture.js';

const V = (x, y, h) => new THREE.Vector3(x, h, -y);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function austrianBridgeBanner(title, sub) {
  return canvasTex(1024, 160, (g, W, H) => {
    g.fillStyle = '#14171d'; g.fillRect(0, 0, W, H);
    // Austrian red-white-red tricolor bar along the top
    g.fillStyle = '#cc141d'; g.fillRect(0, 0, W, 8);
    g.fillStyle = '#f2f2ef'; g.fillRect(0, 8, W, 8);
    g.fillStyle = '#cc141d'; g.fillRect(0, 16, W, 8);
    // Bottom crimson accent bar
    g.fillStyle = '#cc141d'; g.fillRect(0, H - 10, W, 10);
    // Bold title & subtitle
    g.fillStyle = '#f5f5f2';
    g.font = 'italic 900 58px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(title, W / 2, H * 0.52, W - 80);
    g.fillStyle = '#e5c13a';
    g.font = '700 21px "Helvetica Neue", Arial, sans-serif';
    g.fillText(sub, W / 2, H * 0.80, W - 80);
  });
}

export function buildSpielbergLandmarks(root, T, { heightAt } = {}) {
  const clearZones = []; // { x, y, r } in sim coords so trees stay clear of all structures & pit bypass
  const mats = getVenue(root).mats;
  let standSeed = 0;
  const idxAt = (m) => Math.round((((m % T.length) + T.length) % T.length) / T.ds) % T.N;

  // Keep trees well clear of the independent Turn 10 pit-entry bypass road & its pit-straight junction
  if (T.pit && T.pit.bypass) {
    const bp = T.pit.bypass;
    for (let q = 0; q <= bp.M; q += 6) {
      clearZones.push({ x: bp.x[q], y: bp.y[q], r: 16 });
    }
    const endP = bp.sample(1.0, 10, {});
    clearZones.push({ x: endP.x, y: endP.y, r: 24 });
  }

  // Helper: place a structured Red Bull Ring grandstand anchored deeply into the Styrian hillside
  const addStand = ({ m, side, len, rows = 16, extraD = 7, yLift = 0.6, covered = true, tiltWithGrade = true, seats = 0 }) => {
    const i = idxAt(m);
    const wall = side === 1 ? T.wallL[i] : T.wallR[i];
    const base = wall + extraD;
    const wx = T.x[i] + T.nx[i] * side * base, wy = T.y[i] + T.ny[i] * side * base;
    const g = new THREE.Group();
    g.position.copy(V(wx, wy, T.h[i] + yLift));
    g.rotation.order = 'YZX';
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);
    if (tiltWithGrade) g.rotation.z = Math.atan(T.grade[i]) * 0.88;

    const out = side === 1 ? -1 : 1;
    const rowD = 0.88, depth = rows * rowD, L = len / 2;
    const st = buildStand(mats, {
      len, rows, rowD, rowH: 0.52, y0: 1.8, covered, foot: 14,
      accent: '#cc141d', accent2: '#ecece8', seats, seed: 40 + standSeed++,
    });
    if (out < 0) st.rotation.y = Math.PI;
    g.add(st);
    g.userData.apexStand = { len };
    root.add(g);
    for (let s = -L - 10; s <= L + 10; s += 20) {
      clearZones.push({
        x: wx + T.tx[i] * s + T.nx[i] * side * (depth * 0.55),
        y: wy + T.ty[i] * s + T.ny[i] * side * (depth * 0.55),
        r: Math.max(depth * 0.85, 18),
      });
    }
  };

  // ---------- 1. Authentic Red Bull Ring Grandstands (matching OSM locations around the Styrian bowl)
  // Start-Ziel Tribüne (massive covered main grandstand directly opposite the Voestalpine Wing)
  addStand({ m: 4296, side: 1, len: 310, rows: 18, extraD: 6.5, yLift: 0.4, covered: true, tiltWithGrade: true, seats: 2 });
  // Steiermark Tribüne (wrapping the outside of Turn 1 Niki Lauda Kurve)
  addStand({ m: 326, side: 1, len: 132, rows: 18, extraD: 7.5, yLift: 1.4, covered: true, tiltWithGrade: true, seats: 0 });
  // Red Bull Tribüne Sections A–E (long hillside stands lining the steep uphill climb toward T2/T3)
  addStand({ m: 560, side: 1, len: 152, rows: 16, extraD: 7.0, yLift: 1.0, covered: true, tiltWithGrade: true, seats: 1 });
  addStand({ m: 785, side: 1, len: 138, rows: 16, extraD: 7.5, yLift: 1.2, covered: true, tiltWithGrade: true, seats: 1 });
  // Tribüne T3 (Remus Hairpin summit grandstand — highest vantage point on the circuit)
  addStand({ m: 1268, side: 1, len: 122, rows: 16, extraD: 8.0, yLift: 1.8, covered: true, tiltWithGrade: false, seats: 2 });
  // Tribüne Nord (Turn 4 Schlossgold heavy downhill braking zone)
  addStand({ m: 2085, side: 1, len: 130, rows: 16, extraD: 8.5, yLift: 1.5, covered: true, tiltWithGrade: false, seats: 0 });
  // Tribüne Mitte (Infield amphitheatre overlooking Turn 7/8 with the Bull behind)
  addStand({ m: 3045, side: 1, len: 112, rows: 14, extraD: 8.0, yLift: 1.6, covered: false, tiltWithGrade: false, seats: 2 });
  // Tribüne Ost & Tribüne T10 (overlooking high-speed Turn 9 & Turn 10 exits and pit entry)
  addStand({ m: 3705, side: 1, len: 96, rows: 14, extraD: 8.0, yLift: 1.4, covered: true, tiltWithGrade: false, seats: 1 });
  addStand({ m: 3870, side: 1, len: 108, rows: 14, extraD: 8.0, yLift: 1.4, covered: true, tiltWithGrade: false, seats: 2 });

  // ---------- 2. The Iconic Voestalpine Wing (sweeping aerodynamic wing cantilevered over the pit building)
  if (T.pit) {
    const P = T.pit, side = P.side;
    const nB = P.boxes.length, bay = P.boxes[1] - P.boxes[0];
    const r0 = P.boxes[0] - bay / 2, r1 = P.boxes[nB - 1] + bay / 2;
    const ic = idxAt((r0 + r1) / 2);
    const depth = 15;
    const off = side * (P.garageD + depth / 2);
    const wx = T.x[ic] + T.nx[ic] * off, wy = T.y[ic] + T.ny[ic] * off;
    const g = new THREE.Group();
    g.position.copy(V(wx, wy, T.h[ic]));
    g.rotation.y = Math.atan2(T.ty[ic], T.tx[ic]) + (side === 1 ? 0 : Math.PI); // +z faces pit lane/track

    const B = new Batch();
    const SIL = lin('#e2e5ea'), SIL_D = lin('#aeb4bc'), DARK = lin('#1c2026'), RED = lin('#cc141d'), STEEL = lin('#414750');
    // Sweeping curved wing arch (168 m long, soaring gracefully over the pit building from y = 10 m to y = 21 m)
    const wingLen = 168, segs = 28;
    const archY = (u) => {
      // asymmetric F1-wing swoop: rises gracefully from left (-1), crests slightly right of center, dips at right (+1)
      const c = Math.cos(u * Math.PI * 0.5);
      return 11.2 + 9.2 * Math.pow(Math.max(0, c), 1.35) + 1.4 * Math.sin(u * Math.PI);
    };
    const chordAt = (u) => 11.5 + 8.5 * Math.cos(u * Math.PI * 0.5); // 20 m wide at center, tapering to 11.5 m at tips
    const tiltAt = (u) => 0.22 + 0.08 * Math.cos(u * Math.PI * 0.5); // tilts down toward track like an inverted rear wing
    for (let k = 0; k < segs; k++) {
      const u0 = -1 + (2 * k) / segs, u1 = -1 + (2 * (k + 1)) / segs;
      const x0 = u0 * (wingLen / 2), x1 = u1 * (wingLen / 2);
      const y0 = archY(u0), y1 = archY(u1);
      const c0 = chordAt(u0), c1 = chordAt(u1);
      const t0 = tiltAt(u0), t1 = tiltAt(u1);
      // front (+z toward track, lower lip) and back (-z toward paddock, raised trailing edge)
      const zF0 = 2.5 + c0 * 0.45, zB0 = 2.5 - c0 * 0.55;
      const zF1 = 2.5 + c1 * 0.45, zB1 = 2.5 - c1 * 0.55;
      const yF0 = y0 - c0 * 0.45 * t0, yB0 = y0 + c0 * 0.55 * t0;
      const yF1 = y1 - c1 * 0.45 * t1, yB1 = y1 + c1 * 0.55 * t1;
      const th = 0.85;
      // sculpted upper skin & lower soffit
      B.quad(mats.sheet, [x0, yF0 + th, zF0], [x1, yF1 + th, zF1], [x1, yB1 + th, zB1], [x0, yB0 + th, zB0], { color: SIL, uv: [k / 4, 0, (k + 1) / 4, 3] });
      B.quad(mats.sheet, [x1, yF1, zF1], [x0, yF0, zF0], [x0, yB0, zB0], [x1, yB1, zB1], { color: SIL_D, uv: [k / 4, 0, (k + 1) / 4, 3] });
      // leading edge nose (facing Start/Finish straight) + Austrian red accent lip
      B.quad(mats.paint, [x0, yF0, zF0], [x1, yF1, zF1], [x1, yF1 + th, zF1], [x0, yF0 + th, zF0], { color: SIL });
      B.quad(mats.paint, [x0, yF0 + th * 0.35, zF0 + 0.04], [x1, yF1 + th * 0.35, zF1 + 0.04], [x1, yF1 + th * 0.72, zF1 + 0.04], [x0, yF0 + th * 0.72, zF0 + 0.04], { color: RED });
      // trailing edge lip (back face)
      B.quad(mats.paint, [x1, yB1, zB1], [x0, yB0, zB0], [x0, yB0 + th, zB0], [x1, yB1 + th, zB1], { color: DARK });
      // subtle LED soffit light bar along the underside leading edge
      if (k >= 2 && k < segs - 2) {
        B.quad(mats.glow, [x0, yF0 - 0.04, zF0 - 1.1], [x1, yF1 - 0.04, zF1 - 1.1], [x1, yF1 - 0.04, zF1 - 0.75], [x0, yF0 - 0.04, zF0 - 0.75], { color: [1.8, 1.85, 2.0] });
      }
      // glazed panoramic media-center belly nestled under the central span of the wing
      if (k >= 5 && k < segs - 5) {
        const yBot = 9.7;
        B.quad(mats.glass, [x0, yBot, zF0 - 2.4], [x1, yBot, zF1 - 2.4], [x1, yF1 + 0.2, zF1 - 2.4], [x0, yF0 + 0.2, zF0 - 2.4], { uv: [k * 0.35, 0.22, (k + 1) * 0.35, 0.96] });
        B.quad(mats.glass, [x1, yBot, zB1 + 2.8], [x0, yBot, zB0 + 2.8], [x0, yB0 - 0.4, zB0 + 2.8], [x1, yB1 - 0.4, zB1 + 2.8], { uv: [k * 0.35, 0.22, (k + 1) * 0.35, 0.96] });
      }
    }
    // Swept architectural steel support pylons anchoring the wing down to the pit building deck
    for (const u of [-0.88, -0.58, -0.28, 0.0, 0.28, 0.58, 0.88]) {
      const x = u * (wingLen / 2), y = archY(u);
      B.beam(mats.steel, [x, 9.5, 4.5], [x, y - 0.1, 3.2], 0.45, { color: STEEL });
      B.beam(mats.steel, [x, 9.5, -5.8], [x, y + 1.4, -3.5], 0.48, { color: STEEL });
    }
    // Iconic sculpted wing endplates capping both ends of the Voestalpine Wing
    for (const sx of [-1, 1]) {
      const ex = sx * (wingLen / 2 + 0.3);
      B.box(mats.paint, 0.65, 5.2, 13.5, ex, 12.2, 2.2, { color: SIL });
      B.box(mats.paint, 0.72, 0.75, 13.6, ex, 14.3, 2.2, { color: RED });
    }
    B.flush(g, venueFlush(mats));
    root.add(g);
    for (let s = -95; s <= 95; s += 25) {
      clearZones.push({ x: wx + T.tx[ic] * s, y: wy + T.ty[ic] * s, r: 26 });
    }
  }

  // ---------- 3. Der Bulle vom Spielberg (18 m charging metallic bull on the central infield hill!)
  {
    // Exact surveyed OSM coordinate of "Der Bulle vom Spielberg" (scaled with SPIELBERG_PATH)
    const bx = -306, by = 360;
    const bh = (heightAt ? heightAt(bx, by).h : T.h[idxAt(3050)] + 6) + 4.0;
    const g = new THREE.Group();
    g.position.copy(V(bx, by, bh));
    g.rotation.y = -0.65; // facing across the infield toward the main straight & Turn 8/9

    const B = new Batch();
    const STONE = lin('#b8b5ad'), STONE_D = lin('#7f7c75'), RED = lin('#cc141d'), WHITE = lin('#ecece8');
    const BRONZE = lin('#8a6845'), BRONZE_D = lin('#59412a'), CHROME = lin('#d6dce2');

    // Tiered hillside plinth anchored deep into the slope + Austrian red-white collar
    B.tube(mats.conc, [0, -14, 0], [0, 1.8, 0], 14.5, 18, { color: STONE_D, r1: 12.5 });
    B.tube(mats.conc, [0, 1.8, 0], [0, 3.2, 0], 11.5, 18, { color: STONE, r1: 10.6 });
    B.tube(mats.paint, [0, 2.75, 0], [0, 3.22, 0], 11.2, 18, { color: RED, r1: 10.8 });
    B.tube(mats.paint, [0, 3.2, 0], [0, 3.45, 0], 10.6, 18, { color: WHITE, r1: 10.4 });
    // Sculpted bronze/steel pedestal base directly under the bull's hooves
    B.box(mats.conc, 14.0, 1.4, 7.2, 0, 3.9, 0, { color: STONE, skip: 'b' });

    const y0 = 4.6; // hoof level on pedestal
    // Massive muscular bull torso (barrel chest + towering shoulders/hump + tapered loin + hindquarters)
    B.tube(mats.steel, [4.6, y0 + 8.0, 0], [-1.0, y0 + 7.2, 0], 3.35, 12, { color: BRONZE, r1: 2.55 });   // ribcage/chest
    B.tube(mats.steel, [5.8, y0 + 9.2, 0], [2.4, y0 + 8.7, 0], 3.45, 12, { color: BRONZE, r1: 3.15 });    // massive shoulder hump
    B.tube(mats.steel, [-0.8, y0 + 7.2, 0], [-5.4, y0 + 7.0, 0], 2.5, 12, { color: BRONZE_D, r1: 2.75 }); // loin to haunches
    B.box(mats.steel, 4.2, 4.4, 4.2, -5.0, y0 + 6.9, 0, { color: BRONZE_D });                              // hindquarters mass

    // Thick lowered charging neck & sculpted bull head
    B.tube(mats.steel, [5.4, y0 + 8.4, 0], [8.6, y0 + 7.2, 0], 2.75, 10, { color: BRONZE, r1: 2.0 });     // muscular neck
    B.tube(mats.steel, [8.2, y0 + 7.2, 0], [11.2, y0 + 5.6, 0], 1.85, 10, { color: BRONZE, r1: 1.05 });   // lowered charging head/snout
    B.box(mats.steel, 1.8, 1.6, 2.3, 9.4, y0 + 7.4, 0, { color: BRONZE_D });                               // brow ridge

    // Iconic sweeping forward-curved metallic horns (the unmistakable silhouette!)
    for (const sz of [-1, 1]) {
      B.tube(mats.steel, [9.2, y0 + 8.0, sz * 1.1], [10.4, y0 + 9.3, sz * 2.8], 0.42, 8, { color: CHROME, r1: 0.30 });
      B.tube(mats.steel, [10.4, y0 + 9.3, sz * 2.8], [12.3, y0 + 10.6, sz * 3.1], 0.30, 8, { color: CHROME, r1: 0.14 });
      B.tube(mats.steel, [12.3, y0 + 10.6, sz * 3.1], [13.8, y0 + 11.4, sz * 2.5], 0.14, 6, { color: CHROME, r1: 0.04 });
    }

    // Dynamic charging legs: right foreleg planted forward, left foreleg raised & bent in charge, powerful rear stride
    // Front-right planted leg
    B.tube(mats.steel, [4.6, y0 + 5.4, 1.5], [5.8, y0 + 2.8, 1.7], 0.95, 8, { color: BRONZE_D, r1: 0.62 });
    B.tube(mats.steel, [5.8, y0 + 2.8, 1.7], [6.4, y0, 1.7], 0.62, 8, { color: BRONZE_D, r1: 0.55 });
    // Front-left bent charging foreleg
    B.tube(mats.steel, [4.8, y0 + 5.6, -1.5], [7.2, y0 + 3.6, -1.6], 0.95, 8, { color: BRONZE, r1: 0.62 });
    B.tube(mats.steel, [7.2, y0 + 3.6, -1.6], [5.6, y0 + 1.5, -1.6], 0.62, 8, { color: BRONZE, r1: 0.48 });
    // Rear-left driving leg
    B.tube(mats.steel, [-5.2, y0 + 5.2, -1.5], [-6.8, y0 + 2.7, -1.6], 1.15, 8, { color: BRONZE_D, r1: 0.68 });
    B.tube(mats.steel, [-6.8, y0 + 2.7, -1.6], [-7.8, y0, -1.6], 0.68, 8, { color: BRONZE_D, r1: 0.55 });
    // Rear-right thrusting leg
    B.tube(mats.steel, [-4.4, y0 + 5.2, 1.5], [-3.8, y0 + 2.6, 1.6], 1.1, 8, { color: BRONZE, r1: 0.66 });
    B.tube(mats.steel, [-3.8, y0 + 2.6, 1.6], [-4.8, y0, 1.6], 0.66, 8, { color: BRONZE, r1: 0.54 });

    // Arched whipping tail
    B.tube(mats.steel, [-6.8, y0 + 7.6, 0], [-8.8, y0 + 9.2, 0.3], 0.34, 6, { color: BRONZE_D, r1: 0.22 });
    B.tube(mats.steel, [-8.8, y0 + 9.2, 0.3], [-10.0, y0 + 11.4, 0.6], 0.22, 6, { color: BRONZE, r1: 0.12 });

    // Ground uplight lamps on the pedestal rim (subtle glow at sunset & night)
    for (const [lx, lz] of [[6.2, 2.8], [6.2, -2.8], [-6.2, 2.8], [-6.2, -2.8]]) {
      B.box(mats.glow, 0.55, 0.22, 0.55, lx, y0 + 0.12, lz, { color: [2.2, 1.9, 1.3] });
    }
    B.flush(g, venueFlush(mats));
    root.add(g);
    clearZones.push({ x: bx, y: by, r: 40 });
  }

  // ---------- 4. Iconic Overhead Austrian Circuit Bridges
  const addBridge = (m, title, sub) => {
    const i = idxAt(m);
    const span = T.wallL[i] + T.wallR[i] + 5;
    const centerD = (T.wallL[i] - T.wallR[i]) / 2;
    const g = new THREE.Group();
    const wx = T.x[i] + T.nx[i] * centerD, wy = T.y[i] + T.ny[i] * centerD;
    g.position.copy(V(wx, wy, T.h[i]));
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);

    const bTex = austrianBridgeBanner(title, sub);
    const faceMat = new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.48, vertexColors: true });
    const B = new Batch(), ST = lin('#2a2e35'), CN = lin('#b9bcc0'), RD = lin('#cc141d');
    B.box(mats.paint, 3.0, 0.3, span, 0, 7.2, 0, { color: lin('#8d9299') });
    for (const sx of [-1, 1]) {
      const x = sx * 1.52, a = [x, 7.35, sx * span / 2], b = [x, 7.35, -sx * span / 2];
      B.quad(faceMat, a, b, [b[0], 9.3, b[2]], [a[0], 9.3, a[2]], { uv: [0, 0, 1, 1] });
      B.quad(mats.glass, [a[0], 9.3, a[2]], [b[0], 9.3, b[2]], [b[0], 10.3, b[2]], [a[0], 10.3, a[2]], { uv: [0, 0.4, span / 8, 0.8] });
    }
    B.box(mats.sheet, 3.5, 0.16, span + 0.6, 0, 10.42, 0, { color: lin('#e2e5e8') });
    trussZ(B, mats.steel, 0, 3.3, 7.1, 10.6, -span / 2, span / 2, ST, 3.2, 0.16);
    for (const sz of [-1, 1]) {
      const z = sz * (span / 2 + 1.5);
      B.box(mats.conc, 3.8, 17, 3.4, 0, 2.6, z, { color: CN });
      for (const sx of [-1, 1]) {
        const x = sx * 1.92;
        B.quad(mats.glass, [x, 0.5, z + sx * 0.6], [x, 0.5, z - sx * 0.6], [x, 10.2, z - sx * 0.6], [x, 10.2, z + sx * 0.6], { uv: [0, 0.22, 0.15, 2.6] });
      }
      B.box(mats.paint, 3.9, 0.55, 3.5, 0, 9.8, z, { color: RD, skip: 'tb' });
      B.box(mats.paint, 4.3, 0.25, 3.9, 0, 11.2, z, { color: lin('#e8eaec') });
      clearZones.push({
        x: wx - T.nx[i] * sz * (span / 2 + 1.2),
        y: wy - T.ny[i] * sz * (span / 2 + 1.2),
        r: 12,
      });
    }
    B.flush(g, (mat) => (mat === faceMat ? { cast: false } : venueFlush(mats)(mat)));
    root.add(g);
  };

  addBridge(490, 'RED BULL RING', 'SPIELBERG · STYRIA · AUSTRIA');
  addBridge(1670, 'AUSTRIAN GRAND PRIX', 'SCHÖNBERG-GERADE · STEIERMARK');
  addBridge(3355, 'APEX GRAND PRIX', 'JOCHEN RINDT KURVE · SPIELBERG');

  return { clearZones };
}
