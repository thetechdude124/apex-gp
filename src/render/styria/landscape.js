// Terrarium terrain tiles, 200 m reference grid from (-1400, 1400) south
// towards the Mur valley. Suppress tree/building heights on the race apron.
// https://registry.opendata.aws/terrain-tiles/
const heights = [
  [255,258,310,285,214,242,301,288,248,150,88,57,30,28],
  [211,200,255,190,196,169,200,177,174,136,86,63,27,25],
  [152,141,174,151,123,92,103,96,110,101,81,59,24,23],
  [85,79,77,76,73,66,72,67,79,63,63,54,26,20],
  [54,61,56,46,41,41,39,37,65,36,47,54,49,17],
  [37,34,67,55,26,24,20,21,34,18,44,52,46,44],
  [44,24,29,74,26,14,9,7,14,10,27,51,43,39],
  [46,26,16,28,37,17,2,0,1,16,38,50,41,37],
  [11,15,11,7,15,13,3,-4,-3,22,20,40,36,35],
  [-1,1,4,3,0,-4,-6,-7,-8,-7,3,9,27,32],
  [0,0,0,0,-3,-6,-8,-9,-10,-11,-12,-10,-5,6],
  [-1,-1,-3,-3,-4,-8,-7,-11,-12,-12,-13,-12,-15,-13],
  [-1,-1,-4,-5,-5,-8,-10,-11,-13,-13,-14,-15,-15,-14],
];

export function hills(x, y, noise) {
  const u = Math.max(0, Math.min(13, (x + 1400) / 200));
  const v = Math.max(0, Math.min(12, (1400 - y) / 200));
  const i = Math.min(12, Math.floor(u)), j = Math.min(11, Math.floor(v));
  const row = a => a[i] + (a[i + 1] - a[i]) * (u - i);
  const z = row(heights[j]) * (1 - v + j) + row(heights[j + 1]) * (v - j);
  return z + (noise - 0.45) * Math.max(4, z * 0.16);
}

// A terrain cell can straddle both arms of Turn 3. Its nearest road sample
// can be several metres higher than the lower gravel bed. Constrain the
// four vertices beneath each cross-section to clear the lower surface.
export function cutTerrain(T, positions, stride, spacing) {
  const buried = new Uint8Array(positions.length / 3);
  for (let i = 0; i < T.N; i++) {
    const bank = Math.sin(T.camber[i]), limit = T.halfWidth[i] + 2.5;
    for (let d = -T.wallR[i]; d < T.wallL[i] + 2; d += 2) {
      const offset = Math.min(d, T.wallL[i]);
      const col = Math.floor((T.x[i] + T.nx[i] * offset - positions[0]) / spacing);
      const row = Math.floor((T.y[i] + T.ny[i] * offset + positions[2]) / spacing);
      const h = T.h[i] + bank * Math.max(-limit, Math.min(offset, limit)) - 0.26;
      buried[row * stride + col] = 1;
      for (const k of [row * stride + col, (row + 1) * stride + col]) {
        const a = 3 * k + 1;
        positions[a] = Math.min(h, positions[a]);
        positions[a + 3] = Math.min(h, positions[a + 3]);
      }
    }
  }
  // A sampled cell is under the continuous road and shoulders unless a
  // wall crosses it. Keep every cell along either boundary, plus one ring
  // for the normals of the exposed terrain. Cover the full segment between
  // stations, including the long spans across the outsides of hairpins.
  for (const side of [1, -1]) {
    const wall = side > 0 ? T.wallL : T.wallR;
    let prevX, prevY;
    for (let r = 0; r <= T.N; r++) {
      const i = r % T.N, d = side * wall[i];
      const x = Math.floor((T.x[i] + T.nx[i] * d - positions[0]) / spacing);
      const y = Math.floor((T.y[i] + T.ny[i] * d + positions[2]) / spacing);
      if (r) for (let j = Math.min(y, prevY) - 1; j <= Math.max(y, prevY) + 1; j++) {
        buried.fill(0, j * stride + Math.min(x, prevX) - 1, j * stride + Math.max(x, prevX) + 2);
      }
      prevX = x; prevY = y;
    }
  }
  return buried;
}

// Leave the north-facing views over the meadows, driving centre and the
// bull open. Thicker stands of spruce on the west bank, behind the Turn 9
// bridge and tight against both sides of the straight leading up to it.
export function woodland(x, y) {
  // Clear the T4, T9 and T10 terraces and the pit-entry island.
  if (x > 51 && x < 128 && y > 532 && y < 691) return false;
  if (x > 438 && x < 495 && y > 77 && y < 369) return false;
  if (x > 225 && x < 405 && y > 50 && y < 283) return false;
  const edge = 11 * Math.sin(x * 0.039 + y * 0.026) + 7 * Math.sin(y * 0.079 - x * 0.04);
  return y > 906 + edge || x < -963 + edge
    || (y > -140 && y < 640 && x < -517 - 0.65 * y + edge)
    || (x > 477 + edge && y > -350)
    || (x > 175 && y < 0.48 * x - 96 + edge && y > -230)
    || (x > 20 && x < 350 && y > 395 - 0.45 * x + edge && y < 364)
    || (x > 14 && x < 360 && y > 392 && y < 572 + edge)
    || (x > 85 && x < 178 + edge && y > 551 && y < 900);
}

// Early summer race afternoon. In the scene +z is south and -x is west.
export function afternoon(day) {
  return {
    ...day, elev: 58, az: -37, sun: 4.15, hemi: 0.67, cover: 0.27, soft: 0.08,
    fogD: 0.00043, fog: [0.53, 0.65, 0.79], zen: [0.064, 0.208, 0.49],
    hor: [0.54, 0.69, 0.85], mount: [0.13, 0.22, 0.29], mountLit: [0.24, 0.32, 0.32],
  };
}
