import * as THREE from 'three';
import { Batch, lin, splitForCulling } from '../batch.js';
import { profileStrip, ribbon } from '../ribbons.js';
import { grassSurface, runoffSurface } from '../surface.js';
import { barrier } from '../detail.js';
import * as TX from '../textures.js';
import { cnv, canvasTex } from '../scenery_textures.js';
import { kerbWidth, contactHeight } from '../../sim/daytona/surface.js';
import { perimeter, illumination } from './perimeter.js';
import { surroundings, lakeHole } from './surroundings.js';
import { stadium } from './stadium.js';

export const florida = {
  day: { elev: 54, az: 144, hemi: .75, sun: 4.4, cover: .31, fogD: .00042,
    zen: [.038, .185, .49], hor: [.58, .71, .84], fog: [.59, .68, .77] },
  night: { floodlit: true, stars: .38, elev: 66, az: 143, sun: .81, hemi: .28,
    env: .68, exposure: 1.09, fogD: .00055, fog: [.019, .022, .039], hor: [.037, .04, .069] },
};

function mesh(root, geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.receiveShadow = true;
  root.add(m);
  return m;
}

// Use the venue's twilight fade to keep light pools in sync with the masts.
function lighting(root, T, track) {
  const { geometry, material } = track;
  const uv = geometry.attributes.uv, columns = uv.count / (T.N + 1);
  const values = new Float32Array(uv.count);
  for (let k = 0; k < values.length; k++) values[k] = illumination(T, Math.floor(k / columns) % T.N, 7 * uv.getX(k));
  geometry.setAttribute('aPool', new THREE.BufferAttribute(values, 1));
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.nightLevel = root.userData.nightLevel;
    shader.vertexShader = 'attribute float aPool; varying float vPool;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPool = aPool;');
    shader.fragmentShader = 'uniform float nightLevel; varying float vPool;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'diffuseColor.rgb *= mix(1., vPool, nightLevel);\n#include <roughnessmap_fragment>');
  };
  material.customProgramCacheKey = () => 'daytona-asphalt';
}

function grounds(root) {
  const base = [80, 119, 49];
  const grass = grassSurface(TX.mowedGrass(base, .18), { base, dry: .18, stripe: .065, stripeW: 7 });
  grass.polygonOffset = true;
  grass.polygonOffsetFactor = 1;
  grass.polygonOffsetUnits = 4;
  const lawn = new THREE.Shape();
  lawn.moveTo(-5200, -5200);
  lawn.lineTo(5200, -5200);
  lawn.lineTo(5200, 5200);
  lawn.lineTo(-5200, 5200);
  lawn.closePath();
  lawn.holes.push(lakeHole());
  const soil = new THREE.ShapeGeometry(lawn);
  const uv = soil.attributes.uv;
  for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) / 18, uv.getY(j) / 18);
  soil.rotateX(-Math.PI / 2).translate(0, -.08, 0);
  mesh(root, soil, grass);
  return grass;
}

function pavement(root, T, asp) {
  const run = runoffSurface(asp);
  const P = T.pit, O = T.oval, left = T.edges[1], right = T.edges[-1];
  // Keep the grass triangle between the through road and the chord.
  const apron = i => Math.min(18, left.paved[i]);
  const inside = i => Math.max(apron(i), P.lat(P.rel(T.ds * i)) - 4.4);
  const pave = (track, d0, d1, mask, h = -.004) => {
    const g = ribbon(track, { d0, d1, mask, compact: true, y: () => h });
    const { position: pos, uv } = g.attributes;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / 7, pos.getZ(k) / 7);
    mesh(root, g, run);
  };
  pave(T, i => -right.paved[i], i => -T.halfWidth[i]);
  pave(T, i => T.halfWidth[i], apron);
  pave(T, inside, i => left.paved[i], i => left.paved[i] > 18);
  // The speedway is continuous. Keep the two disused sections just
  // below the racing surface at the four intersections.
  pave(O, () => -9.35, () => 18, i => {
    const s = i * O.ds;
    return (s > 284 && s < 680) || (s > 2070 && s < 2420);
  }, -.023);
  return run;
}

