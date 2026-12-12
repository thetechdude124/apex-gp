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
