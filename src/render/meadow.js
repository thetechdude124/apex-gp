import * as THREE from 'three';
import { Batch, lin } from './batch.js';

// One row per numbered turn board and one for the two braking gantries.
function signAtlas(turns) {
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 128 * (turns.length + 1);
  const g = canvas.getContext('2d'), yellow = '#ffcc09', black = '#11151b';
  g.font = '900 128px Arial, sans-serif';
  g.textAlign = 'center';
  turns.forEach(({ left }, i) => {
    g.fillStyle = black;
    g.fillRect(0, 0, 384, 128);
    g.fillStyle = yellow;
    g.fillText(String(i + 1), 64, 109);
    g.fillRect(132, 4, 248, 120);
    g.strokeStyle = black;
    g.lineWidth = 32;
    const dx = left ? -24 : 24;
    for (const x of [202, 310]) {
      g.beginPath();
      g.moveTo(x - dx, 17); g.lineTo(x + dx, 64); g.lineTo(x - dx, 111);
      g.stroke();
    }
    g.translate(0, 128);
  });
  g.fillStyle = '#cf1422';
  g.fillRect(0, 0, 384, 128);
  g.fillStyle = '#fff';
  g.font = '900 106px Arial, sans-serif';
  g.fillText('BRAKE', 192, 102, 352);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function buildMeadowSigns(root, T) {
  const { turns } = T.def, rows = turns.length + 1;
  const batch = new Batch(), frame = new THREE.Matrix4();
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .4 });
  const face = new THREE.MeshBasicMaterial({ map: signAtlas(turns), toneMapped: false });
  const post = lin('#79838a'), backing = lin('#222932');
  function faceDriver(s, offset, height, lookBack) {
    const p = T.pit.pos(s, offset), driver = T.pit.pos(s - lookBack, 0);
    const yaw = Math.atan2(driver.x - p.x, p.y - driver.y);
    batch.setFrame(frame.makeRotationY(yaw).setPosition(p.x, p.h + height, -p.y));
  }
  function panel(row, x, w, h, arrows = false) {
    const uv = [arrows ? 1 / 3 : 0, 1 - (row + 1) / rows, 1, 1 - row / rows];
    batch.quad(face, [x - w, 0, 0], [x + w, 0, 0], [x + w, h, 0], [x - w, h, 0], { uv });
  }
  turns.forEach(({ start, end, left, brakeAt }, turn) => {
    if (brakeAt != null) {
      // Put the brake marker directly in the driver's sight line. The
      // supports stand beyond the fences so the runoff stays clear.
      faceDriver(brakeAt, 0, 6, 5);
      const i = Math.round(brakeAt / T.ds);
      const span = Math.max(T.wallL[i], T.wallR[i]) + 2;
      batch.box(steel, 2 * span, 1.6, 1.2, 0, 1.5, -.8, { color: post });
      batch.box(steel, 32, 3, .2, 0, 1.5, -.1, { color: backing, skip: 'f' });
      for (const side of [-1, 1]) {
        batch.box(steel, 1, 9, 1.2, side * (span - .5), -3, -.8, { color: post });
        panel(turn, side * 11.5, 4.5, 3);
      }
      panel(turns.length, 0, 7, 3);
    }
    const count = Math.max(3, Math.ceil((end - start) / 60));
    for (let k = 0; k < count; k++) {
      const s = start + k * (end - start) / count;
      // Repeat just the chevrons above the outside catch fence.
      const wall = (left ? T.wallR : T.wallL)[Math.round(s / T.ds)];
      faceDriver(s, (left ? -1 : 1) * (wall + 2.8), 4.5, 90);
      const h = k ? 2 : 3, w = k ? 2 : 4.5;
      for (const x of [-w / 2, w / 2]) batch.box(steel, .16, 8, .16, x, -2, -.22, { color: post });
      batch.box(steel, 2 * w, h, .14, 0, h / 2, -.07, { color: backing, skip: 'f' });
      panel(turn, 0, w, h, k > 0);
    }
  });
  batch.flush(root, mat => ({ cast: mat === steel, receive: mat === steel }));
}
