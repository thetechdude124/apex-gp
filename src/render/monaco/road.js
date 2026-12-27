// The street, shoulder and kerb meet at T.halfWidth. As in the simulation,
// positive offsets are left and the camber ends 2.5 m beyond the white line.
import * as THREE from 'three';
import { gridStep } from '../../sim/grid.js';
import { profiles } from '../../sim/monaco/surface.js';
import { Batch, lin, splitForCulling } from '../batch.js';
import { camberY, ribbon } from '../ribbons.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { runoffSurface, trackSurface } from '../surface.js';
import { asphalt } from '../textures.js';
import { spacing } from './streetlights.js';
import { junctionPaint } from './junctions.js';
import { tunnel } from './tunnel.js';

const material = opts => new THREE.MeshStandardMaterial(opts);
const clamp = t => Math.max(0, Math.min(1, t));
const paint = opts => material({ vertexColors: true, roughness: .68, polygonOffset: true,
  polygonOffsetFactor: -1, polygonOffsetUnits: -2, ...opts });

function street(root, T, asp, profile) {
  const track = trackSurface(asp, T.width);
  const g = ribbon(T, {
    d0: i => -T.halfWidth[i], d1: i => T.halfWidth[i], cols: 20, uScale: 1 / 7, vScale: 7,
    color(i, t, d) {
      const s = i * T.ds;
      const x = Math.abs(d - T.rl.alpha[i]);
      const corner = clamp(Math.abs(T.rl.kappa[i]) * 54);
      const brake = profile ? clamp((profile[i] - profile[(i + 9) % T.N]) / 5) : 0;
      const rubber = Math.exp(-x * x / (4 + 2 * corner)) * (.38 + .42 * brake + .27 * corner);
      const marbles = clamp((x - 2.25) * .65) * (.12 + .83 * corner);
      // Separate laying jobs through the tunnel, over the quays and on the hill.
      const tone = s > tunnel.entry && s < tunnel.exit ? .31 : s > 2154 && s < 2900 ? .62 : .51;
      return [rubber, marbles, tone + .11 * Math.sin(.021 * s + .23 * d)];
    },
  });
  g.setAttribute('aWear', g.attributes.color);
  g.deleteAttribute('color');
  const uv = g.attributes.uv, cols = uv.count / (T.N + 1);
  const data = new Float32Array(uv.count * 2);
  for (let k = 0; k < uv.count; k++) {
    const i = Math.floor(k / cols) % T.N, d = uv.getX(k) * 7;
    data[2 * k] = d - T.rl.alpha[i];
    data[2 * k + 1] = T.halfWidth[i] - Math.abs(d);
  }
  g.setAttribute('aStreet', new THREE.BufferAttribute(data, 2));
  track.normalScale.setScalar(.29);
  const compile = track.onBeforeCompile;
  track.customProgramCacheKey = () => 'monaco-street';
  track.onBeforeCompile = (sh, renderer) => {
    compile(sh, renderer);
    sh.uniforms.uNight = root.userData.nightLevel ?? { value: 0 };
    sh.vertexShader = 'attribute vec2 aStreet; varying vec2 vStreet;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vStreet = aStreet;');
    // The gallery needs illumination even with shadows disabled. In the
    // arcade, daylight reaches across the road from the open harbour side.
    sh.fragmentShader = 'uniform float uNight; varying vec2 vStreet;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(vec3(.082,.082,.086), diffuseColor.rgb, .62);`)
      .replace('#include <roughnessmap_fragment>', `
        float path = vStreet.x + .38 * (apxMac - .5);
        float wheel = 1. - smoothstep(.06, .43, abs(abs(path) - .825));
        float polish = wheel * apxRub * texture2D(uMacro, vec2(1.72 * path, .005 * apxTm.y)).r;
        float joint = abs(abs(apxTm.x) - 1.74 + .28 * (apxMac - .5));
        float aa = max(.0001, fwidth(joint));
        float seam = (1. - smoothstep(.005, .023 + aa, joint)) * min(1., .036 / aa);
        float margin = 1. - smoothstep(.1, 1.05, vStreet.y);
        diffuseColor.rgb *= 1. - .43 * polish - .26 * seam;
        diffuseColor.rgb += vec3(.021,.019,.015) * apxMac * margin * (1. - apxRub);
        #include <roughnessmap_fragment>
        roughnessFactor *= 1. - .25 * polish;`)
      .replace('#include <opaque_fragment>', `
        float s = apxTm.y;
        float gallery = smoothstep(-1., 11., min(s - ${tunnel.entry.toFixed(2)}, ${tunnel.exit.toFixed(2)} - s));
        float windows = smoothstep(0., 5., min(s - ${tunnel.openFrom.toFixed(2)}, ${tunnel.openTo.toFixed(2)} - s));
        float daylight = windows * (1. - uNight) * smoothstep(-3.5, 5., apxTm.x);
        float lamp = .84 - .16 * cos(6.28318 * (s - ${tunnel.entry.toFixed(2)}) / ${tunnel.spacing.toFixed(2)});
        float spill = 1. - smoothstep(.0, 3.1, abs(abs(apxTm.x) - 2.65));
        vec3 lit = diffuseColor.rgb * (vec3(.48,.445,.402) * lamp * (.77+.3*spill)
          + vec3(.45,.54,.68) * daylight);
        float ds = mod(s, ${spacing}) - ${spacing / 2};
        vec2 pool = vec2(ds * .085, (apxTm.x - 2.85) * .16);
        outgoingLight += uNight * vec3(.82, .64, .48) * diffuseColor.rgb / (1. + dot(pool, pool));
        outgoingLight = mix(outgoingLight, lit + outgoingLight * .12, gallery);
        #include <opaque_fragment>`);
  };
  const mesh = new THREE.Mesh(g, track);
  mesh.receiveShadow = true;
  root.add(...splitForCulling(mesh, 4).children);
  return track;
}

