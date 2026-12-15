import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import { boardNumber } from './textures.js';
import { camberY } from './ribbons.js';
import { venueFlush } from './grandstand.js';
import { cnv, canvasTex } from './scenery_textures.js';

const charcoal = lin('#283132'), concrete = lin('#c7c4b8');

function wideBoard(n, branded) {
  const [canvas, g] = cnv(640, 400);
  g.fillStyle = '#fafaf8'; g.fillRect(0, 0, 640, 400);
  g.strokeStyle = '#151619'; g.lineWidth = 14; g.strokeRect(0, 0, 640, 400);
  g.fillStyle = '#151619'; g.textAlign = 'center';
  if (!branded) {
    g.font = '900 380px Arial';
    g.fillText(n, 320, 332, 570);
    return canvasTex(canvas);
  }
  g.font = '900 290px Arial';
  g.fillText(n, 320, 244, 585);
  g.fillRect(0, 268, 640, 5);
  g.font = 'italic 900 74px Arial';
  g.fillText('TYREX', 320, 361, 576);
  return canvasTex(canvas);
}

export function buildBrakingBoards(root, T, m, night) {
  const B = new Batch(), faces = new Map();
  // Larger numerals and a reflective white face stay legible under the trees.
  const wide = !!T.ardennes;
  function place(s, side, n, setback, branded = false) {
    const key = branded ? 'B' + n : n;
    if (!faces.has(key)) {
      const map = branded || wide ? wideBoard(n, branded) : boardNumber(String(n));
      const face = new THREE.MeshStandardMaterial({ map, vertexColors: true });
      if (night || wide) {
        face.emissiveMap = map;
        face.emissive.setHex(night ? 0xaaaaa4 : 0x707070);
      }
      faces.set(key, face);
    }
    const i = Math.round(s / T.ds), wall = side === 1 ? T.wallL[i] : T.wallR[i];
    const width = T.halfWidth?.[i] ?? T.width / 2;
    const d = side * Math.min(width + setback, wall - 1.2);
    // On the linked bends the driver approaches from around the previous corner.
    const o = T.pit.pos(s, d), approach = T.pit.pos(s - 40, 0);
    const yaw = Math.atan2(approach.x - o.x, o.y - approach.y);
    // Ardennes pit.pos already includes the bank. Its gravel beds are recessed.
    const lift = T.ardennes ? T.contactHeight(T, i, 0, d) : camberY(T, i, d);
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(o.x, o.h + lift, -o.y));
    const w = branded ? 1.28 : wide ? 1 : .76, h = branded ? .8 : wide ? .72 : .64;
    for (const x of [-w * .63, w * .63]) B.box(m.steel, .06, 1.3, .06, x, .5, -.09, { color: concrete });
    B.box(m.paint, 2*w, 2*h, .09, 0, 1.4, -.045, { color: charcoal, skip: 'f' });
    B.quad(faces.get(key), [-w, 1.4-h, 0], [w, 1.4-h, 0], [w, 1.4+h, 0], [-w, 1.4+h, 0]);
  }
  for (const { at, side, max, setback = 4, bridgestone } of T.def.brakingBoards) {
    for (let n = 50; n <= max; n += 50) place(at - n, side, n, setback);
    for (const n of bridgestone ?? []) place(at - n, -side, n, 5.5, true);
  }
  B.flush(root, venueFlush(m));
}
