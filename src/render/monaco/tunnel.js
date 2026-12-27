// Boulevard Louis II. The two portals follow OpenStreetMap way 4230891.
// The gallery, surface lighting and safety fencing use the same stations.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';
import { concreteTex } from '../venue_textures.js';
import { buildWaterfrontHotels } from './hotels.js';

export const tunnel = { entry: 1506, exit: 1878, spacing: 6, openFrom: 1548, openTo: 1704 };

const graphite = lin('#282a32'), metal = lin('#858b8c'), red = lin('#bd1d33'), pearl = lin('#ede9de');

// Bake lamp fall-off into the glazed tiles and soffit. This also works with
// no shadow map. Sunlight and headlights can still pick out the piers.
function lining(soffit) {
  const [c, g] = cnv(512, 512), R = rng(762);
  g.fillStyle = soffit ? '#333335' : '#96918b';
  g.fillRect(0, 0, 512, 512);
  const rows = soffit ? 5 : 18, cols = soffit ? 4 : 12;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = i * 512 / cols, y = j * 512 / rows;
    g.fillStyle = 'rgba(255,246,228,' + (.04 + R() * .12) + ')';
    g.fillRect(x, y, 512 / cols - 1.4, 512 / rows - 1.7);
    g.fillStyle = '#15192157';
    g.fillRect(x, y, 512 / cols, 1.7);
    g.fillRect(x, y, 1, 512 / rows);
  }
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = R() < .55 ? '#35323022' : '#fdf9ee1f';
    g.fillRect(R() * 512, R() * 512, 1 + R() * 2, 1 + R() ** 4 * 20);
  }
  if (!soffit) {
    g.fillStyle = '#803035'; g.fillRect(0, 123, 512, 12);
    g.fillStyle = '#4b4644'; g.fillRect(0, 389, 512, 123);
  }
  const shade = g.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, '#070b10ac'); shade.addColorStop(.42, '#080b1325'); shade.addColorStop(1, '#060712b9');
  g.fillStyle = shade; g.fillRect(0, 0, 512, 512);
  for (const y of soffit ? [122, 390] : [160]) {
    const r = soffit ? 123 : 286;
    const grad = g.createRadialGradient(256, y, 0, 256, y, r);
    grad.addColorStop(0, '#fff3cf6c'); grad.addColorStop(.35, '#ffedcb33'); grad.addColorStop(1, '#fff2e000');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  }
  return canvasTex(c);
}

function signage() {
  const [c, g] = cnv(1024, 512);
  g.textBaseline = 'middle'; g.textAlign = 'center';
  for (const [row, name, bg, color, font] of [
    [0, 'M O N A C O', '#b5132b', '#fff9ef', 'bold 83px Arial'],
    [1, 'TUNNEL LOUIS II', '#183338', '#e8eada', 'bold 77px Arial'],
    [2, '‹   SORTIE   ›', '#007347', '#effffb', 'bold 90px Arial'],
    [3, 'MONTE-CARLO', '#1e2834', '#efe1ba', '72px Georgia'],
  ]) {
    g.fillStyle = bg; g.fillRect(0, row * 128, 1024, 128);
    g.fillStyle = color; g.font = font; g.fillText(name, 512, row * 128 + 67, 804);
    for (const x of [32, 938]) for (let i = 0; i < 3; i++) {
      const u = x + i * 20, y = row * 128;
      g.beginPath(); g.moveTo(u, y + 100); g.lineTo(u + 16, y + 28);
      g.lineTo(u + 26, y + 28); g.lineTo(u + 10, y + 100); g.closePath(); g.fill();
    }
  }
  return canvasTex(c);
}

