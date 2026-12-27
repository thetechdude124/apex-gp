import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { lattice, trussZ } from '../furniture.js';
import { getVenue, venueFlush } from '../grandstand.js';
import { addPerson } from '../figures.js';
import { cnv, canvasTex } from '../scenery_textures.js';
import { floodlightBatch } from '../floodlights.js';
import { buildPagoda } from './pagoda.js';
import { buildStands } from './stands.js';
import { buildSpeedway, plantSpeedway } from './speedway.js';
import { buildInfield, plantInfield, paintInfield } from './infield.js';

export const indyScenery = {
  grass: [84, 114, 53], terrain: [82, 110, 55], dry: .24, fields: .12,
  // The infield roads and links are painted in world coordinates. The
  // ground beneath them is level, so it needs very few triangles.
  terrainSpacing: 16, hills: 0, town: false, kinds: ['oak', 'beech'], count: 0, treeCell: 550,
  day: { elev: 58, az: 149, sun: 4.15, hemi: .9, env: 1.32, fogD: .00029 },
  // Keep the speedway and surrounding streets on the same level slab.
  ground(x, y, h) {
    const rim = THREE.MathUtils.smoothstep(Math.max(Math.abs(x) - 759, Math.abs(y + 357) - 357), 700, 895);
    return -.4 + (h + .4) * rim;
  },
  plant(T, spots) {
    plantInfield(T, spots);
    plantSpeedway(T, spots);
  },
  paintTerrain: paintInfield,
};

const navy = lin('#112747'), ivory = lin('#f2f2ed'), steel = lin('#89939b');
const red = lin('#ce2536'), black = lin('#20232b');

function speedwaySign(night) {
  const [c, g] = cnv(2048, 256);
  g.fillStyle = '#112747'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#db2336'; g.fillRect(0, 236, 2048, 20);
  g.fillStyle = '#fffaf1';
  g.fillRect(0, 224, 2048, 8);
  g.font = 'italic 900 178px Arial'; g.textAlign = 'center';
  g.fillText('INDIANAPOLIS', 1024, 177, 1470);
  for (const x of [31, 1805]) {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
      if ((i + j) % 2) g.fillRect(x + 42 * i, 28 + 42 * j, 42, 42);
    }
  }
  const map = canvasTex(c);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: night ? 0xf0f5ff : 0, roughness: .58 });
}

function startLine(B, m, sign) {
  // The truss supports the game's five live countdown pods at y = 8.
  for (const z of [-12.1, 12.05]) lattice(B, m.steel, 0, z, 1.22, -.5, 10.9, steel);
  trussZ(B, m.steel, 0, 1.35, 8.9, 11.2, -12.75, 12.75, steel);
  B.box(m.paint, .6, 1.65, 6.2, 0, 8.08, 0, { color: black });
  B.box(m.paint, 1.68, 2.9, 23.4, 0, 10.18, 0, { color: navy });
  for (const side of [-1, 1]) {
    const x = .86 * side, z = 11.56 * side;
    B.quad(sign, [x,8.8,z], [x,8.8,-z], [x,11.56,-z], [x,11.56,z]);
  }
  // Cantilever starter's stand, set above the outer wall.
  B.box(m.steel, 4.8, .32, 4.65, 0, 7.05, -10.7, { color: steel });
  for (const x of [-2.28, 2.28]) {
    B.beam(m.steel, [x, 4, -12.8], [x, 7, -8.6], .18, { color: steel });
    B.box(m.steel, .19, 8.2, .19, x, 3.6, -12.8, { color: steel });
    B.box(m.paint, .14, .93, 4.52, x, 7.65, -10.66, { color: ivory });
    B.box(m.paint, .18, .16, 4.56, x, 7.62, -10.66, { color: red });
  }
  for (let k = 0; k < 9; k++) B.box(m.steel, .06, 1.2, .06, (k - 4) * .57, 7.76, -8.42, { color: steel });
  for (const y of [7.65, 8.32]) B.box(m.steel, 4.7, .075, .075, 0, y, -8.42, { color: steel });
  for (const x of [-1.1, 1.25]) addPerson(B, m.paint, x < 0 ? 'hips' : 'stand', x, 7.21, -8.95, .72, { suit: '#fcfcf9', lid: '#185594' });
  for (let i = 0; i < 5; i++) {
    const x = i * .29 - .55;
    B.box(m.paint, .18, .82, .14, x, 7.84, -8.6, { color: [red, ivory, lin(0x119f55), lin(0xffcf00), black][i] });
    B.box(m.steel, .032, 1.38, .032, x + .1, 7.95, -8.6, { color: steel });
  }
}

