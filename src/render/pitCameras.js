import * as THREE from 'three';

// ---- the tyre change, watched from the pit lane
// Everything is measured from the car, not from the circuit beside it: Daytona's pit road runs
// straight while the tri-oval bends away, so the circuit's own sideways direction points up to
// 20 degrees off and the framing used to change from one garage to the next.
const AHEAD = 6.6, ASIDE = 5, HEIGHT = 2.3;
const END = Math.atan2(ASIDE, AHEAD), REACH = Math.hypot(AHEAD, ASIDE);

export class PitStopView {
  constructor() { this.on = false; }

  // side: +1 when the open lane is on the car's left. from: where the camera is as the shot begins.
  begin(car, yaw, side, from) {
    this.on = true; this.side = side; this.k = 0;
    const dx = from.x - car.x, dz = from.z - car.z;
    this.r0 = Math.hypot(dx, dz); this.h0 = from.y - car.y;
    // A chase camera swings round to the front on the lane side. A camera on the car would have to
    // come out through the bodywork, and one beside the circuit would fly across it: those cut.
    if (this.r0 < 4 || this.r0 > 14) this.k = 1;
    const left = -dx * Math.sin(yaw) - dz * Math.cos(yaw), ahead = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    let a = Math.atan2(left * side, ahead);
    if (a < -Math.PI / 2) a += 2 * Math.PI; // (just past the tail on the garage side: still go round by the lane)
    this.a0 = a;
  }

  place(car, yaw, dt, out) {
    this.k += (1 - this.k) * (1 - Math.exp(-dt * 3.2));
    const k = this.k, a = (this.a0 + (END - this.a0) * k) * this.side;
    const r = this.k === 1 ? REACH : this.r0 + (REACH - this.r0) * k * k; // (stays near the car while alongside: the pit wall is not far)
    const h = this.k === 1 ? HEIGHT : this.h0 + (HEIGHT - this.h0) * k;
    const c = yaw + a;
    return out.set(car.x + Math.cos(c) * r, car.y + h, car.z - Math.sin(c) * r);
  }
}

// ---- trackside cameras for a pit road that leaves the circuit
// Daytona's is up to 73 m from the racing line, out of sight of the cameras on the oval's outer wall.
export function pitRoadCameras(T, spacing = 75) {
  const P = T.pit, shots = [], n = Math.ceil((P.nose1 - P.nose0) / spacing);
  for (let k = 0; k < n; k++) {
    const from = P.nose0 + (P.nose1 - P.nose0) * k / n, end = P.nose0 + (P.nose1 - P.nose0) * (k + 1) / n;
    // just inside the wall on the circuit's side, looking back up the lane at the car coming
    const a = P.lanePos(from + .84 * (end - from), -3.3);
    shots.push({ end, p: new THREE.Vector3(a.x, a.h + 3.9, -a.y) });
  }
  return e => {
    const r = e.pit ? e.pit.r : P.rel(e.idx * T.ds);
    if (r < P.nose0 || r >= P.nose1) return null;
    // a replay keeps the car's distance from the centre line but not its progress through the pits
    if (!e.pit && !e.replayPit && e.d * P.side <= P.dividerAt(r)) return null;
    return shots.find(s => r < s.end);
  };
}