export function shoulders(root, T, side, mat) {
  for (const bay of T.escapes) {
    if (bay.side !== side) continue;
    const g = new THREE.BufferGeometry();
    const xyz = bay.vertices.flatMap(({ x, y, h }) => [x, h, -y]);
    const uv = bay.vertices.flatMap(({ x, y }) => [x / 7, y / 7]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(bay.triangles.flat());
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  const w = T.halfWidth, outer = T.edges[side].paved;
  const bank = outer.map((v, i) => Math.min(w[i] + 2.5, v));
  for (const [start, end] of [[w, bank], [bank, outer]]) {
    const g = ribbon(T, { compact: true, cols: 3,
      d0: i => side * start[i], d1: i => side * end[i], mask: i => end[i] > start[i] });
    if (!g.index.count) continue;
    // World-space projection keeps the stone size uniform in the escape lanes.
    const { position, uv } = g.attributes;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, position.getX(k) / 7, -position.getZ(k) / 7);
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

// Four alternating blocks per repeat, with aggregate chips, dirty joints
// and tyre pickup. The return faces cast their own narrow dark stripes.
function kerbPaint(yellow) {
  const [c, g] = cnv(256, 1024), random = rng(1929);
  for (let k = 0; k < 4; k++) {
    g.fillStyle = yellow ? '#ffc220' : k % 2 ? '#f1f0e9' : '#df172d';
    g.fillRect(0, 256 * k, 256, 256);
    g.fillStyle = '#211b1c82'; g.fillRect(0, 256 * k, 256, 3);
    g.fillStyle = '#ffffff70'; g.fillRect(0, 256 * k + 3, 256, 2);
  }
  for (let k = 0; k < 16000; k++) {
    g.fillStyle = k % 2 ? '#261f203a' : '#e2dac933';
    g.fillRect(random() * 256, random() * 1024, .6 + random() ** 3 * 2, .7 + random() ** 5 * 8);
  }
  for (let k = 0; k < 165; k++) {
    const x = random() ** 2 * 230 + 24, y = random() * 1110;
    g.strokeStyle = '#18151613'; g.lineWidth = 1 + random() ** 2 * 11;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x - 8, y - 60, x - random() * 36, y - 120 - random() * 235);
    g.stroke();
  }
  return canvasTex(c, { repeat: true });
}

export function casts(root, T, side, mats) {
  const e = T.edges[side], batch = new Batch();
  const flush = () => batch.flush(root, m => ({ cast: m === mats.sausage }));
  for (let i = 0; i < T.N; i++) {
    if (i % 350 === 0) flush();
    const rows = e.teeth[i];
    if (!rows) continue;
    const { section, pitch, pad } = profiles[e.kerb[i]];
    const end = section.at(-1)[0];
    const row = ({ f, heights }) => section.map(([x], k) => {
      // Interpolate the offset edges, including the varying width. This
      // keeps even the leading edge watertight on the steep hotel hairpin.
      const p = j => {
        const d = side * (T.halfWidth[j] + x);
        return [T.x[j] + d * T.nx[j], T.h[j] + camberY(T, j, d), -T.y[j] - d * T.ny[j]];
      };
      const a = p(i), b = p(i + 1);
      return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]) + heights[k], a[2] + f * (b[2] - a[2])];
    });
    let prev = row(rows[0]);
    for (let k = 1; k < rows.length; k++) {
      const m = rows[k - 1].m, n = rows[k].m, next = row(rows[k]);
      const a = side > 0 ? next : prev, b = side > 0 ? prev : next;
      const v = (side > 0 ? n : m) / (12 * pitch), w = (side > 0 ? m : n) / (12 * pitch);
      const dark = ((m + n) / (2 * pitch)) % 1 > .75;
      for (let q = 1; q < section.length; q++) {
        const x = section[q - 1][0], y = section[q][0], raised = pad && x >= pad;
        const u = d => raised ? (d - pad) / (end - pad) : d / (pad ?? end);
        const shade = (dark && !raised ? .7 : 1) * (y === end ? .64 : 1);
        batch.quad(raised ? mats.sausage : mats.kerb, a[q - 1], a[q], b[q], b[q - 1],
          { uv: [u(x), v, u(y), w], color: [shade, shade, shade] });
      }
      prev = next;
    }
  }
  flush();
}

