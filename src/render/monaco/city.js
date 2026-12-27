import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';
import { crowdStrips } from '../venue_textures.js';
import { apartments } from './facades.js';
import { blocks } from './blocks.js';
import { rocher } from './rocher.js';
import { streetTerraces } from './terraces.js';
import { chapel } from './chapel.js';

const stucco = [0xfbf0df, 0xffdbbe, 0xfdf7f1, 0xe5d7bc, 0xfffcf5, 0xe3e2db, 0xeab59e, 0xffebbb].map(lin);
const tiles = [0xb16249, 0xa7543e, 0xca805d, 0xd69662].map(lin);
const awnings = [0x375847, 0xa43830, 0xf1dec6, 0x284669, 0xd88546].map(lin);
const zinc = lin(0x8d9396), shade = lin(0x5c6261), cream = lin(0xfff3e0);
const roofGrey = lin(0xaaa49b), leaf = lin(0x496026);
const pick = (a, r) => a[Math.floor(r() * a.length)];

function shopfronts(night) {
  const [map, c] = cnv(1024, 1024);
  const signs = ['BRASSERIE DU PORT', 'MAISON RIVIERA', 'LE ROCHER', 'ÉPICERIE',
    'GARAGE DU PORT', 'GLACIER', 'MARINE • YACHTS', 'CAFÉ DES AMIS'];
  c.textAlign = 'center'; c.font = 'bold 24px Georgia';
  for (let n = 0; n < 8; n++) {
    const y = n * 128;
    c.fillStyle = ['#58271f', '#24313e', '#284437', '#402f32'][n % 4]; c.fillRect(0, y, 1024, 128);
    c.fillStyle = '#ffe1a2'; c.fillText(signs[n], 512, y + 26);
    for (let j = 0; j < 12; j++) {
      const x = 6 + j * 85;
      c.fillStyle = ['#3d4e55', '#445056', '#666967'][(j + n) % 3]; c.fillRect(x, y + 38, 81, 88);
      c.fillStyle = '#21282c'; c.fillRect(x, y + 99, 81, 28);
      c.fillStyle = '#dcc3a3'; c.fillRect(x + 8, y + 48, 45, 4);
      c.fillStyle = '#c5d6e02e'; c.fillRect(x, y + 38, 19, 86);
    }
  }
  const mat = new THREE.MeshLambertMaterial({ map: canvasTex(map) });
  if (night) { mat.emissiveMap = mat.map; mat.emissive.setHex(0xffdbab); }
  return mat;
}

// Work along the frontage with +Z out towards the street. Use projecting
// decks on street-facing apartments so spectators see around the next corner.
function balconies(B, m, width, floors, pitch, style, colour, close, r) {
  const { trim, crowd, shops } = m;
  const w = width / 2, d = style === 0 ? .55 : 1.14;
  const cloth = pick(awnings, r), cornice = r() < .7 ? cream : colour;
  const shop = close && width > 7 && r() < .83;
  if (shop) {
    const bays = Math.max(1, Math.round(width / 17));
    for (let k = 0; k < bays; k++) {
      const a = -w + k * width / bays, b = a + width / bays, v = Math.floor(r() * 8) / 8;
      B.quad(shops, [a, 0, .06], [b, 0, .06], [b, pitch, .06], [a, pitch, .06],
        { uv: [0, v+.001, 1, v+.124] });
      B.box(trim, .32, pitch, .44, a + .16, pitch/2, .2, { color: cream });
      B.box(trim, b-a-.4, .17, 1.65, (a+b)/2, pitch-.46, .86, { rx: .27, color: cloth });
      B.box(trim, b-a-.4, .31, .06, (a+b)/2, pitch-.8, 1.62, { color: cloth });
    }
  }
  for (let k = 1; k <= floors; k++) {
    const y = k * pitch;
    if (style === 3 && k < floors) continue;
    B.box(trim, width, .22, d + .04, 0, y, d/2, { color: cornice, botColor: shade, skip: 'k' });
    if (!close || style === 3) continue;
    const rail = style === 1 ? zinc : shade;
    B.box(trim, width, .072, .088, 0, y + 1.09, d, { color: rail, skip: 'lr' });
    const count = Math.ceil(width / 2.5);
    for (let j = 0; j <= count; j++) {
      const x = -w + j * width / count;
      B.beam(trim, [x, y+.1, d], [x, y+1.1, d], .052, { color: rail });
    }
    if (r() < .55) {
      const a = -w + .3 + r() * width * .37, b = Math.min(w - .25, a + 2 + r() * 6);
      const v = Math.floor(r()*4) / 4;
      B.quad(crowd, [a, y+.32, d*.64], [b, y+.32, d*.64], [b, y+1.82, d*.64], [a, y+1.82, d*.64],
        { uv: [0, v+.003, (b-a)/19, v+.247] });
    }
    if (r() < .44 && k < floors) {
      const width2 = Math.min(width-.1, 2.7 + r()*4), x = (width-width2) * (r()-.5);
      B.box(trim, width2, .07, 1.26, x, y + pitch - .5, .63, { rx: .44, color: cloth });
      B.box(trim, width2, .2, .055, x, y + pitch - .85, 1.19, { color: cloth });
    }
    if (width > 7 && r() < .38) {
      const x = (width-2.4) * (r()-.5);
      B.box(trim, 1.86, .32, .35, x, y+.85, d+.13, { color: pick(tiles, r) });
      B.box(trim, 2.1, .29, .49, x, y+1.11, d+.12, { color: leaf });
    }
  }
}