function gallery(B, m, T) {
  const { entry, exit, spacing, openFrom, openTo } = tunnel;
  const height = 5.35, wall = 6.45;
  // Interpolate the same two-metre sections used by the barriers.
  function section(s) {
    const i = Math.floor(s / T.ds), t = s / T.ds - i;
    const at = a => a[i] + (a[i + 1] - a[i]) * t;
    const x = at(T.x), y = at(T.y), h = at(T.h), nx = at(T.nx), ny = at(T.ny);
    return { s, h, x, y, yaw: Math.atan2(-nx, ny),
      point: (d, z) => [x + nx * d, h + z, -y - ny * d] };
  }
  const sections = [];
  for (let s = entry; s < exit; s += spacing) sections.push(section(s));
  sections.push(section(exit));
  const deck = Math.max(...sections.map(a => a.h)) + height + 1.1;
  const start = sections[0], end = sections.at(-1);
  // Local +X points along the road and +Z towards the mountain.
  const frame = a => B.setFrame(new THREE.Matrix4().makeRotationY(a.yaw).setPosition(a.x, a.h, -a.y));
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i], b = sections[i + 1], open = a.s >= openFrom && a.s < openTo;
    const mid = section((a.s + b.s) / 2);
    const strip = (mat, d, h, e, k, color) => {
      B.quad(mat, a.point(d, h), b.point(d, h), b.point(e, k), a.point(e, k), { color });
    };
    const deckEdge = d => [a.point(d, height), b.point(d, height), b.point(d, deck - b.h), a.point(d, deck - a.h)];
    B.setFrame(null);
    // Box section and pedestrian ledge behind the barriers.
    strip(m.ceiling, -wall, height, wall, height);
    strip(m.tiles, -wall, -.18, -wall, height);
    if (!open) strip(m.tiles, wall, -.18, wall, height);
    for (const sign of [-1, 1]) {
      strip(m.stone, sign * 5, -.17, sign * 9, -.17, metal);
      strip(m.stone, sign * 9, -.17, sign * 9, -15, metal);
      strip(m.stone, sign * wall, height, sign * 9, height, graphite);
      B.quad(m.stone, ...deckEdge(sign * 9), { color: pearl });
      if (!open || sign < 0) strip(m.stone, sign * 9, -.17, sign * 9, height, metal);
      strip(m.trim, sign * 5.75, height, sign * wall, height - .55, graphite);
    }
    B.quad(m.stone, a.point(9, deck - a.h), b.point(9, deck - b.h),
      b.point(-9, deck - b.h), a.point(-9, deck - a.h), { color: metal });
    if (open) {
      strip(m.stone, 8.6, -.18, 8.6, .95, pearl);
      for (const h of [1.02, 1.3]) strip(m.trim, 8.6, h, 8.6, h + .05, graphite);
    }
    // Two continuous cable trays, service trunking and a dark expansion joint.
    for (const d of [-3.05, 3.05]) strip(m.trim, d - .31, 5.21, d + .31, 5.21, graphite);
    for (const h of [4.22, 4.35, 4.48]) strip(m.trim, -6.33, h, -6.33, h + .09, graphite);
    frame(mid);
    B.box(m.trim, .13, .1, 11.6, -(b.s - a.s) / 2, 5.28, 0, { color: graphite });
    for (const z of [-3.05, 3.05]) {
      B.box(m.trim, 3.96, .22, .44, 0, 5.15, z, { color: metal });
      B.box(m.light, 3.83, .092, .36, 0, 5.006, z, { color: [2.3, 2.17, 1.92] });
      B.box(m.trim, .036, .11, .38, 0, 5.016, z, { color: metal });
    }
    if (open) {
      frame(a);
      B.box(m.stone, 1.05, height + .25, 2.65, 0, height / 2 - .12, -7.67, { color: pearl });
      B.box(m.stone, 1.52, 1.26, 2.73, 0, 4.72, -7.66, { color: pearl });
      B.box(m.trim, 1.08, .22, 2.68, 0, 2, -7.67, { color: red });
    }
    // Fire cabinets, green egress panels, reflective rescue arrows.
    if (i % 8 === 4) {
      frame(mid);
      B.box(m.trim, 2.16, 3.26, .14, 0, 1.52, 6.32, { color: graphite });
      B.box(m.trim, 1.82, 2.96, .18, 0, 1.5, 6.27, { color: metal });
      B.box(m.trim, 1.64, .08, .08, 0, 1.32, 6.14, { color: graphite });
      B.box(m.trim, .89, 1.21, .32, -1.8, 1.67, 6.23, { color: red });
      B.box(m.light, .45, .12, .04, -1.8, 1.77, 6.05);
      B.quad(m.sign, [1.14, 3.25, 6.21], [-1.14, 3.25, 6.21],
        [-1.14, 3.73, 6.21], [1.14, 3.73, 6.21], { uv: [0, .254, 1, .496] });
    }
  }
  // Recessed jambs, red-and-white brow, parapet and day-running green signals.
  for (const a of [start, end]) {
    const front = a === start ? -1 : 1;
    frame(a);
    for (const side of [-1, 1]) {
      B.box(m.stone, 1.82, height + .6, 2.77, 0, 2.51, side * 7.61, { color: pearl });
      B.box(m.trim, 1.86, 1.3, 2.82, 0, 1.06, side * 7.61, { color: red });
      B.box(m.trim, .42, .61, .58, front * .66, 4.97, side * 3.07, { color: graphite });
      B.box(m.light, .075, .31, .33, front * .89, 4.97, side * 3.07, { color: [.04, 2.1, .52] });
    }
    const top = deck - a.h + .55;
    B.box(m.stone, 1.9, top - height, 18.25, 0, (height + top) / 2, 0, { color: pearl });
    B.box(m.trim, 2.05, .15, 18.5, 0, top, 0, { color: red });
    const v = a === start ? .75 : .5, l = front * 9, x = front * .97;
    B.quad(m.sign, [x, height, l], [x, height, -l], [x, height + 1.52, -l], [x, height + 1.52, l],
      { uv: [0, v + .004, 1, v + .246] });
  }
  B.setFrame(null);
  return deck;
}

export function buildTunnel(root, T, night) {
  const B = new Batch();
  const solid = { vertexColors: true, side: THREE.DoubleSide };
  const m = {
    stone: new THREE.MeshLambertMaterial({ ...solid, map: concreteTex() }),
    trim: new THREE.MeshLambertMaterial({ ...solid, emissive: 0x090909 }),
    light: new THREE.MeshBasicMaterial(solid),
    sign: new THREE.MeshBasicMaterial({ ...solid, map: signage() }),
    tiles: new THREE.MeshBasicMaterial({ ...solid, map: lining(false) }),
    ceiling: new THREE.MeshBasicMaterial({ ...solid, map: lining(true) }),
  };
  const deck = gallery(B, m, T);
  // Check the actual lens position. A replay camera can be in the tunnel
  // before the car, and the free camera can be on top of the hotel.
  root.userData.sheltered = p => {
    let covered = false;
    T.hash.query(p.x, -p.z, 10, i => {
      if (covered || p.y > T.h[i] + 5.35) return;
      const dx = p.x - T.x[i], dy = -p.z - T.y[i];
      const along = dx * T.tx[i] + dy * T.ty[i], s = i * T.ds + along;
      covered = Math.abs(along) < T.ds && Math.abs(dx * T.nx[i] + dy * T.ny[i]) < 9
        && s >= tunnel.entry && s <= tunnel.exit;
    });
    return covered;
  };
  buildWaterfrontHotels(B, m, T, deck, night);
  B.flush(root, mat => ({ cast: !mat.isMeshBasicMaterial && mat !== m.crowd, receive: !mat.isMeshBasicMaterial }));
}
