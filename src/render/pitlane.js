// Pit lane, pit building and garages, DRS boards and road markings, and the glowing
// markers that guide the player (grid slot, pit entry). Sim (x, y, h) maps to three (x, h, -y).
import { boxBrakeDistance, boxOffset } from '../sim/pit.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { makeFigure } from './figures.js';
import { pits as daytonaPits } from './daytona/pits.js';
import { markAerodromeLane } from './aerodrome/pit.js';
import { markSanternoLane } from './santerno/pits.js';
import { markFork, pitSignals } from './suzuka/pits.js';
import { markMonzaLane, monzaSignals } from './monza/pits.js';
import { camberY } from './ribbons.js';
import { fenceFine } from './detail.js';
import { upgradeScenery } from './scenery.js';
import { getVenue, venueFlush } from './grandstand.js';
import { Batch, lin } from './batch.js';
import { lattice, trussZ } from './furniture.js';
import { FRONT_X, REAR_X } from './carmodel.js';
import { buildPitBuilding, buildPitWallStands } from './pitbuilding.js';
import { buildGarages } from './indianapolis/garages.js';
import { markPitRoad } from './indianapolis/road.js';
import { markHallbergApron } from './hallbergPits.js';

const V = (x, y, h) => new THREE.Vector3(x, h, -y);

function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Santerno's exit continues into the first banked section. Match the height
// of the shoulder ribbons so the markings stay visible through the merge.
function pitHeight(T, p, d, r) {
  if (T.id !== 'santerno' && T.id !== 'suzuka') return p.h;
  const f = ((r + T.length) % T.length) / T.ds - p.i;
  return p.h + (1 - f) * camberY(T, p.i, d) + f * camberY(T, (p.i + 1) % T.N, d);
}

// flat strip between relative lap distances r0..r1, lateral offsets d0(r)..d1(r) on the pit side
function strip(T, r0, r1, d0, d1, y = 0, step = 2, uvScale = 1 / 7, color = null) {
  const P = T.pit, pos = [], uv = [], idx = [], col = [], o = {};
  const n = Math.max(1, Math.ceil((r1 - r0) / step));
  for (let k = 0; k <= n; k++) {
    const r = r0 + ((r1 - r0) * k) / n;
    for (const d of [d0(r), d1(r)]) {
      P.pos(r, P.side * d, o);
      pos.push(o.x, pitHeight(T, o, P.side * d, r) + y, -o.y); uv.push(d * uvScale, r * uvScale);
      if (color) col.push(color.r, color.g, color.b);
    }
  }
  for (let k = 0; k < n; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // A tapered surface may start at a single point.
  if (g.attributes.normal.getY(n) < 0) {
    const ix = g.index.array;
    for (let q = 0; q < ix.length; q += 3) { const t = ix[q + 1]; ix[q + 1] = ix[q + 2]; ix[q + 2] = t; }
    g.computeVertexNormals();
  }
  return g;
}

// vertical strip (wall face) at lateral d(r) between heights y0..y1
function wallStrip(T, r0, r1, d, y0, y1, uLen = 6, step = 2) {
  const P = T.pit, pos = [], uv = [], idx = [], o = {};
  const n = Math.max(1, Math.ceil((r1 - r0) / step));
  for (let k = 0; k <= n; k++) {
    const r = r0 + ((r1 - r0) * k) / n;
    P.pos(r, P.side * d(r), o);
    const h = pitHeight(T, o, P.side * d(r), r);
    pos.push(o.x, h + y0, -o.y, o.x, h + y1, -o.y);
    uv.push(r / uLen, 0, r / uLen, (y1 - y0) / uLen);
  }
  for (let k = 0; k < n; k++) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function signTexture(lines, bg, fg, arrow = 0) {
  return canvasTex(256, 128, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(5, 5, 246, 118);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const big = lines.length === 1;
    g.font = `900 ${big ? 78 : 60}px Arial`;
    g.fillText(lines[0], arrow ? 108 : 128, big ? 68 : 46, arrow ? (big ? 161 : 190) : 230);
    if (!big) { g.font = '700 26px Arial'; g.fillText(lines[1], 128, 98, 230); }
    if (arrow) { g.beginPath(); const x = 214, y = big ? 64 : 46; g.moveTo(x - arrow * 18, y - 26); g.lineTo(x + arrow * 20, y); g.lineTo(x - arrow * 18, y + 26); g.closePath(); g.fill(); }
  });
}

// Keep the reflective sign legible under the floodlights.
function pitGateSign(P, outbound, limited) {
  const map = canvasTex(1024, 384, (g, w, h) => {
    g.fillStyle = outbound ? '#00834b' : '#104791'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 205px Arial'; g.fillText(outbound ? 'PIT EXIT' : 'PIT ENTRY', w / 2, 145, 914);
    g.font = 'bold 76px Arial'; g.fillText(!limited ? 'NO SPEED LIMIT' : outbound ? 'SPEED LIMIT ENDS' : Math.round(P.speed * 3.6) + ' KM/H LIMIT', w / 2, 301, 900);
  });
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

function pitLegend(root, P, outbound, end = outbound ? P.lim1 : P.lim0) {
  const map = canvasTex(512, 256, (g, w, h) => {
    g.font = '900 162px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.fillText(outbound ? 'PIT EXIT' : 'PIT IN', w / 2, h / 2, w - 10);
  });
  const g = new THREE.PlaneGeometry(1, 1, 1, 12), pos = g.attributes.position;
  // Follow the shortcut's own normals. Progress through the hairpin is
  // measured along the main track, so one metre on the lane spans several.
  const scale = P.exitPath && !P.exitPath.long ? 2.4 : 1;
  for (let i = 0; i < pos.count; i++) {
    const p = P.lanePos(end - scale * (1 + (0.5 - pos.getY(i)) * 5), -P.side * 5 * pos.getX(i));
    pos.setXYZ(i, p.x, p.h + .025, -p.y);
  }
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  root.add(new THREE.Mesh(g, material));
}

function addSign(root, T, i, d, tex, w = 2.4, h = 1.2, y = 2.3) {
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, side: THREE.DoubleSide }));
  board.position.copy(V(T.x[i] + T.nx[i] * d, T.y[i] + T.ny[i] * d, T.h[i] + camberY(T, i, d) + y));
  board.rotation.y = Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2;
  if (T.id === 'aerodrome' || T.id === 'monza' || T.id === 'suzuka') board.translateZ(.06); // Keep the posts behind the face.
  board.castShadow = true;
  const legMat = new THREE.MeshStandardMaterial({ color: 0x70767c, metalness: 0.6, roughness: 0.45 });
  for (const s of [-1, 1]) {
    const foot = T.id === 'aerodrome' ? .6 : 0;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, y + foot, 6), legMat);
    const dd = d + s * w * 0.36;
    leg.position.copy(V(T.x[i] + T.nx[i] * dd, T.y[i] + T.ny[i] * dd, T.h[i] + camberY(T, i, dd) + (y - foot) / 2));
    root.add(leg);
  }
  root.add(board);
  return board;
}

