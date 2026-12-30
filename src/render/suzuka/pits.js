import * as THREE from 'three';
import { lin } from '../batch.js';
import { addPerson } from '../figures.js';

const pearl = lin('#efeee7'), red = lin('#d51b32'), dark = lin('#192436');
const zinc = lin('#a2adb4'), orange = lin('#ff6b16'), blue = lin('#1473c1');

// The entry shares pavement with the east loop. Its triangular exclusion
// zone sits OUTSIDE the fast lane. The second wedge protects the divider.
export function markFork(T, line, bar, yellow) {
  const P = T.pit, green = new THREE.Color('#16da7f');
  const edge = r => T.halfWidth[P.pos(r, 0).i] - .1;
  const outer = r => P.outerLine(r, edge(r) + .1);
  const inner = r => P.lat(r) - P.laneHalf;
  line(P.e0, P.lim0, outer, .2);
  line(-530, P.x1, inner, .2);
  line(P.lim0, P.lim1, outer, .22, yellow);
  line(P.lim1, 215, outer, .2);
  bar(P.lim0, inner(P.lim0), P.garageD - 1, .5);
  bar(P.lim1, inner(P.lim1), P.garageD - 1, .75, green);
  // Transverse safety-car lines and the blue-flag marshal's position.
  bar(-539, -edge(-539), outer(-539), .14);
  bar(264, -edge(264), edge(264), .14);
  line(175, 183, 10, .32, new THREE.Color('#1589ed'));

  const hatch = (a, b, left, right, pitch, width) => {
    for (let r = a; r < b - 1.6; r += pitch) {
      line(r, r + 1.6, s => left(s) + (right(s) - left(s)) * (s - r) / 1.6, width);
    }
  };
  const access = r => outer(r) + 6.1 * (1 - (r + 548) / 32);
  line(-548, -516, access, .18);
  hatch(-548, -516, outer, access, 2.4, .41);
  hatch(-513, P.nose0 - 4, r => edge(r) + .2, r => inner(r) - .22, 4, .42);
  hatch(P.nose1 + 4, 115, r => edge(r) + .22, r => inner(r) - .22, 4.5, .46);
  // Breaks for recovery vehicles at both ends of the working area.
  for (const [a, b] of [[P.lim0 + 7, -284], [6, P.lim1 - 6]]) {
    const l = outer(0) + .7, r = P.garageD - .75;
    for (const d of [l, r]) line(a, b, d, .14);
    for (const s of [a, b]) bar(s, l, r, .14);
    hatch(a, b, () => l, () => r, 3, .25);
  }
  for (const tip of [-549, -515, -443, -388, 64, 109, 156, 206, 282]) {
    line(tip - 5.5, tip, P.lat, .3);
    for (const sign of [-1, 1]) line(tip - 2, tip, r => P.lat(r) + sign * (tip - r) * .5, .33);
  }
  for (const box of P.boxes) {
    // Align the broken service line, hose keep-clear ticks and axle guides.
    for (let k = -12; k <= 12; k += 3) line(box + k - .8, box + k + .8, 17.9, .12);
    for (const s of [box - 10, box + 10]) bar(s, 21.7, 23.8, .15, yellow);
  }
}

