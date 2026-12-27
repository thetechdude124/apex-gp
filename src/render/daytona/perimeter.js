// The oval has its own continuous wall. Infield entry, the return to the
// banking and the chicane all leave the outside fence in the same place.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { banners, barrier, contactStrip, fenceFine, tyreWall } from '../detail.js';
import { camberY, profileStrip, ribbon } from '../ribbons.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { lights } from './lighting.js';
export { illumination } from './lighting.js';

// A nine-metre steel section. Five white box sections share a vertical
// joint. The lower two pick up most of the rubber and rain streaks.
function safer() {
  const [c, g] = cnv(1024, 128), random = rng(1959);
  g.fillStyle = '#eeefeb';
  g.fillRect(0, 0, 1024, 128);
  for (let k = 1; k <= 5; k++) {
    const y = k * 24;
    const shade = g.createLinearGradient(0, y - 24, 0, y);
    shade.addColorStop(0, '#ffffffaa');
    shade.addColorStop(.12, '#ffffff00');
    shade.addColorStop(.85, '#35333205');
    shade.addColorStop(1, '#2527364a');
    g.fillStyle = shade;
    g.fillRect(0, y - 24, 1024, 24);
    g.fillStyle = '#25272e66';
    g.fillRect(0, y - 1, 1024, 1);
  }
  g.fillStyle = '#292e3890';
  g.fillRect(0, 0, 2, 128);
  for (let k = 0; k < 76; k++) {
    const x = random() * 1024, y = 36 + random() * 86;
    g.strokeStyle = 'rgba(24,22,28,' + random() * .18 + ')';
    g.lineWidth = .5 + random() * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + random() ** 2 * 200, y + random() * 7 - 3); g.stroke();
  }
  const soot = g.createLinearGradient(0, 64, 0, 128);
  soot.addColorStop(0, '#19172000'); soot.addColorStop(1, '#19172088');
  g.fillStyle = soot; g.fillRect(0, 64, 1024, 64);
  return canvasTex(c, { repeat: true });
}

function lettering() {
  const [c, g] = cnv(1024, 128);
  g.font = 'italic 1000 114px Arial, sans-serif';
  g.fillStyle = '#141821';
  g.textAlign = 'center';
  g.save();
  g.translate(545, 106); g.scale(1.45, 1);
  g.fillText('DAYTONA', 0, 0, 538);
  g.restore();
  for (let i = 0; i < 4; i++) {
    const x = 32 + i * 22;
    g.fillStyle = ['#fabf12', '#ea2832', '#048557', '#1569c6'][i];
    g.beginPath();
    g.moveTo(x, 106); g.lineTo(x + 25, 25); g.lineTo(x + 44, 25); g.lineTo(x + 19, 106);
    g.fill();
  }
  return canvasTex(c);
}