// text painted on the road, read by a driver approaching it
function roadPaint(root, T, i, d, tex, len, wid) {
  const g = new THREE.PlaneGeometry(wid, len, 1, 6);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false }));
  m.position.copy(V(T.x[i] + T.nx[i] * d, T.y[i] + T.ny[i] * d, T.h[i] + 0.012));
  m.rotation.order = 'YZX';
  m.rotation.y = Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2;
  m.rotation.x = Math.atan(T.grade[i]);
  m.receiveShadow = true;
  root.add(m);
  return m;
}

// ---------- tyre-change choreography, shared by the crew (below) and the car's own wheels (main.js).
// f is the stop's progress 0..1. Offsets are relative to the hub: x along the car, z outward from
// the car, h height above where the wheel sits on the ground.
const c01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const seg = (f, a, b) => c01((f - a) / (b - a));
const ez = (t) => { t = c01(t); return t * t * (3 - 2 * t); };
const outBack = (t) => { t = c01(t); const k = 1.70158; return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2); };
const outCubic = (t) => 1 - Math.pow(1 - c01(t), 3);
export const STAGGER = [0, 0.012, 0.03, 0.022]; // the four corners are never perfectly in step

// how far the car is up on its jacks: a quick lift with a little overshoot, then dropped (and it settles)
export function jackLift(f) {
  const up = outBack(seg(f, 0.02, 0.09)), down = seg(f, 0.86, 0.9);
  const settle = f > 0.9 ? -0.012 * Math.sin(Math.PI * seg(f, 0.9, 0.97)) * (1 - seg(f, 0.9, 0.97)) : 0;
  return 0.075 * up * (1 - down * down) + settle;
}

export function wheelSwap(f) {
  const lift = jackLift(f);
  // old wheel: nut off, pulled straight off the axle, carried back and set down on the ground
  const pull = outCubic(seg(f, 0.16, 0.23)), carry = ez(seg(f, 0.23, 0.4)), lower = ez(seg(f, 0.25, 0.36));
  const old = { x: -0.55 * carry, z: 0.42 * pull + 1.08 * carry, h: lift * (1 - lower), roll: (0.55 * carry) / 0.36 + (f > 0.09 && f < 0.17 ? Math.sin(f * 900) * 0.02 : 0), tilt: 0.07 * Math.sin(Math.PI * seg(f, 0.16, 0.3)) };
  // new wheel: waiting upright on the ground ahead of the axle, carried in, lifted, pushed home
  const bring = ez(seg(f, 0.44, 0.6)), raise = ez(seg(f, 0.47, 0.58)), push = outBack(seg(f, 0.6, 0.68));
  const neu = { x: 0.55 * (1 - bring), z: 1.5 - 1.08 * bring - 0.42 * push, h: lift * raise, roll: (-0.55 * (1 - bring)) / 0.36 + (f > 0.68 && f < 0.8 ? Math.sin(f * 900) * 0.02 : 0), tilt: -0.06 * Math.sin(Math.PI * seg(f, 0.5, 0.66)) };
  return {
    lift, old, neu,
    showOld: f < 0.43, showNew: f >= 0.52,          // which of the two the car's own wheel is playing
    gun: (f > 0.09 && f < 0.17) || (f > 0.68 && f < 0.8) ? 1 : 0,
    gunIn: Math.max(ez(seg(f, 0.05, 0.09)) * (1 - ez(seg(f, 0.17, 0.21))), ez(seg(f, 0.64, 0.68)) * (1 - ez(seg(f, 0.8, 0.84)))),
    leanOff: -0.24 * Math.sin(Math.PI * seg(f, 0.15, 0.25)) + 0.1 * Math.sin(Math.PI * seg(f, 0.25, 0.4)),
    leanOn: 0.1 * Math.sin(Math.PI * seg(f, 0.44, 0.6)) + 0.26 * Math.sin(Math.PI * seg(f, 0.59, 0.7)),
    stepOff: Math.abs(Math.sin(carry * Math.PI * 3)) * 0.03, stepOn: Math.abs(Math.sin(bring * Math.PI * 3)) * 0.03,
    clear: ez(seg(f, 0.8, 0.9)),                      // fitters step back before the release
  };
}

export function buildPitLane(root, T, opts = {}) {
  const teams = opts.teams || [], limited = opts.pitLimit !== false;
  // Valles and Monaco build the pit signals and signs with their own venues.
  if (T.id === 'daytona') daytonaPits(root, T, limited, opts.night, teams);
  else if (T.id !== 'valles' && T.id !== 'monaco') {
    buildPitStructures(root, T, teams, limited);
    buildPitGantries(root, T, limited);
  }
  const fx = buildPitCrewAndGuide(root, T, teams);
  return { ...fx, ...buildBoxGuide(root, T, opts.box ?? 0, fx.guide, limited) };
}

