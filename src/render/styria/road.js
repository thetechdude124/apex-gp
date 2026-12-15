import * as THREE from 'three';
import { Batch, lin, splitForCulling } from '../batch.js';
import { ribbon, camberY } from '../ribbons.js';
import { grassSurface, gravelSurface, GRAVEL_TILE } from '../surface.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';
import * as TX from '../textures.js';
import { profiles, deterrent, kerbVertex, ridgeOffset, ridgeWidth, shoulderY } from '../../sim/styria_surface.js';
import { buildPerimeter } from './perimeter.js';

const material = options => new THREE.MeshStandardMaterial(options);
const add = (root, geometry, mat) => {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.receiveShadow = true;
  root.add(mesh);
};

// Preserve the shared weather, aggregate and rubber shaders. Pair the tyre
// ribbons around the local racing line and pick out the paving joints.
// Use metre coordinates so a seam doesn't move as the road changes width.
function styrianAsphalt(T, track) {
  const { geometry, material } = track;
  const uv = geometry.attributes.uv, cols = uv.count / (T.N + 1);
  const line = new Float32Array(uv.count * 2);
  for (let k = 0; k < uv.count; k++) {
    const i = Math.floor(k / cols) % T.N, d = uv.getX(k) * 7;
    line[k * 2] = d - T.rl.alpha[i];
    line[k * 2 + 1] = T.halfWidth[i] - Math.abs(d);
  }
  geometry.setAttribute('aLine', new THREE.BufferAttribute(line, 2));
  const compile = material.onBeforeCompile;
  material.normalScale.setScalar(0.31);
  material.customProgramCacheKey = () => 'styria-track';
  material.onBeforeCompile = (sh, renderer) => {
    compile(sh, renderer);
    sh.vertexShader = 'attribute vec2 aLine; varying vec2 vLine;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLine = aLine;');
    sh.fragmentShader = 'varying vec2 vLine;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(vec3(.111,.113,.115), diffuseColor.rgb, .63);`)
      .replace('#include <roughnessmap_fragment>', `
        float offsetM = vLine.x + (apxMac - .5) * .42;
        float tread = 1. - smoothstep(.06, .48, abs(abs(offsetM) - .81));
        float rubber = texture2D(uMacro, vec2(offsetM * 1.72, apxTm.y * .009)).r;
        float chip = (1. - smoothstep(.05, .94, vLine.y)) * apxMarb;
        float joint = abs(abs(apxTm.x + .035 * apxMac) - 2.16);
        float seam = 1. - smoothstep(.005, .03 + fwidth(joint), joint);
        diffuseColor.rgb *= 1. - .48 * rubber * tread * apxRub - .17 * seam - .11 * chip;
        diffuseColor.rgb += vec3(.023,.021,.018) * (1. - smoothstep(.07,.6,vLine.y)) * apxMac;
        #include <roughnessmap_fragment>`);
  };
}

// Early exits have a plain indigo second row. From Turn 7 onward the
// same row carries white arrowheads. Pack both into a single weathered map.
function blocks(contrast) {
  const width = contrast ? 1024 : 512;
  const [c, g] = cnv(width, 1024), R = rng(414);
  g.fillStyle = '#e8e7e1'; g.fillRect(0, 0, width, 1024);
  g.fillStyle = '#c61c32'; g.fillRect(0, 0, width, 512);
  if (contrast) {
    for (const x of [0, 512]) {
      g.fillStyle = '#49b5e0'; g.fillRect(x, 0, 41, 1024);
      const end = x === 0 ? 276 : 218;
      g.fillStyle = '#312d57'; g.fillRect(x + end, 0, 512 - end, 1024);
    }
    for (let y = 0; y < 1024; y += 512) {
      g.beginPath();
      g.moveTo(1014, y + 48); g.lineTo(736, y + 246); g.lineTo(1014, y + 448);
      g.lineTo(946, y + 246); g.closePath(); g.fillStyle = '#e7e6e4'; g.fill();
    }
  }
  for (let y = 0; y < 1024; y += 171) {
    g.fillStyle = '#14151b66'; g.fillRect(0, y, width, 4);
    g.fillStyle = '#ffffff55'; g.fillRect(0, y + 4, width, 3);
  }
  for (let i = 0; i < 21000; i++) {
    g.fillStyle = R() < 0.5 ? '#1c17171c' : '#e0ddd928';
    g.fillRect(R() * width, R() * 1024, 1 + R() * 4, R() ** 5 * 19 + 1);
  }
  for (let i = 0; i < 65; i++) {
    g.fillStyle = '#28232930';
    g.fillRect(R() ** 2 * width, R() * 1024, R() * 6, R() * 165);
  }
  return canvasTex(c, { repeat: true });
}

