// Iconic trackside architecture & landmarks for Bahrain International Circuit (Sakhir):
//   - Sakhir VIP Tower: 42 m tapered circular tower with sweeping white sail ribs & 360° Bahrain LED louver facade
//   - Authentic Sakhir grandstands (Main Grandstand with tensile sail peaks, Turn 1, University, Batelco, Victory)
//   - Full-circuit Sakhir stadium floodlight masts (blazing warm-white LED arrays + glow halos at night, silver-white by day)
//   - Bahrain red-white-gold overhead steel-truss circuit bridges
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

function bahrainBridgeBanner(title, sub, night) {
  return canvasTex(1024, 160, (g, W, H) => {
    g.fillStyle = night ? '#12080d' : '#16181f';
    g.fillRect(0, 0, W, H);
    // Bahrain flag serrated red/white inspired top accent + Arabian gold trim
    g.fillStyle = '#c8102e'; g.fillRect(0, 0, W, 14);
    g.fillStyle = '#f2f2ef'; g.fillRect(0, 14, W, 6);
    g.fillStyle = '#e5b83b'; g.fillRect(0, H - 10, W, 10);
    // Decorative chevron accents at both ends
    g.fillStyle = '#c8102e';
    for (const sx of [0, W - 70]) {
      g.fillRect(sx, 20, 70, H - 30);
    }
    g.fillStyle = '#ffffff';
    g.font = 'italic 900 54px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(title, W / 2, H * 0.50, W - 180);
    g.fillStyle = '#f0c850';
    g.font = '700 20px "Helvetica Neue", Arial, sans-serif';
    g.fillText(sub, W / 2, H * 0.79, W - 180);
  });
}

let FLOOD_HALO = null;
function floodHaloTex() {
  if (FLOOD_HALO) return FLOOD_HALO;
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  r.addColorStop(0, 'rgba(255, 250, 236, 1)');
  r.addColorStop(0.14, 'rgba(255, 242, 214, 0.75)');
  r.addColorStop(0.38, 'rgba(255, 224, 178, 0.22)');
  r.addColorStop(0.7, 'rgba(255, 200, 145, 0.05)');
  r.addColorStop(1, 'rgba(255, 190, 130, 0)');
  g.fillStyle = r; g.fillRect(0, 0, S, S);
  FLOOD_HALO = new THREE.CanvasTexture(c);
  FLOOD_HALO.colorSpace = THREE.SRGBColorSpace;
  return FLOOD_HALO;
}

