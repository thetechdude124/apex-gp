import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { tunnel } from './tunnel.js';

// The lamps are evenly spaced in road metres so the road shader can
// draw their pools of light without allocating a hundred point lights.
export const spacing = 33.37;

export function streetlights(root, T, night) {
  const B = new Batch();
  const iron = new THREE.MeshLambertMaterial({ vertexColors: true });
  const lens = new THREE.MeshBasicMaterial({ color: night ? 0xffe3b4 : 0xced4d6, toneMapped: false });
  lens.userData.floodlamp = true;
  const enamel = lin(0x404549), grey = lin(0x7f8488);
  for (let s = spacing / 2; s < T.length; s += spacing) {
    if (s >= tunnel.entry - 4 && s <= tunnel.exit + 4) continue;
    if (s >= 1370 && s <= 1400) continue; // overhead lighting at Portier
    // Put the mast across the street where a side road opens up. At
    // Sainte Dévote the opposite side carries pit traffic, so put the
    // pair just before and after the mouth, behind its two returns.
    let i = Math.round(s / T.ds), side = 1, at = s;
    const bay = T.escapes.find(b => b.side === 1 && i >= b.start && i <= b.end);
    if (bay) {
      if (T.pit.entryGap[i]) {
        i = i - bay.start < bay.end - i ? bay.start - 2 : bay.end + 2;
        at = i * T.ds;
      } else side = -1;
    }
    const d = side * (T.edges[side].wall[i] + .64);
    const yaw = Math.atan2(T.ty[i], T.tx[i]) + (side < 0 ? Math.PI : 0);
    const p = T.pit.pos(at, d);
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, p.h, -p.y));
    B.tube(iron, [0, -2, 0], [0, 8.3, 0], .124, 6, { r1: .074, color: grey });
    B.tube(iron, [0, -.5, 0], [0, 1.3, 0], .17, 6, { color: enamel });
    B.beam(iron, [0, 7.53, 0], [0, 8.75, 1.45], .085, { color: grey });
    B.beam(iron, [0, 8.21, 0], [0, 9.04, 2.3], .115, { color: grey });
    B.box(iron, .52, .23, 1.14, 0, 9.04, 2.73, { color: enamel });
    B.box(lens, .455, .066, 1.04, 0, 8.9, 2.73);
  }
  B.flush(root, m => ({ cast: m === iron, receive: m === iron }));
}
