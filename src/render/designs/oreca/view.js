// The wheel is inside a much narrower canopy than a GT dashboard. Keep
// the right display in the shot on 4:3 and 16:10 screens. Respect zoom.
export const seatPitch = -7.8;
export function seatFov(vertical, aspect) {
  const fit = Math.min(1.25, Math.max(1, 1.66 / aspect));
  return Math.atan(Math.tan(vertical*Math.PI/360)*fit)*360/Math.PI;
}

// Chassis accelerations are already low-pass filtered by the simulation.
// The harness takes the load at 10 mm and limits braking pitch to 0.55°.
export function seatMotion(local, body) {
  const fore=Math.min(.010,Math.max(-.007,-body.axS*.00037));
  const side=Math.min(.011,Math.max(-.011,body.ayS*.00041));
  local.x+=fore;
  local.z+=side;
  local.y-=.22*Math.abs(fore)+.12*Math.abs(side);
  return seatPitch - fore*55;
}
