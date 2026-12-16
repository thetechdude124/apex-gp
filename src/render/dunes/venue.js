// Buildings in the circuit's local frame (+y on the pit straight).
// Stands face local -Z. The first row is at z=0.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { buildStand, getVenue, venueFlush } from '../grandstand.js';
import { lattice, trussZ } from '../furniture.js';
import { floodlights } from './lighting.js';
import { rng, canvasTex, cnv } from '../scenery_textures.js';

const pearl = lin('#eae8df'), steel = lin('#adb3b8'), dark = lin('#333943'), red = lin('#be1732');
const tau = Math.PI * 2;

// Each bay has its own collar and a flared tensile membrane. The perimeter
// hangs between the corner anchors, the radial seams rise to a vented cap.
function sails(g, mats, bays, span, front, back, eave, rise, base) {
  const B = new Batch({ uv: false }), step = span / bays, middle = (front + back) / 2;
  for (let i = 0; i < bays; i++) {
    const cx = (i + 0.5) * step - span / 2;
    const mast = [cx, eave + rise, middle];
    const corners = [[-1, front], [1, front], [1, back], [-1, back], [-1, front]];
    for (let j = 0; j < 4; j++) {
      const [xa, za] = corners[j], [xb, zb] = corners[j + 1];
      const point = (u, v) => {
        const f = 0.055 + 0.945 * v;
        const y = eave + rise * (1 - v) ** 2.55 - 1.6 * v * Math.sin(Math.PI * u);
        return [cx + (xa + (xb - xa) * u) * step / 2 * f, y, middle + (za + (zb - za) * u - middle) * f];
      };
      for (let col = 0; col < 6; col++) {
        const a = col / 6, b = (col + 1) / 6;
        for (let row = 0; row < 5; row++) {
          const u = row / 5, v = (row + 1) / 5;
          B.quad(mats.sail, point(a, u), point(b, u), point(b, v), point(a, v),
            { color: col % 2 ? pearl : lin('#f4f0e9') });
          if (col === 0) B.beam(mats.steel, point(a, u), point(a, v), 0.075, { color: steel });
        }
        if (j % 2 === 0) B.beam(mats.paint, point(a, 1), point(b, 1), 0.16, { color: pearl });
      }
    }
    B.box(mats.paint, step * 0.064, 0.28, (back - front) * 0.064, ...mast, { color: pearl });
    B.tube(mats.steel, mast, [cx, mast[1] + 2.7, middle], 0.092, 6, { color: steel, r1: 0.04 });
    for (const z of [front, back]) {
      B.beam(mats.steel, [cx, mast[1] + 2.5, middle], [cx, eave - 1.6, z], 0.045, { color: steel });
    }
    B.box(mats.glow, 3.1, 0.14, 0.22, cx, eave - 1.85, front + 0.7, { color: [2, 1.85, 1.6] });
  }
  for (let k = 0; k <= bays; k++) {
    const x = k * step - span / 2;
    B.tube(mats.paint, [x, base, back - 1], [x, eave + 3, back - 1], 0.26, 8, { color: pearl, r1: 0.14 });
    const tip = [x, eave, front];
    B.beam(mats.paint, tip, [x, eave, back], 0.19, { color: pearl });
    B.beam(mats.steel, tip, [x, eave + 2.9, back - 1], 0.065, { color: steel });
    B.beam(mats.paint, [x, eave - 3.8, back - 1], [x, eave, middle], 0.21, { color: pearl });
  }
  B.flush(g, venueFlush(mats));
}

