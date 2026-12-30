// Millrace Steps: painted concrete, escape roads and the gravel beds.
import * as THREE from 'three';
import { kerbVertex, peak, trapCols } from '../../sim/santerno_surface.js';
import { Batch, splitForCulling } from '../batch.js';
import { camberY, ribbon } from '../ribbons.js';
import { grassSurface, gravelSurface, GRAVEL_TILE } from '../surface.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import * as TX from '../textures.js';
import { perimeter } from './perimeter.js';

const material = opts => new THREE.MeshStandardMaterial(opts);
function add(root, g, mat) {
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  root.add(mesh);
}

// Two polished tyre paths inside the wider, rubbered-in corridor. The
// longitudinal paving joints stay at a fixed offset from the centreline.
function asphalt(track, T) {
  const g = track.geometry, uv = g.attributes.uv;
  const wear = new Float32Array(uv.count * 2), cols = uv.count / (T.N + 1);
  for (let k = 0; k < uv.count; k++) {
    const i = Math.floor(k / cols) % T.N;
    wear[k * 2] = uv.getX(k) * 7 - T.rl.alpha[i];
    wear[k * 2 + 1] = T.halfWidth[i] - Math.abs(uv.getX(k) * 7);
  }
  g.setAttribute('aTyre', new THREE.BufferAttribute(wear, 2));
  const mat = track.material, compile = mat.onBeforeCompile;
  mat.normalScale.setScalar(0.28);
  mat.onBeforeCompile = (sh, renderer) => {
    compile(sh, renderer);
    sh.vertexShader = 'attribute vec2 aTyre; varying vec2 vTyre;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vTyre = aTyre;');
    sh.fragmentShader = 'varying vec2 vTyre;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(vec3(.098,.096,.095), diffuseColor.rgb, .54);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float path = vTyre.x + .52 * (apxMac - .5);
        float tread = 1. - smoothstep(.07,.51,abs(abs(path)-.81));
        float streaks = texture2D(uMacro,vec2(1.4*path,.004*apxTm.y)).r;
        float rubber = apxRub * tread * (.15 + .55*streaks);
        float seam = abs(abs(apxTm.x) - 2.03 + .24 * (apxMac-.5));
        float aa = max(.001,fwidth(seam));
        float joint = (1.-smoothstep(.005,.019+aa,seam)) * min(1.,.035/aa);
        float dust = 1.-smoothstep(.05,1.2,vTyre.y);
        diffuseColor.rgb *= 1.-rubber-.31*joint;
        diffuseColor.rgb += vec3(.034,.025,.018)*dust*apxMac*(1.-apxRub);
        roughnessFactor *= 1.-.23*rubber;`);
  };
  mat.customProgramCacheKey = () => 'santerno-asphalt';
}

// The two halves of the atlas cover a tricolore and a double exit kerb.
// Four alternating blocks per repeat. Draw the little white wedges on the
// outer green row, the blue key line and wear dragged across the paint.
function paint() {
  const [c, g] = cnv(1024, 1024), rand = rng(1948);
  const white = '#f5f2e9', red = '#d12437', green = '#079b5d';
  const band = (x, w, color) => { g.fillStyle = color; g.fillRect(x, 0, w, 1024); };
  band(0, 1024, green); band(166, 180, white); band(346, 166, red);
  band(512, 74, white); band(586, 12, '#215387');
  for (let k = 0; k < 4; k++) {
    const y = k * 256;
    g.fillStyle = k % 2 ? white : red; g.fillRect(598, y, 153, 256);
    g.fillStyle = white;
    g.beginPath(); g.moveTo(750, y); g.lineTo(750, y + 118); g.lineTo(1024, y + 65); g.fill();
    g.fillStyle = '#312b2250'; g.fillRect(0, y, 1024, 3);
  }
  for (let k = 0; k < 47000; k++) {
    g.fillStyle = rand() < 0.45 ? '#2a232235' : '#ddd5c629';
    g.fillRect(rand() * 1024, rand() * 1024, 1 + rand() ** 4 * 4, 1 + rand() ** 3 * 7);
  }
  g.rotate(-0.13);
  for (let k = 0; k < 360; k++) {
    g.fillStyle = '#1d191514'; g.fillRect(rand() ** 2 * 900 - 85, rand() * 1150, rand() * 8, rand() ** 2 * 290);
  }
  return canvasTex(c, { repeat: true });
}

// Yellow mouldings have darker recessed edges and a sunlit, worn crown.
function yellowPaint() {
  const [c, g] = cnv(384, 1024), rand = rng(1994);
  const yellow = g.createLinearGradient(0, 0, c.width, 0);
  for (const [at, tone] of [[0, '#784115'], [.055, '#d37f07'], [.35, '#ffbb09'],
    [.48, '#ffcd27'], [.68, '#ffbb09'], [.95, '#c17509'], [1, '#66370f']]) yellow.addColorStop(at, tone);
  g.fillStyle = yellow;
  g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < 1024; y += 512) {
    g.fillStyle = '#391b09b0'; g.fillRect(0, y, c.width, 5);
    g.fillStyle = '#fff3aa99'; g.fillRect(0, y + 5, c.width, 3);
  }
  for (let k = 0; k < 9500; k++) {
    g.fillStyle = rand() < 0.5 ? '#fce39852' : '#351e171a';
    g.fillRect(rand() * 384, rand() * 1024, 2.5, 6);
  }
  for (let k = 0; k < 120; k++) {
    const x = 45 + (rand() + rand()) * 105, y = rand() * 980;
    g.strokeStyle = '#21150e15';
    g.lineWidth = 1 + rand() ** 2 * 23;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x - 24, y - 39, x - rand() * 20, y - rand() * 264);
    g.stroke();
  }
  return canvasTex(c, { repeat: true });
}

// The casting's three vertex channels carry face shade, distance from the
// white line and progress along the whole kerb. Sweep tyre-width streaks
// over the actual teeth and yellow humps without floating decal planes.
function kerbMaterial(map, grain, roughness) {
  const mat = material({ map, vertexColors: true, roughness, polygonOffset: true, polygonOffsetFactor: -1 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uGrain = { value: grain };
    sh.fragmentShader = 'uniform sampler2D uGrain;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `
        float t = vColor.b;
        float x = vColor.g + .021 * sin(45.*t);
        float passA = x - .48 + 5.4*(t-.46)*(t-.46);
        float passB = x - 1.13 + 8.3*(t-.59)*(t-.59);
        float rubber = max(.69*(1.-smoothstep(.05,.30,abs(passA))),
                           .52*(1.-smoothstep(.04,.31,abs(passB))));
        float scuff = texture2D(uGrain, vec2(.34*min(abs(passA),abs(passB)), .03*vMapUv.y)).g;
        float wear = rubber * clamp(.45+5.*scuff,.5,1.16) * smoothstep(.03,.26,min(t,1.-t));
        diffuseColor.rgb *= vColor.r * (1. - wear);
      `);
  };
  return mat;
}

export function castings(root, T, side, mats) {
  const e = T.edges[side], batch = new Batch();
  const shadows = mat => ({ cast: mat === mats.sausage });
  let first, last;
  for (let i = 0; i < T.N - 1; i++) {
    if (i % 420 === 0) batch.flush(root, shadows);
    const type = e.kerb[i], p = T.kerbProfiles[type];
    if (!p) continue;
    if (type !== e.kerb[i - 1]) {
      first = e.distance[i];
      let j = i;
      while (e.kerb[j] === type) j++;
      last = e.distance[j];
    }
    const a = e.distance[i], b = e.distance[i + 1], rows = [a];
    for (let n = Math.floor(a / p.pitch); n * p.pitch < b; n++) {
      for (const phase of [n, n + peak]) {
        const m = phase * p.pitch;
        if (m > a && m < b) rows.push(m);
      }
    }
    rows.push(b);
    const row = m => {
      const f = (m - a) / (b - a), mix = v => v[i] + f * (v[i + 1] - v[i]);
      return p.section.map(point => {
        const d = side * (mix(T.halfWidth) + point[0]);
        const y = mix(T.h) + d * Math.sin(mix(T.camber)) + kerbVertex(p, point, m, mix(e.taper));
        return [mix(T.x) + d * mix(T.nx), y, -mix(T.y) - d * mix(T.ny)];
      });
    };
    const width = p.yellow ?? p.section.at(-1)[0];
    const u = x => (p.exit ? 0.501 : 0.001) + 0.498 * Math.min(1, x / width);
    const raisedU = x => (x - p.yellow) / (p.section.at(-1)[0] - p.yellow);
    let previous = row(a);
    for (let k = 1; k < rows.length; k++) {
      const m = rows[k - 1], n = rows[k], next = row(n);
      const dark = ((m + n) / (2 * p.pitch)) % 1 > peak;
      const start = side > 0 ? next : previous, end = side > 0 ? previous : next;
      const v = (side > 0 ? n : m) / (8 * p.pitch), w = (side > 0 ? m : n) / (8 * p.pitch);
      const t0 = ((side > 0 ? n : m) - first) / (last - first);
      const t1 = ((side > 0 ? m : n) - first) / (last - first);
      for (let q = 1; q < p.section.length; q++) {
        const x = p.section[q - 1][0], y = p.section[q][0], yellow = p.yellow && x >= p.yellow;
        const shade = dark && !yellow ? .51 : 1;
        batch.quad(yellow ? mats.sausage : mats.kerb, start[q - 1], start[q], end[q], end[q - 1], {
          uv: [yellow ? raisedU(x) : u(x), v, yellow ? raisedU(y) : u(y), w],
          colors: [[shade, x, t0], [shade, y, t0], [shade, y, t1], [shade, x, t1]],
        });
      }
      previous = next;
    }
  }
  batch.flush(root, shadows);
}

// Planar projection avoids stretching gravel aggregate across the fans.
function planar(g, scale) {
  const { position: p, uv } = g.attributes;
  for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / scale, -p.getZ(k) / scale);
  return g;
}

export function buildSanternoShoulders(root, T, side, mats) {
  const e = T.edges[side], { wall, paved, gravel, green } = e, w = T.halfWidth;
  const strip = (a, b, opts) => ribbon(T, {
    d0: i => side * a[i], d1: i => side * b[i], mask: i => b[i] - a[i] > 0.0001, compact: true, ...opts,
  });
  // Race.updateTrackPos stops extending the bank 2.5 m outside the
  // white line. Split whichever surface spans that point, including
  // short strips where gravel starts just behind the kerb.
  const split = (a, b) => {
    const limit = a.map((v, i) => Math.max(v, Math.min(w[i] + 2.5, b[i])));
    return [[a, limit], [limit, b]];
  };
  // The outer strip follows the same rows as the tyre contact mesh.
  const fitFan = (g, vScale = T.ds) => {
    const { position, uv } = g.attributes;
    for (let k = 0; k < uv.count; k++) {
      const i = Math.round(uv.getY(k) * vScale / T.ds) % T.N, row = e.fan[i];
      if (!row) continue;
      const p = row[k % (trapCols + 1)];
      position.setXYZ(k, p.x, p.h - .002, -p.y);
      // The mowing stripes use lateral metres. The normal can intersect
      // the fence far beyond the end of the actual grass triangle.
      if (e.fanSurface === 'grass') uv.setX(k, Math.hypot(p.x - T.x[i], p.y - T.y[i]) / 20);
    }
  };
  const P = T.pit;
  for (const [a, b] of split(w, paved)) {
    const g = strip(a, b, {
      y: (i, t, d) => -.002 * Math.min(1, (Math.abs(d) - w[i]) * 3),
      cols: e.fan ? trapCols : 2, uScale: side, vScale: T.ds,
      color: (i, t, d) => [Math.abs(d) - w[i], green[i], i * T.ds * side],
    });
    if (b === paved && e.fanSurface === 'paved') {
      fitFan(g);
      g.computeVertexNormals();
    }
    // One pavement across the bank break, including the fast lane and
    // service apron. The grass meets this exact edge at both tapers.
    const uv = g.attributes.uv, lane = new THREE.BufferAttribute(new Float32Array(uv.count * 4), 4);
    if (side === P.side) for (let k = 0; k < uv.count; k++) {
      const i = uv.getY(k) % T.N, r = P.rel(i * T.ds);
      if (!P.zone[i]) continue;
      const d = uv.getX(k), fade = THREE.MathUtils.smoothstep(Math.min(r - P.e0, P.x1 - r), 0, 28);
      lane.setXYZW(k, d - P.lat(r), r, d - P.outerLine(r, w[i]), fade);
    }
    g.setAttribute('aLane', lane);
    g.setAttribute('aApron', g.attributes.color);
    g.deleteAttribute('color');
    add(root, planar(g, 7), mats.run);
  }

  for (const [a, b] of split(paved, gravel)) {
    // Keep the original station in V until planar() replaces the UVs. A
    // compact strip skips whole stretches between the two gravel fans.
    const trap = strip(a, b, { cols: e.fan ? trapCols : 2, uScale: side, vScale: T.ds, y: () => -0.002 });
    const { uv } = trap.attributes, rake = new Float32Array(uv.count);
    if (b === gravel && e.fanSurface === 'gravel') fitFan(trap);
    for (let k = 0; k < uv.count; k++) rake[k] = uv.getX(k);
    trap.computeVertexNormals();
    trap.setAttribute('aRake', new THREE.BufferAttribute(rake, 1));
    add(root, planar(trap, GRAVEL_TILE), mats.gravel);
  }

  for (const [a, b] of split(gravel, wall)) {
    const fan = b === wall && e.fanSurface === 'grass';
    const grass = strip(a, b, { cols: fan ? trapCols : 2, uScale: side / 20, vScale: 12, y: () => -0.002 });
    if (fan) {
      fitFan(grass, 12);
      grass.computeVertexNormals();
    }
    add(root, grass, mats.verge);
  }
}

function apron(asp, flag) {
  const mat = material({ map: asp.map, normalMap: asp.normal, normalScale: new THREE.Vector2(0.24, 0.24), roughness: 0.82 });
  mat.onBeforeCompile = sh => {
    const varyings = 'varying vec3 vApron; varying vec4 vLane;\n';
    sh.uniforms.uFlag = { value: new THREE.Vector3(...flag) };
    sh.vertexShader = varyings + 'attribute vec3 aApron; attribute vec4 aLane;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vApron = aApron; vLane = aLane;');
    sh.fragmentShader = varyings + 'uniform vec3 uFlag;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float x = vApron.x;
      float aa = max(.005, fwidth(x)*.55);
      float paint = 1.-smoothstep(vApron.y-aa,vApron.y+aa,x);
      float s = vApron.z;
      vec3 ink = vec3(.008,.335,.135);
      // Tricolore around the lip of the outer gravel bed.
      if (s>uFlag.x && s<uFlag.z) ink = s<uFlag.y ? vec3(.83,.81,.75) : vec3(.65,.017,.034);
      float grain = clamp(diffuseColor.g/.085,.38,1.6);
      vec3 paving = vec3(.1,.097,.095);
      if (vLane.w > 0.) {
        float tyre = abs(abs(vLane.x + .10*sin(vLane.y*.13)) - .81);
        vec3 fast = vec3(.065,.066,.069) * (.72+.28*smoothstep(.07,.48,tyre));
        // Sawn joints in the service bays and a grated channel outside
        // the painted line, with a narrow sealed shoulder at the grass.
        vec2 cell = abs(fract(vec2(vLane.z/3.,vLane.y/6.5)+.5)-.5)*vec2(3.,6.5);
        float joint = 1.-smoothstep(.004,.02+aa,min(cell.x,cell.y));
        vec3 pad = vec3(.155,.151,.142) * (1.-.44*joint*min(1.,.045/aa));
        vec3 road = mix(fast,pad,smoothstep(.04,.12,vLane.z));
        float drain = 1.-smoothstep(.058,.082+aa,abs(vLane.z-.29));
        road *= 1.-drain*(.59+.16*cos(vLane.y*61.))*min(1.,.18/aa);
        paving = mix(paving,road,vLane.w);
      }
      diffuseColor.rgb = mix(paving,ink,paint)*(.56+.44*grain);`);
  };
  return mat;
}