function pitApron(root, T, add, venue, outer) {
  // These circuits already include the fast lane and apron in their road meshes.
  if (T.id === 'santerno' || T.id === 'aerodrome' || T.id === 'monza' || T.id === 'suzuka' || T.id === 'indianapolis') return null;
  const P = T.pit, w2 = T.width / 2;
  // ---------- surfaces: apron + lane, working area, paddock
  const po = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
  // Ardennes's road mesh already includes the lane and apron.
  const asp = !P.exitPath || P.bypass ? (root.userData.pitAsphalt ?? TX.asphalt()) : null;
  const laneMat = asp && new THREE.MeshStandardMaterial({ map: asp.map, normalMap: asp.normal, normalScale: new THREE.Vector2(0.28, 0.28), color: 0xd6d8dc, roughness: 0.93, ...po });
  const conc = TX.concrete(); conc.repeat.set(1, 1);
  const paddockMat = new THREE.MeshStandardMaterial({ map: conc, color: 0xb9bcc0, roughness: 0.95, ...po });
  if (laneMat) venue.lightPavement?.(laneMat, 7);
  venue.lightPavement?.(paddockMat, 5);
  const apron = P.apron;
  if (apron) {
    // Share the seam right through the curve and taper back into the verge.
    add(strip(T, P.e1, P.x1, () => apron.verge - .04, apron.asphalt, -.009, 1), laneMat);
    add(strip(T, P.e1, P.x1, apron.asphalt, apron.concrete, -.009, 1, 1 / 5), paddockMat);
  } else {
    const lim = r => Math.max(w2 + 1.6, Math.min(outer(r) - .25, P.garageD + 1.5));
    const start = P.exitPath ? P.nose0 : P.bypass ? P.e1 + 4 : P.e0 + 20;
    const end = P.exitPath ? P.nose1 - 2 : P.exitLaneD != null ? P.nose1 + 25 : P.x1 - 20;
    if (P.exitRail) {
      // The banked shoulder carries the asphalt through Styria's merge.
      const join = r => THREE.MathUtils.smoothstep(r, P.e1, P.nose0);
      const inner = r => THREE.MathUtils.lerp(P.laneD - P.bypass.halfW, P.wallD, join(r));
      const edge = r => THREE.MathUtils.lerp(P.laneD + P.bypass.halfW, lim(r), join(r));
      add(strip(T, P.e1, P.exitRail.end * T.ds, inner, edge, -0.012), laneMat);
    } else if (!P.exitPath) add(strip(T, P.bypass ? P.e1 - 16 : P.e0 - 60, P.x1 + 50, () => w2 + 1.4, lim, -.012), laneMat);
    if (end > start + 10) add(strip(T, start, end, lim, r => Math.max(lim(r), outer(r) - .25), P.exitPath ? .009 : -.014, 2, 1 / 5), paddockMat);
  }
  // peel-off apron at the bypass pit entry opening (blends smoothly from track edge into the bypass road)
  if (apron?.forkEnd != null) {
    add(strip(T, P.e0, apron.forkEnd, () => apron.verge - .04, apron.concrete, -.012, 1), laneMat);
  } else if (P.bypass && P.entryEnd != null && !P.entryGuide) {
    add(strip(T, P.e0 - 24, P.entryEnd + 8, () => w2 + 0.1, (r) => Math.max(w2 + 1.6, outer(r) - 0.2), -0.012), laneMat);
  }
  return laneMat;
}

function laneMarkings(root, T, { ln, bar, white, yellow, gateHalf }) {
  if (T.id === 'indianapolis') {
    pitLegend(root, T.pit, false, T.pit.e1);
    pitLegend(root, T.pit, false);
    pitLegend(root, T.pit, true);
    return markPitRoad(T.pit, ln, bar, yellow);
  }
  if (T.id === 'aerodrome') return markAerodromeLane(T, ln, bar, yellow);
  if (T.id === 'santerno') return markSanternoLane(T, ln, bar, yellow);
  if (T.id === 'suzuka') {
    pitLegend(root, T.pit, false, -490);
    pitLegend(root, T.pit, false);
    pitLegend(root, T.pit, true);
    return markFork(T, ln, bar, yellow);
  }
  if (T.id === 'monza') {
    pitLegend(root, T.pit, false, T.pit.nose0 - 47);
    pitLegend(root, T.pit, true);
    return markMonzaLane(T, ln, bar, yellow);
  }
  const P = T.pit, w2 = T.width / 2, exit = P.exitPath, apron = P.apron;
  if (exit) {
    pitLegend(root, P, true);
    const d = P.lat(P.lim1);
    bar(P.lim1, d - gateHalf + .5, d + gateHalf - .5, 1.05, new THREE.Color(0x13df77));
  } else if (apron) {
    markHallbergApron(P, ln, bar, yellow, new THREE.Color(0x18715e));
    pitLegend(root, P, false);
    pitLegend(root, P, true);
  } else {
    if (P.exitRail) ln(P.e1, P.exitRail.innerEnd, P.exitRail.inner, 0.2);
    else ln(P.e1 - (P.bypass ? 6 : 20), P.exitLaneD != null ? P.nose1 + 10 : P.x0 + 20, P.laneD - P.laneHalf);
    ln(P.lim0, P.lim1, P.laneD + P.laneHalf, 0.18, yellow);
  }
  if (!P.bypass && !exit && !apron) {
    ln(P.e0 + 25, P.e1, r => P.lat(r) + 3.3);
    ln(P.e0 - 40, P.nose0, w2 + 0.35, 0.14);
  }
  if (P.exitRail) {
    ln(P.lim1, P.exitRail.outerEnd, P.exitRail.outer, 0.2);
  } else if (!exit && P.exitLaneD != null) {
    ln(P.nose1, P.x1 - 10, w2 + 1.48, 0.24, white);
    ln(P.nose1, P.x1 - 18, r => P.lat(r) + P.laneHalf, 0.18, white);
  } else if (!exit && !apron) {
    ln(P.x0, P.x1 - 25, (r) => P.lat(r) + 3.3);                                                   // outside edge of the exit road
    ln(P.nose1, P.x1 + 40, w2 + 0.35, 0.14);                                                      // pit exit line
  }
  bar(P.lim0, P.laneD - P.laneHalf, P.laneD + P.laneHalf, exit || apron ? .9 : .5);
  if (!exit) bar(P.lim1, P.laneD - P.laneHalf, P.laneD + P.laneHalf, apron ? 1 : .5, apron ? new THREE.Color(0x15e684) : white);
  // hatching on the wedge ahead of the pit wall nose
  const hatchStart = P.exitPath ? P.e1 - 10 : P.bypass ? P.nose0 - 18 : P.nose0 - 34;
  for (let r = hatchStart; !apron && !P.entryWall && r < P.nose0 - 3; r += 4.5) {
    const half = 0.25 + ((r - hatchStart) / Math.max(10, P.nose0 - hatchStart)) * 1.4;
    bar(r, P.wallD - half, P.wallD + half, 0.7);
  }
  if (T.ardennes) {
    // A marked refuge beside each end of the garages, outside the fast lane.
    for (const [a, b] of [[-219, -191], [115, 143]]) {
      ln(a, b, 18.6, .16);
      ln(a, b, 22, .16);
      bar(a, 18.52, 22.08, .16);
      bar(b - .16, 18.52, 22.08, .16);
      for (let r = a + .2; r < b - 2.4; r += 2.8) {
        const d = x => 18.7 + (x - r) * 3.2 / 2.4;
        ln(r, r + 2.4, d, .34);
      }
    }
  }
}

