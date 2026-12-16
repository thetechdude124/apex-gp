// Painted textures for the built venue: the grandstand crowd and seats, concrete, sheet roofing,
// cladding, glazing, flags and screens. All procedural, drawn once and cached.
import { cnv, rng, canvasTex, cutoutTex } from './scenery_textures.js';

// ---------------------------------------------------------------- crowd
// Four strips of 32 spectators (2048 x 512, one strip = 16 m of seats, 1.15 m tall from the lap
// up). Each grandstand row is one upright strip of these, so rows overlap with real parallax and
// heads break the outline against the row behind.
let CROWD = null;
export function crowdStrips() {
  if (CROWD) return CROWD;
  const W = 2048, H = 512, SH = 128, [c, g] = cnv(W, H);
  const R = rng(4242);
  const shirts = ['#d8d9dc', '#e9e5db', '#9c1c22', '#c3262c', '#1d2f55', '#27477f', '#20242b', '#3a3f48', '#d9b233', '#5d7a4a', '#c8621f', '#6c5a8a', '#7f8791', '#a9adb3', '#bb2222', '#17406e', '#e8862a', '#2c2f36', '#86a9c6', '#c95454', '#4a6a8a', '#8a3a3a', '#55595f', '#b9a37c'];
  const skins = ['#e9bfa0', '#dcaa88', '#c8936f', '#a8744f', '#7c5236', '#f1cfb5', '#e2b391'];
  const hairs = ['#1a1512', '#2e2118', '#4a3524', '#6b4a2c', '#a8834f', '#c9b28a', '#8d8d8d', '#d8d8d4'];
  const caps = ['#c3262c', '#ffffff', '#16181d', '#1d2f55', '#e0b82e', '#f08a1c', '#2c7a4a'];
  const pick = (a) => a[Math.floor(R() * a.length)];
  for (let s = 0; s < 4; s++) {
    g.save(); g.beginPath(); g.rect(0, s * SH + 1, W, SH - 1); g.clip();
    // back to front in a shuffled order so neighbours overlap either way
    const order = [...Array(32).keys()].sort(() => R() - 0.5);
    for (const k of order) {
      if (R() < 0.06) continue; // empty seat
      const y0 = s * SH + SH, kid = R() < 0.08, up = R() < 0.08;
      const sc = kid ? 0.76 : 0.9 + R() * 0.16, lift = up ? 15 : 0;
      const hw = 26.5 * sc * (0.92 + R() * 0.16), headR = 10.5 * sc * (0.94 + R() * 0.1);
      const shirt = pick(shirts), skin = pick(skins), armsUp = up || R() < 0.06;
      g.save();
      g.translate(k * 64 + 32 + (R() - 0.5) * 14, y0); g.rotate((R() - 0.5) * 0.12);
      const shY = -(60 + R() * 6) * sc - lift, headY = shY - 15.5 * sc;
      g.lineCap = 'round';
      if (armsUp) {
        for (const sd of R() < 0.5 ? [-1, 1] : [R() < 0.5 ? -1 : 1]) {
          g.strokeStyle = shirt; g.lineWidth = 8.5 * sc; g.beginPath(); g.moveTo(sd * (hw - 4), shY + 8); g.lineTo(sd * (hw + 5), shY - 16 * sc); g.stroke();
          g.strokeStyle = skin; g.lineWidth = 6 * sc; g.beginPath(); g.moveTo(sd * (hw + 5), shY - 16 * sc); g.lineTo(sd * (hw + 1), shY - 34 * sc); g.stroke();
        }
      }
      // torso with sloping shoulders
      const body = () => { g.beginPath(); g.moveTo(-hw, 4); g.lineTo(-hw, shY + 13 * sc); g.quadraticCurveTo(-hw * 0.96, shY + 3 * sc, -hw * 0.38, shY); g.lineTo(hw * 0.38, shY); g.quadraticCurveTo(hw * 0.96, shY + 3 * sc, hw, shY + 13 * sc); g.lineTo(hw, 4); g.fill(); };
      g.fillStyle = shirt; body();
      const grd = g.createLinearGradient(-hw, 0, hw, 0);
      grd.addColorStop(0, 'rgba(0,0,0,0.34)'); grd.addColorStop(0.24, 'rgba(0,0,0,0.02)'); grd.addColorStop(0.7, 'rgba(0,0,0,0.08)'); grd.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = grd; body();
      const gv = g.createLinearGradient(0, shY, 0, 0);
      gv.addColorStop(0, 'rgba(255,255,255,0.14)'); gv.addColorStop(0.25, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(0,0,0,0.6)');
      g.fillStyle = gv; body();
      if (R() < 0.3) { g.fillStyle = pick(shirts); g.globalAlpha = 0.75; g.fillRect(-hw * 0.42, shY + 15 * sc, hw * 0.84, 8 * sc); g.globalAlpha = 1; } // print on the chest
      if (!armsUp) { // arms down the sides, bare forearms in the lap
        g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1.6;
        for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sd * (hw - 8 * sc), shY + 14 * sc); g.lineTo(sd * (hw - 9 * sc), -8); g.stroke(); }
        if (R() < 0.6) { g.strokeStyle = skin; g.lineWidth = 6 * sc; g.beginPath(); g.moveTo(-hw + 6 * sc, -12 * sc); g.lineTo(-2, -5 * sc); g.moveTo(hw - 6 * sc, -12 * sc); g.lineTo(2, -5 * sc); g.stroke(); }
      }
      // neck and head
      g.fillStyle = skin; g.fillRect(-4.2 * sc, shY - 6 * sc, 8.4 * sc, 9 * sc);
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(-4.2 * sc, shY - 3.5 * sc, 8.4 * sc, 4.5 * sc);
      g.fillStyle = skin; g.beginPath(); g.ellipse(0, headY, headR * 0.84, headR, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(headR * 0.42, headY + 1, headR * 0.48, headR * 0.9, 0, 0, 7); g.fill();
      const top = R();
      if (top < 0.36) { // cap
        g.fillStyle = pick(caps); g.beginPath(); g.ellipse(0, headY - headR * 0.3, headR * 0.9, headR * 0.78, 0, Math.PI, 0); g.fill();
        g.fillRect(-headR * 1.05, headY - headR * 0.36, headR * 2.1, 3 * sc);
      } else if (top < 0.93) { // hair
        g.fillStyle = pick(hairs); g.beginPath(); g.ellipse(0, headY - headR * 0.25, headR * 0.9, headR * 0.82, 0, Math.PI, 0); g.fill();
        if (R() < 0.4) { g.fillRect(-headR * 0.93, headY - headR * 0.3, headR * 0.34, headR * 1.35); g.fillRect(headR * 0.6, headY - headR * 0.3, headR * 0.34, headR * 1.35); } // long hair
      }
      if (R() < 0.45) { g.fillStyle = '#15161a'; g.fillRect(-headR * 0.7, headY - 1 * sc, headR * 1.4, 3.4 * sc); } // sunglasses
      else { g.fillStyle = 'rgba(40,25,20,0.55)'; g.fillRect(-headR * 0.5, headY, 2.6 * sc, 2 * sc); g.fillRect(headR * 0.22, headY, 2.6 * sc, 2 * sc); }
      g.restore();
    }
    g.restore();
  }
  CROWD = cutoutTex(c, { repeatX: true, aniso: 8 });
  CROWD.userData.shared = true;
  return CROWD;
}