// Le Renzo rises out of the reclaimed waterfront across from Portier.
// The open base, recessed centre and tapering decks break up the long
// silhouette when seen over the trees from the Mirabeau approach.
function renzo(B, m, floors, coords) {
  const [x, y, u, v, a, b] = coords;
  const frame = new THREE.Matrix4().makeRotationY(Math.atan2(v-y,u-x));
  B.setFrame(frame.setPosition((x+a)/2, 0, -(y+b)/2));
  const white = lin(0xfafbf7), windows = lin(0x6a8794);
  const slab = (x,y,z,w,h,d,color) => B.box(m.trim, w, h, d, x, y, z, { color });
  for (const side of [-1, 1]) {
    slab(22*side, 7, 0, 12, 14, 19, windows);
    for (const z of [-10,10]) {
      B.beam(m.trim, [32*side, 1, z], [44*side, 14, z], 1.65, { color: white });
      B.beam(m.trim, [32*side, 1, z], [30*side, 14, z], 1.65, { color: white });
    }
  }
  slab(0, 14, 0, 89, 1.6, 26, white);
  for (let i = 0; i < floors-2; i++) {
    const y = 14.7 + 3.9*i;
    const width = 53 - Math.max(0, 3-i)*3 - Math.max(0, i-9)*4;
    slab(0, y+1.8, 0, 14, 3.9, 12, windows);
    slab(0, y+3.72, 0, 14, .36, 16, white);
    for (const side of [-1,1]) {
      const x = side*(width+6)/2, w = width-6;
      B.box(m.facades[1], w-4, 3.9, 22, x, y+1.95, 0, { color: white, uv: .05 });
      slab(x, y+3.65, 0, w, .5, 28, white);
      for (const z of [-13.9,13.9]) slab(x, y+1, z, w, .18, .24, white);
    }
  }
  B.setFrame();
}