// Use one texture atlas for the high, numbered countdowns and the
// track-facing turn IDs picked out against the catch fencing.
function cornerBoards(B, T, m, night) {
  const [c, g] = cnv(512, 1024);
  g.textAlign = 'center';
  for (let row = 0; row < 4; row++) {
    const y = row * 256;
    g.fillStyle = '#0c2442'; g.fillRect(0, y, 256, 256);
    g.fillStyle = '#fff'; g.fillRect(256, y, 256, 256);
    g.font = 'bold 52px Arial'; g.fillText('TURN', 128, y + 52);
    g.font = 'italic 900 205px Arial'; g.fillText(row + 1, 124, y + 224);
    g.fillStyle = '#142338'; g.font = '900 210px Arial'; g.fillText(row + 1, 384, y + 204);
    g.fillStyle = '#d52333'; g.fillRect(0, y + 239, 512, 14);
  }
  const map = canvasTex(c);
  const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: night ? 0xe5ebff : 0 });
  const at = (s, num, turn) => {
    const p = T.pit.pos(s, -10.62), i = p.i;
    const yaw = Math.atan2(T.ty[i], T.tx[i]);
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw - .5).setPosition(p.x, p.h, -p.y));
    const x = -.11, w = turn ? 1.5 : .72, h = turn ? 4.48 : 3.9;
    const u = turn ? 0 : .5, v = 1 - num / 4;
    B.box(m.paint, .2, 2 * w + .08, 2 * w + .08, 0, h, 0, { color: black });
    B.quad(mat, [x,h-w,-w], [x,h-w,w], [x,h+w,w], [x,h+w,-w], { uv: [u+.003, v+.002, u+.497, v+.248] });
  };
  for (const [k, s] of [503, 1106, 2515, 3118].entries()) {
    at(s + 24, k + 1, true);
    for (let j = 1; j <= (k % 2 ? 2 : 4); j++) at(s - j * 50, j, false);
  }
  B.setFrame(null);
}

// Night sessions use temporary light banks outside the catch fence.
// A lap-wrapped strip carries the pools of light around both ends, with
// stronger coverage on pit road. The weather system fades these at dusk.
function lights(root, T, venue, surfaces, grid, finish) {
  const B = new Batch(), m = venue.mats, lamps = floodlightBatch(B, m, true);
  const count = 64;
  for (let k = 0; k < count; k++) {
    const s = (k + .5) * T.length / count;
    const p = T.pit.pos(s, -13.9);
    lamps.mast(T, p.i, -1, 13.9, p.x, -.4, -p.y);
  }
  B.flush(root, () => ({ cast: false, receive: false }));
  lamps.addFlares(root);
  venue.floodlights = true;
  for (const mat of [m.crowd, m.glass]) {
    mat.emissiveMap = mat.map;
    mat.emissive.setHex(mat === m.crowd ? 0x9c9996 : 0xffdeae);
  }
  const data = new Uint8Array(4 * T.N);
  for (let i = 0; i < T.N; i++) {
    const a = 2 * Math.PI * i / T.N;
    const v = (1 - .16 * Math.cos(a * count)) * (Math.cos(a) > .74 ? 210 : 140);
    data.set([.94 * v, .96 * v, v, 255], 4 * i);
  }
  venue.lightPavement = (mat, scale, strength = 1) => {
    const map = new THREE.DataTexture(data, 1, T.N);
    map.wrapT = THREE.RepeatWrapping;
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.offset.y = .5 / T.N;
    map.repeat.y = scale / T.length;
    map.needsUpdate = true;
    mat.lightMap = map;
    mat.lightMapIntensity = 4.8 * strength;
  };
  for (const mat of [surfaces.track, surfaces.run, surfaces.slab]) venue.lightPavement(mat, 7);
  venue.lightPavement(surfaces.line, 12);
  venue.lightPavement(surfaces.verge, 7, .38);
  for (const mat of [grid, finish]) venue.lightPavement(mat, 0);
}

export function buildIndianapolis(root, T, night, race, surfaces, grid, finish) {
  const venue = getVenue(root), m = venue.mats;
  if (night) lights(root, T, venue, surfaces, grid, finish);
  const B = new Batch();
  startLine(B, m, speedwaySign(night));
  cornerBoards(B, T, m, night);
  B.flush(root, venueFlush(m));
  buildStands(root, T, night);
  buildPagoda(root, T, night, race);
  buildInfield(root, T, night);
  buildSpeedway(root, T, night);
}