export function buildBahrainLandmarks(root, T, { heightAt, night = false } = {}) {
  const clearZones = [];
  const mats = getVenue(root).mats;
  let standSeed = 100;
  const idxAt = (m) => Math.round((((m % T.length) + T.length) % T.length) / T.ds) % T.N;

  // Helper: distance from any point (x, y) to nearest point on the racing centerline
  const minTrackDist = (x, y) => {
    let best = 1e18;
    for (let i = 0; i < T.N; i += 4) {
      const d = (x - T.x[i]) ** 2 + (y - T.y[i]) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };

  // ---------- 1. Authentic Bahrain Grandstands with Sail-Canopy Roof Accents
  const addStand = ({ m, side, len, rows = 16, extraD = 7, yLift = 0.2, covered = true, seats = 0, sails = false }) => {
    const i = idxAt(m);
    const wall = side === 1 ? T.wallL[i] : T.wallR[i];
    const base = wall + extraD;
    const wx = T.x[i] + T.nx[i] * side * base, wy = T.y[i] + T.ny[i] * side * base;
    const g = new THREE.Group();
    g.position.copy(V(wx, wy, T.h[i] + yLift));
    g.rotation.order = 'YZX';
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);

    const out = side === 1 ? -1 : 1;
    const rowD = 0.88, rowH = 0.50, y0 = 1.6, depth = rows * rowD, L = len / 2;
    const st = buildStand(mats, {
      len, rows, rowD, rowH, y0, covered, foot: 8,
      accent: '#c8102e', accent2: '#f2f2ef', seats, seed: standSeed++,
    });
    if (out < 0) st.rotation.y = Math.PI;
    g.add(st);

    // Signature Bahrain white tensile-fabric wave/sail peaks rising over the grandstand roof
    if (covered && sails) {
      const B = new Batch();
      const SAIL = lin('#f5f3ee'), SAIL_SH = lin('#d7d2c8'), STEEL = lin('#b8bec4'), RED = lin('#c8102e');
      const roofY = y0 + rows * rowH + 4.4;
      const nBays = Math.max(3, Math.round(len / 34));
      const bayW = len / nBays;
      const zFront = out * -2.2, zBack = out * (depth + 0.8), zMid = (zFront + zBack) * 0.5;
      for (let k = 0; k < nBays; k++) {
        const x0 = -L + k * bayW, x1 = x0 + bayW, xm = (x0 + x1) * 0.5;
        const peakY = roofY + 5.8;
        const apex = [xm, peakY, zMid];
        // Sculpted mast spire + four tensile fabric sail facets forming a white desert tent peak
        B.tube(mats.steel, [xm, roofY - 1.2, zMid], [xm, peakY + 1.6, zMid], 0.16, 6, { color: STEEL, r1: 0.06 });
        B.quad(mats.sheet, [x0 + 0.4, roofY, zFront], [x1 - 0.4, roofY, zFront], apex, apex, { color: SAIL });
        B.quad(mats.sheet, [x1 - 0.4, roofY, zBack], [x0 + 0.4, roofY, zBack], apex, apex, { color: SAIL_SH });
        B.quad(mats.sheet, [x0 + 0.4, roofY, zBack], [x0 + 0.4, roofY, zFront], apex, apex, { color: SAIL_SH });
        B.quad(mats.sheet, [x1 - 0.4, roofY, zFront], [x1 - 0.4, roofY, zBack], apex, apex, { color: SAIL });
        if (night) {
          // Warm architectural uplight glow beneath each sail peak at night
          B.box(mats.glow, 1.4, 0.35, 1.4, xm, peakY - 0.35, zMid, { color: [2.4, 2.0, 1.5] });
          B.box(mats.glow, bayW * 0.72, 0.16, 0.16, xm, roofY - 0.15, zFront + out * 0.2, { color: [2.2, 0.3, 0.45] });
        } else {
          B.box(mats.paint, bayW * 0.72, 0.2, 0.18, xm, roofY - 0.1, zFront + out * 0.2, { color: RED });
        }
      }
      B.flush(g, venueFlush(mats));
    }

    g.userData.apexStand = { len };
    root.add(g);
    for (let s = -L - 10; s <= L + 10; s += 20) {
      clearZones.push({
        x: wx + T.tx[i] * s + T.nx[i] * side * (depth * 0.55),
        y: wy + T.ty[i] * s + T.ny[i] * side * (depth * 0.55),
        r: Math.max(depth * 0.85, 20),
      });
    }
  };

  // Main Grandstand (massive covered tensile-sail grandstand opposite the pit complex)
  addStand({ m: 5315, side: 1, len: 320, rows: 20, extraD: 7.5, covered: true, seats: 2, sails: true });
  // Turn 1 Grandstand (outside the Michael Schumacher hairpin overtaking zone)
  addStand({ m: 545, side: 1, len: 145, rows: 18, extraD: 8.5, covered: true, seats: 0, sails: true });
  // University Grandstand (overlooking Turn 2–3 acceleration onto DRS straight)
  addStand({ m: 745, side: -1, len: 118, rows: 15, extraD: 8.0, covered: true, seats: 1, sails: true });
  // Batelco Grandstand (infield overlooking T9–T10 braking & back DRS straight)
  addStand({ m: 2640, side: -1, len: 142, rows: 16, extraD: 8.5, covered: true, seats: 2, sails: true });
  // Victory Grandstand (final Turn 14–15 complex launching onto the main straight)
  addStand({ m: 4820, side: 1, len: 132, rows: 16, extraD: 8.0, covered: true, seats: 0, sails: true });

  // ---------- 2. The Iconic Sakhir VIP Tower (9-story tapered circular glass/sail tower behind the paddock)
  {
    const tx = 112, ty = -92; // safely centered in the wide infield corridor between paddock (x~72) and T10-11 straight (x~186)
    const th = (heightAt ? heightAt(tx, ty).h : 0) - 0.2;
    const g = new THREE.Group();
    g.position.copy(V(tx, ty, th));

    const B = new Batch();
    const SAND = lin('#d6c6ad'), STONE = lin('#c2b59f'), WHITE = lin('#f2f1ed'), WHITE_D = lin('#cdd0d4');
    const DARK = lin('#181c24'), RED = lin('#c8102e'), GOLD = lin('#d6a838'), STEEL = lin('#b2b8c0');

    // Tiered desert sandstone/concrete podium plaza
    B.tube(mats.conc, [0, -6, 0], [0, 2.2, 0], 17.5, 24, { color: STONE, r1: 16.5 });
    B.tube(mats.conc, [0, 2.2, 0], [0, 4.2, 0], 14.5, 24, { color: SAND, r1: 14.0 });
    B.tube(mats.paint, [0, 4.0, 0], [0, 4.45, 0], 14.2, 24, { color: RED, r1: 14.2 });

    // 8 circular glazed tiers tapering gracefully from r = 10.6 m to r = 7.4 m (y = 4.4 m to y = 37.2 m)
    const tiers = 8, tierH = 4.05, yStart = 4.4;
    for (let k = 0; k < tiers; k++) {
      const y0 = yStart + k * tierH, y1 = y0 + tierH;
      const r0 = 10.6 - k * 0.40, r1 = 10.6 - (k + 1) * 0.40;
      // Glazed cylindrical drum
      B.tube(mats.glass, [0, y0 + 0.35, 0], [0, y1 - 0.15, 0], r0 - 0.35, 20, { color: lin('#44607c'), r1: r1 - 0.35 });
      // Cantilevered white louver balcony ring at each floor
      B.tube(mats.paint, [0, y0, 0], [0, y0 + 0.42, 0], r0 + 0.85, 24, { color: WHITE, r1: r0 + 0.72 });
      // 360° Sakhir Tower LED louver band: blazing Bahrain crimson / warm white / gold at night!
      if (night) {
        const ledCol = k % 3 === 0 ? [2.8, 0.25, 0.42] : k % 3 === 1 ? [2.5, 2.35, 2.1] : [2.6, 1.95, 0.55];
        B.tube(mats.glow, [0, y0 + 0.45, 0], [0, y0 + 0.92, 0], r0 + 0.76, 24, { color: ledCol, r1: r0 + 0.74 });
        // Warm interior ceiling glow band inside each VIP lounge floor
        B.tube(mats.glow, [0, y1 - 0.65, 0], [0, y1 - 0.25, 0], r1 - 0.22, 20, { color: [1.5, 1.25, 0.85], r1: r1 - 0.24 });
      } else {
        B.tube(mats.paint, [0, y0 + 0.42, 0], [0, y0 + 0.72, 0], r0 + 0.76, 24, { color: k % 2 === 0 ? RED : GOLD, r1: r0 + 0.74 });
      }
    }

    // Sweeping vertical white architectural sail-ribs curving gracefully up four sides of Sakhir Tower
    const yTop = yStart + tiers * tierH;
    for (let s = 0; s < 4; s++) {
      const ang = (s * Math.PI) / 2 + Math.PI / 4;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const tx2 = -sa, tz2 = ca;
      const segs = 10;
      for (let q = 0; q < segs; q++) {
        const f0 = q / segs, f1 = (q + 1) / segs;
        const yy0 = yStart + f0 * (yTop - yStart + 3.5);
        const yy1 = yStart + f1 * (yTop - yStart + 3.5);
        const bulge0 = 11.4 - f0 * 3.6 + Math.sin(f0 * Math.PI) * 2.6;
        const bulge1 = 11.4 - f1 * 3.6 + Math.sin(f1 * Math.PI) * 2.6;
        const inner0 = 10.2 - f0 * 3.2, inner1 = 10.2 - f1 * 3.2;
        const halfT = 0.35;
        for (const sign of [-1, 1]) {
          const ox = tx2 * halfT * sign, oz = tz2 * halfT * sign;
          const pA = [ca * inner0 + ox, yy0, sa * inner0 + oz];
          const pB = [ca * bulge0 + ox, yy0, sa * bulge0 + oz];
          const pC = [ca * bulge1 + ox, yy1, sa * bulge1 + oz];
          const pD = [ca * inner1 + ox, yy1, sa * inner1 + oz];
          if (sign > 0) B.quad(mats.paint, pA, pB, pC, pD, { color: WHITE });
          else B.quad(mats.paint, pB, pA, pD, pC, { color: WHITE_D });
        }
        // Outer spine edge of the curving sail fin
        B.beam(mats.steel, [ca * bulge0, yy0, sa * bulge0], [ca * bulge1, yy1, sa * bulge1], 0.42, { color: WHITE });
        if (night) {
          B.beam(mats.glow, [ca * (bulge0 + 0.28), yy0, sa * (bulge0 + 0.28)], [ca * (bulge1 + 0.28), yy1, sa * (bulge1 + 0.28)], 0.16, { color: [2.6, 2.45, 2.2] });
        }
      }
    }

    // Crown sky-lounge observatory + sloping cantilevered roof + twin spires
    B.tube(mats.paint, [0, yTop, 0], [0, yTop + 0.8, 0], 9.2, 24, { color: WHITE, r1: 9.6 });
    B.tube(mats.glass, [0, yTop + 0.8, 0], [0, yTop + 3.8, 0], 8.0, 20, { color: DARK, r1: 8.4 });
    B.tube(mats.paint, [0, yTop + 3.8, 0], [0, yTop + 4.7, 0], 10.4, 24, { color: WHITE, r1: 9.8 });
    B.tube(mats.paint, [0, yTop + 4.7, 0], [0, yTop + 5.1, 0], 9.8, 24, { color: RED, r1: 9.2 });
    if (night) {
      B.tube(mats.glow, [0, yTop + 3.55, 0], [0, yTop + 3.85, 0], 9.8, 24, { color: [2.8, 0.28, 0.4], r1: 9.8 });
    }
    B.tube(mats.steel, [0, yTop + 4.7, 0], [0, yTop + 15.5, 0], 0.34, 8, { color: STEEL, r1: 0.08 });
    B.box(mats.glow, 0.55, 0.55, 0.55, 0, yTop + 15.7, 0, { color: [3.2, 0.25, 0.2] });

    B.flush(g, venueFlush(mats));
    root.add(g);
    clearZones.push({ x: tx, y: ty, r: 28 });
  }

  // ---------- 3. Full-Circuit Bahrain Sakhir Floodlight System (signature 5.412 km stadium lighting)
  {
    const CH = 6;
    const batches = [...Array(CH)].map(() => new Batch());
    const POLE = lin('#e2e4e8'), POLE_D = lin('#8c929a'), HEAD = lin('#1c1f25'), LAMP_DAY = lin('#cfd5dc');
    const haloPos = [];
    const m4 = new THREE.Matrix4();
    const P = T.pit;

    const stepM = 58; // ~93 floodlight towers evenly ringing the entire 5.412 km circuit
    let mastNo = 0;
    for (let m = 18; m < T.length - 12; m += stepM) {
      const i = idxAt(m);
      // Alternate sides along straights, prefer outside of corners (just like real Sakhir masts)
      const inPit = P && P.zone[i];
      let side;
      if (inPit) {
        side = -P.side; // place tall pit-straight masts behind Main Grandstand side (and select ones behind pit building)
      } else {
        const k = T.kappa[i];
        side = Math.abs(k) > 0.005 ? -Math.sign(k) : (mastNo % 2 === 0 ? 1 : -1);
      }
      const wall = side === 1 ? T.wallL[i] : T.wallR[i];
      const extra = inPit ? 24 : 3.2; // stand clear behind the Main Grandstand on pit straight
      const d = side * (wall + extra);
      const wx = T.x[i] + T.nx[i] * d, wy = T.y[i] + T.ny[i] * d;
      // Never stand inside another part of the track or pit lane
      if (!inPit && minTrackDist(wx, wy) < wall + 1.5) continue;

      const gy = heightAt ? heightAt(wx, wy).h : T.h[i] - 0.3;
      const baseH = Math.max(gy - 0.4, T.h[i] - 2.0);
      const mastH = inPit ? 27.5 : (mastNo % 3 === 0 ? 22.5 : 19.5);
      const yaw = Math.atan2(T.ty[i], T.tx[i]) + (side === 1 ? 0 : Math.PI); // +z faces the track!
      const B = batches[Math.min(CH - 1, Math.floor((m / T.length) * CH))];
      B.setFrame(m4.makeRotationY(yaw).setPosition(wx, baseH, -wy));

      // Concrete plinth + sleek tapered white Sakhir tubular mast + angled forward neck
      B.box(mats.conc, 1.35, 1.1, 1.35, 0, 0.55, 0, { color: lin('#c8bea9'), skip: 'b' });
      B.tube(mats.steel, [0, 0.9, 0], [0, mastH - 1.2, 0.6], 0.30, 7, { color: POLE, r1: 0.14 });
      B.tube(mats.steel, [0, mastH - 1.2, 0.6], [0, mastH + 0.3, 1.65], 0.14, 6, { color: POLE_D, r1: 0.11 });
      // Wide stadium LED head frame tilted down toward the racing surface
      const headW = inPit ? 5.0 : 4.1;
      B.box(mats.paint, headW, 1.55, 0.32, 0, mastH + 0.45, 1.75, { color: HEAD, rx: 0.52 });
      B.box(mats.paint, headW + 0.18, 0.16, 0.42, 0, mastH + 1.15, 1.4, { color: POLE, rx: 0.52 });

      // Two rows of 4 LED floodlight pods
      const cols = 4;
      for (let a = 0; a < cols; a++) {
        const lx = -headW * 0.38 + (a * headW * 0.76) / (cols - 1);
        for (let b = 0; b < 2; b++) {
          const ly = mastH + 0.16 + b * 0.60;
          const lz = 2.02 - b * 0.32;
          if (night) {
            B.box(mats.glow, 0.72, 0.48, 0.08, lx, ly, lz, { color: [3.4, 3.15, 2.6], rx: 0.52 });
          } else {
            B.box(mats.paint, 0.72, 0.48, 0.08, lx, ly, lz, { color: LAMP_DAY, rx: 0.52 });
          }
        }
      }

      if (night) {
        // Compute world position of the glowing lamp array center for the single-draw-call halo Points layer
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const lz = 2.25;
        haloPos.push(wx + sinY * lz, baseH + mastH + 0.45, -wy + cosY * lz);
      }
      clearZones.push({ x: wx, y: wy, r: 4.5 });
      mastNo++;
    }

    // Also add 6 dramatic tall masts behind the pit building looking out over the Start/Finish grid!
    if (P) {
      for (let k = 0; k < 6; k++) {
        const r = P.lim0 + 25 + k * ((P.lim1 - P.lim0 - 50) / 5);
        const i = idxAt(r);
        const d = P.side * (P.garageD + 16.5);
        const wx = T.x[i] + T.nx[i] * d, wy = T.y[i] + T.ny[i] * d;
        const yaw = Math.atan2(T.ty[i], T.tx[i]) + (P.side === 1 ? 0 : Math.PI);
        const baseH = T.h[i];
        const mastH = 28.0;
        const B = batches[0];
        B.setFrame(m4.makeRotationY(yaw).setPosition(wx, baseH, -wy));
        B.tube(mats.steel, [0, 0, 0], [0, mastH, 0.5], 0.34, 7, { color: POLE, r1: 0.16 });
        B.box(mats.paint, 5.4, 1.8, 0.34, 0, mastH + 0.45, 1.4, { color: HEAD, rx: 0.5 });
        for (let a = 0; a < 5; a++) {
          const lx = -2.0 + a * 1.0;
          for (let b = 0; b < 2; b++) {
            const ly = mastH + 0.15 + b * 0.65, lz = 1.72 - b * 0.34;
            if (night) B.box(mats.glow, 0.78, 0.52, 0.08, lx, ly, lz, { color: [3.6, 3.3, 2.7], rx: 0.5 });
            else B.box(mats.paint, 0.78, 0.52, 0.08, lx, ly, lz, { color: LAMP_DAY, rx: 0.5 });
          }
        }
        if (night) {
          const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
          haloPos.push(wx + sinY * 1.9, baseH + mastH + 0.45, -wy + cosY * 1.9);
        }
      }
    }

    for (const B of batches) { B.setFrame(null); B.flush(root, venueFlush(mats)); }

    // One additive Points layer for all ~100 stadium floodlight halos at night (single draw call!)
    if (night && haloPos.length) {
      const hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
      const hm = new THREE.PointsMaterial({
        map: floodHaloTex(),
        size: 20,
        sizeAttenuation: true,
        color: new THREE.Color(1.45, 1.32, 1.08),
        transparent: true,
        opacity: 0.78,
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

  // ---------- 4. Iconic Overhead Bahrain Sakhir Circuit Bridges
  const addBridge = (m, title, sub) => {
    const i = idxAt(m);
    const span = T.wallL[i] + T.wallR[i] + 5;
    const centerD = (T.wallL[i] - T.wallR[i]) / 2;
    const g = new THREE.Group();
    const wx = T.x[i] + T.nx[i] * centerD, wy = T.y[i] + T.ny[i] * centerD;
    g.position.copy(V(wx, wy, T.h[i]));
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);

    const bTex = bahrainBridgeBanner(title, sub, night);
    const faceMat = new THREE.MeshStandardMaterial({
      map: bTex,
      roughness: 0.48,
      vertexColors: true,
      ...(night ? { emissiveMap: bTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.65 } : {}),
    });
    const B = new Batch(), ST = lin('#2d3138'), CN = lin('#cfc4b0'), RD = lin('#c8102e'), WH = lin('#f0efeb');
    B.box(mats.paint, 3.0, 0.3, span, 0, 7.2, 0, { color: lin('#8e9299') });
    for (const sx of [-1, 1]) {
      const x = sx * 1.52, a = [x, 7.35, sx * span / 2], b = [x, 7.35, -sx * span / 2];
      B.quad(faceMat, a, b, [b[0], 9.35, b[2]], [a[0], 9.35, a[2]], { uv: [0, 0, 1, 1] });
      B.quad(mats.glass, [a[0], 9.35, a[2]], [b[0], 9.35, b[2]], [b[0], 10.35, b[2]], [a[0], 10.35, a[2]], { uv: [0, 0.4, span / 8, 0.8] });
      if (night) {
        B.quad(mats.glow, [x, 7.22, sx * span / 2], [x, 7.22, -sx * span / 2], [x, 7.34, -sx * span / 2], [x, 7.34, sx * span / 2], { color: [2.4, 0.35, 0.45] });
      }
    }
    B.box(mats.sheet, 3.5, 0.16, span + 0.6, 0, 10.45, 0, { color: WH });
    trussZ(B, mats.steel, 0, 3.3, 7.1, 10.6, -span / 2, span / 2, ST, 3.2, 0.16);
    for (const sz of [-1, 1]) {
      const z = sz * (span / 2 + 1.5);
      B.box(mats.conc, 3.8, 15, 3.4, 0, 3.6, z, { color: CN });
      B.box(mats.paint, 3.9, 0.65, 3.5, 0, 9.8, z, { color: RD, skip: 'tb' });
      B.box(mats.paint, 4.3, 0.28, 3.9, 0, 11.2, z, { color: WH });
      clearZones.push({
        x: wx - T.nx[i] * sz * (span / 2 + 1.2),
        y: wy - T.ny[i] * sz * (span / 2 + 1.2),
        r: 12,
      });
    }
    B.flush(g, (mat) => (mat === faceMat ? { cast: false } : venueFlush(mats)(mat)));
    root.add(g);
  };

  addBridge(5065, 'BAHRAIN INTERNATIONAL CIRCUIT', 'SAKHIR · HOME OF MOTORSPORT IN THE MIDDLE EAST');
  addBridge(1045, 'BAHRAIN GRAND PRIX', 'SAKHIR DESERT · DRS STRAIGHT');
  addBridge(2945, 'APEX GRAND PRIX', 'BAHRAIN · 5.412 KM');

  return { clearZones };
}