// One small atlas for the service covers, slotted iron inlets and scuffed
// road paint. Each square drain has a concrete mounting lip and two bolts.
function streetAtlas() {
  const [c, g] = cnv(1024, 512), random = rng(1977);
  const rect = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const disk = (color, radius) => {
    g.fillStyle = color;
    g.beginPath(); g.arc(256, 256, radius, 0, Math.PI * 2); g.fill();
  };
  rect('#fffdf5', 0, 0, 1024, 512);
  rect('#41403f', 0, 0, 512, 512);
  disk('#1c1e1f', 227); disk('#878482', 210); disk('#282726', 201); disk('#565653', 193);
  for (let x = 80; x <= 432; x += 25) for (let y = 80; y <= 432; y += 25) {
    if (Math.hypot(x - 256, y - 256) > 175) continue;
    rect('#2c2a2a', x - 8, y - 4, 15, 11);
    rect('#838284', x - 8, y - 6, 15, 7);
  }
  for (const x of [93, 392]) rect('#1d1c1d', x, 243, 26, 26);
  rect('#77756d', 512, 0, 256, 512);
  rect('#252525', 526, 20, 228, 472);
  for (let k = 32; k < 483; k += 23) {
    rect('#58595a', 530, k, 220, 12);
    rect('#92938e', 530, k, 220, 3);
  }
  rect('#636566', 630, 22, 20, 465);
  for (const y of [30, 470]) rect('#1f2021', 634, y, 12, 12);
  for (let k = 0; k < 25000; k++) {
    rect(k % 3 ? '#181b1c22' : '#a59b8f44', random() * 1024, random() * 512, 1 + random() * 3, 1 + random() ** 4 * 12);
  }
  return canvasTex(c, { repeat: true });
}

export function buildMonacoRoad(root, T, opts = {}) {
  const asp = root.userData.pitAsphalt = asphalt();
  const mats = {
    track: street(root, T, asp, opts.profile),
    run: runoffSurface(asp),
    kerb: paint({ map: kerbPaint(false) }),
    sausage: paint({ map: kerbPaint(true) }),
    line: paint({ map: streetAtlas(), polygonOffsetFactor: -2 }),
  };
  mats.run.color.setHex(0xe6e5e2);
  for (const side of [1, -1]) {
    shoulders(root, T, side, mats.run);
    casts(root, T, side, mats);
  }
  markings(root, T, mats.line, opts);
  junctionPaint(root, T);
  brakingMarks(root, T);
  return mats;
}

