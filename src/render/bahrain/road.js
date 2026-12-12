// Sakhir pavement, kerbing and escape roads. All offsets measured from the
// local edge of the circuit. Only the kerbs need sub-metre tessellation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, splitForCulling } from '../batch.js';
import { ribbon, camberY } from '../ribbons.js';
import { gravelSurface, GRAVEL_TILE } from '../surface.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import * as TX from '../textures.js';
import { profiles, antiCut, kerbHeight } from '../../sim/bahrain_surface.js';
import { buildPerimeter } from './perimeter.js';

const standard = opts => new THREE.MeshStandardMaterial(opts);

// Tyre-width streaks bend with the driven line. The dustier outside asphalt
// picks up fine discarded rubber, with more of it in the braking areas.
function racingSurface(track, T, night) {
  const g = track.geometry, uv = g.attributes.uv, data = new Float32Array(uv.count * 3);
  const cols = uv.count / (T.N + 1);
  for (let k = 0; k < uv.count; k++) {
    const i = Math.floor(k / cols) % T.N, d = 7 * uv.getX(k);
    data[3 * k] = d - T.rl.alpha[i];
    data[3 * k + 1] = T.halfWidth[i] - Math.abs(d);
    // Staggered pools from alternating banks of floodlights.
    const a = 2 * Math.PI * i / T.N * 113;
    data[3 * k + 2] = night ? 1.25 + 0.15 * Math.cos(2 * a) + 0.24 * Math.sin(a) * d / 8 : 1;
  }
  g.setAttribute('aRoad', new THREE.BufferAttribute(data, 3));
  const mat = track.material, compile = mat.onBeforeCompile;
  mat.normalScale.setScalar(0.26);
  mat.onBeforeCompile = (sh, renderer) => {
    compile(sh, renderer);
    sh.vertexShader = 'attribute vec3 aRoad; varying vec3 vRoad;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRoad = aRoad;');
    sh.fragmentShader = 'varying vec3 vRoad;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(vec3(.087,.087,.089), diffuseColor.rgb, .46);`)
      .replace('#include <roughnessmap_fragment>', `
        float lineOffset = vRoad.x + .32 * (apxMac - .5);
        float tread = 1. - smoothstep(.04, .48, abs(abs(lineOffset) - .83));
        float lines = texture2D(uMacro, vec2(lineOffset * 1.65, apxTm.y * .006)).r;
        float dust = (1. - smoothstep(.1, 1.25, vRoad.y)) * (1. - apxRub);
        diffuseColor.rgb *= vRoad.z * (1. - .52 * lines * tread * apxRub);
        diffuseColor.rgb += vec3(.042,.032,.021) * dust * apxMac;
        #include <roughnessmap_fragment>`);
  };
  mat.customProgramCacheKey = () => 'sakhir-road';
}

// Planar UVs keep aggregate the same size across the entire escape, even
// when the outside edge sweeps through 100 m in one tight hairpin.
function planar(g, scale) {
  const { position, uv } = g.attributes;
  for (let k = 0; k < position.count; k++) uv.setXY(k, position.getX(k) / scale, -position.getZ(k) / scale);
  return g;
}

