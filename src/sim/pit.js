// Geometry and braking references shared by the simulation, pit markings and HUD.
// r runs along the pit route, lat increases away from the main straight.
import { G, brakingDecel, tyreGrip } from './physics.js';

export const TURN_IN = 28;
export const BOX_CUE = TURN_IN + 6; // give the driver time to tap before the arrows bend
export const BOX_LENGTH = 2.2; // allowable error either side of the centre, metres
export const BOX_WIDTH = 1.35;
export const JUMP_WAIT = 1.5;
export const SERVICE_TIME = 2.15;
export const ASSIST_MARGIN = .35;
export const ASSIST_DECEL = 11;

// Use the same rounding tolerance for the dashboard and the limiter.
export function overPitLimit(P, speed) {
  return speed > P.speed + 1e-6;
}

export const turnIn = P => P.turnIn ?? TURN_IN;

export function boxOffset(P, distance) {
  const u = Math.max(0, 1 - Math.abs(distance) / turnIn(P));
  return (P.boxD - P.laneD) * u * u * (3 - 2 * u);
}

// A deliberate key towards the garage follows the same curve as the blue
// arrows. Steer away to take back the wheel. The driver still has to brake.
export function manualBoxInput(P, e, input) {
  const p = e.pit, b = e.body, db = p.box - p.r;
  const side = P.boxSide ?? P.side, cue = turnIn(P) + 6;
  if (!p.stop || p.serviced || input.keySteer == null || input.keySteer === -side ||
      db > cue || db < -BOX_LENGTH || b.gear < 1 || b.vx < 0) p.align = false;
  else if (input.keySteer === side && db > BOX_LENGTH) p.align = true;
  if (!p.align) return input;

  // Aim a few metres ahead, continuing straight through the yellow mark
  // so the car finishes parallel to the garages. Only steer via the tyres.
  const ahead = Math.max(4, Math.min(.55 * p.v, db * .65));
  const target = P.lanePos(p.r + ahead, boxOffset(P, Math.max(0, db - ahead)));
  const dx = target.x - b.X, dy = target.y - b.Y;
  const curvature = 2 * (dy * Math.cos(b.psi) - dx * Math.sin(b.psi)) / (dx * dx + dy * dy);
  const steer = Math.atan(curvature * b.p.L) / b.p.steerMax;

  // Feather a well-timed press until the last half metre, allowing a
  // little distance for engine braking. The original timing still counts.
  let brake = input.brake;
  if (brake > 0 && p.v > 2 && db > .5 && p.brakeError > -1 && p.brakeError < 4) {
    const decel = p.v * p.v / (2 * (db + .5));
    brake = Math.min(brake, decel * b.p.mass / b.p.brakeForce);
  }
  return { ...input, steer, brake };
}

// Estimate full braking with downforce at the mean squared speed. Allow for
// keyboard pedal travel and the grip being used to turn into the box.
export function brakingDistance(e, target = 0) {
  const b = e.body, car = b.p, v = b.speed();
  if (v <= target) return 0;
  const grip = b.gripMul * tyreGrip(b.tyreWear);
  const decel = brakingDecel(car, grip, v, target) + G * e.grade;
  return (v * v - target * target) / (2 * Math.max(3, decel)) + .045 * v;
}

// Full braking at one speed (brakingDistance is this, averaged over a stop).
export function brakingAt(e, v) {
  const b = e.body;
  return Math.max(3, brakingDecel(b.p, b.gripMul * tyreGrip(b.tyreWear), v, v) + G * e.grade);
}

export function boxBrakeDistance(e) {
  const p = e.pit;
  if (p?.assisted) return p.v * p.v / (2 * ASSIST_DECEL);
  return p?.brakeDistance ?? e.entryBrake?.brakeDistance ?? brakingDistance(e);
}

// The last bend on a separate entry road can be tighter than the main
// circuit. Look ahead in actual road metres, independent of lap station.
export function bypassBraking(e, road) {
  const v = e.body.speed(), step = road.len / road.M;
  const grip = e.body.p.mu * e.body.gripMul * tyreGrip(e.body.tyreWear);
  const start = e.bypassU * road.M;
  const end = Math.min(road.M, start + (brakingDistance(e) + 7) / step);
  for (let i = Math.max(1, Math.round(start)); i < end; i += 2) {
    const k = Math.abs(road.tx[i-1] * road.ty[i+1] - road.ty[i-1] * road.tx[i+1]) / (2 * step);
    if (k * v * v <= .8 * grip * G) continue;
    const target = Math.sqrt(.8 * grip * G / k);
    if ((i - start) * step < 1.15 * brakingDistance(e, target) + 4) return true;
  }
  return false;
}

// On an unrestricted lane the first garage can require braking before
// the entry stripe. Keep the original reference even if the driver corrects.
export function boxBrake(e, input, remaining) {
  if ((input.rawBrake ?? input.brake ?? 0) <= .1 || e.body.speed() <= 1) return null;
  const brakeDistance = brakingDistance(e), brakeError = remaining - brakeDistance;
  return brakeError < 25 ? { brakeDistance, brakeError } : null;
}

// Ardennes has a separate hairpin along the pit road. The previous station
// keeps the search on the correct leg even where the two roads nearly touch.
export function pitProjection(P, b, r) {
  const a = {}, f = {};
  let dx, dy, scale;
  for (let i = 0; i < 5; i++) {
    P.lanePos(r, 0, a);
    P.lanePos(r + .5, 0, f);
    dx = f.x - a.x;
    dy = f.y - a.y;
    scale = Math.max(.05, Math.hypot(dx, dy));
    const step = ((b.X - a.x) * dx + (b.Y - a.y) * dy) * .5 / (scale * scale);
    if (Math.abs(step) < .0001 || i === 4) break;
    r += step;
  }
  const nx = -dy / scale, ny = dx / scale;
  const offset = ((b.X - a.x) * nx + (b.Y - a.y) * ny) * P.side;
  const h = !P.exitPath ? P.lanePos(r, offset).h : a.h;
  return { r, lat: P.lat(r) + offset, nx, ny, h, grade: (f.h - a.h) / scale, psi: Math.atan2(dy, dx) };
}

export function boxError(P, p) {
  // Small dead bands leave room for substep and pedal resolution. A
  // correction after an overshoot still costs the original braking error.
  const along = Math.max(0, Math.abs(p.box - p.r) - .25);
  const across = Math.max(0, Math.abs((P.boxAt?.(p.r) ?? P.boxD) - p.lat) - .2);
  const timing = Math.max(0, Math.abs(p.brakeError ?? 0) - 1);
  return Math.min(3, along * .55 + across * .85 + Math.min(1.25, timing * .12));
}