function building(B, m, ground, id, floors, coords) {
  const r = rng(id), outline = [];
  let low = Infinity, high = -Infinity, x = 0, y = 0;
  for (let i = 0; i < coords.length; i += 2) {
    const a = coords[i], b = coords[i+1], h = ground.surface(a, b);
    outline.push(new THREE.Vector2(a, b));
    low = Math.min(low, h); high = Math.max(high, h); x += a; y += b;
  }
  x /= outline.length; y /= outline.length;
  const near = ground.nearest(x, y).d < 112;
  const oldTown = y < 204 && x > 100;
  const terrace = floors > 10 || id === 94399535 || id === 628296653;
  const style = oldTown ? 0 : terrace ? 1 : r() < .45 ? 0 : r() < .82 ? 2 : 3;
  const pitch = style === 0 ? 3.39 : 3.07;
  const colour = pick(stucco, r);
  const base = low + Math.min((high-low)*.33, 6), roof = base + floors * pitch;
  const bottom = low - 3 - Math.ceil((high-low)/pitch) * pitch;
  const roofTint = style === 0 || oldTown ? pick(tiles, r) : roofGrey;
  const frame = new THREE.Matrix4();
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i+1) % outline.length], w = a.distanceTo(b);
    if (w < .1) continue;
    const yaw = Math.atan2(b.y-a.y, b.x-a.x);
    const cx = (a.x+b.x)/2, cy = (a.y+b.y)/2;
    B.setFrame(frame.makeRotationY(yaw).setPosition(cx, base, -cy));
    const u = Math.floor(r()*6)/6, v = Math.floor(r()*5)/5;
    const left = -w/2, right = w/2, top = roof - base, down = bottom - base;
    B.quad(m.facades[style], [left, down, 0], [right, down, 0], [right, top, 0], [left, top, 0],
      { color: colour, uv: [u, v+down/(5*pitch), u + Math.max(1, Math.round(w/3.54))/6, v + floors/5] });
    if (!near || w < 2) continue;
    B.box(m.trim, w+.18, .42, .36, 0, top+.13, .05, { color: cream });
    const { i: j, d } = ground.nearest(cx, cy);
    const facesRoad = (ground.T.x[j]-cx) * Math.sin(yaw) - (ground.T.y[j]-cy) * Math.cos(yaw) > 0;
    if (w > 4 && d < 78 && (facesRoad || d < 25))
      balconies(B, m, w, floors, pitch, style, colour, d < 48 && facesRoad, r);
  }
  B.setFrame();
  let roofArea = 0, core;
  const corners = outline.map(p => [p.x, roof, -p.y]);
  for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(outline, [])) {
    B.quad(m.trim, corners[a], corners[b], corners[c], corners[c], { color: roofTint });
    const area = Math.abs(THREE.ShapeUtils.area([outline[a], outline[b], outline[c]]));
    if (area > roofArea) {
      core = outline[a].clone().add(outline[b]).add(outline[c]).multiplyScalar(1/3);
      roofArea = area;
    }
  }
  if (roofArea > 28) {
    const size = Math.min(7, Math.sqrt(roofArea)*.52), h = terrace ? 2.8 : 1.55;
    B.box(m.trim, size, h, size*.76, core.x, roof+h/2, -core.y, { color: colour, topColor: roofTint, skip: 'b' });
    if (near) {
      B.box(m.trim, size+.21, .16, size*.76+.21, core.x, roof+h, -core.y, { color: zinc });
      B.tube(m.trim, [core.x, roof, -core.y], [core.x, roof+h+3, -core.y], .062, 5, { color: shade });
      for (let j = 0; j < 3; j++) {
        B.box(m.trim, .92, .74, .86, core.x+size/2+.6, roof+.37, -core.y+j-1, { color: cream, topColor: zinc });
      }
    }
  }
}

export function buildCity(root, ground, night) {
  const m = {
    facades: apartments(night), shops: shopfronts(night),
    trim: new THREE.MeshLambertMaterial({ vertexColors: true }),
    crowd: new THREE.MeshLambertMaterial({ map: crowdStrips(), alphaTest: .52, side: THREE.DoubleSide }),
  };
  const B = new Batch();
  rocher(B, m.trim, ground);
  streetTerraces(B, m, ground);
  for (const [id, floors, coords] of blocks) {
    if (id === 94399398) chapel(B, m.trim, ground);
    else if (id === 686696680) renzo(B, m, floors, coords);
    else building(B, m, ground, id, floors, coords);
  }
  for (const [id, floors, coords] of ground.villas) building(B, m, ground, id, floors, coords);
  for (const mesh of B.flush(root, mat => ({ cast: mat !== m.crowd }))) mesh.name = 'Monte Carlo • apartment blocks';
}
