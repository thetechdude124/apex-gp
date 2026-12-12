// The road and everything around it stay on the original seven-metre grid.
// Outside the venue, retain every fourth sample on each axis. The same
// coordinates are shared by adjacent cells, including the transition rows.
function terrainAxis(lo, hi, spacing, margin) {
  const n = Math.ceil((hi - lo) / spacing);
  const band = Math.max(0, Math.floor((margin - 220) / (4 * spacing))) * 4;
  const axis = [];
  for (let i = 0; i <= n; i++) {
    const edge = Math.min(i, n - i);
    if (edge >= band || edge % 4 === 0) axis.push(lo + spacing * i);
  }
  return axis;
}

function coordinate(axis, value) {
  let i = 0, j = axis.length - 1;
  while (j - i > 1) {
    const mid = (i + j) >> 1;
    if (axis[mid] <= value) i = mid;
    else j = mid;
  }
  return i + (value - axis[i]) / (axis[j] - axis[i]);
}

// Use the same grid for the rendered hills, distant tree roots and trackside
// props. World Z is negative circuit Y. Each quad splits along its b–c edge.
export function terrainGrid(x0, x1, y0, y1, spacing, margin) {
  const x = terrainAxis(x0, x1, spacing, margin);
  const y = terrainAxis(y0, y1, spacing, margin);
  const sampler = positions => (wx, wz) => {
    const fx = coordinate(x, wx), fy = coordinate(y, -wz);
    const i = Math.floor(fx), j = Math.floor(fy);
    if (i < 0 || j < 0 || i >= x.length - 1 || j >= y.length - 1) return null;
    const a = (j * x.length + i) * 3 + 1, c = a + x.length * 3;
    const u = fx - i, v = fy - j;
    const bH = positions[a + 3], cH = positions[c];
    if (u + v <= 1) return (1 - u - v) * positions[a] + u * bH + v * cH;
    return (u + v - 1) * positions[c + 3] + (1 - u) * cH + (1 - v) * bH;
  };
  return { x, y, sampler };
}

// Hallberg runs anticlockwise, with the infield on the left. Preserve the
// tree line near every stretch of road, including the inside of the hairpin.
// Beyond it, leave the central meadow open. On the outside keep the valley
// skyline, particularly the wooded ridge above T8. Use the existing rotation
// for a ragged edge without changing the random stream of later placements.
export function keepTree({ dist, lat, h }, rotation) {
  const variation = rotation / Math.PI;
  if (lat > 0) return dist <= 120 + variation * 25;
  return dist <= 180 + variation * 100 || h > (dist - 160) * .11 + variation * 14;
}

export const bridgeMetres = 2392;

// Lap distance and side (+1 left). The pit roof and the main stand carry
// their own lamps between the two rows of free-standing masts.
export const mainPosts = [
  [-284, -1], [-232, -1], [112, -1], [158, -1], [204, -1],
  [244, 1], [282, -1], [320, 1], [358, -1], [396, 1], [440, -1], [476, 1], [510, -1],
];
export const forestPosts = [
  [1950, -1], [2060, 1], [2170, -1], [2290, 1], [2496, -1], [2570, 1],
  [2640, -1], [2710, -1], [2860, -1],
];

// Keep the whole main straight lit. Beyond it the light falls off between
// fixtures and reaches zero in the woods, even as the lap wraps at the grid.
export function roadLight(T, s) {
  const pool = (centre, radius, halfWidth = 0) => {
    const d = Math.abs(T.pit.rel(s - centre)) - halfWidth;
    if (d <= 0) return 1;
    if (d >= radius) return 0;
    return .5 + .5 * Math.cos(Math.PI * d / radius);
  };
  let light = 3.35 * pool(110, 72, 390);
  for (const [m] of mainPosts) light += .95 * pool(m, 38);
  for (const box of T.pit.boxes) light += .62 * pool(box, 30);
  for (const { m, len } of T.def.stands) {
    const d = T.pit.rel(s - m);
    const strength = m < 0 ? .65 : 1.72;
    light += pool(m, 50, len / 2 - 12) * (strength + .16 * Math.cos(d * Math.PI / 18));
  }
  for (const [m] of forestPosts) light += .95 * pool(m, 78);
  light += 2.1 * pool(bridgeMetres, 60);
  light += .62 * pool(2740, 94, 90);
  return light;
}
