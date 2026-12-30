import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { screenTex } from '../venue_textures.js';
import { panel } from './road.js';

const linen = lin('#f4f3ea'), red = lin('#df2635'), ink = lin('#1d3245');
const zinc = lin('#a7b0b6'), grey = lin('#787977'), blue = lin('#128aaa');

// Public and service sides of the straight. Follow the finished terrain
// triangles, particularly on the falling ground behind the pit exit.
export function grounds(root, T, m, ad, heightAt, clear) {
  const B = new Batch(), P = T.pit;
  // Leave the maintained grass around the workshops and concourse clear
  // of the independent, procedural shrub pass.
  root.userData.woodland = (x, y) => {
    const dx = x - T.x[0], dy = y - T.y[0];
    return Math.abs(dx * T.tx[0] + dy * T.ty[0]) > 550 || Math.abs(dx * T.nx[0] + dy * T.ny[0]) > 120;
  };
  const base = (s, d) => {
    const p = P.pos(s, d);
    const y = root.userData.terrainHeight?.(p.x, -p.y) ?? heightAt(p.x, p.y).h;
    return [p.x, y, -p.y];
  };
  const place = (s, d, radius, yaw = 0) => {
    const [x, y, z] = base(s, d), i = P.pos(s, d).i;
    clear.push({ x, y: -z, r: radius });
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i]) + (d < 0 ? Math.PI : 0) + yaw).setPosition(x, y, z));
  };
  // The direction of +z in the local frame is always towards the track.
  const path = (nodes, width, color, lift = .09) => {
    let last;
    for (let i = 1; i < nodes.length; i++) {
      const [a, b] = nodes[i - 1], [c, d] = nodes[i];
      const n = Math.ceil(Math.hypot(c - a, d - b) / 3);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const s = a + (c - a) * k / n, off = b + (d - b) * k / n;
        const row = [];
        for (const u of [-.5, 0, .5]) {
          const p = base(s, off + u * width);
          p[1] += lift;
          row.push(p);
        }
        if (last) for (let j = 0; j < 2; j++) B.quad(m.paint, last[j], row[j], row[j + 1], last[j + 1], { color });
        if (k % 3 === 0) clear.push({ x: row[1][0], y: -row[1][2], r: width / 2 + 6 });
        last = row;
      }
    }
  };
  path([[-500, 57], [-430, 55], [-372, 46], [-345, 46], [-273, 60], [78, 58], [218, 45]], 10, zinc);
  path([[-425, 55], [-393, 77], [-338, 76], [-304, 54]], 8, zinc);
  path([[-524, -32], [-444, -29], [-381, -33], [-336, -59], [-302, -61]], 5, grey);
  path([[7, -58], [50, -51], [98, -29], [174, -27], [248, -21], [378, -22], [510, -25]], 6.5, grey);
  path([[67, -43], [113, -59], [224, -58], [265, -43], [324, -22]], 6, grey);
  // Hardstand connects the roller shutters with the service road. Leave
  // breaks in the marked parking bays at the access points.
  path([[99, -36], [230, -34]], 19, grey, .12);
  path([[51, -56], [93, -46]], 17, grey, .13);
  path([[271, -42], [310, -42]], 16, grey, .12);
  for (const s of [111, 117, 123, 129, 135, 141, 147, 161, 167, 173, 179, 185, 191, 197, 203]) {
    const point = (offset, d) => {
      const p = base(s + offset, d);
      p[1] += .16;
      return p;
    };
    B.quad(m.paint, point(0, -40), point(.16, -40), point(.16, -35), point(0, -35), { color: linen });
  }
  // Food kiosks and peaked shade canopies below the park. Hipped roofs
  // are four flat facets. Queue rails and valances share the paint batch.
  for (const [s, d, n] of [[-406, 41, 4], [-360, 34, 4], [-331, 60, 3], [-271, 72, 7]]) {
    for (let k = 0; k < n; k++) {
      place(s + k * 9, d, 7);
      const color = [red, ink, blue][k % 3];
      B.box(m.clad, 6.4, 4.6, 4.8, 0, .7, -1.3, { color: linen, skip: 'bt' });
      B.box(m.paint, 5.6, 1.36, .1, 0, 1.92, 1.14, { color: ink });
      B.box(m.paint, 5.9, .2, .75, 0, 1.21, 1.38, { color });
      const corners = [[-4, -4], [-4, 4], [4, 4], [4, -4]];
      corners.forEach(([x, z], i) => {
        const [a, b] = corners[(i + 1) % 4];
        B.quad(m.paint, [x, 3.36, z], [a, 3.36, b], [a * .06, 5.96, b * .06], [x * .06, 5.96, z * .06], { color: linen });
        B.box(m.steel, .11, 5, .11, x * .91, .8, z * .91, { color: zinc, skip: 'bt' });
      });
      B.box(m.paint, 8, .48, 8, 0, 3.13, 0, { color });
      B.box(m.steel, 7.2, .1, .1, 0, 1, 3.65, { color: zinc });
    }
  }
  // Gatehouses, utility sheds and the assembly bays inside the east loop.
  for (const [s, d, w, h] of [[-458, -40, 16, 4], [-368, -53, 29, 5], [74, -65, 30, 5],
    [130, -47, 35, 4], [189, -48, 56, 6], [296, -53, 25, 5]]) {
    place(s, d, w / 2 + 3);
    B.box(m.clad, w, h + 3, 12, 0, h / 2 - 1.5, 0, { color: linen, skip: 'tb' });
    B.box(m.sheet, w + 1, .4, 13, 0, h, 0, { color: zinc });
    B.box(m.paint, w + 1, .45, .13, 0, h - .17, 6.5, { color: ink });
    for (let x = -w / 2 + 3; x < w / 2 - 2; x += 6) {
      B.box(m.sheet, 4.65, 5.1, .15, x, .74, 6.04, { color: grey, skip: 'tb' });
      B.box(m.glass, 4.4, .74, .12, x, 2.6, 6.13, { color: blue });
    }
  }
  for (const [s, d, count] of [[-420, 49, 6], [-492, -35, 4], [89, -34, 6]]) {
    for (let j = 0; j < count; j++) {
      place(s + j * 28, d, 3);
      B.tube(m.steel, [0, -1, 0], [0, 8, 0], .105, 5, { color: zinc, r1: .07 });
      B.beam(m.steel, [0, 7.8, 0], [0, 8.4, 1.63], .13, { color: zinc });
      B.box(m.paint, .52, .23, 1.2, 0, 8.36, 1.9, { color: ink });
      B.box(m.glow, .48, .05, 1.1, 0, 8.23, 1.9, { color: linen });
      if (d > 0) B.box(m.paint, 1.29, 3.8, .1, .7, 5.55, 0, { color: j % 2 ? red : blue });
    }
  }
  // Rescue vans facing out of the workshops. The glazing, stripe,
  // lights and rubber all use the existing venue materials.
  for (const s of [120, 132, 164, 188, 194]) {
    place(s, -37, 4);
    B.box(m.paint, 2.1, 1.93, 4.8, 0, 1.54, -.11, { color: linen });
    B.box(m.paint, 2.12, .29, 4.82, 0, 1.13, -.11, { color: red });
    B.box(m.glass, 2.15, .79, 1.45, 0, 1.93, 1.64, { color: blue });
    B.box(m.paint, 2.1, .58, .6, 0, .91, 2.49, { color: linen });
    B.box(m.paint, 1.55, .19, .4, 0, 2.58, 1.25, { color: red });
    for (const x of [-1, 1]) {
      for (const z of [-1.7, 1.8]) B.tube(m.paint, [.86 * x, .55, z], [1.12 * x, .55, z], .38, 8, { color: ink });
      B.box(m.glow, .42, .19, .06, x * .78, .98, 2.81, { color: linen });
    }
  }
  // The grandstands are custom blocks. Place their opposite video boards
  // explicitly, clear of escape roads, without adding a second camera.
  const screen = new THREE.MeshBasicMaterial({ map: screenTex(), toneMapped: false, color: 0xd8d8d8 });
  for (const [s, d] of [[-391, -45], [214, -35], [535, -35], [1263, -21], [3530, 22], [5044, -21]]) {
    place(s, d, 10);
    for (const x of [-5.4, 5.4]) {
      B.box(m.steel, .55, 14, .6, x, 5, -.7, { color: zinc });
      B.beam(m.steel, [x, -.5, -4], [x, 7.3, -.7], .29, { color: zinc });
      B.box(m.conc, 2, 3, 5.6, x, -1, -2, { color: grey, skip: 'b' });
    }
    B.box(m.paint, 13.4, 7.8, .65, 0, 8.6, 0, { color: ink });
    B.quad(screen, [-6.4, 5, .34], [6.4, 5, .34], [6.4, 12.2, .34], [-6.4, 12.2, .34]);
    B.quad(ad, [-6.6, 3.55, .34], [6.6, 3.55, .34], [6.6, 4.81, .34], [-6.6, 4.81, .34], panel(7));
  }
  B.flush(root, mat => ({ cast: mat === m.clad || mat === m.sheet, receive: mat !== m.glow && mat !== screen }));
}
