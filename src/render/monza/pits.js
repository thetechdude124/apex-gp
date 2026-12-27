import * as THREE from 'three';
import { lin } from '../batch.js';

// The same offsets place the tyre tracks, grass edge, guidance and paint.
// Offsets are positive to the right, distances increase towards Rettifilo.
export function markMonzaLane(T, line, bar, yellow) {
  const P = T.pit;
  const width = r => {
    const u = ((T.length + r) % T.length) / T.ds, i = Math.floor(u);
    const w = T.halfWidth;
    return w[i] + (w[(i + 1) % T.N] - w[i]) * (u - i);
  };
  const outer = r => P.outerLine(r, width(r));
  const inner = r => P.lat(r) - P.laneHalf;
  const edge = r => width(r) - .1;
  const left = inner(0), right = outer(0);
  line(P.e0, P.lim0, outer, .22);
  line(P.lim0, P.lim1, right, .2, yellow);
  line(P.lim1, P.x1, outer, .22);
  bar(P.lim0, left, right, .6);
  bar(P.lim1, left, right, .95, new THREE.Color(0x1ce080));

  let split = P.e0;
  while (split < P.nose0 && inner(split) < edge(split)) split++;
  line(split, P.mergeStart, inner, .22);
  for (let r = P.mergeStart + 3; r < P.x1 - 8; r += 8) line(r, r + 4, edge, .2);

  // Sweep the hatch marks away from each exposed end of the concrete.
  for (const [nose, direction] of [[P.nose0, -1], [P.nose1, 1]]) {
    for (let r = nose + 6 * direction; r > split && r < P.mergeStart; r += 5 * direction) {
      const span = inner(r) - edge(r) - .85;
      if (span < .9) break;
      const end = r + direction * span * .64;
      const d = s => inner(s) - .42 - (inner(s) - edge(s) - .85) * (s - r) / (end - r);
      line(Math.min(r, end), Math.max(r, end), d, .52);
    }
  }
  for (const tip of [P.nose0 - 34, P.nose0 + 22, P.lim0 - 36, P.lim1 + 24, P.nose1 + 28, P.mergeStart - 12]) {
    line(tip - 6, tip, P.lat, .34);
    for (const k of [-1, 1]) line(tip - 2.6, tip, r => P.lat(r) + k * (tip - r) * .39, .39);
  }

  // Keep clear of the emergency access at both ends of the garages.
  const flag = [0x008651, 0xf8f5eb, 0xd0233a].map(c => new THREE.Color(c));
  for (const [a, b] of [[P.lim0 + 5, P.boxes[0] - 18], [P.boxes.at(-1) + 18, P.lim1 - 7]]) {
    const x = right + .7, y = P.garageD - 1.65;
    line(a, b, x, .15);
    for (const r of [a, b]) bar(r, x, y, .15);
    for (let r = a + .5; r < b - 3; r += 3.5) line(r, r + 2, s => x + .2 + (y - x - .4) * (s - r) / 2, .27);
    flag.forEach((c, i) => line(a, b, y + .2 + i * .4, .4, c));
  }
}

export function monzaSignals(B, mats, T) {
  const P = T.pit, frame = new THREE.Matrix4();
  function at(r, d) {
    const p = P.pos(r, -d);
    B.setFrame(frame.makeRotationY(Math.atan2(T.ty[p.i], T.tx[p.i])).setPosition(p.x, p.h, -p.y));
  }
  // Flexible reflective posts bracket the crash barrels inside the paint.
  const white = lin('#efeee3'), blue = lin('#175bb7'), black = lin('#17191d');
  for (const [nose, dir] of [[P.nose0, -1], [P.nose1, 1]]) {
    for (const offset of [8, 18, 28]) {
      const r = nose + dir * offset;
      at(r, Math.min(P.wallD, P.lat(r) - P.laneHalf - .7));
      B.box(mats.paint, .34, .08, .34, 0, .04, 0, { color: black });
      B.tube(mats.paint, [0, .08, 0], [0, .98, 0], .095, 8, { color: white });
      for (const h of [.35, .73]) B.tube(mats.paint, [0, h, 0], [0, h + .16, 0], .098, 8, { color: blue });
    }
  }
  // A low signal at the release stripe stays visible as the overhead
  // gantry passes out of view, particularly in the closed cockpits.
  at(P.lim1, P.wallD + 1.15);
  B.box(mats.steel, .12, 2.2, .12, 0, 1.1, 0, { color: black });
  B.box(mats.paint, .34, 1.18, .54, 0, 2.15, 0, { color: black });
  const lens = new THREE.CircleGeometry(.174, 16).rotateY(-Math.PI / 2);
  for (const y of [2.4, 1.9]) {
    B.box(mats.paint, .52, .04, .54, -.2, y + .22, 0, { color: black });
    const go = y < 2;
    B.geo(go ? mats.glow : mats.paint, lens, frame.makeTranslation(-.18, y, 0),
      go ? [.05, 2.6, .44] : lin('#481623'));
  }
}
