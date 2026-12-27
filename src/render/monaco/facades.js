// Apartments along Boulevard Albert Ier, the port and the slopes of Beausoleil.
// Six bays by five floors. Night maps pick out individual rooms behind
// the curtains, balusters, rails and shutters.
import * as THREE from 'three';
import { cnv, canvasTex, rng } from '../scenery_textures.js';

function elevation(style, night) {
  const [sheet, c] = cnv(768, 640), [light, g] = night ? cnv(768, 640) : [];
  const R = rng(936 + 405 * style);
  const old = style === 0, modern = style === 1, office = style === 3;
  const glass = ['#364851', '#455c68', '#4f6470', '#2d3944', '#67808d', '#76898d'];
  function rect(x, y, w, h, colour, lit = '#000') {
    c.fillStyle = colour; c.fillRect(x, y, w, h);
    if (night) { g.fillStyle = lit; g.fillRect(x, y, w, h); }
  }
  for (let i = 0; i < 5; i++) {
    c.save(); c.translate(0, i * 128);
    if (night) { g.save(); g.translate(0, i * 128); }
    const grad = c.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#847e75'); grad.addColorStop(.11, '#d2ccc0');
    grad.addColorStop(.62, '#fffaf2'); grad.addColorStop(1, '#d9d4c9');
    rect(0, 0, 768, 128, grad);
    for (let k = 0; k < 6; k++) {
      const x = 128 * k, u = old ? 38 : modern ? 7 : office ? 5 : 23;
      const w = 128 - 2 * u, y = old ? 26 : office ? 15 : 19, h = office ? 75 : 94;
      const x0 = x + u;
      rect(x0 - 6, y - 5, w + 13, h + 10, old ? '#fff9ef' : '#b3aaa0');
      rect(x0 - 2, y - 1, w + 5, h + 3, '#403e3b');
      const n = old ? 2 : 3, lamp = R() < (office ? .26 : .39);
      const hue = ['#ffc575', '#ffda98', '#f1e1c9', '#c0d7ed'][Math.floor(R() * 4)];
      for (let j = 0; j < n; j++) {
        const a = x0 + w * j / n, b = w / n;
        const tint = glass[Math.floor(R() * glass.length)];
        const lit = lamp && R() < .83 ? hue : '#000';
        rect(a + 1, y + 2, b - 2, h - 3, tint, lit);
        rect(a + 1, y + 2, b - 2, h * .31, '#08111c45', '#0003');
        rect(a + 2, y + h * .55, b - 3, h * .44, '#12121a75', '#0005');
        if (R() < .55) {
          const drape = b * (.16 + R() * .62);
          rect(a + 2, y + 2, drape, h - 3, '#e1dbcb99', '#0006');
          for (let z = 2; z < drape; z += 4) rect(a + z, y + 2, 1, h - 3, '#48414252', '#0004');
        }
        rect(a, y, 2, h, old ? '#eee8d7' : '#abaea8');
      }
      if (R() < .33) {
        const bottom = 3 + R() * 80;
        rect(x0, y, w, bottom, '#c7c7c0');
        for (let j = 0; j < bottom; j += 3) rect(x0, y + j, w, 1, '#9a948a');
      }
      if (old) {
        for (const a of [x + 10, x + 96]) {
          rect(a, 25, 22, 89, '#606e69');
          for (let q = 30; q < 110; q += 4) rect(a + 2, q, 18, 2, '#374844');
        }
        rect(x + 28, 13, 72, 6, '#b5a899');
        rect(x + 26, 10, 76, 5, '#fffbf4');
        rect(x0, y + 26, w, 2, '#fffdfa');
      }
      if (!office) {
        rect(x, 86, 128, 31, modern ? '#65828e77' : '#36394229', '#0006');
        for (let j = 0; j < 128; j += modern ? 42 : 7) rect(x + j, 85, 2, 32, '#4d5358');
        rect(x, 84, 128, 3, '#3b4046');
        rect(x, 83, 128, 1, '#ede6cf');
      }
      rect(x, 117, 128, 11, '#ede8db');
      rect(x, 125, 128, 3, '#92897d');
    }
    c.restore(); if (night) g.restore();
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: canvasTex(sheet, { repeat: true }), roughness: .68 });
  if (night) {
    mat.emissiveMap = canvasTex(light, { repeat: true });
    mat.emissive.setHex(0xffefd6); mat.emissiveIntensity = .84;
  }
  return mat;
}

export function apartments(night) {
  return [0, 1, 2, 3].map(style => elevation(style, night));
}