function buildPitStructures(root, T, teams, limited) {
  const aerodrome = T.id === 'aerodrome';
  const P = T.pit, N = T.N, w2 = T.width / 2, side = P.side, L = T.length;
  const wallArr = side === 1 ? T.wallL : T.wallR;
  const outer = (r) => { const fi = (((r % L) + L) % L) / T.ds, i = Math.floor(fi) % N, j = (i + 1) % N, f = fi - Math.floor(fi); return wallArr[i] + (wallArr[j] - wallArr[i]) * f; };
  const idxAt = (r) => Math.round((((r % L) + L) % L) / T.ds) % N;
  const add = (g, mat, shadow = true) => { const m = new THREE.Mesh(g, mat); m.receiveShadow = shadow; root.add(m); return m; };

  // finish the scenery world.js laid out (trees, grandstands, trackside furniture)
  root.userData.apexTeams = teams;
  try { upgradeScenery(root, T); } catch (err) { console.error('scenery upgrade failed', err); }

  const venue = getVenue(root);
  const laneMat = pitApron(root, T, add, venue, outer);

  const apron = P.apron;
  // ---------- paint
  const white = new THREE.Color(0.93, 0.93, 0.93), yellow = new THREE.Color(0.95, 0.78, 0.1);
  const paint = [];
  const lineY = P.exitPath || T.id === 'suzuka' || T.id === 'indianapolis' ? .018 : .004;
  const ln = (r0, r1, d, w = 0.18, c = white, y = lineY) => paint.push(strip(T, r0, r1, (r) => (typeof d === 'function' ? d(r) : d) - w / 2, (r) => (typeof d === 'function' ? d(r) : d) + w / 2, y, P.exitPath || apron ? 1 : 2, 1, c));
  const bar = (r, d0, d1, w = 0.4, c = white) => paint.push(strip(T, r, r + w, () => d0, () => d1, lineY, 1, 1, c));
  const exit = P.exitPath;
  const gateHalf = exit && (exit.long ? exit.enduranceWidth : exit.width);
  laneMarkings(root, T, { ln, bar, white, yellow, gateHalf });
  // team boxes
  const paintBays = apron || T.id === 'monza' || T.id === 'suzuka' || T.id === 'indianapolis';
  P.boxes.forEach((rb, k) => {
    const t = teams[k];
    const c = new THREE.Color(t ? t.color : '#ffffff');
    if (c.getHSL({}).l < 0.25) c.offsetHSL(0, 0, 0.3);
    const a = rb - 3.4, b = rb + 3.7, d0 = P.boxD - 1.7, d1 = P.boxD + 1.7;
    if (paintBays) {
      bar(a, d1 + .25, P.garageD - .25, b - a, c);
      ln(rb - 9, a, P.boxD, .12, yellow);
      ln(b, rb + 9, P.boxD, .12, yellow);
    }
    ln(a, b, d0, 0.14, c); ln(a, b, d1, 0.14, c);
    bar(a, d0, d1, 0.14, c);
    if (paintBays) {
      // Project the front axle mark beyond both tyres for the mechanics.
      bar(b, d0, d1, .14, c);
      bar(rb + FRONT_X - .1, d0 - .4, P.boxD - 1.1, .2);
      bar(rb + FRONT_X - .1, P.boxD + 1.1, d1 + .4, .2);
    } else bar(b, d0 - .4, d1 + .4, .3, white);
    for (const rr of [rb + FRONT_X, rb + REAR_X]) for (const dd of [-1, 1]) bar(rr - 0.35, P.boxD + dd * 0.8 - 0.25, P.boxD + dd * 0.8 + 0.25, 0.7, yellow);
  });
  const paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  venue.lightPavement?.(paintMat, 1);
  add(mergeGeometries(paint), paintMat);
  for (const g of paint) g.dispose();

  // ---------- pit wall with debris fence, timing stands and nose markers
  const wallMat = new THREE.MeshStandardMaterial({ map: TX.concrete(), color: 0xe8e8e6, roughness: 0.85, side: THREE.DoubleSide });
  const wallStart = P.entryWall?.start ?? P.nose0;
  const wd = P.entryWall?.offset ?? (() => P.wallD), halfWall = P.wallHalf ?? .28;
  const trackFace = r => wd(r) - halfWall, pitFace = r => wd(r) + halfWall;
  const wg = [
    wallStrip(T, wallStart, P.nose1, trackFace, 0, 1.05),
    wallStrip(T, wallStart, P.nose1, pitFace, 0, 1.05),
    strip(T, wallStart, P.nose1, trackFace, pitFace, 1.05, 2, 1),
  ];
  add(mergeGeometries(wg), wallMat).castShadow = true;
  for (const g of wg) g.dispose();
  const stripeTex = canvasTex(64, 16, (g) => { for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#f1f1f1' : '#c8102e'; g.fillRect(k * 16, 0, 16, 16); } }, true);
  stripeTex.repeat.set(1, 1);
  add(wallStrip(T, wallStart, P.nose1, r => wd(r) - 0.3, 0.72, 1.02, 3), new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6, side: THREE.DoubleSide }));
  // fine debris mesh, like the fence around the rest of the circuit (a faint veil, not a lattice)
  const joined = T.id === 'hallberg' || !!P.entryWall;
  const fenceStart = joined ? wallStart : wallStart + 14;
  const fenceD = P.entryWall?.fence ?? wd;
  const pitFence = add(wallStrip(T, fenceStart, P.nose1 - 14, fenceD, 1.05, 3.3, 1), new THREE.MeshStandardMaterial({ map: root.userData.pitFenceMap ?? fenceFine(), transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.3, depthWrite: false }), false);
  pitFence.renderOrder = 3; pitFence.userData.noAO = true;
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.7, roughness: 0.4 });
  const o = {};
  {
    const posts = [];
    for (let r = fenceStart; r <= P.nose1 - 14; r += 6) {
      const d = side * fenceD(r);
      P.pos(r, d, o);
      const g = new THREE.CylinderGeometry(0.05, 0.05, 2.3, 5);
      g.translate(o.x, pitHeight(T, o, d, r) + 2.2, -o.y); posts.push(g);
    }
    add(mergeGeometries(posts), steel, false);
    for (const g of posts) g.dispose();
  }
  const barrelTex = !aerodrome && canvasTex(64, 64, (g) => { for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#111' : '#f5c400'; g.fillRect(0, k * 16, 64, 16); } });
  const barrelMat = barrelTex && new THREE.MeshStandardMaterial({ map: barrelTex, roughness: 0.6 });
  const noses = [];
  if (!aerodrome && !joined) noses.push([P.nose0, -1, P.wallD]);
  if (!aerodrome) noses.push([P.exitRail ? P.exitRail.end * T.ds : P.nose1, 1, P.wallD]);
  if (P.entryNose != null) noses.push([P.entryNose * T.ds, -1, wallArr[P.entryNose] + 0.25]);
  for (const [r, dir, d] of noses) {
    for (let k = 0; k < 3; k++) {
      const station = r + dir * (0.6 + k * 0.95);
      P.pos(station, side * d, o);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4 - k * 0.05, 0.4 - k * 0.05, 1.0, 14), barrelMat);
      b.position.set(o.x, pitHeight(T, o, side * d, station) + 0.52, -o.y); b.castShadow = true; root.add(b);
    }
  }

  // Hallberg’s independent pit entry has grass shoulders up to the pit wall.
  if (apron && P.bypass) {
    const bp = P.bypass;
    const bStrip = (u0, u1, latA, latB, y, uvScale = 1 / 7, farY = y) => {
      const pos = [], uv = [], idx = [], oo = {};
      const steps = Math.max(4, Math.ceil(((u1 - u0) * bp.len) / 2));
      for (let k = 0; k <= steps; k++) {
        const u = u0 + ((u1 - u0) * k) / steps, s = u * bp.len;
        for (const [l, h] of [[latA(u), y], [latB(u), farY]]) {
          bp.sample(u, l, oo);
          pos.push(oo.x, oo.h + h, -oo.y); uv.push(l * uvScale, s * uvScale);
        }
      }
      for (let k = 0; k < steps; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      if (g.attributes.normal.getY(0) < 0) {
        const ix = g.index.array;
        for (let q = 0; q < ix.length; q += 3) { const t = ix[q + 1]; ix[q + 1] = ix[q + 2]; ix[q + 2] = t; }
        g.computeVertexNormals();
      }
      return g;
    };
    const { halfW } = bp;
    const first = .055;
    const inside = u => -halfW * THREE.MathUtils.smoothstep(u, first, .14);
    const outside = () => halfW;
    add(bStrip(first, 1, inside, outside, -.008), laneMat);
    // Share the asphalt edge at each sample, then slope down to the terrain.
    for (const [sign, edge] of [[-1, inside], [1, outside]]) {
      add(bStrip(first, 1, edge, u => edge(u) + sign * 8, -.012, 1 / 14, -.36), venue.pitVerge);
    }
    const paintMat = new THREE.MeshStandardMaterial({ color: 0xefefef, roughness: .6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (const sign of [-1, 1]) {
      const paint = u => sign < 0 ? -P.laneHalf
        : THREE.MathUtils.lerp(apron.edge - P.edgeD, P.laneHalf, THREE.MathUtils.smoothstep(u, 0, .07));
      add(bStrip(sign < 0 ? 33.3 / bp.len : 0, 1, u => paint(u) - .11, u => paint(u) + .11, .008, 1), paintMat);
    }
  }
  // pit-wall timing stands (one per team), then the pit building: garages, hospitality, race control
  if (T.id !== 'indianapolis') buildPitWallStands(root, T, teams, venue.mats);
  if (T.id === 'indianapolis') buildGarages(root, T, !!venue.floodlights);
  else buildPitBuilding(root, T, teams, venue, idxAt);

  // ---------- signs
  {
    const dOut = (i) => side * ((T.id === 'meadow' ? wallArr[i] : Math.min(wallArr[i], w2 + 7)) - 1.1);
    const arrow = P.releaseAtLimit ? -side : 1;
    const first = idxAt(P.e0 - (P.releaseAtLimit ? 200 : 220));
    addSign(root, T, first, dOut(first), signTexture(['PIT', '200 m'], '#0a3d91', '#ffffff', arrow));
    addSign(root, T, idxAt(P.e0 - 90), dOut(idxAt(P.e0 - 90)), signTexture(['PIT', 'ENTRY'], '#0a3d91', '#ffffff', arrow));
    if (aerodrome) {
      const fork = idxAt(P.e0 + 32);
      addSign(root, T, fork, -(T.wallR[fork] + 2.5), signTexture(['PIT IN'], '#104791', '#fff', 1), 3, 1.5, 1.65);
      pitLegend(root, P, false, P.entryEnd + 24);
    } else if (T.id === 'monza' || T.id === 'suzuka') {
      const fork = idxAt(P.e0 + 42);
      addSign(root, T, fork, -(T.wallR[fork] - 1.6), signTexture(['PIT IN'], '#104791', '#fff', 1), 3, 1.5, 1.65);
    }
  }
  if (limited) {
    const lim = canvasTex(128, 128, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#d0021b'; g.lineWidth = 14; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.fillStyle = '#111'; g.font = '900 56px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Math.round(P.speed * 3.6), 64, 68); });
    const i0 = idxAt(P.lim0), dd = side * (T.id === 'indianapolis' ? P.garageD - .5 : P.laneD + (apron ? 4.35 : 5.2));
    const s = new THREE.Mesh(new THREE.CircleGeometry(0.75, 28), new THREE.MeshStandardMaterial({ map: lim, roughness: 0.5, side: THREE.DoubleSide }));
    const base = P.pos(P.lim0, dd);
    s.position.copy(V(base.x, base.y, base.h + 2.6));
    s.rotation.y = Math.atan2(T.ty[i0], T.tx[i0]) - Math.PI / 2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), steel);
    pole.position.copy(s.position); pole.position.y -= 1.3;
    root.add(s, pole);
  }
  // On guided exits the paired gantry signals already mark the handoff.
  if (!P.exitLine) {
    const iX = idxAt(P.releaseAtLimit ? P.nose1 - 1 : P.lim1 + 6);
    const dx = side * (P.releaseAtLimit ? P.wallD : P.laneD - 3.8);
    const lp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 0.35), new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.4 }));
    lp.position.copy(V(T.x[iX] + T.nx[iX] * dx, T.y[iX] + T.ny[iX] * dx, T.h[iX] + 2.5));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshStandardMaterial({ color: 0x003311, emissive: 0x00ff66, emissiveIntensity: 3 }));
    lamp.position.copy(lp.position); lamp.position.y += 0.2;
    lamp.position.x -= .18 * T.tx[iX]; lamp.position.z += .18 * T.ty[iX];
    const lpole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.1, 6), steel);
    lpole.position.copy(lp.position); lpole.position.y -= 1.45;
    root.add(lp, lamp, lpole);
  }
}