// tip-up plastic seats, two rows of 8 per tile (4 m x 0.96 m): white, tinted per block
let SEATS = null;
export function seatTex() {
  if (SEATS) return SEATS;
  const [c, g] = cnv(512, 128);
  g.fillStyle = '#4b4e54'; g.fillRect(0, 0, 512, 128);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 8; k++) {
    const x = k * 64, y = r * 64;
    g.fillStyle = '#33363b'; g.fillRect(x, y + 52, 64, 12);
    const grd = g.createLinearGradient(0, y + 6, 0, y + 56); grd.addColorStop(0, '#ffffff'); grd.addColorStop(1, '#b9bbbf');
    g.fillStyle = grd; g.beginPath(); g.roundRect(x + 7, y + 8, 50, 46, [9, 9, 3, 3]); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x + 7, y + 44, 50, 10);
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x + 12, y + 11, 40, 3);
  }
  SEATS = canvasTex(c, { repeat: true });
  SEATS.userData.shared = true;
  return SEATS;
}

function noiseFill(g, W, H, R, base, amp, n = 5000) {
  g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, W, H);
  for (let k = 0; k < n; k++) { const v = base + (R() - 0.5) * amp * 2; g.fillStyle = `rgba(${v},${v},${v * 0.98},0.5)`; g.fillRect(R() * W, R() * H, 1 + R() * 3, 1 + R() * 3); }
}

// cast concrete, 4 m tile: formwork joints, tie holes, rain streaks. Near-white so vertex colours set the tone
let CONC = null;
export function concreteTex() {
  if (CONC) return CONC;
  const [c, g] = cnv(256, 256), R = rng(81);
  noiseFill(g, 256, 256, R, 214, 14);
  for (let k = 0; k < 40; k++) { const x = R() * 256, len = 30 + R() * 120, grd = g.createLinearGradient(0, 0, 0, len); grd.addColorStop(0, `rgba(60,55,48,${0.06 + R() * 0.12})`); grd.addColorStop(1, 'rgba(60,55,48,0)'); g.fillStyle = grd; g.fillRect(x, 0, 2 + R() * 7, len); }
  g.fillStyle = 'rgba(40,40,40,0.35)'; g.fillRect(0, 0, 256, 2); g.fillRect(0, 127, 256, 2); g.fillRect(0, 0, 2, 256); g.fillRect(127, 0, 2, 256);
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, 2, 256, 1); g.fillRect(0, 129, 256, 1);
  for (const x of [32, 96, 160, 224]) for (const y of [40, 104, 168, 232]) { g.fillStyle = 'rgba(30,30,30,0.4)'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
  CONC = canvasTex(c, { repeat: true });
  CONC.userData.shared = true;
  return CONC;
}