function kerbs(root, T, side, mats) {
  const B = new Batch(), e = T.edges[side];
  for (let i = 0; i < T.N; i++) {
    if (i % 340 === 0) B.flush(root, () => ({ cast: false }));
    const type = e.kerb[i];
    if (!type) continue;
    const p = profiles[type], rows = e.rows[i];
    const point = (x, f, h) => {
      const v = kerbVertex(T, i, side, x, f, h);
      return [v.x, v.h, -v.y];
    };
    function sweep(section, mould, mat, repeat) {
      const origin = section[0][0], span = section.at(-1)[0] - origin;
      const contrast = mat === mats.kerbStep, yellow = mat === mats.sausage;
      const uAt = k => {
        const u = (section[k][0] - origin) / span;
        return contrast ? (u + (i * T.ds > 2850 ? 1 : 0)) * 0.5 : u;
      };
      let prev;
      for (let r = 0; r < mould.length; r++) {
        const b = mould[r], pts = section.map(([x], k) => point(yellow ? ridgeOffset(b, x) : x, b.f, b.heights[k]));
        if (r) {
          const a = mould[r - 1];
          const tint = b.heights[1] < a.heights[1] && b.m - a.m < (yellow ? 0.05 : 0.15) ? 0.72 : 1;
          for (let k = 1; k < section.length; k++) {
            // Reverse the lateral order on the left for upward normals.
            const u = uAt(k - 1), v = uAt(k);
            const l = a.m / repeat, h = b.m / repeat;
            const args = { color: [tint, tint, tint], uv: [u, l, v, h] };
            if (side < 0) B.quad(mat, prev[k - 1], prev[k], pts[k], pts[k - 1], args);
            else B.quad(mat, prev[k], prev[k - 1], pts[k - 1], pts[k], { ...args, uv: [v, l, u, h] });
          }
        }
        prev = pts;
      }
    }
    const contrast = type === 3 || type === 4 || type === 6;
    sweep(p.section, rows, contrast ? mats.kerbStep : mats.kerb, contrast ? 3 : 6 * p.pitch);
    if (e.ridges[i]) sweep(deterrent, e.ridges[i], mats.sausage, e.ridges[i][0].pitch);
  }
  B.flush(root, () => ({ cast: false }));
}

