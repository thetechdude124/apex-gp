import { project } from './trackgen.js';

// A stepped heading on a 31° slope would visibly pitch the cockpit at
// every sample. Interpolate the tangent on the same segment as the pose.
export function roadHeading(T, e) {
  if (e.bypassU != null || (e.exitLane && T.pit.projectExit)) return Math.atan2(e.pr.ty, e.pr.tx);
  const i = e.idx;
  if (!T.bankHeight) return Math.atan2(T.ty[i], T.tx[i]);
  const j = (i + 1) % T.N, f = e.frac;
  return Math.atan2(T.ty[i] + (T.ty[j] - T.ty[i]) * f, T.tx[i] + (T.tx[j] - T.tx[i]) * f);
}

// High banks pivot about the apron. At a bank transition the outer lane
// climbs faster than the centre line and the apron can stay level.
export function bankPose(T, pr, out = pr) {
  const { i, f, d } = pr, j = (i + 1) % T.N;
  // Span the same 1.6 m as Race.axleSurface. Straddling the double
  // yellow lines puts one tyre on the bank and the other on the apron.
  const al = T.bankHeight(i, d + .8), ar = T.bankHeight(i, d - .8);
  const bl = T.bankHeight(j, d + .8), br = T.bankHeight(j, d - .8);
  const a = T.h[i] + (al + ar) / 2, b = T.h[j] + (bl + br) / 2;
  out.h = a + (b - a) * f;
  out.camber = Math.atan(((1 - f) * (al - ar) + f * (bl - br)) / 1.6);
  out.grade = (b - a) / (T.ds * Math.max(.25, 1 - d * T.kappa[i]));
  return out;
}

// Rotate the road gradient into the car's heading. Three's YZX rotation
// pitches the chassis before roll, shortening the roll lever by cos(pitch).
export function carTilt(grade, camber, headingError) {
  const c = Math.cos(headingError), s = Math.sin(headingError), slope = Math.tan(camber);
  const rise = c * grade + s * slope;
  return { grade: rise, camber: Math.atan((c * slope - s * grade) / Math.sqrt(1 + rise * rise)) };
}

// Local and online trial traces carry a position and yaw but no road index.
export function ghostTilt(T, x, y, yaw) {
  let hint, best = Infinity;
  T.hash.query(x, y, 35, i => {
    const dist = (T.x[i] - x) ** 2 + (T.y[i] - y) ** 2;
    if (dist < best) { hint = i; best = dist; }
  });
  if (hint == null) return { camber: 0, grade: 0 };
  const p = bankPose(T, project(T, x, y, hint));
  return carTilt(p.grade, p.camber, yaw - Math.atan2(p.ty, p.tx));
}