// standing-seam sheet, 4 m tile
let SHEET = null;
export function sheetTex() {
  if (SHEET) return SHEET;
  const [c, g] = cnv(256, 256), R = rng(17);
  noiseFill(g, 256, 256, R, 222, 6, 1500);
  for (let x = 0; x < 256; x += 16) {
    const grd = g.createLinearGradient(x, 0, x + 16, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0.3)'); grd.addColorStop(0.2, 'rgba(255,255,255,0.3)'); grd.addColorStop(0.45, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.1)');
    g.fillStyle = grd; g.fillRect(x, 0, 16, 256);
  }
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 126, 256, 2);
  for (let k = 0; k < 16; k++) { g.fillStyle = `rgba(70,60,50,${R() * 0.08})`; g.fillRect(R() * 256, R() * 256, 6 + R() * 20, 40 + R() * 90); }
  SHEET = canvasTex(c, { repeat: true });
  SHEET.userData.shared = true;
  return SHEET;
}

// flat cladding panels with shadow gaps, 4 m tile = 2 x 4 panels (2 m x 1 m)
let CLAD = null;
export function claddingTex() {
  if (CLAD) return CLAD;
  const [c, g] = cnv(256, 256), R = rng(23);
  noiseFill(g, 256, 256, R, 226, 4, 1200);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) {
    const v = (R() - 0.5) * 14;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v / 100})` : `rgba(0,0,0,${-v / 100})`; g.fillRect(x * 128, y * 64, 128, 64);
    g.fillStyle = 'rgba(20,22,26,0.55)'; g.fillRect(x * 128, y * 64, 128, 1.5); g.fillRect(x * 128, y * 64, 1.5, 64);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x * 128 + 2, y * 64 + 2, 126, 1);
    const grd = g.createLinearGradient(0, y * 64, 0, y * 64 + 64); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.07)');
    g.fillStyle = grd; g.fillRect(x * 128, y * 64, 128, 64);
  }
  CLAD = canvasTex(c, { repeat: true });
  CLAD.userData.shared = true;
  return CLAD;
}

// curtain-wall glazing: one tile = 8 bays x 1 storey (8 m x 4 m) with a spandrel band, blinds and
// the odd lit room. Used with a glossy material so the panes pick up the sky.
const GLAZ = new Map();
export function glazingTex(lit = 0.12) {
  if (GLAZ.has(lit)) return GLAZ.get(lit);
  const [c, g] = cnv(512, 256), R = rng(303);
  g.fillStyle = '#20262d'; g.fillRect(0, 0, 512, 256);
  for (let k = 0; k < 8; k++) {
    const x = k * 64;
    const grd = g.createLinearGradient(0, 0, 0, 256);
    const t = 22 + R() * 14;
    grd.addColorStop(0, `rgb(${t + 66},${t + 92},${t + 118})`); grd.addColorStop(0.55, `rgb(${t + 26},${t + 44},${t + 64})`); grd.addColorStop(1, `rgb(${t + 8},${t + 20},${t + 34})`);
    g.fillStyle = grd; g.fillRect(x + 3, 6, 58, 196);
    if (R() < lit) { g.fillStyle = `rgba(255,214,150,${0.35 + R() * 0.3})`; g.fillRect(x + 3, 6, 58, 196); }
    if (R() < 0.3) { const bh = 40 + R() * 110; g.fillStyle = 'rgba(205,208,206,0.75)'; g.fillRect(x + 3, 6, 58, bh); for (let y = 8; y < bh; y += 5) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x + 3, y, 58, 1); } } // blind
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(x + 3, 120); g.lineTo(x + 61, 60); g.lineTo(x + 61, 90); g.lineTo(x + 3, 150); g.fill(); // sky streak
    g.fillStyle = '#9aa0a6'; g.fillRect(x, 0, 3, 256); g.fillRect(x + 61, 0, 3, 256);
  }
  g.fillStyle = '#aeb3b8'; g.fillRect(0, 0, 512, 6); g.fillStyle = '#3b4148'; g.fillRect(0, 202, 512, 54); g.fillStyle = '#aeb3b8'; g.fillRect(0, 202, 512, 4); g.fillRect(0, 250, 512, 6);
  const t = canvasTex(c, { repeat: true });
  t.userData.shared = true;
  GLAZ.set(lit, t);
  return t;
}

// flags: 8 designs side by side (512 x 64)
let FLAGS = null;
export function flagAtlas() {
  if (FLAGS) return FLAGS;
  const [c, g] = cnv(512, 64);
  const d = [['h', '#111111', '#f0c419', '#c8102e'], ['v', '#0b7a3b', '#ffffff', '#c8102e'], ['v', '#1d3f8f', '#ffffff', '#c8102e'], ['h', '#c8102e', '#ffffff', '#c8102e'], ['h', '#c8102e', '#f0c419', '#c8102e'], ['s', '#a5101f', '#ffffff', 'KERB'], ['s', '#16181d', '#e8c14a', 'GP'], ['q', '#ffffff', '#111111', '']];
  d.forEach(([kind, a, b, c3], k) => {
    const x = k * 64;
    if (kind === 'h') [a, b, c3].forEach((col, q) => { g.fillStyle = col; g.fillRect(x, (q * 64) / 3, 64, 64 / 3 + 1); });
    else if (kind === 'v') [a, b, c3].forEach((col, q) => { g.fillStyle = col; g.fillRect(x + (q * 64) / 3, 0, 64 / 3 + 1, 64); });
    else if (kind === 's') { g.fillStyle = a; g.fillRect(x, 0, 64, 64); g.fillStyle = b; g.font = 'italic 900 22px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c3, x + 32, 34); }
    else for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(x + i * 16, j * 16, 16, 16); }
  });
  FLAGS = canvasTex(c);
  FLAGS.userData.shared = true;
  return FLAGS;
}

// a giant-screen frame: a broadcast shot of cars on track with a timing tower. Emissive.
let SCREEN = null;
export function screenTex() {
  if (SCREEN) return SCREEN;
  const [c, g] = cnv(512, 288), R = rng(66);
  const sky = g.createLinearGradient(0, 0, 0, 288); sky.addColorStop(0, '#6f9fd0'); sky.addColorStop(0.42, '#bcd3e6'); sky.addColorStop(0.43, '#3d6a34'); sky.addColorStop(1, '#2c5226');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 288);
  g.fillStyle = '#2a4a26'; for (let k = 0; k < 40; k++) { g.beginPath(); g.arc(R() * 512, 118 + R() * 10, 8 + R() * 12, 0, 7); g.fill(); }
  g.fillStyle = '#3a3c40'; g.beginPath(); g.moveTo(0, 288); g.lineTo(512, 288); g.lineTo(512, 215); g.quadraticCurveTo(300, 150, 120, 140); g.lineTo(60, 142); g.quadraticCurveTo(200, 190, 0, 250); g.fill();
  g.strokeStyle = '#e8e8e8'; g.lineWidth = 3; g.beginPath(); g.moveTo(512, 215); g.quadraticCurveTo(300, 150, 120, 140); g.stroke();
  const car = (x, y, s, col) => { g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x - 30 * s, y + 6 * s, 60 * s, 5 * s); g.fillStyle = col; g.beginPath(); g.roundRect(x - 30 * s, y - 6 * s, 60 * s, 12 * s, 4 * s); g.fill(); g.fillStyle = '#111'; g.fillRect(x - 24 * s, y + 2 * s, 11 * s, 8 * s); g.fillRect(x + 12 * s, y + 2 * s, 11 * s, 8 * s); g.fillStyle = '#1a1c20'; g.beginPath(); g.roundRect(x - 8 * s, y - 12 * s, 22 * s, 8 * s, 3 * s); g.fill(); };
  car(330, 215, 1.6, '#c3262c'); car(200, 172, 0.9, '#1d4fa8'); car(140, 152, 0.55, '#e0b82e');
  g.fillStyle = 'rgba(12,14,18,0.85)'; g.fillRect(14, 14, 96, 150);
  const cols = ['#c3262c', '#1d4fa8', '#e0b82e', '#2c7a4a', '#f08a1c', '#8fb7d9', '#ffffff', '#6c5a8a'];
  g.font = '700 11px Arial'; g.textBaseline = 'middle';
  cols.forEach((col, k) => { g.fillStyle = col; g.fillRect(20, 24 + k * 17, 4, 12); g.fillStyle = '#e8e8e8'; g.fillText(`${k + 1}  ${['VAR', 'DUA', 'ARA', 'SJO', 'FAB', 'MAR', 'BRA', 'SAL'][k]}`, 30, 30 + k * 17); });
  g.fillStyle = '#e10600'; g.fillRect(380, 14, 118, 26); g.fillStyle = '#fff'; g.font = 'italic 900 12px Arial'; g.fillText('KERBSTONE · LIVE', 386, 27);
  SCREEN = canvasTex(c);
  SCREEN.userData.shared = true;
  return SCREEN;
}