function buildPitGantries(root, T, limited) {
  const P = T.pit, side = P.side, exit = P.exitPath, o = {};
  const B = new Batch(), m = new THREE.Matrix4(), mats = getVenue(root).mats, ST = lin('#3a3f47');
  const entry = pitGateSign(P, false, limited), board = pitGateSign(P, true, limited);
  for (const outbound of [false, true]) {
    const r = outbound ? P.lim1 : P.lim0, mat = outbound ? board : entry;
    const lamp = outbound ? [.1, 2.4, .5] : [2.4, .2, .1];
    const branch = outbound && exit;
    const anchored = P.wallHalf && P.wall[Math.round((r + T.length) % T.length / T.ds)];
    const cantilever = !branch && !anchored;
    const dA = T.id === 'aerodrome' ? P.wallD + .35 : anchored ? P.wallD : P.laneD - 4.1;
    const dB = anchored ? P.boxD + 2.6 : P.laneD + 6;
    const mid = branch ? P.lat(r) : (dA + dB) / 2;
    const half = branch ? (exit.long ? exit.enduranceWidth : exit.width) : (dB - dA) / 2;
    P.pos(r, side * mid, o);
    B.setFrame(m.makeRotationY(Math.atan2(T.ty[o.i], T.tx[o.i])).setPosition(o.x, o.h, -o.y));
    // Cantilever the boards so there is no post on the open merge.
    for (const s of cantilever ? [-side] : [-1, 1]) {
      lattice(B, mats.steel, 0, s * half, 0.7, 0, 5.9, ST, 1.3, 0.08);
      B.box(mats.conc, 1.2, 0.4, 1.2, 0, 0.2, s * half, { color: lin('#b4b7bb'), skip: 'b' });
      if (cantilever) B.beam(mats.steel, [0, 2.6, s * half], [0, 5.2, s * (half - 3.5)], .22, { color: ST });
    }
    trussZ(B, mats.steel, 0, 0.7, 5.0, 5.9, -half, half, ST, 1.4, 0.08);
    // board over the fast lane (which runs next to the pit wall), facing the cars coming down the lane
    const zc = branch ? 0 : side * (mid - P.laneD);
    const z = branch ? 2.68 : 2.35, h = branch ? 1.01 : .88, y = branch ? 5.16 : 5.45;
    B.box(mats.paint, .12, 2 * h + .2, 2 * z + .3, -.42, y, zc, { color: lin('#15171a') });
    B.quad(mat, [-.49, y-h, zc-z], [-.49, y-h, zc+z], [-.49, y+h, zc+z], [-.49, y+h, zc-z]);
    B.box(mats.paint, .12, 2 * h + .2, 2 * z + .3, .42, y, zc, { color: lin('#15171a') });
    B.quad(mat, [.49, y-h, zc+z], [.49, y-h, zc-z], [.49, y+h, zc-z], [.49, y+h, zc+z]);
    for (const sign of [-1, 1]) {
      const dz = sign * (z + .44);
      B.box(mats.glow, .1, .36, .36, -.44, y, zc + dz, { color: lamp });
      if (branch) {
        B.box(mats.paint, .4, 1.04, .5, 0, 2.1, sign * (half - .32), { color: lin('#111416') });
        const lens = new THREE.CircleGeometry(.16, 14);
        for (const dy of [-.22, .22]) B.geo(mats.glow, lens,
          new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-.21, 2.1 + dy, sign * (half - .32)), lamp);
        lens.dispose();
      }
    }
  }
  if (T.id === 'suzuka') pitSignals(B, mats, T);
  if (T.id === 'monza') monzaSignals(B, mats, T);
  B.setFrame(null);
  B.flush(root, (mat) => (mat === entry || mat === board ? { cast: false } : venueFlush(mats)(mat)));
}