function escapeMaterial(asp) {
  const mat = standard({ map: asp.map, normalMap: asp.normal, normalScale: new THREE.Vector2(0.28, 0.28), roughness: 0.83 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec3 aApron; varying vec3 vApron;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vApron = aApron;');
    sh.fragmentShader = 'varying vec3 vApron;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float x = vApron.x, width = max(.1, vApron.y);
      float chip = clamp(diffuseColor.g / .085, .3, 1.65);
      float wear = texture2D(map, vMapUv * .26).r * 3.;
      float seam = abs(fract(x / 4.1) - .5) * 4.1;
      float aa = max(.003, fwidth(x) * .55);
      vec3 base = vec3(.115, .116, .119) * (1. - .36 * (1. - smoothstep(.0, .023+aa, seam)));
      // White perimeter line, a blue-green track limit strip, then pale
      // aggregate with the long crimson and ivory sweeps of the outer fans.
      float fan = smoothstep(.1, .72, vApron.z) * smoothstep(4., 9., width);
      float radius = (x - 3.6) / max(1., width - 3.6);
      float t = radius + .055 * sin(.18 * x);
      float band = abs(fract(t * 2.3 + .08) - .5);
      float fw = max(.001, fwidth(t) * 1.2);
      vec3 ink = mix(vec3(.68,.66,.61), vec3(.48,.01,.025), 1. - smoothstep(.21-fw,.21+fw,band));
      // A narrow ochre keyline at the extremity, casting joints and
      // windblown sand collect in the outermost strip.
      float keyline = 1. - smoothstep(.045-aa,.045+aa,abs(x-3.8));
      ink = mix(ink, vec3(.65,.34,.08), keyline);
      base = mix(base, ink, fan * smoothstep(3.52-aa,3.52+aa,x) * (1.-smoothstep(.90,.94,radius)));
      float trim = (1. - smoothstep(.12-aa,.12+aa,abs(x - 3.15))) * smoothstep(4.,6.,width);
      base = mix(base, vec3(.018,.31,.39), trim);
      float border = 1. - smoothstep(.065-aa,.065+aa,abs(width-x-.24));
      base = mix(base, vec3(.77,.75,.69), border * smoothstep(4.,6.,width));
      float weathering = texture2D(map, vMapUv * .034).g;
      float wind = smoothstep(.72, 1., x / width) * smoothstep(6., 10., width);
      base = mix(base, vec3(.36,.29,.21), wind * clamp(weathering * 2.5, 0., .45));
      diffuseColor.rgb = base * (.49 + .38 * chip + .22 * wear + weathering);
    `);
  };
  return mat;
}

function grateTexture() {
  const [c, g] = cnv(96, 512);
  g.fillStyle = '#a9a7a1'; g.fillRect(0, 0, 96, 512);
  g.fillStyle = '#3b3a36'; g.fillRect(10, 0, 76, 512);
  for (let y = 0; y < 512; y += 16) {
    g.fillStyle = '#7c7d79'; g.fillRect(12, y, 72, 6);
    g.fillStyle = '#c4c5bc'; g.fillRect(12, y, 72, 2);
  }
  g.fillStyle = '#9b9a92'; g.fillRect(46, 0, 4, 512);
  g.fillStyle = '#353534'; g.fillRect(0, 510, 96, 2);
  return canvasTex(c, { repeat: true });
}

function shoulders(T, side, bands) {
  const { wall, paved, gravel, paint, kerb } = T.edges[side];
  const w = T.halfWidth;
  const strip = (start, end, opts) => ribbon(T, { d0: i => side * start[i], d1: i => side * end[i], compact: true, ...opts });
  // The banking ends 2.5 m past the line. Keep a vertex there even when
  // the escape road is very wide, so the asphalt meets the kerb base.
  const bank = w.map((v, i) => Math.min(v + 2.5, paved[i]));
  for (const [start, end, cols] of [[w, bank, 2], [bank, paved, 4]]) {
    const asphalt = strip(start, end, {
      mask: i => end[i] > start[i],
      cols, y: (i, t, d) => (side === T.pit.side && T.pit.zone[i] ? -0.032 : -0.009) * Math.min(Math.abs(d) - w[i], 1),
      color: (i, t, d) => [Math.abs(d) - w[i], paved[i] - w[i], paint[i]],
    });
    asphalt.setAttribute('aApron', asphalt.attributes.color);
    asphalt.deleteAttribute('color');
    bands.run.push(planar(asphalt, 7));
  }

  const trap = strip(paved, gravel, {
    cols: 7, uScale: side,
    y: (i, t) => -0.011 - Math.sin(t * Math.PI) * (0.035 + 0.018 * Math.sin(27 * t + i * 3.7)),
    mask: i => gravel[i] > paved[i] + 0.002,
  });
  const rake = new Float32Array(trap.attributes.uv.count);
  for (let k = 0; k < rake.length; k++) rake[k] = trap.attributes.uv.getX(k);
  trap.setAttribute('aRake', new THREE.BufferAttribute(rake, 1));
  bands.gravel.push(planar(trap, GRAVEL_TILE));
  const sand = strip(gravel, wall, {
    cols: 3, y: (i, t) => -0.011 - t * 0.035,
    mask: i => wall[i] > gravel[i] + 0.002,
  });
  bands.verge.push(planar(sand, 5));
  // Grated drainage runs break at kerbs and at the pit roads.
  bands.drain.push(ribbon(T, {
    d0: i => side * (w[i] + 0.52), d1: i => side * (w[i] + 0.78),
    mask: i => !kerb[i] && !kerb[(i + T.N - 1) % T.N] && !kerb[(i + 1) % T.N]
      && !(side === T.pit.side && T.pit.zone[i]) && paved[i] - w[i] < 6,
    vScale: 1.5, y: () => 0.002, compact: true,
  }));
}

// Sweep each cast block in its own frame. Rows at the crest and valley
// of every tooth keep a real silhouette right down to cockpit height.
function kerbs(root, T, side, mats) {
  const edge = T.edges[side], B = new Batch();
  for (let i = 0; i < T.N - 1; i++) {
    if (i % 450 === 0) B.flush(root, () => ({ cast: false }));
    const type = edge.kerb[i];
    if (!type) continue;
    const j = i + 1, p = profiles[type], a = edge.distance[i], b = edge.distance[j];
    const rows = [a];
    for (let n = Math.floor(a / p.pitch); n * p.pitch < b; n++) {
      for (const k of [n, n + 0.82]) if (k * p.pitch > a && k * p.pitch < b) rows.push(k * p.pitch);
    }
    rows.push(b);
    const point = (m, x, flat) => {
      const t = (m - a) / (b - a);
      const mix = arr => arr[i] + t * (arr[j] - arr[i]);
      const d = side * (mix(T.halfWidth) + x);
      const h = flat ? 0 : kerbHeight(type, x, m, mix(edge.taper));
      return [mix(T.x) + mix(T.nx) * d, mix(T.h) + Math.sin(mix(T.camber)) * side * Math.min(Math.abs(d), mix(T.halfWidth) + 2.5) + 0.006 + h, -mix(T.y) - mix(T.ny) * d];
    };
    const sweep = (section, mat, fluted, repeat, flat = false) => {
      const from = section[0][0], width = section.at(-1)[0] - from;
      const stations = fluted ? rows : [a, b];
      for (let k = 1; k < stations.length; k++) {
        const m = stations[k - 1], n = stations[k];
        for (let q = 1; q < section.length; q++) {
          const x = section[q - 1][0], y = section[q][0];
          const u = (x - from) / width, v = (y - from) / width;
          const shade = fluted && n - m < p.pitch * 0.19 && (m + n) / (2 * p.pitch) % 1 > 0.82 ? 0.62 : 1;
          const l = side > 0 ? n : m, r = side > 0 ? m : n;
          B.quad(mat, point(l, x, flat), point(l, y, flat), point(r, y, flat), point(r, x, flat),
            { uv: [u, l / repeat, v, r / repeat], color: [shade, shade, shade] });
        }
      }
    };
    sweep(p.section, mats.kerb, true, 6 * p.pitch);
    if (type === 3) sweep(antiCut, mats.sausage, false, 3);
    if (p.turf) sweep([[p.section.at(-1)[0]], [p.turf]], mats.astroturf, false, 3.8, true);
  }
  B.flush(root, () => ({ cast: false }));
}

// Rubber dragged across the approach to each stop, and small banks of loose
// aggregate spilling out of the rake lines at the lip of the gravel beds.
function deposits(root, T) {
  const R = rng(2083), B = new Batch({ uv: false });
  const rubber = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.MultiplyBlending, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  const stone = standard({ vertexColors: true, roughness: 0.97, side: THREE.DoubleSide });
  for (const stop of [568, 1366, 2112, 2574, 3294, 3968, 4770]) {
    for (let k = 0; k < 18; k++) {
      const start = Math.round((stop - 40 - R() * 94) / T.ds), len = 4 + Math.floor(R() * 18);
      const offset = (R() - 0.5) * 2.8 + (k % 2 ? 0.8 : -0.8), drift = R() - 0.5, width = 0.08 + R() * 0.24;
      const v = (i, x) => {
        const d = T.rl.alpha[i] + offset + (i - start) / len * drift + x;
        return [T.x[i] + d * T.nx[i], T.h[i] + camberY(T, i, d) + 0.004, -T.y[i] - d * T.ny[i]];
      };
      const tint = i => Array(3).fill(1 - 0.22 * Math.sin(Math.PI * (i - start) / len) * (0.6 + R() * 0.4));
      for (let i = start; i < start + len; i++) {
        const a = tint(i), b = tint(i + 1);
        B.quad(rubber, v(i, 0), v(i, width), v(i + 1, width), v(i + 1, 0), { colors: [a, a, b, b] });
      }
    }
  }
  // Some locked wheels leave the racing surface, tracing a pair of faint
  // arcs across the paint in the braking direction.
  for (const [start, side, slope] of [[536, 1, 0.32], [1326, 1, 0.26], [2552, -1, 0.36], [3920, 1, 0.2], [4730, 1, 0.32]]) {
    const edge = T.edges[side];
    for (let k = 0; k < 4; k++) {
      const drift = slope * (R() + 0.5), count = 12 + 6 * R();
      const a = Math.round(start / T.ds) - Math.floor(R() * 6);
      for (let n = 0; n < count; n++) {
        const mark = (i, offset) => {
          const d = side * (3.9 + T.halfWidth[i] + offset + drift * (i - a) ** 1.4);
          return [T.x[i] + d * T.nx[i], T.h[i] + camberY(T, i, d), -T.y[i] - d * T.ny[i]];
        };
        const i = a + n;
        if (T.halfWidth[i] + 6 + drift * (n + 1) ** 1.4 > Math.min(edge.paved[i], edge.paved[i + 1])) break;
        const tint = Array(3).fill(1 - 0.22 * Math.sin(n * Math.PI / count));
        for (const x of [0, 1.55]) {
          B.quad(rubber, mark(i, x), mark(i, x + 0.29), mark(i + 1, x + 0.29), mark(i + 1, x), { color: tint });
        }
      }
    }
  }
  for (const side of [1, -1]) {
    const { gravel, paved } = T.edges[side];
    for (let i = 0; i < T.N; i++) {
      if (gravel[i] - paved[i] < 2) continue;
      const count = R() ** 3 * 16;
      for (let k = 0; k < count; k++) {
        const t = R(), d = side * (paved[i] * (1 - t) + paved[i + 1] * t + 0.45 - 0.99 * R());
        const pt = T.pit.pos((i + t) * T.ds, d), s = R() * 0.025 + 0.009;
        const x = pt.x, y = pt.h + camberY(T, i, d) - 0.007, z = -pt.y, l = 0.16 + R() * 0.38;
        B.quad(stone, [x - s, y, z], [x, y + s * 0.65, z + s], [x + s, y, z], [x, y, z - s],
          { color: [l * 1.2, l, l * 0.65] });
      }
    }
  }
  B.flush(root, mat => ({ cast: false, receive: mat === stone }));
}

export function buildRoadside(root, T, asp, track, night) {
  racingSurface(track, T, night);
  // Split after adding aRoad so each region shares the original vertex
  // data and can be culled independently in the main view and mirrors.
  root.add(splitForCulling(track, 4));
  const mats = {
    run: escapeMaterial(asp),
    kerb: standard({ map: TX.kerb('#d31830', '#f5f2eb'), vertexColors: true, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    sausage: standard({ map: TX.sausageKerb(), vertexColors: true, roughness: 0.56 }),
    astroturf: standard({ map: TX.astroturf(), vertexColors: true, color: 0xc1d6cf, roughness: 0.92 }),
    gravel: gravelSurface(TX.gravel(), true),
    verge: standard({ map: TX.sand(), color: 0xcdd7e6, roughness: 1 }),
    drain: standard({ map: grateTexture(), roughness: 0.58, metalness: 0.35 }),
  };
  mats.gravel.color.setRGB(0.73, 0.69, 0.63);
  const bands = { run: [], gravel: [], verge: [], drain: [] };
  for (const side of [1, -1]) {
    shoulders(T, side, bands);
    kerbs(root, T, side, mats);
  }
  for (const [name, parts] of Object.entries(bands)) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), mats[name]);
    mesh.receiveShadow = true;
    root.add(name === 'run' ? splitForCulling(mesh, 4) : mesh);
  }
  deposits(root, T);
  root.userData.pitAsphalt = asp;
  buildPerimeter(root, T);
  return mats;
}
