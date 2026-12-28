import { project } from '../sim/trackgen.js';

// The three seconds before the lights: the camera swings round the player's car, coming in from
// 13.5 m to 9 m. The arc used to start at a fixed compass bearing, so which side of the car it
// showed, and whether it began behind the catch fence or inside the next car, depended on which
// way each circuit's grid happened to point. Now it is chosen for the grid slot: 24 starting angles,
// both ways round, scored on staying between the walls, on a clear view past the other cars, on the
// light and on showing the front of the car.
export const FLYBY = 3;
const SWEEP = .55; // radians a second
const MARGIN = 1.3; // metres kept from a wall or fence
const LOOK = .5; // height of the aim point above the car's origin
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// t: seconds left. Angles are measured from the car's nose, anticlockwise from above.
function pose(T, e, car, yaw, shot, t, out) {
  const a = yaw + shot.end + shot.dir * SWEEP * t, r = 9 + t * 1.5;
  let x = car.x + Math.cos(a) * r, z = car.z - Math.sin(a) * r;
  const p = project(T, x, -z, e.idx);
  let left = p.wallL, right = p.wallR;
  // the pit wall and its fence stand nearer than the limit some circuits give their pit side
  const P = T.pit, rel = P?.rel(p.s);
  if (P && rel > P.nose0 && rel < P.nose1) {
    const face = P.trackFaceAt?.(rel) ?? P.dividerAt?.(rel) ?? P.wallD;
    if (face != null) { if (P.side > 0) left = Math.min(left, face); else right = Math.min(right, face); }
  }
  const d = Math.max(MARGIN - right, Math.min(left - MARGIN, p.d)), shift = d - p.d;
  x += shift * p.nx; z -= shift * p.ny;
  const h = 2.2 + t * .5, road = T.h[p.i] + (T.bankHeight?.(p.i, d) ?? 0);
  out.x = x; out.z = z; out.y = Math.max(car.y + h, road + .8 * h);
  out.shift = Math.abs(shift);
  return out;
}

const _p = {};
export function planFlyby(T, e, car, yaw, others, sun) {
  let best = null;
  const near = others.filter(o => Math.hypot(o.x - car.x, o.z - car.z) < 45);
  const sunYaw = sun && Math.hypot(sun.x, sun.z) > .05 ? Math.atan2(-sun.z, sun.x) : null;
  for (let k = 0; k < 24; k++) for (const dir of [1, -1]) {
    const shot = { end: k * Math.PI / 12, dir };
    let cost = 0;
    for (let t = 0; t <= FLYBY; t += .5) {
      pose(T, e, car, yaw, shot, t, _p);
      const dx = car.x - _p.x, dz = car.z - _p.z, len = Math.hypot(dx, dz);
      cost += _p.shift * _p.shift * .5 + Math.max(0, 6 - len) ** 2;
      for (const o of near) {
        const ox = o.x - _p.x, oz = o.z - _p.z, along = (ox * dx + oz * dz) / len, off = Math.abs(ox * dz - oz * dx) / len;
        const dist = Math.hypot(ox, oz);
        if (dist < 8) cost += (8 - dist) * 3;                    // a rival filling the foreground
        if (along > 0 && along < len - 2 && off < 3) cost += (3 - off) * 3; // or standing in front of the player's car
      }
      const from = Math.atan2(_p.z - car.z, _p.x - car.x) * -1; // bearing of the camera from the car
      if (sunYaw != null) cost += .8 * (1 - Math.cos(wrap(from - sunYaw)));
      cost += .5 * (1 - Math.cos(wrap(from - yaw)));
    }
    if (!best || cost < best.cost - 1e-6) best = { ...shot, cost };
  }
  return best;
}

export function flybyCamera(T, e, car, yaw, shot, t, camera) {
  pose(T, e, car, yaw, shot, t, _p);
  camera.position.set(_p.x, _p.y, _p.z);
  camera.up.set(0, 1, 0);
  camera.lookAt(car.x, car.y + LOOK, car.z);
}