// Only the local driver's stall gets a beacon and a route. Place the arrows
// on the same curve the assist uses, including the return to the fast lane.
function buildBoxGuide(root, T, box, arrow, limited) {
  const P = T.pit, mark = P.boxes[box], boxGuide = new THREE.Group();
  const at = r => P.lanePos(r, boxOffset(P, mark - r));
  const place = (object, r, height) => {
    const a = at(r), b = at(r + .25);
    object.position.set(a.x, a.h + height, -a.y);
    object.rotation.set(0, Math.atan2(b.y - a.y, b.x - a.x),
      Math.atan2(b.h - a.h, Math.hypot(b.x - a.x, b.y - a.y)), 'YZX');
  };
  const route = (start, end, color) => {
    const count = Math.max(1, Math.ceil((end - start) / 3.5));
    const mesh = new THREE.InstancedMesh(arrow.geometry, arrow.material.clone(), count);
    mesh.material.color.setHex(color);
    const next = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      place(next, start + (end - start) * i / count, .07);
      next.updateMatrix();
      mesh.setMatrixAt(i, next.matrix);
    }
    mesh.renderOrder = 3;
    boxGuide.add(mesh);
    return mesh;
  };
  const inbound = route(P.lim0 + 1, mark - 3, 0x36ccff);
  const outbound = route(mark + 4, P.lim1, 0x56ff99);
  const paint = (width, color) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(.45, .025, width),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    boxGuide.add(mesh);
    return mesh;
  };
  const brake = paint(3.6, 0xff3434), target = paint(4.2, 0xffdf3a);
  place(target, mark, .055);
  const map = canvasTex(384, 128, (g, w, h) => {
    g.fillStyle = '#091321'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#35caff'; g.lineWidth = 11; g.strokeRect(5, 5, w-10, h-10);
    g.fillStyle = 'white'; g.font = '900 italic 78px Arial'; g.textAlign = 'center';
    g.fillText('BOX ' + (box + 1), w/2, 92);
  });
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map, toneMapped: false }));
  sign.scale.set(3.3, 1.1, 1);
  const light = new THREE.Mesh(new THREE.SphereGeometry(.26, 16, 10),
    new THREE.MeshBasicMaterial({ toneMapped: false }));
  const post = P.lanePos(mark + 6.5, P.boxD - P.laneD - 1.6 * P.side * (P.boxSide ?? P.side));
  sign.position.set(post.x, post.h + 3.2, -post.y);
  light.position.copy(sign.position); light.position.y -= .92;
  boxGuide.add(sign, light);
  boxGuide.visible = false;
  root.add(boxGuide);
  function updateBox(e, entering) {
    const p = e.pit, r = p?.r ?? P.rel(e.s);
    boxGuide.visible = p ? p.stop && !p.exitHold : entering && !e.driveThroughDue && !e.autopilot;
    if (!boxGuide.visible) return;
    const go = p?.serviced, stopped = p?.phase === 'stop';
    inbound.visible = !go && !stopped;
    outbound.visible = !!go;
    target.visible = !go;
    sign.visible = r < mark - 4;
    light.visible = r < mark + 5;
    light.material.color.setHex(go ? 0x32ff75 : stopped ? 0xff2828 : 0xffce28);
    const reference = mark - boxBrakeDistance(e);
    brake.visible = inbound.visible && reference > r - 1 && (!limited || reference > P.lim0);
    if (brake.visible) place(brake, reference, .08);
  }
  return { boxGuide, updateBox };
}

