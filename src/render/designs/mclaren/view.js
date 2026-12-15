// Match the eye position and sightline in the showroom and the race.
// Retain the normal cockpit FOV on widescreens. Open it on narrower
// windows to keep the left glass and RIGHT CAM in the same frame.
export const pitch = -9.75;
export function cockpitFov(aspect, degrees = 68) {
  const wide = 16 / 9;
  if (aspect >= wide) return degrees;
  const half = degrees * Math.PI / 360;
  return Math.min(110, Math.atan(Math.tan(half) * wide / aspect) * 360 / Math.PI);
}