function divider(root, T) {
  const P = T.pit;
  const mat = new THREE.MeshStandardMaterial({ map: barrier(), roughness: .9, side: THREE.DoubleSide });
  function concrete(start, end, face, height) {
    const r = i => Math.min(end, Math.max(start, P.rel(i * T.ds)));
    mesh(root, profileStrip(T, {
      d: i => face(r(i)), side: 1, compact: true, uLen: 6,
      mask: i => P.rel(i * T.ds) >= start && P.rel(i * T.ds) < end,
      profile: [[0, -.12, 0], [0, height - .04, .94], [.045, height, 1],
        [.5, height, 1], [.54, height - .04, .94], [.54, -.12, 0]],
    }), mat);
  }
  const wall = r => P.dividerAt(r) - P.wallHalf;
  concrete(P.nose0, P.nose1, wall, 1.04);
  // A second low return protects the scoring tower on the grass island.
  concrete(-190, -28, P.trackFaceAt, .87);
}

// The two uninterrupted yellow lines mark the break in the banking.
// Short lane reference dashes follow two further seams up the speedway.
function markings(root, T, line) {
  const yellow = line.clone();
  yellow.color.setHex(0xffc216);
  const oval = i => {
    const s = i * T.ds;
    return s < 284 || (s > 2320 && s < 3780) || s > 4100;
  };
  function paint(d, width, mask, material = line) {
    mesh(root, ribbon(T, { mask, compact: true, d0: d, d1: i => d(i) + width,
      y: () => .011, vScale: 10 }), material);
  }
  for (const shift of [.19, .56]) paint(i => T.halfWidth[i] - shift, .17, oval, yellow);
  for (const shift of [-2.85, 2.85]) paint(() => shift, .12, i => oval(i) && (i % 12) === 0);
  paint(i => -T.halfWidth[i] + .03, .17, i => !oval(i));
  paint(i => T.halfWidth[i] - .2, .17, i => !oval(i) && (i * T.ds < 733 || i * T.ds > 840));
}

// Cast each rib at its true pitch, including the crown and both ramps.
// The shoulder and suspension read the same height function.
function kerbs(root, T) {
  const B = new Batch();
  const kerb = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide });
  const colours = [lin('#f3cd25'), lin('#1477b4')];
  for (const side of [1, -1]) for (let i = 0; i < T.N; i++) {
    const type = T.edges[side].kerb[i];
    if (!type) continue;
    const width = kerbWidth(type), pitch = T.kerbPitch(type);
    const intervals = [0, .38, width - .26, width];
    function row(s) {
      const f = s / T.ds - i;
      const edge = T.halfWidth[i] * (1 - f) + T.halfWidth[i + 1] * f;
      return intervals.map(u => {
        const d = side * (edge + u), p = T.pit.pos(s, d);
        return [p.x, p.h + .003 + contactHeight(T, i, f, d), -p.y];
      });
    }
    let s = i * T.ds, previous = row(s);
    const end = (i + 1) * T.ds;
    for (let k = Math.floor(2 * s / pitch) + 1; s < end; k++) {
      s = Math.min(end, k * pitch / 2);
      const next = row(s), color = colours[Math.floor((k - 1) / 6) % 2];
      for (let j = 0; j < 3; j++) {
        B.quad(kerb, previous[j], next[j], next[j + 1], previous[j + 1], { color });
      }
      previous = next;
    }
  }
  B.flush(root, () => ({ cast: false, receive: true }));
  return kerb;
}