function tower(root, mats, night) {
  const g = new THREE.Group(), B = new Batch({ uv: false });
  g.name = 'Sakhir Tower';
  g.position.set(57, 1.6, -158);
  // Mullions divide each glazed storey. Warm suites break up the cooler
  // reflections. Continuous projecting balconies carry the red light strips.
  const R = rng(412);
  const glazing = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.46, roughness: 0.17 });
  const pt = (r, y, a) => [r * Math.cos(a), y, r * Math.sin(a)];
  const ring = (mat, r1, y1, r2, y2, color) => {
    for (let k = 0; k < 64; k++) {
      const a = tau * k / 64, b = tau * (k + 1) / 64;
      B.quad(mat, pt(r1, y1, b), pt(r1, y1, a), pt(r2, y2, a), pt(r2, y2, b), { color });
    }
  };
  ring(mats.paint, 15, -5, 15, 4, pearl);
  for (let floor = 0; floor < 8; floor++) {
    const y = 3.9 + floor * 4.32, r = 11.9 + floor * 0.54;
    ring(mats.paint, r, y, r + 2.35, y + 0.52, steel);
    ring(mats.paint, r + 2.35, y + 0.52, r + 2.35, y + 1.02, pearl);
    ring(mats.paint, r + 2.35, y + 1.02, r, y + 1.02, dark);
    ring(mats.glow, r + 2.38, y + 0.53, r + 2.38, y + 0.87, night ? [1.65, 0.003, 0.018] : red);
    if (night) ring(mats.glow, r + 2.14, y + 1.78, r + 2.14, y + 1.9, [1.5, 0.005, 0.019]);
    ring(mats.steel, r + 2.12, y + 1.9, r + 2.12, y + 2, steel);
    for (let k = 0; k < 64; k++) {
      const a = tau * k / 64, b = tau * (k + 1) / 64;
      const warm = night && R() < 0.63;
      const color = warm ? [0.37 + R() * 0.24, 0.19 + R() * 0.13, 0.12] : lin(R() < 0.5 ? '#385064' : '#4b667b');
      B.quad(warm ? mats.glow : glazing, pt(r, y + 1, b), pt(r, y + 1, a), pt(r + 0.55, y + 4.36, a), pt(r + 0.55, y + 4.36, b), { color });
      B.beam(mats.steel, pt(r, y + 1, a), pt(r + 0.55, y + 4.38, a), 0.12, { color: dark });
      if (k % 2 === 0) B.beam(mats.paint, pt(r + 2.12, y + 1, a), pt(r + 2.12, y + 2, a), 0.06, { color: steel });
    }
  }
  ring(mats.paint, 16, 38.4, 20.5, 39.1, pearl);
  ring(mats.paint, 20.5, 39.1, 20.5, 40, pearl);
  ring(mats.sail, 20.5, 40, 0.5, 42.7, pearl);
  for (let k = 0; k < 16; k++) {
    const a = k * tau / 16;
    B.beam(mats.paint, pt(14.5, 3.4, a), pt(18.7, 39, a), 0.33, { color: pearl });
    B.beam(mats.steel, pt(19.4, 40, a), [0, 45.3, 0], 0.094, { color: steel });
    B.tube(mats.paint, pt(19.4, 40, a), pt(19.4, 42.4, a), 0.11, 5, { color: pearl });
  }
  B.tube(mats.steel, [0, 39, 0], [0, 57, 0], 0.26, 7, { color: pearl, r1: 0.09 });
  B.box(mats.glow, 0.29, 0.35, 0.29, 0, 57, 0, { color: [6, 0.01, 0.01] });
  B.flush(g, venueFlush(mats));
  const [c, ctx] = cnv(512, 300);
  ctx.fillStyle = '#ca1532'; ctx.fillRect(0, 0, 512, 300);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(0, 0);
  for (let k = 0; k < 5; k++) {
    ctx.lineTo(123, 60 * k); ctx.lineTo(214, 60 * k + 30); ctx.lineTo(123, 60 * k + 60);
  }
  ctx.lineTo(0, 300); ctx.fill();
  const cloth = new THREE.PlaneGeometry(6.4, 3.8, 20, 3), pos = cloth.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k) + 3.2;
    pos.setXYZ(k, x, pos.getY(k) - x * 0.09, Math.sin(x * 1.9) * x * 0.12);
  }
  const flag = new THREE.Mesh(cloth, new THREE.MeshBasicMaterial({ map: canvasTex(c), side: THREE.DoubleSide }));
  flag.position.y = 54.3; flag.rotation.y = 0.74; g.add(flag);
  root.add(g);
}

