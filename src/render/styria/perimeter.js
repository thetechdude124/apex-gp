import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { barrier, fenceFine, contactStrip, tyreWall } from '../detail.js';
import { profileStrip, ribbonWall, ribbon, camberY } from '../ribbons.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';
import { boardNumber } from '../textures.js';

export function banner(title, bg, ink, italic = false) {
  const [c, g] = cnv(1024, 128);
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = ink;
  g.font = (italic ? 'italic ' : '') + '900 94px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(title, 512, 71, 952);
  if (title === 'LARCH LANTERN RING') {
    for (const x of [56, 934]) for (const s of [0, 18, 36]) {
      g.fillStyle = s === 18 ? '#fafafa' : '#dd1833';
      g.fillRect(x, 37 + s, 34, 18);
    }
  }
  return canvasTex(c, { repeat: true });
}

function pads() {
  const [c, g] = cnv(1024, 128), R = rng(166);
  for (let i = 0; i < 8; i++) {
    const x = i * 128;
    g.fillStyle = i < 4 ? '#172446' : '#e3e5e4'; g.fillRect(x, 0, 128, 128);
    const seam = g.createLinearGradient(x, 0, x + 128, 0);
    seam.addColorStop(0, '#0e0d1988'); seam.addColorStop(0.045, '#ffffff20');
    seam.addColorStop(0.86, '#ffffff00'); seam.addColorStop(1, '#0e0d1966');
    g.fillStyle = seam; g.fillRect(x, 0, 128, 128);
    for (const dx of [11, 117]) for (const y of [19, 101]) {
      g.fillStyle = '#22253999'; g.beginPath(); g.arc(x + dx, y, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c1c0bd'; g.fillRect(x + dx - 2, y - 2, 4, 2);
    }
  }
  for (let i = 0; i < 109; i++) {
    g.fillStyle = '#19161d17'; g.fillRect(R() * 1024, 48 + R() * 68, 125 * R(), R() * 4);
  }
  return canvasTex(c, { repeat: true });
}

function steelBeam() {
  const [c, g] = cnv(1024, 96), R = rng(771);
  g.fillStyle = '#c2c7cb'; g.fillRect(0, 0, 1024, 96);
  for (let n = 0; n < 1700; n++) {
    g.fillStyle = R() < 0.5 ? '#25252615' : '#fafafa18';
    g.fillRect(1024 * R(), 96 * R(), 46 * R(), 1);
  }
  g.fillStyle = '#535862'; g.fillRect(4, 0, 4, 96);
  g.fillStyle = '#efefeb'; g.fillRect(8, 0, 3, 96);
  for (const x of [25, 56, 530]) for (const y of [20, 76]) {
    g.fillStyle = '#48494e'; g.beginPath(); g.arc(x, y + 2, 5, 0, 7); g.fill();
    g.fillStyle = '#fafafa'; g.fillRect(x - 3, y - 3, 6, 3);
  }
  return canvasTex(c, { repeat: true });
}

// Clearance always measured to the impact face. The energy absorbers and
// galvanised offset beams sit in front of the backing wall.
const cement = [[0, -0.16, 0], [0, 0.13, 0.1], [0.09, 0.44, 0.39], [0.09, 1.08, 0.97], [0.54, 1.08, 1], [0.54, -5, 0]];
const block = [[0.07, -0.12, 0], [0, 0.08, 0.1], [0, 1.03, 0.96], [0.1, 1.1, 1], [0.85, 1.1, 1]];
const corrugated = [[0.05, 0, 0], [0, 0.075, 0.25], [0.06, 0.16, 0.5], [0, 0.245, 0.75], [0.05, 0.32, 1]];
const rails = [0.14, 0.48, 0.82].map(h => corrugated.map(([x, y, v]) => [x, h + y, v]));
const catchNet = [[0.53, 1, 0], [0.53, 3.64, 2.64], [-0.15, 4.37, 3.64]];
const cap = [[0.49, 3.61, 0], [0.49, 3.67, 1]];

// The walls and gantries share these four designs for the lifetime of the
// circuit. The two Qatar signs use different background colours.
export function sponsorMaps(root) {
  return root.userData.sponsors ??= {
    aws: banner('ORBITAL', '#191f28', '#ffffff'),
    rolex: banner('AVIORA', '#443547', '#fff'),
    pirelli: banner('TYREX', '#263f51', '#fff'),
    heineken: banner('ISVIND', '#164466', '#ffffff'),
  };
}

export function buildPerimeter(root, T) {
  const mat = opts => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...opts });
  const concrete = mat({ map: barrier(), roughness: 0.88 });
  const panel = mat({ map: pads(), roughness: 0.79 });
  const tyres = mat({ map: tyreWall(), roughness: 0.94 });
  const back = mat({ color: 0x2d3034, roughness: 0.95 });
  const zinc = mat({ map: steelBeam(), roughness: 0.49, metalness: 0.42 });
  const metal = mat({ color: 0x9fa6a9, metalness: 0.46, roughness: 0.57 });
  const net = mat({ map: fenceFine(), transparent: true, depthWrite: false, roughness: 0.84 });
  const posts = mat({ vertexColors: true, metalness: 0.3, roughness: 0.6 });
  const shade = new THREE.MeshBasicMaterial({ map: contactStrip(), color: 0, transparent: true,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  root.userData.pitFenceMap = net.map;
  const sponsors = sponsorMaps(root);
  const adverts = [
    [mat({ map: banner('MERIDIAN AIR', '#430e28', '#ffffff') }), [[0, 238], [310, 502], [3836, 4318]]],
    [mat({ map: sponsors.aws }), [[536, 756]]],
    [mat({ map: sponsors.rolex }), [[1062, 1208], [1258, 1392]]],
    [mat({ map: sponsors.pirelli }), [[1784, 2020]]],
    [mat({ map: banner('Zentriq', '#9f1926', '#ffffff') }), [[2252, 2470]]],
    [mat({ map: sponsors.heineken }), [[2840, 3340]]],
    [mat({ map: banner('NOVERA', '#131734', '#ffffff') }), [[3552, 3622], [3730, 3812]]],
  ];
  const add = (g, material, cast = false) => {
    if (!g.index.count) return;
    if (!material.map) g.deleteAttribute('uv');
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    if (material === net) { mesh.renderOrder = 3; mesh.userData.noAO = true; }
    root.add(mesh);
  };
  const B = new Batch({ uv: false }), post = lin('#858991'), orange = lin('#fe8114');
  // The concrete timing wall hands over to a double-sided, four-beam
  // guardrail. Both faces follow the banking all the way round Turn 1.
  const P = T.pit, { start, end } = P.exitRail;
  const divider = i => i >= start && i < end;
  const faces = [];
  for (const h of [0.035, 0.375, 0.715, 1.055]) {
    faces.push(corrugated.map(([x, y, v]) => [x, h + y, v]),
      corrugated.map(([x, y, v]) => [0.27 - x, h + y, v]));
  }
  faces.push([[0.05, 1.375, 0], [0.22, 1.375, 1]]);
  add(profileStrip(T, { d: () => -P.wallD, side: -1, mask: divider, profiles: faces, uLen: 4, compact: true }), zinc, true);
  for (let i = start; i <= end; i++) {
    const p = P.pos(i * T.ds, -P.wallD - 0.135);
    const ry = Math.atan2(T.ty[i], T.tx[i]);
    B.box(posts, 0.15, 1.45, 0.15, p.x, p.h + 0.64, -p.y, { ry, color: post });
    if ((end - i) % 5 === 0) B.box(posts, 0.16, 0.085, 0.21, p.x, p.h + 1.415, -p.y, { ry, color: orange });
  }
  B.flush(root);
  for (const side of [1, -1]) {
    const { wall, gravel, paved, paint, open } = T.edges[side];
    const rail = side > 0 ? T.armcoL : T.armcoR;
    const closed = i => !open?.[i] && (side !== T.pit.side || !T.pit.entryGap[i]);
    const impact = i => closed(i) && !(side === T.pit.side && T.pit.zone[i])
      && (gravel[i] > paved[i] + 1 || paint[i] > 0.1 || (side === 1 && wall[i] >= 20));
    const beam = i => closed(i) && rail[i] && !impact(i);
    const plain = i => closed(i) && !beam(i) && !impact(i);
    const sweep = (material, mask, uLen, cast, ...profiles) =>
      add(profileStrip(T, { d: i => side * wall[i], side, profiles, mask, uLen, compact: true }), material, cast);
    sweep(concrete, plain, 7, true, cement);
    sweep(panel, impact, 8, true, block);
    sweep(tyres, impact, 5.4, false, [[0.85, 0.16, 0], [0.85, 1.38, 1]]);
    sweep(back, impact, 4, false, [[0.85, 1.38, 1], [1.62, 1.38, 0.5], [1.62, -5, 0]]);
    sweep(concrete, beam, 7, false, [[0.3, -5, 0], [0.3, 0.17, 0.3]]);
    sweep(zinc, beam, 4, true, ...rails);
    sweep(net, closed, 1.22, false, catchNet);
    sweep(metal, closed, 3, false, cap, [[-0.16, 4.34, 0], [-0.16, 4.4, 1]]);
    add(ribbon(T, { d0: i => side * wall[i], d1: i => side * (wall[i] - 0.88),
      mask: i => closed(i) && !open?.[i - 1], compact: true, y: () => 0.005 }), shade);
    for (const [ad, zones] of adverts) {
      // Follow the island right up to the striped pit wall.
      const active = i => closed(i) && (side !== P.side || !P.zone[i] || (i >= P.entryNose && !P.wall[i]))
        && !(side === -1 && i * T.ds > 1222 && i * T.ds < 1314)
        && zones.some(([a, b]) => a <= i * T.ds && i * T.ds < b);
      add(ribbonWall(T, i => side * (wall[i] - 0.024), 0.13, 1.1, side * 8, 1, active, true), ad);
    }

    // A fixed spacing in world metres keeps posts at the escape roads
    // as close together as those looking up the hill at the hairpin.
    let remaining = 0, count = 0;
    const base = i => {
      const d = side * wall[i];
      return [T.x[i] + T.nx[i] * d, T.h[i] + camberY(T, i, d), -T.y[i] - T.ny[i] * d];
    };
    const upright = at => {
      B.beam(posts, at(0.55, -0.2), at(0.55, 3.65), 0.1, { color: post });
      B.beam(posts, at(0.55, 3.65), at(-0.14, 4.4), 0.095, { color: post });
    };
    for (let i = 0; i < T.N; i++) {
      if (i % 350 === 0) B.flush(root, () => ({ cast: false }));
      if (!closed(i)) { remaining = 0; continue; }
      const j = (i + 1) % T.N, a = base(i), b = base(j);
      // Cap the tyre stacks at the meadow. The run after the opening
      // starts with a post, so only the upstream end needs an extra one.
      if (open?.[i - 1] || open?.[j]) {
        const k = open[j] ? j : i, [x, y, z] = open[j] ? b : a;
        const end = (d, h) => [x + side * d * T.nx[k], y + h, z - side * d * T.ny[k]];
        for (const [lo, hi, top] of [[0, 0.85, 1.1], [0.85, 1.62, 1.38]]) {
          B.quad(posts, end(lo, -1), end(hi, -1), end(hi, top), end(lo, top), { color: lin('#2d3034') });
        }
        if (open[j]) upright(end);
      }
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      for (; remaining < len; remaining += 4.8) {
        const f = remaining / len, mix = (a, b) => a + (b - a) * f;
        const at = (d, h) => [mix(a[0], b[0]) + side * d * mix(T.nx[i], T.nx[j]),
          mix(a[1], b[1]) + h, mix(a[2], b[2]) - side * d * mix(T.ny[i], T.ny[j])];
        upright(at);
        if (beam(i)) B.beam(posts, at(0.14, -0.2), at(0.14, 1.14), 0.17, { color: post });
        if (++count % 6 === 0) B.box(posts, 0.14, 0.34, 0.14, ...at(0.46, 1.68), { color: orange });
      }
      remaining -= len;
    }
  }
  B.flush(root, () => ({ cast: false }));
  markers(root, T, posts);
}

function markers(root, T, frame) {
  const B = new Batch(), faces = new Map(), grey = lin('#58606b');
  for (const [s, side, max] of [[306, 1, 150], [1250, 1, 200], [1250, -1, 150], [2050, 1, 200],
    [2050, -1, 150], [2530, -1, 100], [2850, -1, 100], [3620, 1, 150], [3620, -1, 150], [3850, 1, 50]]) {
    for (let n = 50; n <= max; n += 50) {
      if (!faces.has(n)) faces.set(n, new THREE.MeshStandardMaterial({ map: boardNumber(String(n)), vertexColors: true }));
      const i = Math.round((s - n) / T.ds);
      const d = side * Math.min(T.halfWidth[i] + 4.1, T.edges[side].wall[i] - 1);
      const p = T.pit.pos(i * T.ds, d);
      B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2 - side * 0.18)
        .setPosition(p.x, p.h, -p.y));
      for (const x of [-0.44, 0.44]) B.box(frame, 0.06, 1, 0.06, x, 0.4, -0.1, { color: grey });
      B.box(frame, 1.54, 1.23, 0.09, 0, 1.07, -0.05, { color: grey });
      B.quad(faces.get(n), [-0.74, 0.49, 0], [0.74, 0.49, 0], [0.74, 1.65, 0], [-0.74, 1.65, 0]);
    }
  }
  B.flush(root);
}
