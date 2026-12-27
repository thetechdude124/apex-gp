import * as THREE from 'three';
import { Batch, lin } from './batch.js';

// Each row is one numbered entry board. Along the bend, repeat just its chevrons.
function signAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 512;
  const g = canvas.getContext('2d'), yellow = '#ffcc09', black = '#11151b';
  g.font = '900 128px Arial, sans-serif';
  g.textAlign = 'center';
  for (let n = 1; n <= 4; n++) {
    g.fillStyle = black;
    g.fillRect(0, 0, 384, 128);
    g.fillStyle = yellow;
    g.fillText(String(n), 64, 109);
    g.fillRect(132, 4, 248, 120);
    g.strokeStyle = black;
    g.lineWidth = 32;
    for (const x of [172, 278]) {
      g.beginPath();
      g.moveTo(x, 17); g.lineTo(x + 48, 64); g.lineTo(x, 111);
      g.stroke();
    }
    g.translate(0, 128);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function buildMeadowSigns(root, T) {
  const batch = new Batch(), frame = new THREE.Matrix4();
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .4 });
  const face = new THREE.MeshBasicMaterial({ map: signAtlas(), toneMapped: false });
  const post = lin('#79838a'), backing = lin('#222932');
  T.def.turns.forEach((start, turn) => {
    for (let k = 0; k < 5; k++) {
      const s = start + k * T.def.arcLength / 5;
      // Above the 4.25 m catch fence, with both supports behind the outside wall.
      const wall = T.wallL[Math.round(s / T.ds) % T.N];
      const p = T.pit.pos(s, wall + 2.8), driver = T.pit.pos(s - 90, 0);
      const yaw = Math.atan2(driver.x - p.x, p.y - driver.y);
      batch.setFrame(frame.makeRotationY(yaw).setPosition(p.x, p.h + 4.5, -p.y));
      const h = k ? 2 : 3, w = k ? 2 : 4.5;
      for (const x of [-w / 2, w / 2]) batch.box(steel, .16, 8, .16, x, -2, -.22, { color: post });
      batch.box(steel, 2 * w, h, .14, 0, h / 2, -.07, { color: backing, skip: 'f' });
      const uv = [k ? 1 / 3 : 0, (3 - turn) / 4, 1, (4 - turn) / 4];
      batch.quad(face, [-w, 0, 0], [w, 0, 0], [w, h, 0], [-w, h, 0], { uv });
    }
  });
  batch.flush(root, mat => ({ cast: mat === steel, receive: mat === steel }));
}
