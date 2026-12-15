export function markHallbergApron(P, line, bar, yellow, green) {
  const { edge, inside, outside, bays } = P.apron;
  const apronStart = P.bypass ? P.e1 : P.e0;
  line(apronStart, P.lim0, outside, .22);
  line(P.lim0, P.lim1, outside, .22, yellow);
  line(P.lim1, P.x1, outside, .22);
  let start = apronStart, finish = P.x1;
  while (start < P.e1 && inside(start + 1) === edge) start++;
  while (finish > P.x0 && inside(finish - 1) === edge) finish--;
  line(start, finish, inside, .22);

  // Size each diagonal at its lane-side endpoint. Leave a clear border
  // against both lines, including at the narrow tips of the two triangles.
  for (const [nose, dir] of [[P.nose0, -1], [P.nose1, 1]]) {
    for (let r = nose + dir * 5; r > start && r < finish; r += dir * 4.5) {
      const width = inside(r) - edge - .9;
      if (width < .8) break;
      const end = r + dir * width * .65;
      line(Math.min(r, end), Math.max(r, end), s => edge + .45 + width * (end - s) / (end - r), .58);
    }
  }

  // Protected walkways run from the end garages to the signal posts.
  const d = P.laneD + P.laneHalf;
  for (const [a, b] of [[P.lim0, P.boxes[0] - 13], [P.boxes.at(-1) + 13, P.lim1]]) {
    line(a, b, d + 1.44, 1.92, green, -.003);
    line(a, b, d + 2.5, .14);
    for (let r = a + .5; r < b - 2; r += 3) line(r, r + 1.25, s => d + .58 + (s - r) * 1.38, .24);
    bar(a, d + .43, d + 2.56, .16);
    bar(b - .16, d + .43, d + 2.56, .16);
  }

  // Leave the hatched space beside each response van clear for loading.
  for (const { r, d } of bays) {
    line(r - 4.5, r + 4.5, d - 1.8, .14, yellow);
    line(r - 4.5, r + 4.5, d + 1.8, .14, yellow);
    line(r - 4.5, r + 4.5, d + 3.8, .14, yellow);
    for (const a of [r - 4.5, r + 4.36]) bar(a, d - 1.86, d + 3.86, .14, yellow);
    for (let a = r - 4; a < r + 3; a += 1.3) line(a, a + 1, s => d + 2 + (s - a) * 1.6, .2, yellow);
  }
}