export function pitSignals(B, m, T) {
  const P = T.pit;
  const at = (r, d) => {
    const p = P.pos(r, -d);
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[p.i], T.tx[p.i])).setPosition(p.x, p.h, -p.y));
  };
  // Recessed bases and twin reflective sleeves on the flexible markers.
  for (const [r, d, color] of [
    ...[-546, -539, -532, -525, -518].map(r => [r, P.lat(r) + 3.5, orange]),
    ...[-505, -493, -482, 82, 96, 110].map(r => [r, P.lat(r) - 3.6, blue]),
  ]) {
    at(r, d);
    B.box(m.paint, .31, .065, .31, 0, .03, 0, { color: dark, skip: 'b' });
    for (let j = 0; j < 5; j++) {
      B.tube(m.paint, [0, .06 + j * .18, 0], [0, .24 + j * .18, 0], .086, 7, { color: j % 2 ? pearl : color });
    }
  }
  // Repeater lights on the wall and service-side gatehouse with an
  // extinguisher rack. Drivers can still see the lamps under the header.
  const glass = new THREE.CircleGeometry(.17, 12).rotateY(-Math.PI / 2);
  for (const r of [P.lim0, P.lim1]) {
    const exit = r > 0;
    at(r + 1.7, P.wallD + .68);
    B.box(m.steel, .12, 2.4, .12, 0, 1.2, 0, { color: zinc });
    B.box(m.paint, .34, 1.2, .59, 0, 2.1, 0, { color: dark });
    for (const y of [1.84, 2.36]) {
      B.box(m.paint, .54, .04, .52, -.21, y + .21, 0, { color: dark });
      const on = exit === (y < 2);
      B.geo(on ? m.glow : m.paint, glass, new THREE.Matrix4().makeTranslation(-.18, y, 0),
        on ? (exit ? [.06, 2.4, .48] : [2.4, .28, .02]) : lin('#452b2e'));
    }
    at(r + (exit ? 5 : -6), 21.8);
    B.box(m.clad, 3.1, 1.7, 2.4, 0, .38, 0, { color: pearl, skip: 'b' });
    B.box(m.glass, 3.05, 1.39, 2.36, 0, 1.91, 0, { uv: .3 });
    B.box(m.paint, 3.62, .24, 2.95, 0, 2.68, 0, { color: red });
    for (const x of [-1.44, 0, 1.44]) B.box(m.steel, .11, 1.48, 2.41, x, 1.9, 0, { color: pearl });
    addPerson(B, m.paint, 'hips', -2, 0, -1, -2, { suit: '#ff6317', lid: '#fffdf2' });
    for (const x of [-.85, -.46]) {
      B.tube(m.paint, [x, 0, -1.5], [x, .78, -1.5], .14, 7, { color: red });
      B.box(m.paint, .23, .1, .1, x, .83, -1.5, { color: dark });
    }
  }
  at(180, T.wallR[P.pos(180, 0).i] + 2);
  B.box(m.conc, 3.4, 2.1, 2.7, 0, -.07, 0, { color: zinc });
  addPerson(B, m.paint, 'flag', 0, 1, -.5, -2.3, { suit: '#f46114', lid: '#ffffff' });
  B.beam(m.steel, [0, 1.6, -.8], [-.25, 3.9, -1.25], .042, { color: pearl });
  B.quad(m.paint, [-.25, 3.9, -1.25], [-.4, 3.97, -2.45], [-.4, 3.2, -2.3], [-.17, 3.12, -1.1], { color: blue });
}

// Local +x points uphill, +z faces the road. The suite windows sit back
// under white projecting eaves, with five rooftop service cores.
export function pitGallery(B, m, half) {
  B.box(m.glass, 2 * half, 4.24, 16, 0, 11.99, 0, { uv: .14, skip: 'tb' });
  for (const h of [10.18, 13.95, 14.62]) {
    B.box(m.paint, 2 * half + 2, .32, 20.4, 0, h, 1.35, { color: pearl });
  }
  B.box(m.clad, 2 * half, .4, 19.6, 0, 14.29, 1.35, { color: dark, skip: 'tb' });
  for (let x = -half; x <= half; x += 4) {
    B.box(m.steel, .12, 3.65, .18, x, 12.05, 8.03, { color: pearl });
    B.beam(m.steel, [x, 13, 8], [x, 13.85, 11.45], .14, { color: zinc });
    B.box(m.paint, .13, 1.1, .12, x, 10.83, 11.32, { color: dark });
  }
  B.box(m.steel, 2 * half, .11, .13, 0, 11.4, 11.32, { color: zinc });
  for (let x = -112; x <= 112; x += 56) {
    B.box(m.sheet, 9.5, 2.5, 12, x, 15.7, -2, { color: zinc, skip: 'b' });
    for (const dx of [-3, 0, 3]) {
      B.box(m.paint, 2.4, .5, 4.5, x + dx, 17.1, -2, { color: pearl, topColor: dark });
    }
  }
  // The upstream control room steps up over the pit entry.
  for (let k = 0; k < 2; k++) {
    const x = half - 8, y = 14.9 + 4 * k;
    B.box(m.glass, 19, 3.8, 16, x, y + 1.9, 0, { uv: .18, skip: 'tb' });
    B.box(m.paint, 21, .53, 18.2, x, y + 3.85, 0, { color: pearl });
    for (let z = -8; z <= 8; z += 2) B.box(m.paint, .17, 3.8, .16, x + 9.55, y + 1.8, z, { color: zinc });
  }
  for (const z of [-4, 1]) B.tube(m.steel, [half - 7, 22.8, z], [half - 7, 31 + z, z], .085, 6, { color: zinc, r1: .03 });
}