function markings(root, T, mat, opts) {
  const batch = new Batch(), random = rng(1929);
  const white = lin('#eeeee9'), yellow = lin('#fac330'), charcoal = lin('#202124');
  const point = (s, d) => {
    const p = T.pit.pos(s, d), i = p.i, j = (i + 1) % T.N;
    const f = ((s % T.length + T.length) % T.length) / T.ds - i;
    const h = p.h + (1 - f) * camberY(T, i, d) + f * camberY(T, j, d);
    return [p.x, h + .004, -p.y];
  };
  // Here the first edge goes forward, then toward the driver's left.
  function strip(s, end, d, d1, width, color, u = .76, span = .23) {
    const w = width / 2;
    batch.quad(mat, point(s, d - w), point(end, d1 - w), point(end, d1 + w), point(s, d + w),
      { color, uv: [u, .01, u + span, .99] });
  }
  const bar = (s, d, length, width, color = white) => strip(s, s + length, d, d, width, color);
  for (let k = 0; k < 2; k++) {
    for (let j = 0; j < 20; j++) bar(k * .5 - .5, .5 * j - 4.75, .5, .5, (j + k) % 2 ? charcoal : white);
  }
  for (const z of T.drs) {
    bar(z.detect * T.ds, 0, .12, 2 * T.halfWidth[z.detect] - .4, lin('#dedbcf'));
    bar(z.start * T.ds, 0, .16, 2 * T.halfWidth[z.start] - .4);
  }

  // Follow the assigned side and slot spacing even on the largest grids.
  const count = Math.max(20, opts.gridSize ?? 0), step = gridStep(count);
  for (let k = 0; k < count; k++) {
    const s = -(12 + k * step) + 2.9, d = (k % 2 ? -2.7 : 2.7) * (opts.poleSide ?? 1);
    bar(s, d, .15, 2.56);
    for (const side of [-1, 1]) bar(s - 1.48, d + side * 1.21, 1.48, .14);
    bar(s - 1.04, d, .09, .7, yellow);
  }

  // The circuit is resurfaced in sections. Short runs of old lane paint
  // and dark painted-out zebra crossings survive beside the new asphalt.
  // Approximate crossing sites guided by OpenStreetMap street data.
  for (const s of [382, 511, 626, 666, 837, 977, 1014, 1182, 1304, 1382, 1447, 2382, 2670, 2901]) {
    const i = Math.round(s / T.ds);
    const count = Math.floor(T.halfWidth[i] - .5);
    for (let k = -count; k < count; k++) {
      const d = k + .5, off = Math.abs(d - T.rl.alpha[i]);
      const visible = [511, 977, 1182, 1382, 2670, 2901].includes(s);
      const tone = (visible ? .34 : .067) * (.74 + .58 * clamp(off / 3)) * (.86 + random() * .26);
      // Split at centreline samples to follow changes of grade downhill.
      for (const j of [i - 1, i]) {
        bar(j * T.ds, d, T.ds, .48, [tone, tone, tone * .98]);
      }
    }
  }
  // The public roads have their own lane paint. Split each stroke at
  // station boundaries to follow the fall into Mirabeau and the tunnel.
  const ivory = lin('#cecfc9'), worn = lin('#999a93'), ochre = lin('#d8ac48');
  function lane(start, end, offset, color = ivory, width = .13, dash = 0, gap = 0) {
    const d = s => typeof offset === 'function' ? offset(s) : offset;
    for (let a = start; a < end; a += dash ? dash + gap : end - start) {
      let s = a;
      const stop = dash ? Math.min(a + dash, end) : end;
      while (s < stop) {
        const next = Math.min(stop, (Math.floor(s / T.ds + 1e-6) + 1) * T.ds);
        strip(s, next, d(s), d(next), width, color);
        s = next;
      }
    }
  }
  // Beau Rivage changes from three lanes to two at the crest.
  lane(249, 636, 1.57, ivory, .22, 2.95, 1.58);
  lane(255, 651, -1.65);
  lane(638, 723, 1.58, worn, .11, 1.48, 1.51);
  lane(663, 743, -2.25, ivory, .12, 1.48, 1.51);
  lane(771, 829, -.55, worn);
  // Boulevard des Moulins to the avenue, then the hotel hairpin.
  lane(1008, 1104, .34, ochre, .14);
  lane(1039, 1104, -3.74, ivory);
  lane(1104, 1120, .34, ivory, .18, .89, .67);
  lane(1120, 1143, .34);
  lane(1144, 1181, .34, worn, .14, 1.64, 1.64);
  lane(1184, 1296, .38);
  lane(1197, 1240, -3.13, ivory, .15, 1.54, 1.49);
  lane(1310, 1376, .49);
  lane(1376, 1406, -.84, worn, .16, 1.5, 1.5);
  // Paired guide lines in the gallery narrow to a single line at the
  // harbour exit, then point down the straight road past the chicane.
  lane(1444, 2076, s => .28 + .78 * clamp((s - 1470) / 60) - .89 * clamp((s - 1840) / 42));
  lane(1510, 1716, s => .28 + .78 * clamp((s - 1470) / 60) - .41, ivory, .11);
  lane(2076, 2090, s => .17 - .028 * (s - 2076) ** 2, ivory, .38, .72, .57);
  lane(2380, 2520, 1.76);
  lane(2505, 2558, -.68, worn, .15, 1.8, 1.44);
  lane(2568, 2668, .55);
  lane(2608, 2669, -2.82, ivory, .13, 1.44, 1.58);
  lane(2902, 2924, .79, ivory, .16, 2.4, 2.47);
  lane(2925, 2977, .79, worn, .11, 1.15, 3.18);
  // Lane arrows on the approach to Portier and the second pool chicane.
  for (const [s, d] of [[1370, -1.85], [2641, 2.2], [2641, -1.66]]) {
    bar(s, d, 4.55, .23, ivory);
    for (const side of [-1, 1]) strip(s + 3, s + 4.58, d + side * .58, d, .32, ivory);
  }
  // Welded service covers sit just inside the white edge, with a few
  // in the old traffic lanes. Avoid the pit merge and the grid.
  for (const [start, end] of [[350, 700], [934, 1100], [1164, 1216], [1366, 1422],
    [1910, 2040], [2182, 2344], [2422, 2496], [2580, 2660], [2780, 2890], [3054, 3130]]) {
    for (let s = start; s < end; s += 19 + random() * 28) {
      const side = random() < .5 ? 1 : -1;
      const d = side * (random() < .18 ? .84 : T.halfWidth[Math.round(s / T.ds)] - .91);
      strip(s, s + .73, d, d, .73, white, .002, .496);
    }
  }

  for (const side of [-1, 1]) {
    const { kerb, paved } = T.edges[side], P = T.pit;
    for (let i = 0; i < T.N; i++) {
      const j = (i + 1) % T.N, s = i * T.ds, r = P.rel(s);
      const merge = side === P.side && ((r >= P.e0 && r < P.entryEnd) || (r >= P.x0 && r < P.x1));
      const edge = k => side * (T.halfWidth[k] - .09);
      // Avoid painting a continuous race-track outline across side roads.
      const stripe = s > 3050 || s < 145 || (s > 1474 && s < 1952)
        || (kerb[i] && !T.edges[side].escape[i] && s > 1900 && s < 2840);
      if (!merge && stripe) strip(s, s + T.ds, edge(i), edge(j), .13, white);
      if (merge || kerb[i] || kerb[i - 1] || kerb[j] || i % 11 !== 3 || paved[i] - T.halfWidth[i] < .38) continue;
      const drain = side * (T.halfWidth[i] + .19);
      strip(s, s + .5, drain, drain, .28, white, .51, .23);
    }
  }
  batch.flush(root, () => ({ cast: false }));
}

