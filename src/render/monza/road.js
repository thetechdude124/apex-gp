import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { camberY } from '../ribbons.js';
import { sampleFan } from '../../sim/santerno_surface.js';
import { buildProfiledRoad } from '../santerno/road.js';
import { buildMonzaPerimeter } from './perimeter.js';

const chalk = lin('#efeee3'), red = lin('#d52532'), orange = lin('#ff631b'), black = lin('#26252b');

// Metres along the incoming straight and outwards towards the escape
// road. Leave a car-width gap on alternate sides of the foam markers.
const escapes = [
  { side: 1, approach: 580,
    path: [[47, 6], [59, 8], [76, -4], [93, 4], [110, -7], [126, -8]],
    gates: [[59, 4, 1], [76, 0, -1], [93, 0, 1], [110, -3, -1]] },
  { side: -1, approach: 1790,
    path: [[52, 6], [61, 5], [77, -8], [95, -16], [115, -25], [138, -36]],
    gates: [[61, 1, 1], [77, -4, -1], [95, -20, 1], [115, -21, -1]] },
];

function bollard(B, mat, x, y, z) {
  B.box(mat, .33, .045, .33, x, y, z, { color: black });
  for (let j = 0; j < 5; j++) {
    B.tube(mat, [x, y + j * .185, z], [x, y + (j + 1) * .185, z],
      .084, 8, { color: j % 2 ? chalk : orange });
  }
}

function escapeRoads(root, T) {
  const B = new Batch({ uv: false });
  const foam = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72 });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .63,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  for (const { side, approach, gates, path } of escapes) {
    const i = Math.round(approach / T.ds), { fan } = T.edges[side];
    const start = fan.findIndex(Boolean), surface = {};
    // Frame x runs down the approach. A normal offset from the circuit
    // would double back on itself here, so sample the actual paved fan.
    const point = (u, v) => {
      const d = v * side;
      const x = T.x[i] + u * T.tx[i] + d * T.nx[i], y = T.y[i] + u * T.ty[i] + d * T.ny[i];
      if (!sampleFan(fan, start, x, y, surface)) throw Error('Monza marker outside escape road ' + [u, v]);
      return [u, surface.h, -d];
    };
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i]))
      .setPosition(T.x[i], 0, -T.y[i]));

    for (let j = 1; j < path.length; j++) {
      const [a, b] = path[j - 1], [c, d] = path[j];
      const n = Math.round(Math.hypot(c - a, d - b) / 3);
      const at = (k, offset) => point(a + (c - a) * k / n, b + (d - b) * k / n + offset);
      for (let k = 0; k < n; k++) {
        B.quad(paint, at(k, -.11), at(k, .11), at(k + .52, .11), at(k + .52, -.11),
          { color: chalk, normal: [0, 1, 0] });
      }
    }

    for (const [u, v, dir] of gates) {
      bollard(B, foam, ...point(u, v));
      for (let k = 0; k < 5; k++) {
        const [x, y, z] = point(u, v - dir * (.85 + k * 1.24));
        B.box(foam, .41, .76, 1.18, x, y + .37, z, { color: red });
        B.box(foam, .43, .075, 1.19, x, y + .71, z, { color: chalk });
        const arrow = (h, shift) => [x - .209, y + h, z - dir * side * shift];
        for (const h of [.09, .64]) {
          B.quad(paint, arrow(h, -.42), arrow(h, .05), arrow(.365, .43), arrow(.365, -.04),
            { color: chalk, normal: [-1, 0, 0] });
        }
      }
    }
  }

  B.setFrame(null);
  for (const [s, side] of [[622, -1], [660, 1], [1834, 1], [1872, -1], [3643, 1], [3832, 1]]) {
    const i = Math.round(s / T.ds), d = side * (T.halfWidth[i] + 2.42);
    bollard(B, foam, T.x[i] + d * T.nx[i], T.h[i] + camberY(T, i, d), -T.y[i] - d * T.ny[i]);
  }
  B.flush(root, m => ({ cast: m === foam }));
}

export function buildMonzaRoad(root, T, asp, track, sc) {
  const mats = buildProfiledRoad(root, T, asp, track, sc, {
    flag: [4870, 4945, 5020], stops: [622, 1834, 2240, 2566, 3643, 4870],
  });
  escapeRoads(root, T);
  buildMonzaPerimeter(root, T);
  return mats;
}