// Painted Austrian tricolours spread into the depth of each escape road.
// Surface grain and scuffs stay in world coordinates on the wide fans.
function apronPaint(asp) {
  const mat = material({ map: asp.map, normalMap: asp.normal, normalScale: new THREE.Vector2(0.26, 0.26), roughness: 0.87 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec3 aFan; attribute vec4 aPaint; varying vec3 vFan; varying vec4 vPaint;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vFan = aFan; vPaint = aPaint;');
    sh.fragmentShader = 'varying vec3 vFan; varying vec4 vPaint;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float grain = clamp(diffuseColor.g / .085, .38, 1.65);
      float stain = texture2D(map, vMapUv * .065).r;
      float edge = vFan.x, depth = max(1., vFan.y);
      float across = (edge - 2.5) / max(1.,depth - 2.5);
      float fade = max(.001, fwidth(across));
      float white = 1. - smoothstep(.16-fade,.16+fade,abs(across-.5));
      vec3 flag = mix(vec3(.55,.017,.035),vec3(.77,.76,.74),white);
      float fan = smoothstep(.12,.86,vFan.z) * smoothstep(2.25,2.42,edge) * smoothstep(5.,10.,depth);
      vec3 base = mix(vec3(.104,.113,.122),flag,fan);
      float blur = max(.025, fwidth(edge)*.5);
      float outer = smoothstep(vPaint.x - blur,vPaint.x + blur,edge);
      base = mix(base, vec3(.034,.026,.093),1.-outer);
      // Plum escape lane, then green strip with a white tracer on the climb.
      base = mix(base, vec3(.22,.05,.092), vPaint.y*outer);
      float green = vPaint.z * (1.-smoothstep(3.-blur,3.+blur,edge));
      float tracer = 1.-smoothstep(.06,.09+blur,abs(edge-2.9));
      base = mix(base,mix(vec3(.015,.235,.147),vec3(.68),tracer),green);
      vec3 lane = diffuseColor.rgb * vec3(.672, .687, .716);
      diffuseColor.rgb = mix(base * (.57 + .32 * grain + 1.2 * stain), lane, vPaint.w);`);
  };
  return mat;
}

function shoulders(root, T, side, mats) {
  const { paved, apron, paint, kerb, bands, wall, open } = T.edges[side];
  const w = T.halfWidth;
  // Split at the bank limit so the flat runoff never cuts through a
  // kerb or floats above the inside edge of a gravel bed.
  for (const band of bands) {
    const { a, b, cols } = band, mat = mats[band.material];
    const scale = mat === mats.gravel ? GRAVEL_TILE : mat === mats.verge ? 20 : 7;
    // Compact strips skip unused stations. Write both paint attributes at
    // the original road station, before the vertices are packed together.
    const style = [];
    const fan = (i, t, d) => {
      const s = i * T.ds;
      const lauda = side > 0 && s > 329 && s < 455;
      const border = kerb[i] ? 2.24 : (side > 0 || (s > 520 && s < 3640)) ? 1.14 : -1;
      // Carry the lane finish across the shared apron on one banked
      // surface, fading back to the ordinary shoulder beyond each fork.
      const fade = THREE.MathUtils.smoothstep;
      const lane = side > 0 ? 0 : s < 500
        ? fade(s, 342, 374) * (1 - fade(s, 398, 484))
        : fade(s, 3706, 3742) * (1 - fade(s, 3776, 3836));
      style.push(border, lauda ? 1 : 0, side > 0 && s > 438 && s < 536 ? 1 : 0, lane);
      return [Math.abs(d) - w[i], apron[i] - w[i], paint[i]];
    };
    const g = ribbon(T, {
      d0: i => side * a[i], d1: i => side * b[i], cols, compact: true,
      mask: i => b[i] - a[i] > 0.0001,
      y: (i, t, d) => {
        if (mat === mats.gravel) style.push(Math.abs(d) - w[i]);
        return shoulderY(T, side, band, i, t);
      },
      color: mat === mats.run ? fan : null,
    });
    if (!g.index.count) continue;
    const { uv, position, color } = g.attributes;
    if (mat === mats.run) {
      g.setAttribute('aFan', color);
      g.setAttribute('aPaint', new THREE.Float32BufferAttribute(style, 4));
      g.deleteAttribute('color');
    }
    if (mat === mats.gravel) g.setAttribute('aRake', new THREE.Float32BufferAttribute(style, 1));
    for (let k = 0; k < uv.count; k++) uv.setXY(k, position.getX(k) / scale, -position.getZ(k) / scale);
    add(root, g, mat);
  }
  if (open) {
    // The terrain grid sits below the verge. Roll the exposed turf edge
    // down into the meadow, keeping the same grass coordinates and light.
    const skirt = ribbon(T, {
      d0: i => side * wall[i], d1: i => side * (wall[i] + 4), cols: 4, compact: true,
      mask: i => open[i] && open[i - 1], y: (i, t) => -0.009 - 2.7 * t ** 3,
    });
    const { uv, position, normal } = skirt.attributes;
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, position.getX(k) / 20, -position.getZ(k) / 20);
      normal.setXYZ(k, 0, 1, 0);
    }
    add(root, skirt, mats.verge);
  }
  const drained = i => !kerb[i] && !(side === T.pit.side && T.pit.zone[i]) && paved[i] - w[i] < 3;
  add(root, ribbon(T, {
    d0: i => side * (w[i] + 0.43), d1: i => side * (w[i] + 0.7), vScale: 1.2, compact: true,
    mask: i => drained(i) && drained((i + 1) % T.N) && drained((i + T.N - 1) % T.N),
  }), mats.drain);
}

// Open Boxenstraße. Sweep the painted borders and grass banks on the
// bypass samples so the edges stay joined on the downhill right-hander.
function pitEntry(root, T, asp, verge) {
  const P = T.pit, bp = P.bypass, B = new Batch();
  const road = material({ map: asp.map, normalMap: asp.normal, normalScale: new THREE.Vector2(0.28, 0.28),
    color: 0xd6d8dc, roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const paint = material({ vertexColors: true, roughness: 0.7, normalMap: asp.normal,
    normalScale: new THREE.Vector2(0.24, 0.24), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const white = lin('#f2f1eb'), green = lin('#038757'), red = lin('#d61d38'), blue = lin('#24244b');
  const dt = bp.len / bp.M, split = bp.split;
  const at = (q, d, y) => {
    const p = q === bp.M ? P.pos(P.e1, P.side * (P.laneD + d)) : bp.sample(q / bp.M, d);
    return [p.x, p.h + y, -p.y];
  };
  const border = (u, side) => {
    const taper = THREE.MathUtils.smoothstep(u, 0.87, 1);
    const line = THREE.MathUtils.lerp(3.45, P.laneHalf, taper);
    const flare = side < 0 ? THREE.MathUtils.smoothstep(u, split, split + 0.03) : 1;
    const width = (bp.halfW - line - 0.1) * (1 - taper) * flare;
    return [line - 0.1, line + 0.1, line + 0.1 + width * 0.82, line + 0.1 + width,
      bp.halfW, bp.halfW + 1.2, bp.halfW + 6].map(d => side * d);
  };
  // Start both lines on the track stripe and share the final vertices
  // with the independent road so neither line stops short on the descent.
  const { join, inner, outer } = P.entryGuide;
  for (const [guide, side] of [[outer, 1], [inner, -1]]) {
    const { start, end, line } = guide, count = Math.ceil(end - start);
    const row = k => {
      if (k === count) return border(join / bp.M, side).map(d => at(join, d, 0.007));
      const r = start + (end - start) * k / count, d = line(r);
      const width = (bp.halfW - 3.55) * THREE.MathUtils.smoothstep(r, start + 5, start + 26);
      return [-0.1, 0.1, 0.1 + width * 0.82, 0.1 + width].map(offset => {
        const p = P.pos(r, P.side * (d + side * offset));
        return [p.x, p.h + 0.007, -p.y];
      });
    };
    let a = row(0);
    for (let k = 1; k <= count; k++) {
      const b = row(k);
      if (side < 0) B.quad(paint, a[1], a[0], b[0], b[1], { color: white });
      else {
        B.quad(paint, a[0], a[1], b[1], b[0], { color: white });
        B.quad(paint, a[1], a[2], b[2], b[1], { color: green });
        B.quad(paint, a[2], a[3], b[3], b[2], { color: blue });
      }
      a = b;
    }
  }
  for (let q = join; q < bp.M; q++) {
    const u = q / bp.M, s = q * dt;
    const w = bp.halfW;
    B.quad(road, at(q, -w, -0.012), at(q, w, -0.012), at(q + 1, w, -0.012), at(q + 1, -w, -0.012),
      { uv: [-w / 7, s / 7, w / 7, (s + dt) / 7] });
    for (const side of [-1, 1]) {
      const a = border(u, side), b = border((q + 1) / bp.M, side);
      const strip = (mat, k, color, h, endH = h) => {
        const tile = mat === verge ? 18 : 7;
        const p = at(q, a[k], h), r = at(q, a[k + 1], endH);
        const t = at(q + 1, b[k + 1], endH), v = at(q + 1, b[k], h);
        const uv = [a[k] / tile, s / tile, a[k + 1] / tile, (s + dt) / tile];
        if (side > 0) B.quad(mat, p, r, t, v, { color, uv });
        else B.quad(mat, r, p, v, t, { color, uv: [uv[2], uv[1], uv[0], uv[3]] });
      };
      strip(paint, 0, white, 0.007);
      if (side < 0 && u < split) continue;
      const band = side > 0 && u > 0.31 && u < 0.7 ? (q % 2 ? red : white) : green;
      strip(paint, 1, band, 0.005);
      strip(paint, 2, blue, 0.005);
      // The terrain grid is recessed under the independent road. Span
      // that cut with a gently rolled shoulder and bury its far edge.
      const lip = side < 0 ? -0.075 + 0.063 * THREE.MathUtils.smoothstep(u, split, split + 0.025) : -0.012;
      strip(verge, 4, white, lip, -0.085);
      strip(verge, 5, white, -0.085, -3.4);
      if (q % 8 === 0 && u > split + 0.025 && u < 0.74) {
        const [x, h, z] = at(q, a[4] + side * 0.7, -0.05);
        B.tube(paint, [x, h - 0.06, z], [x, h + 0.44, z], 0.065, 8, { color: white });
        B.tube(paint, [x, h + 0.44, z], [x, h + 0.64, z], 0.065, 8, { color: red });
        B.tube(paint, [x, h + 0.64, z], [x, h + 0.72, z], 0.065, 8, { color: white, r1: 0 });
      }
    }
  }
  B.flush(root, () => ({ cast: false }));
}

function drains() {
  const [c, g] = cnv(96, 384);
  g.fillStyle = '#a3a29e'; g.fillRect(0, 0, 96, 384);
  g.fillStyle = '#363739'; g.fillRect(9, 0, 78, 384);
  for (let i = 0; i < 384; i += 12) {
    g.fillStyle = '#77797a'; g.fillRect(9, i, 78, 4);
    g.fillStyle = '#cdcdca'; g.fillRect(9, i, 78, 1);
  }
  g.fillStyle = '#a7a8a6'; g.fillRect(46, 0, 4, 384);
  return canvasTex(c, { repeat: true });
}

// Paired, slightly divergent lock-ups fade along the approach. Pick-up
// marbles and spilled gravel sit at the lips of the high-load exits.
function debris(root, T) {
  const B = new Batch({ uv: false }), R = rng(7021);
  const mark = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  const stones = material({ vertexColors: true, roughness: 0.98, side: THREE.DoubleSide });
  for (const stop of [322, 1268, 2082, 2580, 2880, 3666, 3870]) {
    for (let q = 0; q < 13; q++) {
      const start = Math.floor((stop - R() * 95 - 31) / T.ds), count = Math.floor(5 + R() * 21);
      const offset = (R() - 0.5) * 2.6, drift = (R() - 0.5) * 2, width = 0.18 + 0.14 * R();
      const intensity = 0.09 + 0.25 * R() ** 2;
      const colour = n => Array(3).fill(1 - intensity * Math.sin(Math.PI * n / count));
      const pt = (n, x) => {
        const i = start + n;
        const d = T.rl.alpha[i] + offset + x + drift * (n / count) ** 2;
        return [T.x[i] + T.nx[i] * d, T.h[i] + camberY(T, i, d) + 0.002, -T.y[i] - T.ny[i] * d];
      };
      for (let n = 0; n < count; n++) for (const x of [-0.8, 0.8]) {
        const a = colour(n), b = colour(n + 1);
        B.quad(mark, pt(n, x), pt(n, x + width), pt(n + 1, x + width), pt(n + 1, x), { colors: [a, a, b, b] });
      }
    }
  }
  for (const side of [1, -1]) {
    const e = T.edges[side];
    for (let i = 0; i < T.N - 1; i++) {
      const trap = e.gravel[i] - e.apron[i] > 2 || e.strip[i] > e.paved[i];
      if (!trap && !e.kerb[i]) continue;
      const count = Math.floor(16 * R() ** 2);
      for (let k = 0; k < count; k++) {
        const pebble = trap && R() < 0.68, t = R();
        const a = pebble ? e.paved : T.halfWidth;
        const d = side * (a[i] * (1 - t) + a[i + 1] * t - R() ** 2 * (pebble ? 0.68 : 1.7) + (pebble ? 0.24 : -0.22));
        const p = T.pit.pos((i + t) * T.ds, d), x = p.x, y = p.h + (pebble ? -0.008 : 0.001), z = -p.y;
        const s = 0.009 + 0.024 * R(), v = 0.17 + 0.32 * R();
        B.quad(stones, [x - s, y, z], [x, y + s * 0.7, z + s], [x + s, y, z], [x, y, z - s],
          { color: pebble ? [v, v * 0.88, v * 0.74] : [0.017, 0.015, 0.017] });
      }
    }
  }
  B.flush(root, m => ({ cast: false, receive: m === stones }));
}

export function buildStyriaRoad(root, T, asp, track, sc) {
  styrianAsphalt(T, track);
  // Split after aLine is attached so every section shares the same wear data.
  root.add(...splitForCulling(track, 4).children);
  const paint = { vertexColors: true, roughness: 0.67, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
  const mats = {
    run: apronPaint(asp),
    kerb: material({ ...paint, map: blocks(false) }),
    kerbStep: material({ ...paint, map: blocks(true) }),
    sausage: material({ ...paint, map: TX.sausageKerb(), roughness: 0.53 }),
    drain: material({ map: drains(), roughness: 0.66, metalness: 0.37 }),
    gravel: gravelSurface(TX.gravel(), true),
    verge: grassSurface(TX.mowedGrass(sc.grass, sc.dry), { base: sc.grass, dry: sc.dry, stripe: 0.1 }),
  };
  mats.gravel.color.setRGB(0.73, 0.76, 0.79);
  pitEntry(root, T, asp, mats.verge);
  for (const side of [1, -1]) {
    shoulders(root, T, side, mats);
    kerbs(root, T, side, mats);
  }
  add(root, ribbon(T, {
    d0: i => -(T.halfWidth[i] + ridgeWidth),
    d1: i => -(T.halfWidth[i] + ridgeWidth + T.pit.island[i]),
    mask: i => T.pit.island[i] > 0, cols: 3, uScale: 0.12, vScale: 8, compact: true,
  }), mats.verge);
  debris(root, T);
  // The pit lane uses the same metre scale and filtering as the race surface.
  root.userData.pitAsphalt = asp;
  buildPerimeter(root, T);
  return mats;
}