// Paired braking traces straighten as the driver locks a wheel. Scatter
// coarse stones along the lip and loose rubber outside the clean line.
function debris(root, T, stops) {
  const rand = rng(1995), B = new Batch({ uv: false });
  const marks = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true,
    blending: THREE.MultiplyBlending, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  const chips = material({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.96 });
  const at = (i, d, lift) => [T.x[i] + d * T.nx[i], T.h[i] + camberY(T, i, d) + lift, -T.y[i] - d * T.ny[i]];
  for (const stop of stops) {
    for (let k = 0; k < 11; k++) {
      const a = Math.round((stop - 34 - rand() * 90) / T.ds), count = Math.floor(5 + 23 * rand());
      const shift = (rand() - 0.5) * 2, drift = (rand() - 0.5) * 2.6;
      for (const wheel of [-0.81, 0.81]) {
        const v = (n, x) => at(a + n, T.rl.alpha[a + n] + wheel + shift + drift * (n / count) ** 2 + x, 0.004);
        const width = 0.09 + rand() * 0.22, strength = 0.07 + rand() ** 2 * 0.28;
        const fade = n => Array(3).fill(1 - strength * Math.sin(Math.PI * n / count));
        for (let n = 0; n < count; n++) {
          const l = fade(n), r = fade(n + 1);
          B.quad(marks, v(n, 0), v(n, width), v(n + 1, width), v(n + 1, 0), { colors: [l, l, r, r] });
        }
      }
    }
  }
  for (const side of [1, -1]) {
    const { paved, gravel } = T.edges[side];
    for (let i = 1; i < T.N - 1; i++) {
      const stones = gravel[i] > paved[i] + 1;
      const n = stones ? rand() ** 2 * 18 : Math.abs(T.kappa[i]) * 190;
      for (let k = 0; k < n; k++) {
        const r = rand(), along = rand() * 1.8;
        const x = stones ? paved[i] + rand() - 0.35 : T.halfWidth[i] - 1.8 * rand();
        if (!stones && Math.abs(side * x - T.rl.alpha[i]) < 2.5) continue;
        const [px, py, pz] = at(i, side * x, stones ? -0.001 : 0.004);
        const a = px + T.tx[i] * along, b = py + T.grade[i] * along, c = pz - T.ty[i] * along;
        const size = 0.009 + 0.026 * rand(), tint = stones ? 0.18 + 0.33 * r : 0.008 + 0.017 * r;
        B.quad(chips, [a - size, b, c], [a, b + size * 0.8, c + size], [a + size, b, c], [a, b, c - size],
          { color: [tint * 1.14, tint, tint * 0.78] });
      }
    }
  }
  B.flush(root, m => ({ cast: false, receive: m === chips }));
}