function buildPitCrewAndGuide(root, T, teams) {
  const P = T.pit, side = P.side, o = {};
  // ---------- guide chevrons into the pit entry (shown while a stop is requested)
  const guide = (() => {
    const sh = new THREE.Shape();
    [[0.55, 0], [-0.05, 0.62], [-0.42, 0.62], [0.18, 0], [-0.42, -0.62], [-0.05, -0.62]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    const g = new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2);
    const rs = [];
    for (let r = P.e0 - 260; r < P.lim0; r += 5) rs.push(r);
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x35b6ff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7, side: THREE.DoubleSide }), rs.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX'), a = {}, b = {};
    const sampleGuide = (r, out) => {
      if (P.entryTarget && r < P.e0) {
        const d = P.entryTarget(r);
        P.pos(r, d, out);
        out.h = pitHeight(T, out, d, r);
        return out;
      }
      if (r < P.e0) return P.pos(r, side * P.edgeD, out);
      if (P.lanePos) return P.lanePos(r, 0, out);
      return P.pos(r, side * P.lat(r), out);
    };
    rs.forEach((r, k) => {
      sampleGuide(r, a); sampleGuide(r + 1, b);
      const segLen = Math.max(0.25, Math.hypot(b.x - a.x, b.y - a.y));
      const roll = T.bankAngle?.(a.i, side * P.lat(r)) ?? 0;
      e.set(roll, Math.atan2(b.y - a.y, b.x - a.x), Math.atan((b.h - a.h) / segLen));
      m4.compose(new THREE.Vector3(a.x, a.h + 0.05, -a.y), q.setFromEuler(e), new THREE.Vector3(1.1, 1, 0.85));
      mesh.setMatrixAt(k, m4);
    });
    mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false;
    root.add(mesh);
    return mesh;
  })();

  // ---------- pit crews: come out to the box when their car is due, and work the stop.
  // Per wheel: a gunner kneeling at the hub, one mechanic who pulls the old wheel off and carries
  // it clear, one who brings the new wheel in and pushes it on. Plus front and rear jack men and
  // the crew chief. `crew.userData.pose(f, newColor, oldColor)` moves everyone for stop progress
  // f (0..1); f < 0 is the waiting pose.
  const crews = [];
  {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.28, metalness: 0.3 }); // crew helmets: plain dark shells
    const rubber = new THREE.MeshStandardMaterial({ color: 0x131313, roughness: 0.9 });
    const tyreG = new THREE.CylinderGeometry(0.36, 0.36, 0.34, 18); tyreG.rotateX(Math.PI / 2);
    const bandG = new THREE.TorusGeometry(0.27, 0.022, 6, 28);
    const bandMats = new Map();
    const band = (hex) => { if (!bandMats.has(hex)) bandMats.set(hex, new THREE.MeshBasicMaterial({ color: hex })); return bandMats.get(hex); };
    const zs = -(P.boxSide ?? side); // local z of the garage side (three -z is sim left)
    const WHEELS = [[FRONT_X, 0.8], [FRONT_X, -0.8], [REAR_X, 0.78], [REAR_X, -0.78]];
    P.boxes.forEach((rb, k) => {
      // Race assigns boxes consecutively. Leave the unused garages in
      // place, but don't build animated crews that can never be called.
      if (T.ardennes && teams.length && k >= teams.length) return;
      const t = teams[k];
      const grp = new THREE.Group();
      P.lanePos(rb, P.boxD - P.laneD, o);
      grp.position.set(o.x, o.h, -o.y);
      const ahead = P.lanePos(rb + .25, P.boxD - P.laneD);
      grp.rotation.y = Math.atan2(ahead.y - o.y, ahead.x - o.x);
      if (P.followApron) grp.rotation.z = Math.atan(T.grade[o.i]);
      const suitMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(t ? t.color : '#888888').lerp(new THREE.Color(0x1a1c20), 0.35), roughness: 0.9 });
      const fig = (pose) => {
        const f = makeFigure(pose), g = new THREE.Group();
        const body = new THREE.Mesh(f.suit, suitMat); body.castShadow = true;
        g.add(body, new THREE.Mesh(f.lid, lidMat), new THREE.Mesh(f.dark, darkMat));
        grp.add(g);
        return g;
      };
      const spare = () => { const g = new THREE.Group(); const b1 = new THREE.Mesh(bandG, band('#ffffff')), b2 = new THREE.Mesh(bandG, band('#ffffff')); b1.position.z = 0.172; b2.position.z = -0.172; g.add(new THREE.Mesh(tyreG, rubber), b1, b2); g.userData.bands = [b1, b2]; grp.add(g); return g; };
      const face = (g, dx, dz) => { g.rotation.y = Math.atan2(dx, dz); };
      const corners = WHEELS.map(([wx, wz]) => {
        const s = Math.sign(wz);
        const gun = fig('kneel'); gun.userData.home = new THREE.Vector3(wx - 0.66, 0, wz + s * 0.5); face(gun, 0.66, -s * 0.5);
        const off = fig('stand'), on = fig('stand');
        face(off, 0, -s); face(on, 0, -s);
        return { wx, wz, s, gun, off, on, oldW: spare(), newW: spare() };
      });
      const jackF = fig('stand'), jackR = fig('stand'), chief = fig('stand');
      face(jackF, -1, 0); face(jackR, 1, 0); face(chief, 0, -zs);
      chief.position.set(0.5, 0, zs * 3.3);
      for (const c of corners) for (const g of [c.gun, c.off, c.on]) g.rotation.order = 'YXZ'; // lean about the figure's own hips
      grp.userData.pose = (f, newHex = '#ffffff', oldHex = '#ffffff') => {
        const idle = f < 0, lift = idle ? 0 : jackLift(f);
        corners.forEach((c, k) => {
          const w = wheelSwap(idle ? 0 : c01(f - STAGGER[k]));
          // gunner: leans in onto the nut, rattles, eases back
          const jab = w.gun ? Math.sin(performance.now() * 0.13 + k) * 0.016 : 0;
          c.gun.position.copy(c.gun.userData.home);
          c.gun.position.x += 0.66 * 0.2 * w.gunIn + jab; c.gun.position.z -= c.s * 0.5 * 0.2 * w.gunIn;
          c.gun.rotation.x = 0.16 * w.gunIn;
          // the mechanic taking the old wheel stays just outboard of it, leaning back as it comes free
          const ox = c.wx + w.old.x, oz = c.wz + c.s * w.old.z;
          c.off.position.set(ox, idle ? 0 : w.stepOff, oz + c.s * 0.62); c.off.rotation.x = idle ? 0 : w.leanOff;
          // the mechanic with the new wheel: waits, carries it in, leans into the push, steps clear
          const nx = c.wx + w.neu.x, nz = c.wz + c.s * w.neu.z;
          c.on.position.set(nx, idle ? 0 : w.stepOn, nz + c.s * (0.62 + 0.55 * (idle ? 0 : w.clear))); c.on.rotation.x = idle ? 0 : w.leanOn;
          // the wheels in their hands whenever the car's own wheel is not the one being handled
          c.oldW.visible = !idle && !w.showOld; c.oldW.position.set(ox, 0.36 + w.old.h, oz); c.oldW.rotation.set(c.s * w.old.tilt, 0, w.old.roll);
          c.newW.visible = idle || !w.showNew; c.newW.position.set(nx, 0.36 + w.neu.h, nz); c.newW.rotation.set(c.s * w.neu.tilt, 0, w.neu.roll);
          for (const b of c.oldW.userData.bands) b.material = band(oldHex);
          for (const b of c.newW.userData.bands) b.material = band(newHex);
        });
        // jacks: the front man is already in place, the rear man steps in behind once the car has
        // stopped; both pump the car up, hold it, and clear the way before the release
        const inR = idle ? 0 : ez(f / 0.06) * (1 - ez((f - 0.9) / 0.08));
        const outF = idle ? 0 : ez((f - 0.9) / 0.08);
        jackF.position.set(3.75, 0, zs * 1.9 * outF); jackR.position.set(-3.55, 0, zs * 1.9 * (1 - inR));
        jackF.rotation.order = jackR.rotation.order = 'YXZ';
        jackF.rotation.x = jackR.rotation.x = idle ? 0 : 0.3 * (lift / 0.075) * (1 - outF);
      };
      grp.userData.home = grp.position.clone();
      grp.userData.heading = grp.rotation.y;
      grp.userData.pose(-1);
      grp.visible = false;
      root.add(grp);
      crews.push(grp);
    });
  }

  return { guide, crews };
}

