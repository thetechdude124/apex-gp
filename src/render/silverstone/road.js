// The driving surface uses trackgen's banked centreline and per-side limits.
// Only the castings are sampled more often than the two-metre road mesh.
import * as THREE from 'three';
import { Batch, splitForCulling } from '../batch.js';
import { ribbon, camberY } from '../ribbons.js';
import { runoffSurface, gravelSurface, grassSurface, GRAVEL_TILE } from '../surface.js';
import { rng, canvasTex, cnv } from '../scenery_textures.js';
import * as TX from '../textures.js';
import { profiles, pad, clubTrap } from '../../sim/silverstone_surface.js';
import { buildSilverstonePit } from './pit.js';
import { buildPerimeter } from './perimeter.js';

function lay(root, geometry, mat) {
  if (!geometry.index.count) return;
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.receiveShadow = true;
  root.add(mesh);
}

// Carry the rubber along the minimum-curvature line, including the two tyre
// paths and the polished patches at the transitions between braking and turn-in.
function asphalt(track, T) {
  const { geometry, material } = track;
  const uv = geometry.attributes.uv, cols = uv.count / (T.N + 1);
  const offset = new Float32Array(uv.count * 2);
  for (let k = 0; k < uv.count; k++) {
    const i = Math.floor(k / cols) % T.N, d = uv.getX(k) * 7;
    offset[2 * k] = d - T.rl.alpha[i];
    offset[2 * k + 1] = T.halfWidth[i] - Math.abs(d);
  }
  geometry.setAttribute('aLine', new THREE.BufferAttribute(offset, 2));
  const compile = material.onBeforeCompile;
  material.normalScale.setScalar(0.3);
  material.customProgramCacheKey = () => 'silverstone-asphalt';
  material.onBeforeCompile = (sh, renderer) => {
    compile(sh, renderer);
    sh.vertexShader = 'attribute vec2 aLine; varying vec2 vLine;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLine = aLine;');
    sh.fragmentShader = 'varying vec2 vLine;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        float path = vLine.x + .24 * (apxMac - .5);
        float wheel = 1. - smoothstep(.06, .53, abs(abs(path) - .83));
        float grain = texture2D(uMacro, vec2(path * 1.74, apxTm.y * .008)).r;
        float tread = wheel * grain * apxRub;
        float margin = 1. - smoothstep(.15, 1.6, vLine.y);
        float joint = abs(fract(apxTm.x / 3.7 + .47) - .5) * 3.7;
        float widthAA = max(.001, fwidth(apxTm.x));
        float seam = (1. - smoothstep(.01, .024 + widthAA, joint)) / (1. + 9. * widthAA);
        diffuseColor.rgb = mix(vec3(.071,.073,.078), diffuseColor.rgb, .67);
        diffuseColor.rgb *= (1. - .53 * tread) * (1. - seam * .28);
        diffuseColor.rgb += margin * (1. - apxRub) * vec3(.025,.021,.016) * apxMac;
        #include <roughnessmap_fragment>
        roughnessFactor *= 1. - .21 * tread;`);
  };
}

function planar(g, size) {
  const { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / size, -position.getZ(i) / size);
  return g;
}

function clubGravel(root, mat) {
  const { x, y, halfX, halfY, angle, radius } = clubTrap;
  const bed = new THREE.Shape();
  for (let j = 0; j < 4; j++) {
    const u = j === 0 || j === 3 ? 1 : -1, v = j < 2 ? 1 : -1;
    bed.absarc(u * (halfX - radius), v * (halfY - radius), radius, j * Math.PI / 2, (j + 1) * Math.PI / 2);
  }
  const g = new THREE.ShapeGeometry(bed, 5), pos = g.attributes.position;
  const rake = new Float32Array(pos.count);
  for (let k = 0; k < pos.count; k++) rake[k] = pos.getX(k);
  g.setAttribute('aRake', new THREE.BufferAttribute(rake, 1));
  g.rotateX(-Math.PI / 2).rotateY(-angle).translate(x, 0, -y);
  for (let k = 0; k < pos.count; k++) pos.setY(k, clubTrap.height(pos.getX(k), -pos.getZ(k)));
  g.computeVertexNormals();
  lay(root, planar(g, GRAVEL_TILE), mat);
}

function shoulders(root, T, side, mats) {
  const { wall, paved, inner, outer, gravel, kerb, open } = T.edges[side], w = T.halfWidth;
  const bank = w.map(v => v + 2.5);
  const pit = i => side === T.pit.side && T.pit.zone[i];
  // Split every material at the end of the crossfall. This also handles
  // short, grass-only shoulders, where even the sod slopes with the road.
  function band(start, end, mat, opts) {
    const split = start.map((a, i) => Math.max(a, Math.min(end[i], bank[i])));
    for (const [a, b] of [[start, split], [split, end]]) {
      const g = ribbon(T, { compact: true, d0: i => side * a[i], d1: i => side * b[i],
        mask: i => b[i] > a[i] + 0.001, ...opts });
      if (mat === mats.gravel) {
        const { uv } = g.attributes, rake = new Float32Array(uv.count);
        for (let k = 0; k < uv.count; k++) rake[k] = uv.getX(k);
        g.setAttribute('aRake', new THREE.BufferAttribute(rake, 1));
        planar(g, GRAVEL_TILE);
      } else if (mat === mats.run) planar(g, 7);
      lay(root, g, mat);
    }
  }
  const paving = { cols: 3, y: (i, t, d) => -0.01 * Math.min(1, (Math.abs(d) - w[i]) * 2) };
  band(w, paved, mats.run, paving);
  if (inner) {
    band(paved, inner, mats.verge, { cols: 3, uScale: side / 20, vScale: 20, y: () => -0.01 });
    band(inner, outer, mats.run, paving);
  }
  band(outer ?? paved, gravel, mats.gravel, { cols: 6, uScale: side,
    y: (i, t) => -0.01 - 0.02 * Math.sin(t * Math.PI) });
  band(gravel, wall, mats.verge, { cols: 3, uScale: side / 20, vScale: 20,
    y: (i, t, d) => -0.01 - 0.02 * (Math.abs(d) - gravel[i]) / Math.max(1, wall[i] - gravel[i]) });
  // Skirt the open grass into the coarser terrain, including the narrow
  // island at the Loop. The last row is buried even under the pit approach.
  const skirt = ribbon(T, { compact: true, mask: i => open[i] && (!pit(i) || T.pit.rel(i * T.ds) < T.pit.e1 - 8), cols: 4,
    d0: i => side * wall[i], d1: i => side * (wall[i] + 2.8),
    uScale: side / 20, vScale: 20, y: (i, t) => -0.03 - 2.7 * t ** 4 });
  // The buried lip follows the lighting of the turf, even where it drops
  // steeply below the landscape at the end of a banked section.
  const normal = skirt.attributes.normal;
  for (let k = 0; k < normal.count; k++) normal.setXYZ(k, 0, 1, 0);
  lay(root, skirt, mats.verge);

  // Slot drain with individual iron bars and concrete lips at the paved edges.
  lay(root, ribbon(T, {
    compact: true,
    d0: i => side * (w[i] + 0.06), d1: i => side * (w[i] + 0.3),
    mask: i => !pit(i) && !kerb[i] && !kerb[(i + T.N - 1) % T.N] && !kerb[(i + 1) % T.N]
      && paved[i] - w[i] < 1.2, vScale: 1.28, y: () => 0.002,
  }), mats.drain);
}

function casts(root, T, side, mats) {
  const B = new Batch(), edge = T.edges[side];
  for (let i = 0; i < T.N - 1; i++) {
    if (i % 256 === 0) B.flush(root, () => ({ cast: false }));
    const type = edge.kerb[i], p = profiles[type];
    if (!p) continue;
    const rows = edge.teeth[i];
    const ends = (start, end) => [{ m: rows[0].m, f: 0, scale: start }, { m: rows.at(-1).m, f: 1, scale: end }];
    function sweep(section, stations, mat, repeat) {
      const x0 = section[0][0], width = section.at(-1)[0] - x0;
      const row = ({ f, scale }) => {
        const mix = v => v[i] + (v[i + 1] - v[i]) * f;
        const w = mix(T.halfWidth), slope = Math.sin(mix(T.camber));
        return section.map(([x, height]) => {
          const d = side * (w + x);
          const h = mix(T.h) + side * Math.min(w + 2.5, w + x) * slope;
          return [mix(T.x) + d * mix(T.nx), h + height * scale, -mix(T.y) - d * mix(T.ny)];
        });
      };
      let prev = row(stations[0]);
      for (let k = 1; k < stations.length; k++) {
        const m = stations[k - 1].m, n = stations[k].m, next = row(stations[k]);
        const l = side > 0 ? next : prev, r = side > 0 ? prev : next;
        const v0 = (side > 0 ? n : m) / repeat, v1 = (side > 0 ? m : n) / repeat;
        const shade = mat === mats.kerb && stations[k].scale < stations[k - 1].scale ? 0.78 : 1;
        for (let j = 1; j < section.length; j++) {
          const u0 = (section[j - 1][0] - x0) / width, u1 = (section[j][0] - x0) / width;
          B.quad(mat, l[j - 1], l[j], r[j], r[j - 1],
            { uv: [u0, v0, u1, v1], color: [shade, shade, shade] });
        }
        prev = next;
      }
    }
    sweep(p.section, rows, mats.kerb, p.pitch * 6);
    if (type === 3 && (edge.block[i] || edge.block[i + 1])) sweep(pad, ends(edge.block[i], edge.block[i + 1]), mats.sausage, 4);
    if (edge.turf[i]) sweep([[2, 0], [2.5, -0.005], [edge.turf[i], -0.005]], ends(1, 1), mats.astroturf, 4);
  }
  B.flush(root, () => ({ cast: false }));
}

// Paired braking streaks, with some diverging off the driven line. Laid
// separately from the asphalt map so they don't repeat along the straights.
function deposits(root, T) {
  const B = new Batch({ uv: false }), random = rng(1948);
  const rubber = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true,
    blending: THREE.MultiplyBlending, side: THREE.DoubleSide, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -1 });
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const flush = () => B.flush(root, mat => ({ cast: false, receive: mat === stone }));
  for (const turn of [776, 924, 1860, 2010, 2960, 3770, 3920, 4940, 5400]) {
    for (let k = 0; k < 12; k++) {
      const start = Math.round((turn - 36 - random() * 93) / T.ds);
      const len = 6 + Math.floor(random() * 16), shift = (random() - 0.5) * 2.5;
      const drift = (random() - 0.5) * 3.2, width = 0.09 + random() * 0.24;
      const strength = 0.06 + random() ** 3 * 0.24;
      const point = (i, x) => {
        const d = T.rl.alpha[i] + shift + x + drift * ((i - start) / len) ** 2;
        return [T.x[i] + d * T.nx[i], T.h[i] + camberY(T, i, d) + 0.002, -T.y[i] - d * T.ny[i]];
      };
      for (let i = start; i < start + len; i++) {
        const tint = 1 - strength * Math.sin(Math.PI * (i - start) / len);
        for (const x of [-0.87, 0.73]) {
          B.quad(rubber, point(i, x), point(i, x + width), point(i + 1, x + width), point(i + 1, x),
            { color: [tint, tint, tint] });
        }
      }
    }
  }
  for (const side of [1, -1]) {
    const { gravel, outer, paved: shoulder } = T.edges[side];
    const paved = outer ?? shoulder;
    for (let i = 0; i < T.N - 1; i++) {
      // Local gravel batches can be culled and fit in 16-bit indices.
      if (i % 512 === 0) flush();
      if (gravel[i] - paved[i] < 2) continue;
      const count = random() ** 2 * 22;
      for (let k = 0; k < count; k++) {
        const f = random(), d = side * (paved[i] + f * (paved[i + 1] - paved[i]) + random() - 0.5);
        const pt = T.pit.pos((i + f) * T.ds, d);
        const x = pt.x, z = -pt.y, h = pt.h + camberY(T, i, d) - 0.006;
        const s = 0.011 + random() * 0.024, tone = 0.19 + random() * 0.42;
        B.quad(stone, [x - s, h, z], [x, h + s * 0.72, z + s], [x + s, h, z], [x, h, z - s],
          { color: [tone * 1.14, tone, tone * 0.7] });
      }
    }
  }
  flush();
}

// One black/white pair every six ribs. The relief and its shadows come
// from the cast geometry, so only paint wear and joints go into the map.
function kerbPaint() {
  const [c, g] = cnv(256, 512), random = rng(1952);
  g.fillStyle = '#1d1f21'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#efefeb'; g.fillRect(0, 256, 256, 256);
  for (const y of [0, 256]) {
    g.fillStyle = '#10111499'; g.fillRect(0, y, 256, 3);
    g.fillStyle = '#ffffff60'; g.fillRect(0, y + 3, 256, 2);
  }
  for (let k = 0; k < 12000; k++) {
    const x = random() * 256, y = random() * 512;
    g.fillStyle = k % 2 ? '#10111437' : '#968d8124';
    g.fillRect(x, y, 0.4 + random() * 2, 0.6 + random() ** 7 * 9);
  }
  return canvasTex(c, { repeat: true });
}

function markings(root, T, mats) {
  // Flat red concrete beside Village, the Loop and the first Maggots
  // change of direction. This paint has the underlying runoff's grip.
  for (const [a, b, side] of [[758, 796, -1], [904, 950, 1], [3454, 3532, 1]]) {
    const outer = i => Math.min(1, Math.max(0, Math.min(i * T.ds - a, b - i * T.ds) / 9));
    lay(root, ribbon(T, {
      compact: true,
      d0: i => side * (T.halfWidth[i] + 1.5),
      d1: i => side * (T.halfWidth[i] + 1.5 + 1.05 * outer(i)),
      mask: i => outer(i) > 0, y: () => -0.004, vScale: 3,
      color: () => [0.8, 0.73, 0.67],
    }), mats.sausage);
  }

  // Superseded National grid and the control line before the GP grid.
  // Race timing, starts and pit scripts still use the game's common zero.
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -1 });
  const B = new Batch({ uv: false });
  const point = (s, d) => {
    const p = T.pit.pos(s, d);
    return [p.x, p.h + camberY(T, p.i, d) + 0.009, -p.y];
  };
  function bar(s, d, w, depth, tone) {
    const l = d - w / 2, r = d + w / 2;
    B.quad(paint, point(s, l), point(s + depth, l), point(s + depth, r), point(s, r),
      { color: [tone, tone, tone] });
  }
  bar(-134, 0, 13.65, 0.22, 0.76);
  bar(2700, 0, 14, 0.26, 0.6);
  for (let k = 0; k < 20; k++) {
    const s = 2690 - k * 8, d = k % 2 ? -2.6 : 2.6;
    bar(s, d, 2.5, 0.14, 0.46);
    for (const sign of [-1, 1]) bar(s - 1.35, d + sign * 1.19, 0.12, 1.35, 0.46);
  }
  B.flush(root, () => ({ cast: false }));
}

function drain() {
  const [c, g] = cnv(96, 512);
  g.fillStyle = '#a3a298'; g.fillRect(0, 0, 96, 512);
  g.fillStyle = '#292b29'; g.fillRect(9, 0, 78, 512);
  for (let i = 0; i < 512; i += 16) {
    g.fillStyle = '#757777'; g.fillRect(11, i, 74, 7);
    g.fillStyle = '#bebeb6'; g.fillRect(11, i, 74, 2);
  }
  g.fillStyle = '#666967'; g.fillRect(46, 0, 4, 512);
  return canvasTex(c, { repeat: true });
}

export function buildSilverstoneRoad(root, T, asp, track, sc) {
  asphalt(track, T);
  // Share the finished vertices and normals across independently culled tiles.
  root.add(...splitForCulling(track, 4).children);
  const painted = opts => new THREE.MeshStandardMaterial({ vertexColors: true,
    roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...opts });
  const mats = {
    run: runoffSurface(asp),
    kerb: painted({ map: kerbPaint() }),
    sausage: painted({ map: TX.concrete(), color: 0xf43131 }),
    astroturf: painted({ map: TX.astroturf(), color: 0x9cd3b5, roughness: 0.92 }),
    gravel: gravelSurface(TX.gravel(), true),
    verge: grassSurface(TX.grass(sc.grass, sc.dry), { base: sc.grass, dry: sc.dry,
      stripe: 0.065, stripeW: 2.8, verge: { edge: 7.25 } }),
    drain: new THREE.MeshStandardMaterial({ map: drain(), metalness: 0.4, roughness: 0.62 }),
  };
  mats.run.color.setHex(0xeeeeea);
  for (const side of [1, -1]) {
    shoulders(root, T, side, mats);
    casts(root, T, side, mats);
  }
  const apron = new THREE.MeshStandardMaterial({ map: mats.sausage.map, color: 0xb9bcc0,
    roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const bypass = buildSilverstonePit(root, T, mats.run, apron);
  planar(bypass.geometry, 7);
  clubGravel(root, mats.gravel);
  markings(root, T, mats);
  deposits(root, T);
  buildPerimeter(root, T);
  return mats;
}