export function buildProfiledRoad(root, T, asp, track, sc, { flag = [0, 0, 0], stops, kerbPaint = paint }) {
  asphalt(track, T);
  // Split only after adding the tyre attributes. Each section uses the
  // same vertex buffers and can be culled independently in the mirrors.
  root.add(...splitForCulling(track, 4).children);
  const mats = {
    run: apron(asp, flag),
    kerb: kerbMaterial(kerbPaint(), asp.map, .64),
    sausage: kerbMaterial(yellowPaint(), asp.map, .57),
    gravel: gravelSurface(TX.gravel(), true),
    verge: grassSurface(TX.grass(sc.grass, sc.dry), { base: sc.grass, dry: sc.dry, stripe: 0.065, verge: { edge: 6.1 } }),
  };
  mats.gravel.color.setRGB(0.88, 0.86, 0.83);
  for (const side of [1, -1]) {
    buildSanternoShoulders(root, T, side, mats);
    castings(root, T, side, mats);
  }
  debris(root, T, stops);
  return mats;
}

export function buildSanternoRoad(root, T, asp, track, sc) {
  const mats = buildProfiledRoad(root, T, asp, track, sc, {
    flag: [2780, 2840, 2930], stops: [696, 1420, 1706, 2330, 2852, 3358, 4144, 4270],
  });
  perimeter(root, T);
  return mats;
}
