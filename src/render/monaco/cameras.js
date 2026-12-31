import * as THREE from 'three';
import { project } from '../../sim/trackgen.js';
import { tunnel } from './tunnel.js';

function pitStation(T, e) {
  const r = T.pit.rel(e.idx * T.ds);
  if (r < T.pit.e0 || r >= T.pit.x1) return null;
  // A replay stores the car's lateral offset but no bypass progress.
  return e.pit || e.replayPit || e.bypassU != null || e.exitLane || e.d < -T.wallR[e.idx] ? r : null;
}

// The fixed telephoto positions used on open circuits are behind the
// façades here. Use pole cameras just inside the fencing. End each shot
// before the line of sight cuts across a kerb or through a building.
export function streetCameras(T) {
  const shots = [];
  for (let from = 0; from < T.N;) {
    let end = Math.min(from + Math.round(125 / T.ds), T.N);
    let arc = 0;
    for (let j = from; j < end; j++) {
      arc += Math.abs(T.kappa[j]) * T.ds;
      if (arc >= 1.18) end = j + 1;
    }
    // Long, shallow bends can conceal a car even with little change in
    // heading. Limit the departure of the road from the straight chord.
    while (end > from + 4) {
      let miss = 0;
      for (let k = from + 1; k < end - 1; k++) {
        const f = (k - from) / (end - from - 1);
        const dx = T.x[k] - T.x[from] - f * (T.x[end - 1] - T.x[from]);
        const dy = T.y[k] - T.y[from] - f * (T.y[end - 1] - T.y[from]);
        miss = Math.max(miss, Math.abs(dx * T.nx[k] + dy * T.ny[k]));
      }
      if (miss < 3.2) break;
      end -= 2;
    }
    let turn = 0;
    for (let j = from; j < end; j++) turn += T.kappa[j] * T.ds;
    const i = from + Math.floor(.84 * (end - from)), s = i * T.ds;
    const sign = Math.abs(turn) > .085 ? -Math.sign(turn) : (shots.length % 2 ? 1 : -1);
    const d = sign * Math.min(4, (sign > 0 ? T.wallL[i] : T.wallR[i]) - .88);
    const h = s > tunnel.entry - 70 && s < tunnel.exit + 70 ? 3.4 : 3.9 + (shots.length % 3) * .36;
    const p = new THREE.Vector3(T.x[i] + T.nx[i] * d, T.h[i] + h, -(T.y[i] + T.ny[i] * d));
    shots.push({ from, end, i, p });
    from = end;
  }
  // The garages block the normal race cameras. Place separate cameras
  // above the fast lane and the two independently aligned approach roads.
  const P = T.pit;
  let from = P.e0;
  const pit = [-360, -340, -306, -255, -214, -145, -78, -14, 46, 108, 177, 206, 229, P.x1]
    .map(end => {
      const r = from + .8 * (end - from);
      const a = P.lanePos(r, r > P.lim0 && r < P.lim1 ? 1.9 : 0);
      from = end;
      return { end, p: new THREE.Vector3(a.x, a.h + 3.7, -a.y) };
    });
  return e => {
    const r = pitStation(T, e);
    return r == null ? shots.find(s => e.idx < s.end) : pit.find(s => r < s.end);
  };
}

// A chase or grid orbit camera can swing into a façade at the hairpin.
// Keep the lens just inside the rails, without moving the car or its aim.
export function keepStreetView(T, e, p) {
  if (pitStation(T, e) != null) return;
  const road = project(T, p.x, -p.z, e.idx);
  T.projectRunoff?.(road, { X: p.x, Y: -p.z });
  if (road.barrier && road.d * road.barrier.side > 0) {
    for (let pass = 0; pass < 2; pass++) {
      const hit = road.barrier.contact({ X: p.x, Y: -p.z, psi: 0 }, .78, 0);
      if (!hit) break;
      p.x -= hit.nx * hit.pen;
      p.z += hit.ny * hit.pen;
    }
    return;
  }
  const shift = THREE.MathUtils.clamp(road.d, .78 - road.wallR, road.wallL - .78) - road.d;
  p.x += shift * road.nx;
  p.z -= shift * road.ny;
}