// In the aerial view the top of a tyre bundle shows two rows of tyres,
// with the retaining straps running down the centre of each row.
function tyreTops() {
  const [c, g] = cnv(512, 128);
  g.fillStyle = '#121315'; g.fillRect(0, 0, 512, 128);
  for (const y of [32, 96]) {
    for (let x = 32; x < 512; x += 64) {
      const tyre = g.createRadialGradient(x, y, 13, x, y, 32);
      for (const [p, ink] of [[0, '#090a0b'], [.23, '#3e4045'], [.8, '#323439'], [1, '#1c1d20']])
        tyre.addColorStop(p, ink);
      g.fillStyle = tyre;
      g.beginPath(); g.arc(x, y, 31.8, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#232326'; g.fillRect(0, y - 2, 512, 4);
  }
  return canvasTex(c, { repeat: true });
}

const steel = lin('#646972'), orange = lin('#ff8d21'), cap = lin('#484d53');
const high = [[.73, 1.12, 0], [.73, 4.82, 3.7], [.53, 5.48, 4.39], [.02, 5.97, 5.1], [-.95, 6.35, 6.14]];
const low = [[.43, .98, 0], [.43, 3.07, 2.09], [.02, 3.62, 2.78]];

// Wall offsets point away from the driver. The fence and its supports
// rise vertically from the collision face, even above the 31-degree turns.
function wallFrame(T, side) {
  const { N, x, y, nx, ny, ds } = T;
  const { wall, open, hidden } = T.edges[side];
  const d = i => side * wall[i], closed = i => !open[i] && !hidden?.[i];
  const h = Float64Array.from(T.h, (v, i) => v + camberY(T, i, d(i)));
  const point = (i, off, up) => [x[i] + nx[i] * (d(i) + off * side), h[i] + up, -y[i] - ny[i] * (d(i) + off * side)];
  return { N, x, y, nx, ny, ds, h, d, closed, point, side };
}

function uprights(root, frame, mask, profile, support, armco, impact) {
  const { N, point, closed, nx, ny, side } = frame, tall = profile === high;
  const B = new Batch({ uv: false });
  // Instance the bent posts in short runs so the rear camera can cull
  // distant stretches. Only the reflectors and end caps vary within a run.
  let prev = [0, 0, profile[0][0]];
  for (const [x, y] of profile.slice(1)) {
    const end = [0, y, x];
    B.beam(support, prev, end, tall ? .135 : .09, { color: steel });
    prev = end;
  }
  const [{ geometry }] = B.flush(new THREE.Group());
  const transforms = [];
  const flush = () => {
    if (!transforms.length) return;
    const mesh = new THREE.InstancedMesh(geometry, support, transforms.length);
    transforms.forEach((m, j) => mesh.setMatrixAt(j, m));
    root.add(mesh);
    transforms.length = 0;
  };
  let count = 0, next = 0;
  for (let i = 0; i < N; i++) {
    if (!mask(i)) { next = 0; continue; }
    const j = (i + 1) % N;
    const a = point(i, 0, 0), b = point(j, 0, 0);
    const len = Math.hypot(a[0] - b[0], a[2] - b[2]);
    const post = fraction => {
      const normal = array => side * THREE.MathUtils.lerp(array[i], array[j], fraction);
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(normal(nx), -normal(ny)));
      m.setPosition(...a.map((v, k) => v + fraction * (b[k] - v)));
      transforms.push(m);
      B.setFrame(m);
      if (armco(i)) B.box(support, .12, 1.26, .12, 0, .51, .15, { color: steel });
      if (++count % 10 === 0) B.box(support, .17, .27, .17, 0, 1.71, profile[0][0], { color: orange });
      B.setFrame(null);
    };
    for (; next < len; next += tall ? 3.65 : 4.5) post(next / len);
    next -= len;
    if (!mask(j)) post(1);
    // Cap exposed wall ends at service openings and the tyre stacks.
    for (const k of [i, j]) {
      const neighbor = k === i ? (i + N - 1) % N : j;
      if (closed(neighbor) && (!impact(i) || impact(neighbor))) continue;
      const depth = impact(i) ? 1.32 : .55, top = impact(i) ? 1.32 : 1.12;
      B.quad(support, point(k, 0, -.1), point(k, depth, -.1), point(k, depth, top), point(k, 0, top), { color: cap });
    }
    if (transforms.length > 180) flush();
  }
  flush();
  B.flush(root, () => ({ cast: false }));
}

// Fabric banners tied to the lower fence over the tyre packs. The wall
// runs longer than the centreline on the outside of each horseshoe.
function bannersAtCorners(B, signs, F) {
  const { side, point, ds } = F;
  const runs = side > 0 ? [[923, 996, 1], [1724, 1806, 9]]
    : [[385, 446, 4], [1450, 1506, 15], [2130, 2188, 5]];
  for (const [start, end, tile] of runs) {
    const route = [0];
    const first = Math.round(start / ds), last = Math.round(end / ds);
    for (let i = first; i < last; i++) {
      const a = point(i, .33, 0), b = point(i + 1, .33, 0);
      route.push(route.at(-1) + Math.hypot(b[0] - a[0], b[2] - a[2]));
    }
    const width = route.at(-1) / Math.max(1, Math.round(route.at(-1) / 6));
    // Split each span at the print seams to keep the text undistorted.
    for (let i = first; i < last; i++) {
      const a = point(i, .33, 1.41), b = point(i + 1, .33, 1.41);
      const s = route[i - first], e = route[i + 1 - first];
      if (e - s < .0001) continue;
      const p = (x, h) => a.map((v, k) => v + (b[k] - v) * (x - s) / (e - s) + (k === 1 ? h : 0));
      for (let n = Math.floor(s / width); n * width < e - .0001; n++) {
        const lo = Math.max(s, n * width), hi = Math.min(e, (n + 1) * width);
        const l = side > 0 ? lo : hi, r = side > 0 ? hi : lo;
        const u = x => (tile + .01 + .98 * (side > 0 ? x / width - n : n + 1 - x / width)) / 16;
        B.quad(signs, p(l, 0), p(r, 0), p(r, 1.53), p(l, 1.53), { uv: [u(l), 0, u(r), 1] });
      }
    }
  }
}

function outside(root, F, grass, add, support) {
  const { N, h, d, point } = F;
  // Behind the retaining wall a level shelf carries the light poles.
  // Drop to the surrounding flat ground with a 1.7:1 embankment.
  if (grass) {
    const shoulder = i => d(i) - 4.25;
    const toe = i => shoulder(i) - Math.max(1, 1.7 * h[i]);
    add(ribbon(F, { d0: i => d(i) - .45, d1: shoulder, uScale: .08, vScale: 14 }), grass);
    add(ribbon(F, { d0: shoulder, d1: toe, uScale: .08, vScale: 14, y: (i, f) => -f * (h[i] + .2) }), grass);
  }
  // Each stencil is a whole word, following the curvature of the wall.
  // Reversing U on this right-hand face keeps it readable from the track.
  const B = new Batch();
  const stencil = new THREE.MeshStandardMaterial({ map: lettering(), alphaTest: .45, vertexColors: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
  const span = Math.round(11 / F.ds);
  for (let i = 8; i < N - span; i += (i < N * .14 || i > N * .86) ? 26 : 58) {
    for (let k = 0; k < span; k++) {
      const j = i + k, p = (s, up) => point(s, -.008, up);
      B.quad(stencil, p(j + 1, .07), p(j, .07), p(j, 1.04), p(j + 1, 1.04), {
        uv: [1 - (k + 1) / span, 0, 1 - k / span, 1],
      });
    }
  }
  // Continue the chequers up the wall directly below the starter.
  const [x, y, z] = point(0, -.014, 0);
  const corner = (u, v) => [x + F.ny[0] * u * .26, y + v * .26, z + F.nx[0] * u * .26];
  const black = lin('#151618');
  for (let i = -2; i < 2; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) {
    B.quad(support, corner(i + 1, j), corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), { color: black });
  }
  B.flush(root, () => ({ cast: false }));
}

export function perimeter(root, T, night, grass) {
  const material = props => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...props });
  const white = safer();
  const panels = material({ map: white, roughness: .62, emissiveMap: white,
    emissive: 0xd7e7ff, emissiveIntensity: night ? .36 : 0 });
  const concrete = material({ map: barrier(), roughness: .92 });
  const rail = material({ color: 0xb6bfc6, roughness: .5, metalness: .41 });
  const support = material({ vertexColors: true, metalness: .32, roughness: .58 });
  const net = material({ map: fenceFine(), transparent: true, depthWrite: false, forceSinglePass: true });
  const adverts = new Batch(), signs = new THREE.MeshStandardMaterial({ map: banners(), vertexColors: true });
  const tyres = material({ map: tyreWall(), roughness: .95 });
  const tops = material({ map: tyreTops(), roughness: .93 });
  const shade = new THREE.MeshBasicMaterial({ color: 0, map: contactStrip(), transparent: true,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -1 });
  const add = (geo, mat, cast = false) => {
    if (!geo.index.count) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    if (mat === net) { mesh.renderOrder = 3; mesh.userData.noAO = true; }
    root.add(mesh);
  };
  for (const road of [T.oval, T]) for (const side of [-1, 1]) {
    if (road.edges[side].open.every(Boolean)) continue;
    const F = wallFrame(road, side);
    const { closed, d } = F;
    const outer = road === T.oval && side === -1;
    const strip = (mask, m, scale, ...profiles) => add(profileStrip(F, {
      side, d, mask, profiles, compact: true, uLen: scale, uv: !!scale,
    }), m, m === concrete || m === panels || m === tyres);
    const impact = i => {
      const s = i * F.ds;
      if (road !== T || !closed(i)) return false;
      return side > 0 ? (s > 871 && s < 1110) || (s > 1660 && s < 1900)
        : (s > 375 && s < 606) || (s > 1420 && s < 1570) || (s > 2080 && s < 2240);
    };
    const armco = i => road === T && closed(i) && !impact(i) && i * F.ds > 810 && i * F.ds < 2160;
    if (outer) {
      outside(root, F, grass, add, support);
      strip(closed, panels, 9.14, [[0, -.09, 0], [0, 1.07, .96], [.055, 1.12, 1], [.26, 1.12, .97]]);
      strip(closed, concrete, 8, [[.26, 1.12, 1], [.26, .98, .85], [.55, .98, .85],
        [.55, 1.14, .98], [.98, 1.14, 1], [.98, -.36, 0]]);
    } else {
      if (road === T) bannersAtCorners(adverts, signs, F);
      strip(i => closed(i) && !impact(i) && !armco(i), concrete, 8,
        [[0, -.3, 0], [0, 1.12, .97], [.55, 1.12, 1], [.55, -.3, 0]]);
      strip(impact, tyres, 5.3, [[0, -.14, 0], [0, 1.32, 1]], [[1.32, 1.32, 1], [1.32, -.14, 0]]);
      strip(impact, tops, 5.3, [[0, 1.32, 0], [1.32, 1.32, 1]]);
      strip(armco, rail, 0, ...[.78, .45, .12].map(y =>
        [[.06, y], [0, y + .07], [.06, y + .16], [0, y + .25], [.06, y + .33]]));
    }
    const profile = outer ? high : low;
    // Leave a bay clear for the starter's stand at the line.
    const fenced = i => closed(i) && (!outer || (i >= 2 && i < F.N - 2));
    strip(fenced, net, 1.22, profile);
    if (outer) strip(i => !fenced(i), net, 1.22, [high[0], [.73, 3.42, 2.3]]);
    strip(fenced, rail, 0, ...[profile[1], profile.at(-1)].map(([x, y]) => [[x, y - .024], [x, y + .024]]));
    uprights(root, F, fenced, profile, support, armco, impact);
    add(ribbon(road, { d0: d, d1: i => d(i) - side, mask: closed, compact: true, y: () => .008 }), shade);
  }
  adverts.flush(root, () => ({ cast: false }));
  lights(root, T, night);
}
