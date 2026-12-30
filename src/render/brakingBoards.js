import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import { boardNumber } from './textures.js';
import { camberY } from './ribbons.js';
import { venueFlush } from './grandstand.js';

const charcoal = lin('#283132'), concrete = lin('#c7c4b8');

export function buildBrakingBoards(root, T, m, night) {
  const B = new Batch(), faces = new Map();
  const w = .76, h = .64;
  function place(s, side, n, setback) {
    if (!faces.has(n)) {
      const map = boardNumber(String(n));
      const face = new THREE.MeshStandardMaterial({ map, vertexColors: true });
      // Keep the white face legible in the shade under the trees.
      if (night || T.ardennes || T.id === 'monza' || T.id === 'suzuka') {
        face.emissiveMap = map;
        face.emissive.setHex(night ? 0xaaaaa4 : 0x707070);
      }
      faces.set(n, face);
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
    for (const x of [-w * .63, w * .63]) B.box(m.steel, .06, 1.3, .06, x, .5, -.09, { color: concrete });
    B.box(m.paint, 2*w, 2*h, .09, 0, 1.4, -.045, { color: charcoal, skip: 'f' });
    B.quad(faces.get(n), [-w, 1.4-h, 0], [w, 1.4-h, 0], [w, 1.4+h, 0], [-w, 1.4+h, 0]);
  }
  for (const { at, side, max, setback = 4 } of T.def.brakingBoards) {
    for (let n = 50; n <= max; n += 50) place(at - n, side, n, setback);
  }
  B.flush(root, venueFlush(m));
}
