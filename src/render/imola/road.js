// Enzo e Dino Ferrari: painted concrete, escape roads and the gravel beds.
import * as THREE from 'three';
import { profiles, kerbVertex, peak, trapCols } from '../../sim/imola_surface.js';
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
  mat.customProgramCacheKey = () => 'imola-asphalt';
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

// Black transfer on top of the two Gresini anti-cuts. The leading edge
// remains bright yellow, with more scuffing over the crown.
function yellowPaint() {
  const [c, g] = cnv(384, 1024), rand = rng(1994);
  g.fillStyle = '#ffbb09';
  g.fillRect(0, 0, c.width, c.height);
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

function castings(root, T, side, mats) {
  const e = T.edges[side], batch = new Batch();
  for (let i = 0; i < T.N - 1; i++) {
    if (i % 420 === 0) batch.flush(root, () => ({ cast: false }));
    const type = e.kerb[i], p = profiles[type];
    if (!p) continue;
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
    const u = x => (type === 4 ? 0.501 : 0.001) + 0.498 * Math.min(1, x / width);
    const raisedU = x => (x - p.yellow) / (p.section.at(-1)[0] - p.yellow);
    let last = row(a);
    for (let k = 1; k < rows.length; k++) {
      const m = rows[k - 1], n = rows[k], next = row(n);
      const dark = ((m + n) / (2 * p.pitch)) % 1 > peak;
      const start = side > 0 ? next : last, end = side > 0 ? last : next;
      const v = (side > 0 ? n : m) / (8 * p.pitch), w = (side > 0 ? m : n) / (8 * p.pitch);
      for (let q = 1; q < p.section.length; q++) {
        const x = p.section[q - 1][0], y = p.section[q][0], yellow = p.yellow && x >= p.yellow;
        const shade = dark && !yellow ? 0.69 : 1;
        batch.quad(yellow ? mats.sausage : mats.kerb, start[q - 1], start[q], end[q], end[q - 1], {
          uv: [yellow ? raisedU(x) : u(x), v, yellow ? raisedU(y) : u(y), w], color: [shade, shade, shade],
        });
      }
      last = next;
    }
  }
  batch.flush(root, () => ({ cast: false }));
}

// Planar projection avoids stretching gravel aggregate across the fans.
function planar(g, scale) {
  const { position: p, uv } = g.attributes;
  for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / scale, -p.getZ(k) / scale);
  return g;
}

export function buildImolaShoulders(root, T, side, mats) {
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
  const pit = i => side === T.pit.side && T.pit.zone[i];
  const drop = (i, t, d) => -(pit(i) ? 0.03 : 0.002) * Math.min(1, (Math.abs(d) - w[i]) * 3);
  for (const [a, b] of split(w, paved)) {
    const g = strip(a, b, {
      y: drop, cols: 3,
      color: (i, t, d) => {
        const r = T.pit.rel(i * T.ds);
        const apron = pit(i) && r > T.pit.nose0 && r < T.pit.nose1;
        return [Math.abs(d) - w[i], apron ? T.pit.wallD - w[i] : green[i], i * T.ds * side];
      },
    });
    g.setAttribute('aApron', g.attributes.color);
    g.deleteAttribute('color');
    add(root, planar(g, 7), mats.run);
  }

  for (const [a, b] of split(paved, gravel)) {
    // Keep the original station in V until planar() replaces the UVs. A
    // compact strip skips whole stretches between the two gravel fans.
    const trap = strip(a, b, { cols: trapCols, uScale: side, vScale: T.ds, y: () => -0.002 });
    const { position, uv } = trap.attributes, rake = new Float32Array(uv.count);
    for (let k = 0; k < uv.count; k++) {
      const i = uv.getY(k) % T.N;
      if (b === gravel && e.fan?.[i]) {
        const p = e.fan[i][k % (trapCols + 1)];
        position.setXYZ(k, p.x, p.h - 0.002, -p.y);
      }
      rake[k] = uv.getX(k);
    }
    trap.computeVertexNormals();
    trap.setAttribute('aRake', new THREE.BufferAttribute(rake, 1));
    add(root, planar(trap, GRAVEL_TILE), mats.gravel);
  }

  for (const [a, b] of split(gravel, wall)) {
    const grass = strip(a, b, { cols: 2, uScale: side / 20, vScale: 12, y: () => -0.002 });
    add(root, grass, mats.verge);
  }
}

function apron(asp) {
  const mat = material({ map: asp.map, normalMap: asp.normal, normalScale: new THREE.Vector2(0.24, 0.24), roughness: 0.82 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec3 aApron; varying vec3 vApron;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vApron = aApron;');
    sh.fragmentShader = 'varying vec3 vApron;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float x = vApron.x;
      float aa = max(.005, fwidth(x)*.55);
      float paint = 1.-smoothstep(vApron.y-aa,vApron.y+aa,x);
      float s = vApron.z;
      vec3 ink = vec3(.008,.335,.135);
      // Acque Minerali's flag wraps around the lip of the outer gravel.
      if (s>2780. && s<2930.) ink = s<2840. ? vec3(.83,.81,.75) : vec3(.65,.017,.034);
      float pitting = smoothstep(2.2,2.35,x)*smoothstep(-4600.,-4550.,s)*(1.-smoothstep(-4400.,-4380.,s));
      ink = mix(ink,vec3(.22,.032,.067),pitting);
      float grain = clamp(diffuseColor.g/.085,.38,1.6);
      diffuseColor.rgb = mix(vec3(.1,.097,.095),ink,max(paint,pitting))*(.56+.44*grain);`);
  };
  return mat;
}

// Paired braking traces straighten as the driver locks a wheel. Scatter
// coarse stones along the lip and loose rubber outside the clean line.
function debris(root, T) {
  const rand = rng(1995), B = new Batch({ uv: false });
  const marks = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true,
    blending: THREE.MultiplyBlending, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  const chips = material({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.96 });
  const at = (i, d, lift) => [T.x[i] + d * T.nx[i], T.h[i] + camberY(T, i, d) + lift, -T.y[i] - d * T.ny[i]];
  for (const stop of [696, 1420, 1706, 2330, 2852, 3358, 4144, 4270]) {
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

export function buildImolaRoad(root, T, asp, track, sc) {
  asphalt(track, T);
  // Split only after adding the tyre attributes. Each section uses the
  // same vertex buffers and can be culled independently in the mirrors.
  root.add(...splitForCulling(track, 4).children);
  root.userData.pitAsphalt = asp;
  const mats = {
    run: apron(asp),
    kerb: material({ map: paint(), vertexColors: true, roughness: 0.64, polygonOffset: true, polygonOffsetFactor: -1 }),
    sausage: material({ map: yellowPaint(), vertexColors: true, roughness: 0.57 }),
    gravel: gravelSurface(TX.gravel(), true),
    verge: grassSurface(TX.grass(sc.grass, sc.dry), { base: sc.grass, dry: sc.dry, stripe: 0.065, verge: { edge: 6.1 } }),
  };
  mats.gravel.color.setRGB(0.88, 0.86, 0.83);
  for (const side of [1, -1]) {
    buildImolaShoulders(root, T, side, mats);
    castings(root, T, side, mats);
  }
  debris(root, T);
  perimeter(root, T);
  return mats;
}
