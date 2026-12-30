// The pit building: open garages with lit interiors, kit and mechanics, team fascias, a canopy
// with booms over the pit boxes, a glazed hospitality floor with a balcony, roof plant and flags,
// and the race control tower. Also the pit-wall timing stands. Everything is batched, so the
// whole complex is about ten draw calls.
// Building frame: x along the track, y up, +z toward the pit lane (the front).
import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import { buildWing } from './aerodrome/wing.js';
import { venueFlush, flagMesh, indoorMaterial } from './grandstand.js';
import { addPerson } from './figures.js';
import { canvasTex, cnv } from './scenery_textures.js';
import { styriaPits } from './styria/pits.js';
import { pitGallery } from './suzuka/pits.js';
import { monzaPits } from './monza/boxes.js';

const lum = (c) => { const v = parseInt(c.slice(1), 16); return (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; };

// one fascia panel per team, in box order (512 x 64 each)
function fasciaTexture(teams, numbered) {
  const n = teams.length, [c, g] = cnv(512 * n, 64);
  teams.forEach((t, k) => {
    const x = k * 512;
    g.fillStyle = t.color; g.fillRect(x, 0, 512, 64);
    const grd = g.createLinearGradient(0, 0, 0, 64); grd.addColorStop(0, 'rgba(255,255,255,0.14)'); grd.addColorStop(0.5, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = grd; g.fillRect(x, 0, 512, 64);
    g.fillStyle = t.color2 || '#ffffff'; g.fillRect(x, 54, 512, 5);
    g.fillStyle = lum(t.color) > 0.6 ? '#101216' : '#ffffff';
    g.font = 'italic 900 34px "Helvetica Neue", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t.name.toUpperCase(), x + 256, 29, numbered ? 364 : 440);
    if (numbered) {
      g.fillStyle = '#152125'; g.fillRect(x, 0, 60, 54);
      g.fillStyle = '#ffffff'; g.font = 'bold 30px Arial';
      g.fillText(String(k + 1).padStart(2, '0'), x + 30, 29);
    }
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, 0, 3, 64); g.fillRect(x + 509, 0, 3, 64);
  });
  return canvasTex(c);
}

const WHITE = lin('#e9eaec'), CLAD = lin('#d9dcdf'), CLAD_D = lin('#9aa0a7'), DARK = lin('#14161a'), STEEL = lin('#3a3f47'), STEEL_L = lin('#b4bac1'), FLOOR = lin('#8f949b'), RUB = lin('#0d0d0e');
const SUITS = ['#3a6ea5', '#d9d9d6', '#2f3338', '#b0413e', '#e0b82e', '#4a7c59', '#7a5c99'];

export function buildPitBuilding(root, T, teams, { mats, floodlights }, idxAt) {
  const P = T.pit, side = P.side;
  const wing = T.id === 'aerodrome', monza = T.id === 'monza', crossing = T.id === 'suzuka';
  const nB = P.boxes.length, bay = P.boxes[1] - P.boxes[0];
  const r0 = P.boxes[0] - bay / 2, r1 = P.boxes[nB - 1] + bay / 2, len = r1 - r0, depth = 15, F = depth / 2;
  const ic = idxAt((r0 + r1) / 2), off = side * (P.garageD + depth / 2);
  const g = new THREE.Group();
  if (P.followApron) {
    // A team bay can be centred between two survey samples.
    const centre = P.pos((r0 + r1) / 2, off);
    g.position.set(centre.x, centre.h, -centre.y);
  } else g.position.set(T.x[ic] + T.nx[ic] * off, T.h[ic], -(T.y[ic] + T.ny[ic] * off));
  g.rotation.y = Math.atan2(T.ty[ic], T.tx[ic]) + (side === 1 ? 0 : Math.PI);
  const zf = side === 1 ? 1 : -1; // along-track direction in this frame
  const list = P.boxes.map((_, k) => teams[k] || { name: 'GARAGE', color: '#444a52', color2: '#888888' });
  const fascia = new THREE.MeshStandardMaterial({ map: fasciaTexture(list, P.followApron), roughness: 0.5, vertexColors: true });
  // Only windows looking into the building get the warm interior light.
  const exteriorGlass = mats.exteriorGlass ?? mats.glass;
  if (floodlights) {
    fascia.emissiveMap = fascia.map;
    fascia.emissive.setHex(0xb8b8b8);
  }
  const inner = indoorMaterial(); // garage interiors: lit by their own strip lights
  if (wing || monza || crossing || T.id === 'santerno' || T.ardennes) inner.userData.noUV = true;
  const B = new Batch();
  const XL = len / 2 + 12, gh = 5.4, doorH = 3.95, gd = 10; // half length incl. end blocks, ground-floor height, door height, garage depth
  const flags = [];

  if (T.ardennes || crossing) {
    // Fit the entire facade to the surveyed apron. At Ardennes the two ends
    // are almost five metres apart vertically. Carry the sill below grade.
    const mid = (r0 + r1) / 2, a = P.pos(mid - XL, off), b = P.pos(mid + XL, off);
    g.position.set((a.x + b.x) / 2, (a.h + b.h) / 2 + .035, -(a.y + b.y) / 2);
    g.rotation.y = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI;
    g.rotation.z = -Math.atan2(b.h - a.h, 2 * XL);
    B.box(mats.conc, 2 * XL, .65, depth, 0, -.325, 0, { color: FLOOR });
  }

  // ---- ground floor shell: back half is solid, end blocks, bay dividers
  B.box(mats.clad, XL * 2, gh, depth - gd, 0, gh / 2, -F + (depth - gd) / 2, { color: CLAD, skip: 'bf' }); // (the lane-side face is wholly behind the garages: drawn, it flickered through their back walls)
  for (const sx of [-1, 1]) {
    B.box(mats.clad, 12, gh, gd + 0.02, sx * (len / 2 + 6), gh / 2, F - gd / 2, { color: CLAD, skip: 'b' });
    // end blocks: a window band and a door facing the lane
    B.quad(mats.glass, [sx * (len / 2 + 6) - 4.5, 2.2, F + 0.12], [sx * (len / 2 + 6) + 4.5, 2.2, F + 0.12], [sx * (len / 2 + 6) + 4.5, 3.9, F + 0.12], [sx * (len / 2 + 6) - 4.5, 3.9, F + 0.12], { uv: [0, 0.05, 1.125, 0.72] });
    B.box(mats.paint, 1.3, 2.2, 0.16, sx * (len / 2 + 2.2), 1.1, F + 0.06, { color: STEEL });
  }
  for (let k = 0; k < nB; k++) {
    const x0 = (P.boxes[k] - (r0 + r1) / 2) * zf, t = list[k], tc = lin(t.color), tc2 = lin(t.color2 || '#ffffff');
    const xa = x0 - bay / 2, xb = x0 + bay / 2, wall = 0.3;
    const nD = bay > 22 ? 3 : 2, pil = 0.9, dw = (bay - wall * 2 - (nD - 1) * pil) / nD;
    // dividing walls and the pillars between the doors
    for (const xw of [xa + wall / 2, xb - wall / 2]) B.box(mats.clad, wall, gh, 0.5, xw, gh / 2, F - 0.25, { color: CLAD, skip: 'b' }); // (only the part beside the doors: further in, the garages' own side walls stand in the same plane)
    for (let d = 1; d < nD; d++) B.box(mats.clad, pil, doorH, 0.5, xa + wall + d * dw + (d - 0.5) * pil, doorH / 2, F - 0.25, { color: CLAD, skip: 'b' });
    for (let d = 0; d < nD; d++) { // door frames: guide rails and the rolled-up shutter
      const dx = xa + wall + d * (dw + pil) + dw / 2;
      B.box(mats.steel, dw, 0.34, 0.34, dx, doorH - 0.17, F - 0.3, { color: STEEL_L });
      for (const s of [-1, 1]) B.box(mats.paint, 0.1, doorH, 0.12, dx + s * (dw / 2 - 0.05), doorH / 2, F - 0.08, { color: lin('#f1c40f'), skip: 'b' });
    }
    // lintel with the team fascia
    B.box(mats.clad, bay, gh - doorH, 0.5, x0, (gh + doorH) / 2, F - 0.25, { color: CLAD, skip: 'f' });
    const kk = k / nB, k1 = (k + 1) / nB, ua = zf === 1 ? kk : k1, ub = zf === 1 ? k1 : kk;
    B.quad(fascia, [xa + 0.25, doorH + 0.12, F + 0.1], [xb - 0.25, doorH + 0.12, F + 0.1], [xb - 0.25, gh - 0.1, F + 0.1], [xa + 0.25, gh - 0.1, F + 0.1], { uv: zf === 1 ? [ua, 0, ub, 1] : [ub, 0, ua, 1] });
    B.quad(mats.clad, [xa, doorH, F], [xb, doorH, F], [xb, gh, F], [xa, gh, F], { color: CLAD_D, uv: [0, 0, bay / 4, 0.36] });
    // interior: floor, back wall with a team band, side walls, ceiling with strip lights
    const zi = F - gd + 0.05, xi0 = xa + wall, xi1 = xb - wall;
    B.quad(inner, [xi0, 0.06, F], [xi1, 0.06, F], [xi1, 0.06, zi], [xi0, 0.06, zi], { color: FLOOR });
    B.quad(inner, [xi0, 0, zi], [xi1, 0, zi], [xi1, 1.1, zi], [xi0, 1.1, zi], { color: tc });
    B.quad(inner, [xi0, 1.1, zi], [xi1, 1.1, zi], [xi1, 1.22, zi], [xi0, 1.22, zi], { color: tc2 });
    B.quad(inner, [xi0, 1.22, zi], [xi1, 1.22, zi], [xi1, gh - 0.9, zi], [xi0, 1.22 + gh - 0.9 - 1.22, zi], { color: WHITE });
    B.quad(inner, [xi0, 0, zi], [xi0, gh - 0.9, zi], [xi0, gh - 0.9, F - 0.5], [xi0, 0, F - 0.5], { color: lin('#d5d8dc') });
    B.quad(inner, [xi1, 0, F - 0.5], [xi1, gh - 0.9, F - 0.5], [xi1, gh - 0.9, zi], [xi1, 0, zi], { color: lin('#d5d8dc') });
    B.quad(inner, [xi0, gh - 0.9, zi], [xi1, gh - 0.9, zi], [xi1, gh - 0.9, F - 0.5], [xi0, gh - 0.9, F - 0.5], { color: lin('#3c4046') });
    for (let q = 0; q < 3; q++) { const zl = F - 1.8 - q * 3.0; B.quad(mats.glow, [xi0 + 1, gh - 0.93, zl - 0.12], [xi1 - 1, gh - 0.93, zl - 0.12], [xi1 - 1, gh - 0.93, zl + 0.12], [xi0 + 1, gh - 0.93, zl + 0.12], { color: [2.2, 2.2, 2.1] }); }
    // kit: tool cabinets along the back, a wall of screens, tyre stacks in blankets, an engineers' island
    const nCab = Math.max(3, Math.floor((bay - 5) / 2.2));
    for (let q = 0; q < nCab; q++) {
      const cx = xi0 + 1.6 + q * ((xi1 - xi0 - 3.2) / Math.max(1, nCab - 1));
      B.box(inner, 1.5, 1.05, 0.65, cx, 0.53, zi + 0.4, { color: q % 2 ? DARK : tc, topColor: STEEL_L, skip: 'b' });
      if (q % 2 === 0) B.quad(mats.glow, [cx - 0.62, 1.55, zi + 0.16], [cx + 0.62, 1.55, zi + 0.16], [cx + 0.62, 2.3, zi + 0.16], [cx - 0.62, 2.3, zi + 0.16], { color: q % 4 ? [0.25, 0.55, 0.9] : [0.5, 0.75, 0.6] });
    }
    for (const sx of [-1, 1]) for (let q = 0; q < 2; q++) {
      const tx = (sx < 0 ? xi0 + 0.75 : xi1 - 0.75), tz = F - 2.2 - q * 0.95;
      for (let lv = 0; lv < 4; lv++) B.tube(inner, [tx, 0.04 + lv * 0.36, tz], [tx, 0.37 + lv * 0.36, tz], 0.34, 9, { color: lv < 3 ? (q ? tc : DARK) : RUB });
      B.quad(inner, [tx - 0.34, 1.49, tz + 0.34], [tx + 0.34, 1.49, tz + 0.34], [tx + 0.34, 1.49, tz - 0.34], [tx - 0.34, 1.49, tz - 0.34], { color: RUB });
    }
    B.box(inner, 2.6, 1.0, 0.8, x0, 0.5, F - gd * 0.55, { color: DARK, topColor: STEEL_L, skip: 'b' });
    for (const s of [-0.8, 0, 0.8]) B.quad(mats.glow, [x0 + s - 0.33, 1.08, F - gd * 0.55 + 0.1], [x0 + s + 0.33, 1.08, F - gd * 0.55 + 0.1], [x0 + s + 0.33, 1.5, F - gd * 0.55 - 0.05], [x0 + s - 0.33, 1.5, F - gd * 0.55 - 0.05], { color: [0.35, 0.6, 0.95] });
    // mechanics in team overalls and caps
    const cap = lum(t.color) > 0.6 ? '#22252b' : t.color2 || '#ffffff';
    addPerson(B, inner, 'hips', x0 - 1.1, 0.02, F - gd * 0.55 + 1.0, Math.PI, { suit: t.color, lid: cap });
    addPerson(B, inner, 'idle', x0 + 0.9, 0.02, F - gd * 0.55 + 1.1, Math.PI * 0.9, { suit: t.color, lid: cap });
    addPerson(B, inner, 'stand', xi0 + 2.4, 0.02, F - 1.4, 0.5, { suit: t.color, lid: cap });
    addPerson(B, inner, 'idle', xi1 - 2.6, 0.02, F - 3.0, -0.7, { suit: t.color, lid: cap });
    // boom over the pit box: air lines and a light bar
    B.box(mats.steel, 0.18, 0.18, 4.2, x0, doorH + 0.25, F + 1.9, { color: STEEL });
    B.box(mats.steel, 3.2, 0.12, 0.12, x0, doorH + 0.2, F + 3.9, { color: STEEL });
    B.quad(mats.glow, [x0 - 1.5, doorH + 0.13, F + 3.84], [x0 + 1.5, doorH + 0.13, F + 3.84], [x0 + 1.5, doorH + 0.13, F + 3.96], [x0 - 1.5, doorH + 0.13, F + 3.96], { color: [2, 2, 1.9] });
    for (const s of [-1.3, 1.3]) B.tube(mats.steel, [x0 + s, doorH + 0.2, F + 3.9], [x0 + s, 2.3, F + 3.9], 0.02, 4, { color: DARK });
    // upper floor: balcony posts, a guest or two, roof plant, flag
    B.box(mats.steel, 0.16, 3.5, 0.16, xa, gh + 2.0, F + 0.9, { color: STEEL_L, skip: 'tb' });
    addPerson(B, mats.paint, k % 2 ? 'idle' : 'hips', x0 + ((k * 37) % 9) - 4, gh + 0.3, F + 0.55, 0.2 * ((k % 3) - 1), { suit: SUITS[k % SUITS.length], lid: SUITS[(k + 3) % SUITS.length] });
    if (k % 2 === 0) addPerson(B, mats.paint, 'idle', x0 + ((k * 53) % 7) - 6, gh + 0.3, F + 0.4, 0.3, { suit: SUITS[(k + 2) % SUITS.length], lid: SUITS[(k + 5) % SUITS.length] });
    // Both the Wing and Monza's upper terrace occupy this roof deck.
    if (!wing && !monza && !crossing) {
      B.box(mats.paint, 2.4, 1.2, 1.5, x0 + bay * 0.2, 9.48 + 0.6, -F + 2.2, { color: lin('#b9bdc2'), topColor: lin('#5a5f66'), skip: 'b' });
      B.box(mats.paint, 1.2, 0.7, 1.2, x0 - bay * 0.25, 9.48 + 0.35, -F + 3.5, { color: lin('#a9adb3'), topColor: lin('#4a4f56'), skip: 'b' });
    }
    const flagBase = crossing ? 14.9 : monza ? 14.25 : 9.5, flagZ = monza ? 10.8 : F + 1.3;
    B.tube(mats.steel, [xa, flagBase, flagZ], [xa, flagBase + 3.7, flagZ], 0.05, 5, { color: STEEL_L });
    flags.push({ x: xa, y: flagBase + 3.6, z: flagZ, w: 2.3, h: 1.4, k: monza && k % 2 ? 1 : k });
  }
  // ---- canopy over the garage doors (also the balcony), with a lit soffit edge
  B.box(mats.paint, XL * 2, 0.3, depth + 3.4, 0, gh + 0.15, 1.7, { color: WHITE, botColor: lin('#b7bbc0') });
  B.box(mats.paint, XL * 2, 0.5, 0.12, 0, gh + 0.15, F + 3.42, { color: lin('#2b2f36') });
  B.quad(mats.glow, [-XL, gh - 0.06, F + 2.9], [XL, gh - 0.06, F + 2.9], [XL, gh - 0.06, F + 3.1], [-XL, gh - 0.06, F + 3.1], { color: [1.5, 1.5, 1.4] });
  // ---- hospitality floor: glazing set back behind a balcony with a glass balustrade
  const zg = F - 2.0, uh = 9.3 - gh - 0.3;
  B.box(mats.clad, XL * 2, uh, depth - 2.0, 0, gh + 0.3 + uh / 2, -1.0, { color: CLAD, skip: 'bf' });
  B.quad(mats.glass, [-XL, gh + 0.3, zg], [XL, gh + 0.3, zg], [XL, gh + 0.3 + uh, zg], [-XL, gh + 0.3 + uh, zg], { uv: [0, 0.22, (XL * 2) / 8, 0.985] });
  B.quad(mats.glass, [XL, gh + 1.2, -F - 0.1], [-XL, gh + 1.2, -F - 0.1], [-XL, gh + 2.9, -F - 0.1], [XL, gh + 2.9, -F - 0.1], { uv: [0, 0.3, (XL * 2) / 8, 0.9] });
  B.quad(exteriorGlass, [-XL, gh + 0.32, F + 3.3], [XL, gh + 0.32, F + 3.3], [XL, gh + 1.35, F + 3.3], [-XL, gh + 1.35, F + 3.3], { uv: [0, 0.3, (XL * 2) / 8, 0.75], color: lin('#aab6c2') });
  B.box(mats.steel, XL * 2, 0.07, 0.09, 0, gh + 1.38, F + 3.3, { color: STEEL_L });
  // ---- roof: overhanging slab on the balcony posts, accent fascia
  B.box(mats.paint, XL * 2 + 4, 0.35, depth + 4.6, 0, 9.3 + 0.17, 1.3, { color: WHITE, botColor: lin('#aeb2b7') });
  B.box(mats.paint, XL * 2 + 4.1, 0.2, depth + 4.7, 0, 9.3 + 0.42, 1.3, { color: lin('#c8102e'), skip: 'tb' });
  // seen from the air: a sheeted deck inside a parapet, solar arrays over the bays, a walkway
  B.quad(mats.sheet, [-XL - 1.7, 9.72, F + 3.3], [XL + 1.7, 9.72, F + 3.3], [XL + 1.7, 9.72, -F - 0.7], [-XL - 1.7, 9.72, -F - 0.7], { uv: [0, 0, (XL * 2 + 3.4) / 4, (depth + 4) / 4], color: lin('#c3c7cb') });
  B.box(mats.paint, XL * 2 + 4, 0.5, 0.25, 0, 9.85, F + 3.5, { color: WHITE }); B.box(mats.paint, XL * 2 + 4, 0.5, 0.25, 0, 9.85, -F - 0.9, { color: WHITE });
  for (const sx of [-1, 1]) B.box(mats.paint, 0.25, 0.5, depth + 4.6, sx * (XL + 1.9), 9.85, 1.3, { color: WHITE });
  if (!wing) B.box(mats.paint, XL * 2, 0.06, 1.2, 0, 9.7, -F + 0.4, { color: lin('#7d838a') });
  if (T.id === 'styria') {
    styriaPits(B, mats, XL);
  } else if (crossing) {
    pitGallery(B, mats, XL);
  } else if (monza) {
    monzaPits(B, mats, XL, P);
  } else {
    for (let k = 0; k < nB; k++) {
      const x0 = (P.boxes[k] - (r0 + r1) / 2) * zf;
      for (const dx of [-bay * 0.22, bay * 0.22]) {
        B.box(exteriorGlass, bay * 0.36, 0.08, 4.4, x0 + dx, 10.15, 3.2, { rx: -0.2, uv: 0.4, color: lin('#3b5a8c') });
        B.box(mats.steel, bay * 0.36, 0.5, 0.08, x0 + dx, 9.95, 1.15, { color: STEEL_L });
      }
    }
  }
  // Aerodrome's Wing includes race control and follows the sloping garage apron.
  if (wing) {
    g.rotation.z = side * Math.atan(T.grade[ic]);
    buildWing(B, mats);
  } else if (!monza && !crossing && T.id !== 'styria' && T.id !== 'santerno') {
    const tx = -(len / 2 + 20) * zf;
    if (T.ardennes) {
      // Keep the control tower vertical and sink its foot into its own pad.
      const floor = P.pos((r0 + r1) / 2 - tx, off).h;
      B.setFrame(new THREE.Matrix4().makeRotationZ(-g.rotation.z)
        .setPosition(tx, (floor - g.position.y - tx * Math.sin(g.rotation.z)) / Math.cos(g.rotation.z), 0)
        .multiply(new THREE.Matrix4().makeTranslation(-tx, 0, 0)));
      B.box(mats.conc, 12.2, 1, 12.2, tx, -.38, 0, { color: FLOOR });
    }
    B.box(mats.clad, 11, 20, 11, tx, 10, 0, { color: CLAD, skip: 'b' });
    for (const [nx, nz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { // a glazed stair slot up each face
      const px = tx + nx * 5.62, pz = nz * 5.62;
      const a = [px - nz * 1.6, 1.5, pz + nx * 1.6], b = [px + nz * 1.6, 1.5, pz - nx * 1.6];
      B.quad(mats.glass, a, b, [b[0], 19.3, b[2]], [a[0], 19.3, a[2]], { uv: [0, 0.22, 0.4, 4.6] });
    }
    B.box(mats.paint, 14.6, 0.5, 14.6, tx, 20.05, 0, { color: WHITE });
    B.box(mats.glass, 14, 4.2, 14, tx, 22.4, 0, { uv: 0.125, v0: 0.22, skip: 'tb' });
    B.box(mats.paint, 15.4, 0.45, 15.4, tx, 24.7, 0, { color: WHITE, botColor: lin('#aeb2b7') });
    B.box(mats.paint, 15.5, 0.22, 15.5, tx, 25.0, 0, { color: lin('#c8102e'), skip: 'tb' });
    B.box(mats.paint, 3, 1.6, 3, tx - 2, 25.9, -2, { color: lin('#b9bdc2'), skip: 'b' });
    B.tube(mats.steel, [tx + 3, 25, 2], [tx + 3, 33, 2], 0.09, 6, { color: STEEL_L, r1: 0.03 });
    B.tube(mats.steel, [tx + 1, 25, -3], [tx + 1, 29.5, -3], 0.05, 5, { color: STEEL_L });
    for (const yy of [28, 30, 31.5]) B.box(mats.steel, 1.1, 0.06, 0.06, tx + 3, yy, 2, { color: STEEL_L });
    const pole = new THREE.Vector3(tx + 1, 29.4, -3).applyMatrix4(B.frame);
    flags.push({ x: pole.x, y: pole.y, z: pole.z, w: 2.6, h: 1.6, k: 5 });
  }
  B.flush(g, (mat) => (mat === inner ? { cast: false, receive: false } : mat === fascia ? { cast: false } : venueFlush(mats)(mat)));
  if (P.followApron && !crossing) {
    // The garage floor, uprights and equipment follow the apron. Keep a
    // continuous, level lintel and roof across the bank of garages.
    const o = {};
    for (const mesh of g.children) {
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y >= doorH) continue;
        const r = (r0 + r1) / 2 + zf * pos.getX(i);
        const dh = P.pos(r, off, o).h - g.position.y;
        pos.setY(i, y + dh * (1 - THREE.MathUtils.smoothstep(y, 2.4, doorH)));
      }
      mesh.geometry.computeVertexNormals();
    }
  }
  g.add(flagMesh(flags, mats.flag));
  root.add(g);
  return g;
}

// Pit-wall timing stands: a desk of screens under a canopy in team colours, engineers on stools.
export function buildPitWallStands(root, T, teams, mats) {
  const P = T.pit, side = P.side, B = new Batch(), o = {}, m = new THREE.Matrix4();
  P.boxes.forEach((rb, k) => {
    // Leave the start gantry footing clear on Pit Straight.
    const desk = T.id === 'aerodrome' && Math.abs(rb + 4) < 3 ? rb + 9 : rb + 4;
    P.pos(desk, side * (P.wallD + 1.2), o);
    const th = Math.atan2(T.ty[o.i], T.tx[o.i]) + (side === 1 ? 0 : Math.PI); // +z faces the track
    m.makeRotationY(th).setPosition(o.x, o.h, -o.y);
    if (P.followApron) m.multiply(new THREE.Matrix4().makeRotationZ(side * Math.atan(T.grade[o.i])));
    B.setFrame(m);
    const t = teams[k], tc = lin(t ? t.color : '#555b63'), tc2 = lin(t && t.color2 ? t.color2 : '#ffffff');
    B.box(mats.paint, 3.9, 0.12, 1.9, 0, 0.06, 0, { color: STEEL });                              // plinth
    B.box(mats.paint, 3.6, 0.95, 0.5, 0, 0.6, 0.62, { color: DARK, skip: 'b' });                  // desk
    B.box(mats.paint, 3.6, 0.55, 0.12, 0, 1.36, 0.8, { color: DARK });                            // screen bank
    for (let q = 0; q < 5; q++) B.quad(mats.glow, [0.72 * (q - 2) + 0.31, 1.13, 0.735], [0.72 * (q - 2) - 0.31, 1.13, 0.735], [0.72 * (q - 2) - 0.31, 1.58, 0.735], [0.72 * (q - 2) + 0.31, 1.58, 0.735], { color: q % 2 ? [0.3, 0.6, 1.0] : [0.55, 0.85, 0.6] });
    for (const sx of [-1.8, 1.8]) for (const sz of [-0.75, 0.82]) B.box(mats.steel, 0.07, 2.4, 0.07, sx, 1.26, sz, { color: STEEL_L, skip: 'tb' });
    B.box(mats.paint, 4.0, 0.1, 2.0, 0, 2.5, 0.03, { color: WHITE });                             // canopy
    B.box(mats.paint, 4.02, 0.3, 2.02, 0, 2.32, 0.03, { color: tc, skip: 'tb' });
    B.box(mats.paint, 4.04, 0.05, 2.04, 0, 2.15, 0.03, { color: tc2, skip: 'tb' });
    B.tube(mats.steel, [1.6, 2.55, -0.6], [1.6, 3.9, -0.6], 0.02, 4, { color: STEEL_L });
    const cap = t && lum(t.color) > 0.6 ? '#22252b' : (t && t.color2) || '#ffffff';
    for (const sx of [-1.1, 0, 1.1]) {
      B.tube(mats.steel, [sx, 0.12, -0.12], [sx, 0.62, -0.12], 0.04, 5, { color: STEEL_L });
      B.box(mats.paint, 0.4, 0.07, 0.4, sx, 0.66, -0.12, { color: DARK });
      addPerson(B, mats.paint, 'sit', sx, 0.14, -0.12, 0, { suit: t ? t.color : '#555b63', lid: cap });
    }
  });
  B.setFrame(null);
  B.flush(root, venueFlush(mats));
}

// The paddock behind the pit building, outside the perimeter wall: a paved yard with the teams'
// transporters backed up in a row under awnings, and hospitality units at the tower end.
// Returns the group (or null when the ground there is too hilly to pave).
export function buildPaddock(root, T, mats, height) {
  const P = T.pit, side = P.side, L = T.length, N = T.N;
  const idxAt = (r) => Math.round((((r % L) + L) % L) / T.ds) % N;
  const nB = P.boxes.length, bay = P.boxes[1] - P.boxes[0];
  const r0 = P.boxes[0] - bay / 2, r1 = P.boxes[nB - 1] + bay / 2, len = r1 - r0;
  const ic = idxAt((r0 + r1) / 2), wall = side === 1 ? T.wallL[ic] : T.wallR[ic];
  const depth = 30, off = side * (wall + 1.2 + depth / 2);
  const g = new THREE.Group();
  g.position.set(T.x[ic] + T.nx[ic] * off, T.h[ic] - 0.25, -(T.y[ic] + T.ny[ic] * off));
  g.rotation.y = Math.atan2(T.ty[ic], T.tx[ic]) + (side === 1 ? 0 : Math.PI);
  if (T.id === 'suzuka') {
    g.rotation.z = -Math.atan(T.grade[ic]);
    g.position.y += .35;
    height = null; // terrace parallels the sloping garage block
  }
  g.updateMatrixWorld(true);
  const XL = len / 2 + 14, v = new THREE.Vector3();
  if (height) { // the yard is flat: it sits just above the highest ground under it, on a deep footing
    let hi = -1e9, lo = 1e9;
    for (let a = -1; a <= 1; a += 0.25) for (let b = -1; b <= 1; b += 0.5) {
      v.set(a * XL, 0, b * depth / 2).applyMatrix4(g.matrixWorld);
      const h = height(v.x, v.z);
      if (h == null) return null;
      hi = Math.max(hi, h); lo = Math.min(lo, h);
    }
    const y = Math.max(g.position.y, hi + 0.12);
    if (y - g.position.y > 2.6 || y - lo > 8.5) return null; // too hilly to pave
    g.position.y = y; g.updateMatrixWorld(true);
  }
  const zf = side === 1 ? 1 : -1, B = new Batch(), F = depth / 2;
  const teams = root.userData.apexTeams || [];
  B.box(mats.conc, XL * 2, 9, depth, 0, -4.48, 0, { color: lin('#8f9399'), skip: 'b', uv: 0.2 });
  // perimeter mesh fence on the outside
  for (let x = -XL; x <= XL + 0.1; x += 3) B.box(mats.steel, 0.06, 2.2, 0.06, x, 1.1, -F + 0.2, { color: STEEL_L, skip: 'b' });
  B.box(mats.steel, XL * 2, 0.05, 0.05, 0, 2.2, -F + 0.2, { color: STEEL_L }); B.box(mats.steel, XL * 2, 0.05, 0.05, 0, 1.1, -F + 0.2, { color: STEEL_L });
  for (let k = 0; k < nB; k++) {
    const t = teams[k] || { color: '#444a52', color2: '#cccccc' };
    const x0 = (P.boxes[k] - (r0 + r1) / 2) * zf, tc = lin(t.color), tc2 = lin(t.color2 || '#ffffff');
    const nT = bay > 22 ? 2 : 1;
    for (let q = 0; q < nT; q++) {
      const x = x0 + (nT === 1 ? -2 : (q ? 3.4 : -7.4)), z = 1.5;
      // trailer (rear doors toward the garages), tractor unit beyond it
      B.box(mats.paint, 2.6, 2.9, 13.2, x, 2.6, z, { color: q ? WHITE : tc, botColor: DARK });
      B.box(mats.paint, 2.62, 0.5, 13.22, x, 1.9, z, { color: q ? tc : tc2, skip: 'tb' });
      B.box(mats.paint, 2.2, 0.7, 11.5, x, 0.85, z + 0.4, { color: DARK });
      B.box(mats.paint, 2.5, 2.7, 2.3, x, 2.05, z - 8.0, { color: q ? tc : WHITE, botColor: DARK });
      B.box(mats.glass, 2.3, 0.95, 0.06, x, 2.75, z - 9.17, { uv: 0.03, v0: 0.5, color: lin('#8fa3b5') });
      B.box(mats.paint, 2.3, 0.6, 1.2, x, 0.75, z - 8.0, { color: DARK });
      for (const wz of [z + 5.2, z + 3.9, z + 2.6, z - 6.2, z - 8.6]) B.tube(mats.paint, [x - 1.3, 0.52, wz], [x + 1.3, 0.52, wz], 0.52, 8, { color: RUB });
    }
    // awning and a work area beside the transporter
    const ax = x0 + (nT === 1 ? 2.6 : -2.0);
    B.box(mats.paint, 4.6, 0.12, 9, ax, 3.4, 3.6, { color: WHITE, botColor: tc });
    for (const [sx, sz] of [[-2.2, -4.3], [2.2, -4.3], [-2.2, 4.3], [2.2, 4.3]]) B.box(mats.steel, 0.07, 3.4, 0.07, ax + sx, 1.7, 3.6 + sz, { color: STEEL_L, skip: 'b' });
    B.box(mats.paint, 1.6, 0.9, 0.8, ax - 0.8, 0.45, 5.5, { color: tc }); B.box(mats.paint, 1.2, 1.3, 0.7, ax + 1.2, 0.65, 2.2, { color: DARK });
    for (let lv = 0; lv < 3; lv++) B.tube(mats.paint, [ax + 1.3, 0.02 + lv * 0.36, 6.8], [ax + 1.3, 0.36 + lv * 0.36, 6.8], 0.34, 8, { color: RUB });
    addPerson(B, mats.paint, k % 2 ? 'idle' : 'hips', ax - 0.2, 0.02, 4.2, 1.0 + k, { suit: t.color, lid: t.color2 || '#ffffff' });
    if (k % 3 === 0) addPerson(B, mats.paint, 'idle', ax + 0.6, 0.02, 9.6, 2.6, { suit: SUITS[k % SUITS.length], lid: SUITS[(k + 2) % SUITS.length] });
  }
  // hospitality units at the tower end: two storeys of glass under a coloured roof
  for (let q = 0; q < 3; q++) {
    const x = (-(len / 2) - 7.5) * zf, z = -F + 5 + q * 9.2;
    B.box(mats.clad, 11, 6.4, 7.6, x, 3.2, z, { color: WHITE, skip: 'b' });
    B.quad(mats.glass, [x - 5.2, 0.4, z + 3.92], [x + 5.2, 0.4, z + 3.92], [x + 5.2, 2.9, z + 3.92], [x - 5.2, 2.9, z + 3.92], { uv: [0, 0.22, 1.3, 0.985] });
    B.quad(mats.glass, [x - 5.2, 3.5, z + 3.92], [x + 5.2, 3.5, z + 3.92], [x + 5.2, 6.0, z + 3.92], [x - 5.2, 6.0, z + 3.92], { uv: [0.25, 0.22, 1.55, 0.985] });
    B.box(mats.paint, 11.4, 0.2, 8.0, x, 6.5, z, { color: lin(['#c8102e', '#1f4a8c', '#2b2f36'][q]) });
    B.box(mats.steel, 11, 0.05, 0.05, x, 7.55, z + 3.7, { color: STEEL_L });
  }
  B.flush(g, venueFlush(mats));
  root.add(g);
  return g;
}