function brakingBoards(root, T, night) {
  const B = new Batch(), steel = new THREE.MeshStandardMaterial({ vertexColors: true });
  const signs = new Map();
  // Countdown boards every 100 ft. Oval boards mount directly above
  // the SAFER wall so their feet never intrude into the outside lane.
  for (const [at, side, count] of [[305,-1,6], [922,1,4], [1420,-1,3], [1700,1,5], [2115,-1,5], [3805,-1,6]]) {
    for (let n = 1; n <= count; n++) {
      const s = at - n * 30.48, i = Math.round(s / T.ds);
      const wall = T.edges[side].wall[i], high = wall < 10 || T.edges[side].paved[i] + .5 >= wall;
      const d = side * (high ? wall + .18 : Math.min(wall - 1, T.edges[side].paved[i] + 1.7));
      const a = T.pit.pos(s, d), back = T.pit.pos(s - 60, 0);
      const frame = new THREE.Matrix4().makeRotationY(Math.atan2(back.x - a.x, a.y - back.y));
      B.setFrame(frame.setPosition(a.x, a.h + (high ? 2.67 : 1.27), -a.y));
      if (!signs.has(n)) {
        const map = TX.boardNumber(String(n), '#f7f7f0', '#101827');
        signs.set(n, new THREE.MeshStandardMaterial({ map, emissiveMap: map,
          emissive: 0xffffff, emissiveIntensity: night ? .32 : 0 }));
      }
      B.box(steel, .085, 1.96, .085, 0, -.76, -.08, { color: lin('#777a7a') });
      B.box(steel, 1.18, 1.37, .08, 0, 0, -.04, { color: lin('#23232a') });
      B.quad(signs.get(n), [-.58,-.67,.01], [.58,-.67,.01], [.58,.67,.01], [-.58,.67,.01]);
    }
  }
  // The sight line at both forks leads straight down the unused oval.
  // Taper reflective cones across the bypass and point drivers left
  // from above the outer wall. The escape pavement stays unobstructed.
  const O = T.oval, amber = lin('#ff6e12'), white = lin('#fff9e8');
  for (const [start, end, to] of [[345, 370, -.5], [2136, 2169, 7]]) {
    for (let k = 0; k <= 8; k++) {
      const r = start + (end - start) * k / 8;
      const p = O.pit.pos(r, -6.5 + (to + 6.5) * k / 8);
      B.setFrame(new THREE.Matrix4().setPosition(p.x, p.h - .015, -p.y));
      B.box(steel, .54, .09, .54, 0, .035, 0, { color: lin('#1d2125') });
      B.tube(steel, [0, .08, 0], [0, .87, 0], .21, 10, { color: amber, r1: .038 });
      B.tube(steel, [0, .43, 0], [0, .61, 0], .14, 10, { color: white, r1: .101 });
    }
    const p = O.pit.pos(start + 9, -9.2);
    const frame = new THREE.Matrix4().makeRotationY(Math.atan2(O.ty[p.i], O.tx[p.i]) - Math.PI / 2 + .24);
    B.setFrame(frame.setPosition(p.x, p.h + 2.45, -p.y));
    B.box(steel, 3.6, 1.25, .12, 0, 0, 0, { color: lin('#141a20') });
    for (const x of [-1.15, 0, 1.15]) {
      B.box(steel, .08, .9, .08, x, -.99, -.06, { color: lin('#898d8e') });
      for (const s of [-1, 1]) {
        B.beam(steel, [x - .25, 0, .09], [x + .25, .47 * s, .09], .19, { color: lin('#ffcc1b') });
      }
    }
  }
  B.flush(root);
}

function grassLettering(root) {
  const [c, g] = cnv(2048, 512);
  g.font = 'italic 900 390px Arial, sans-serif';
  g.textAlign = 'center';
  g.fillStyle = '#fff';
  g.fillText('PELICAN', 1080, 400, 1680);
  for (const [k, ink] of ['#ee2734', '#f5ce24', '#2175bc', '#179562'].entries()) {
    g.fillStyle = ink;
    g.beginPath();
    const x = 30 + k * 53;
    g.moveTo(x, 400); g.lineTo(x + 100, 120); g.lineTo(x + 145, 120); g.lineTo(x + 45, 400);
    g.fill();
  }
  const paint = new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 1, alphaTest: .42,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const logo = mesh(root, new THREE.PlaneGeometry(119, 31), paint);
  logo.position.set(-37, -.064, 43);
  logo.rotation.set(-Math.PI / 2, 0, Math.PI);
}

export function buildDaytona(root, T, asp, track, line, night) {
  if (night) lighting(root, T, track);
  root.add(splitForCulling(track, 5));
  const verge = grounds(root), run = pavement(root, T, asp);
  markings(root, T, line);
  const kerb = kerbs(root, T);
  divider(root, T);
  grassLettering(root);
  perimeter(root, T, night, verge);
  stadium(root, T, night);
  surroundings(root, T, night);
  brakingBoards(root, T, night);
  return { run, kerb, verge };
}