// Paired tyre traces at the main stops. Follow the actual racing line,
// letting the locked wheel stray wider as the driver starts turning in.
function brakingMarks(root, T) {
  const batch = new Batch({ uv: false }), random = rng(1986);
  const rubber = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false,
    vertexColors: true, blending: THREE.MultiplyBlending, polygonOffset: true,
    polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
  for (const [apex, distance] of [[195, 85], [752, 90], [891, 38], [1120, 81],
    [1256, 49], [1340, 37], [1428, 34], [2088, 107], [2368, 64], [2698, 65],
    [2916, 53], [3004, 42]]) {
    for (let k = 0; k < 9; k++) {
      const a = Math.round((apex - 13 - distance * random()) / T.ds);
      const n = Math.floor(3 + 11 * random()), shift = 2 * random() - 1, drift = 1.65 * random() - .83;
      const strength = .085 + .21 * random() ** 2, width = .08 + .19 * random();
      const point = (i, off) => {
        const max = T.halfWidth[i] - 1.12;
        const d = Math.min(max, Math.max(-max, T.rl.alpha[i] + shift + drift * ((i - a) / n) ** 2)) + off;
        return [T.x[i] + d * T.nx[i], T.h[i] + camberY(T, i, d) + .003, -T.y[i] - d * T.ny[i]];
      };
      for (const d of [-.81, .81]) {
        for (let i = a; i < a + n; i++) {
          const tint = 1 - strength * Math.sin(Math.PI * (i - a + .5) / n);
          batch.quad(rubber, point(i, d), point(i + 1, d), point(i + 1, d + width), point(i, d + width),
            { color: [tint, tint, tint] });
        }
      }
    }
  }
  batch.flush(root, () => ({ cast: false, receive: false }));
}