// Trackside bridge frames span from behind one catch fence to the other.
function bridge(root, T, mats, s, ad) {
  const i = Math.round(s / T.ds), a = -T.wallL[i] - 2.5, b = T.wallR[i] + 2.5;
  const g = new THREE.Group(), B = new Batch();
  g.position.set(T.x[i], T.h[i], -T.y[i]);
  g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);
  for (const z of [a, b]) {
    B.box(mats.conc, 2.4, 4, 2.4, 0, -1, z, { color: steel });
    lattice(B, mats.steel, 0, z, 1.6, 1, 8.4, steel, 1.9);
  }
  trussZ(B, mats.steel, 0, 1.6, 6.15, 8.55, a, b, dark, 2.4);
  const repeat = Math.max(1, Math.round((b - a) / 19));
  B.quad(ad, [-0.92, 6.1, a - 1], [-0.92, 6.1, b + 1], [-0.92, 8.65, b + 1], [-0.92, 8.65, a - 1], { uv: [0, 0, repeat, 1] });
  B.quad(ad, [0.92, 6.1, b + 1], [0.92, 6.1, a - 1], [0.92, 8.65, a - 1], [0.92, 8.65, b + 1], { uv: [0, 0, repeat, 1] });
  for (let z = a + 3; z < b; z += 5) B.box(mats.glow, 0.3, 0.08, 1.6, 0, 6.07, z, { color: [2, 2, 1.95] });
  B.flush(g, venueFlush(mats));
  root.add(g);
}

export function buildVenue(root, T, { night, heightAt, surfaces, grid, finish }) {
  const venue = getVenue(root), mats = venue.mats;
  mats.sail = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.82,
    emissive: night ? 0x69645d : 0x25231f });
  if (night) {
    mats.glass.emissive.setHex(0x88705a);
    mats.glass.emissiveMap = mats.glass.map;
    mats.crowd.emissive.setHex(0x93897f); mats.crowd.emissiveMap = mats.crowd.map;
  }
  const clear = [{ x: 57, y: 158, r: 26 }];
  tower(root, mats, night);
  const stands = [
    // Front centre x, y, ground, yaw, bays, rows
    ['Main', -20, -61, 2.1, -90, 15, 26],
    ['Turn 1', -64, 472, 0.7, -83, 7, 20],
    ['University', 87, 662, 1.2, 174, 9, 18],
    ['Oasis', 142, 281, 3, -94, 6, 17],
    ['Telecom', 144, -23, 3.6, -90, 10, 21],
    ['Victory', 35, -730, 3, 4, 7, 17],
  ];
  for (const [name, x, y, h, yaw, bays, rows] of stands) {
    const len = bays * 22;
    const g = buildStand(mats, { len, rows, y0: 2.2, rowD: 0.8, covered: false, customRoof: true,
      foot: 7, accent: '#a21331', seed: rows, fill: rows > 20 ? 0.98 : 0.86 });
    g.name = name + ' Grandstand';
    g.userData.apexStand = { len };
    g.position.set(x, h, -y);
    g.rotation.y = yaw * Math.PI / 180;
    sails(g, mats, bays, len, -3.5, rows * 0.8 + 2, 8.5 + rows * 0.48, 7.7, 0);
    root.add(g);
    for (let dx = -len / 2; dx <= len / 2; dx += 14) {
      const pt = new THREE.Vector3(dx, 0, 10).applyEuler(g.rotation).add(g.position);
      clear.push({ x: pt.x, y: -pt.z, r: 18 });
    }
  }

  const roof = new THREE.Group();
  roof.name = 'Pit terrace';
  roof.rotation.y = Math.PI / 2;
  roof.position.set(21.5, T.h[0], 110);
  sails(roof, mats, 15, 322, -2.4, 18.4, 15.7, 6.25, 9.6);
  root.add(roof);
  const signs = root.userData.panelMaps.map(map => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.6 }));
  const bridges = [318, 1070, 2330, 3020, 4450, 5048];
  bridges.forEach((s, i) => bridge(root, T, mats, s, signs[i % 2]));

  floodlights(root, T, mats, night, heightAt, clear, bridges, { venue, surfaces, grid, finish });
  return clear;
}