// DRS: boards at the detection and activation points, a line across the road at detection
// and big letters painted on the asphalt where the zone starts.
export function buildDrsMarkers(root, T) {
  if (T.id === 'valles' || T.id === 'monaco') return;
  const N = T.N, w2 = T.width / 2, P = T.pit;
  if (T.edges) {
    // Keep the escape roads clear. The physical DRS boards are at the
    // activation points. The HUD handles detection and the end of the zone.
    const drs = signTexture(['DRS'], '#faf9f4', '#121317');
    for (const { start: i } of T.drs) {
      const side = T.bankHeight ? 1 : P.zone[i] ? -P.side : T.wallL[i] < T.wallR[i] ? 1 : -1;
      const d = Math.min(T.edges[side].wall[i] - 1.3, Math.max(T.halfWidth[i] + 5.5, (T.edges[side].paved?.[i] ?? 0) + 1.5));
      addSign(root, T, i, side * d, drs, 1.95, 1.05, 1.65);
    }
    return;
  }
  const det = signTexture(['DRS', 'DETECTION'], '#f4f4f4', '#111111');
  const act = signTexture(['DRS'], '#0a8a3c', '#ffffff', 1);
  const end = signTexture(['DRS', 'END'], '#1b1d21', '#ffffff');
  const road = canvasTex(256, 512, (g) => {
    g.clearRect(0, 0, 256, 512);
    g.fillStyle = '#19c15a'; g.fillRect(0, 440, 256, 40);
    g.fillStyle = '#f4f4f4'; g.font = '900 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(128, 230); g.scale(0.62, 2.6); g.fillText('DRS', 0, 0); g.restore();
  });
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const sides = (i) => [1, -1].filter((s) => !(P && P.zone[i] && s === P.side));
  T.drs.forEach((z, index) => {
    const endSide = T.def.drsMetres?.[index]?.endBoardSide;
    for (const [i, tex] of [[z.detect, det], [z.start, act], [z.end, end]]) {
      for (const s of sides(i)) {
        if (i === z.end && endSide && s !== endSide) continue;
        const wall = s === 1 ? T.wallL[i] : T.wallR[i];
        addSign(root, T, i, s * (Math.min(wall, w2 + 7) - 1.1), tex, 2.6, 1.3, 2.4);
      }
    }
    // detection line
    const g = new THREE.PlaneGeometry(0.35, T.width - 0.5);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, paintMat);
    m.position.copy(V(T.x[z.detect], T.y[z.detect], T.h[z.detect] + 0.012));
    m.rotation.order = 'YZX';
    m.rotation.y = Math.atan2(T.ty[z.detect], T.tx[z.detect]);
    m.rotation.z = Math.atan(T.grade[z.detect]);
    m.rotation.x = T.camber ? T.camber[z.detect] : 0;
    m.receiveShadow = true;
    root.add(m);
    roadPaint(root, T, (z.start + 4) % N, 0, road, 15, 6.4);
  });
}
