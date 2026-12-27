// Speedway, Indiana, outside the oval. X runs north and Z east. Keep the
// neighbourhood and the trees on the same street grid, in metres.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { flagMesh, getVenue } from '../grandstand.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';

const chalk = lin('#e6e5da'), tin = lin('#a4adb1'), dark = lin('#24272b');
const asphalt = lin('#585756'), yellow = lin('#daac40'), brick = lin('#914b37');
const navy = lin('#163762'), glass = lin('#364653'), red = lin('#c32e31');
const tents = [red, navy, chalk, chalk, lin('#457ead'), yellow, lin('#24655c')];
const paint = [dark, chalk, chalk, tin, glass, lin('#8b2921'), lin('#44678a'), lin('#54504b')];
const siding = [chalk, tin, lin('#c3ac8e'), brick, lin('#b8b495'), lin('#758181')];
const lamps = [1.4, 1.11, .71];
const ground = -.4;
const georgetown = -100, east = 858, sixteenth = -860, thirtieth = 860;
const pick = (R, palette) => palette[Math.floor(R() * palette.length)];

function pad(B, m, x, z, w, d, h, color) {
  const a = w / 2, b = d / 2;
  B.quad(m.paint, [x-a,h,z+b], [x+a,h,z+b], [x+a,h,z-b], [x-a,h,z-b], { color });
}

// Light blue steel legs, diagonal ties, overflow pipe and service rings.
// The lettering wraps the tank on both sides, visible above the SW stands.
function waterTower(B, m, night) {
  const [c, g] = cnv(1024, 256);
  g.fillStyle = '#eeeedd'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#162e50'; g.fillRect(0, 12, 1024, 155);
  for (let i = 0; i < 32; i++) g.fillRect(i * 32, 179 + (i & 1) * 32, 32, 32);
  g.fillStyle = '#bb2730'; g.fillRect(0, 153, 1024, 14);
  g.textAlign = 'center'; g.font = 'italic 900 126px Arial';
  g.fillStyle = '#faf9ef'; g.fillText('SPEEDWAY', 512, 126, 828);
  const label = new THREE.MeshStandardMaterial({ map: canvasTex(c), vertexColors: true });
  if (night) {
    label.emissiveMap = label.map;
    label.emissive.setHex(0xffedcc);
    label.emissiveIntensity = .42;
  }
  const point = (i, n, r, y) => {
    const a = .45 + Math.PI * 2 * i / n;
    return [-729 + r * Math.cos(a), y, -30 + r * Math.sin(a)];
  };
  const blue = lin('#8eafc1');
  B.tube(m.paint, point(0, 1, 0, ground), point(0, 1, 0, 36), 1.25, 10, { color: blue });
  for (let i = 0; i < 8; i++) {
    const foot = point(i, 8, 8.6, ground), head = point(i, 8, 7.2, 38);
    B.beam(m.paint, foot, head, .53, { color: blue });
    for (let k = 0; k < 3; k++) {
      const a = j => point(j, 8, 8.45 - k * .44, 3 + k * 11);
      B.beam(m.paint, a(i), a(i+1), .2, { color: tin });
      B.beam(m.paint, a(i), point(i+1, 8, 8 - k * .44, 14 + k * 11), .12, { color: blue });
    }
  }
  for (let j = 0; j < 32; j++) {
    const a = i => point(i, 32, 9.6, 39), b = i => point(i, 32, 9.6, 47);
    const u = ((j + 8) % 16) / 16;
    B.quad(label, a(j+1), a(j), b(j), b(j+1), { uv: [1-u-1/16, 0, 1-u, 1] });
    for (const y of [39, 47]) {
      B.beam(m.paint, point(j, 32, 9.8, y), point(j+1, 32, 9.8, y), .36, { color: blue });
    }
  }
  for (const [bottom, top, r, r1] of [[33,36,1.4,7], [36,39,7,9.6], [47,49.5,9.6,.2]]) {
    B.tube(m.paint, point(0,1,0,bottom), point(0,1,0,top), r, 32, { color: blue, r1 });
  }
  B.box(m.paint, .23, 3, .23, -729, 50.5, -30, { color: tin });
  B.box(night ? m.glow : m.paint, .48, .55, .48, -729, 52, -30, { color: night ? [2,.08,.03] : red });
}

// All nearby wheels share an octagonal tyre with a shaded hub. This is
// only a template for the scenery batch, never a separate draw call.
let tyre;
function wheel(B, m, x, z, r, yaw) {
  if (!tyre) {
    tyre = new THREE.CylinderGeometry(1, 1, .36, 8);
    const pos = tyre.attributes.position, colors = [];
    for (let i = 0; i < pos.count; i++) {
      colors.push(...(Math.hypot(pos.getX(i), pos.getZ(i)) < .1 ? tin : dark));
    }
    tyre.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  const transform = new THREE.Matrix4().makeRotationZ(Math.PI/2).premultiply(new THREE.Matrix4().makeRotationY(yaw));
  transform.scale(new THREE.Vector3(r, 1, r));
  transform.setPosition(x, ground+r, z);
  B.geo(m.paint, tyre, transform);
}

// Short wheelbase cars and taller two-tone motorhomes. At racing speed
// the awnings and roof air conditioners read over the wall.
export function vehicle(B, m, R, x, z, camper, close = false) {
  const body = pick(R, paint);
  if (!camper) {
    const roof = 2 + R() * 1.3;
    B.box(m.paint, 1.9, .88, 4.6, x, .21, z, { color: body, skip: 'b' });
    B.box(m.paint, 1.75, .64, roof, x, .97, z + .19, { color: glass, topColor: body, skip: 'b' });
    if (close) {
      for (const s of [-1,1]) {
        for (const t of [-1,1]) wheel(B, m, x+s*.9, z+t*1.46, .34, 0);
        B.box(m.paint, .42, .2, .15, x+s*.6, .4, z-2.29, { color: chalk });
      }
      B.box(m.paint, .7, .28, .15, x, .21, z-2.28, { color: dark });
    }
    return;
  }
  const long = 8.5 + R() * 3;
  B.box(m.paint, 2.46, .54, long-.7, x, -.11, z, { color: dark, skip: 'tb' });
  B.box(m.paint, 2.62, 2.95, long, x, 1.6, z, { color: R() < .7 ? chalk : tin, skip: 'b' });
  B.box(m.paint, 2.68, .52, long+.06, x, .65, z, { color: body, skip: 'tb' });
  B.box(m.paint, 2.69, 1.09, long+.08, x, 2.02, z, { color: glass, skip: 'tb' });
  for (const s of [-1,1]) {
    B.box(m.paint, 2.71, 1.12, .5, x, 2.02, z + s*2, { color: chalk, skip: 'tb' });
    B.box(m.paint, 1.3, .33, 1.4, x, 3.2, z + s*2.5, { color: tin, skip: 'b' });
    if (close) {
      for (const t of [-1,1]) wheel(B, m, x+s*1.22, z+t*(long/2-1.52), .51, 0);
      B.box(m.paint, .44, .22, .12, x+s*.93, .64, z-long/2, { color: chalk });
      B.box(m.paint, .1, .71, .5, x+s*1.5, 1.91, z-long/2+.3, { color: dark });
      B.box(m.paint, .36, .12, .12, x+s*1.37, 1.76, z-long/2+.3, { color: tin });
    }
  }
  if (R() > .34) {
    B.box(m.paint, 2.6, .15, 5.6, x+2.55, 2.55, z, { color: pick(R, tents), rz: -.18 });
    if (close) for (const s of [-1,1]) {
      B.beam(m.paint, [x+1.31,.42,z+2.6*s], [x+3.8,2.32,z+2.6*s], .08, { color: chalk });
    }
  }
}

export function stall(B, m, R, x, z, w, front) {
  const color = pick(R, tents), a = w / 2, d = 2.8, eave = 2.7;
  B.box(m.paint, w, .47, 2*d, x, eave-.23, z, { color, skip: 't' });
  for (const side of [-1,1]) {
    const l = x + side*a, r = x + side*(a-2);
    B.quad(m.paint, [l, eave, z+d*side], [l, eave, z-d*side], [r, 4, z-.05*side], [r, 4, z+.05*side], { color });
    B.quad(m.paint, [x-a*side, eave, z+d*side], [l, eave, z+d*side], [r, 4, z+.05*side], [x-(a-2)*side, 4, z+.05*side], { color });
    for (const end of [-1,1]) B.box(m.paint, .1, 2.7, .1, l-side*.17, .96, z+end*2.61, { color: chalk, skip: 'tb' });
  }
  B.box(m.paint, w-.9, 1.05, 1, x, .15, z+front*1.6, { color, topColor: chalk, skip: 'b' });
  B.box(m.paint, w-.45, 2.66, .16, x, .94, z-front*2.6, { color: chalk, skip: 'tb' });
  const row = Math.floor(R()*4) / 4, f = z + 3.5*front, t = a*front;
  B.quad(m.crowd, [x-t, .06, f], [x+t, .06, f], [x+t, 1.42, f], [x-t, 1.42, f],
    { uv: [0, row+.004, w/16, row+.246] });
}

// Telescoping yellow camera boom with a caged platform facing the track.
function lift(B, m, x, z, h) {
  B.box(m.paint, 6, 1.7, 2.4, x, .67, z, { color: yellow });
  for (const s of [-2,2]) for (const t of [-1,1]) wheel(B, m, x+s, z+t*1.2, .67, Math.PI/2);
  B.beam(m.paint, [x+1,1.1,z], [x+6,6,z-1], 1.04, { color: yellow });
  B.beam(m.paint, [x+6,6,z-1], [x-4,h-2,z-4], .79, { color: yellow });
  B.beam(m.paint, [x-4,h-2,z-4], [x-7,h,z-5], .53, { color: tin });
  B.box(m.paint, 3, .34, 2.1, x-7, h, z-5, { color: yellow });
  for (const s of [-1,1]) {
    B.box(m.paint, 3, .11, .11, x-7, h+1.3, z-5+s, { color: yellow });
    B.box(m.paint, .11, .11, 2, x-7+1.4*s, h+1.3, z-5, { color: yellow });
    for (const t of [-1,1]) B.box(m.paint, .11, 1.3, .11, x-7+1.4*s, h+.65, z-5+t, { color: yellow });
  }
  B.box(m.paint, .35, 1.5, .35, x-7, h+.76, z-5.6, { color: tin });
  B.box(m.paint, .73, .66, 1.3, x-7, h+1.77, z-5.8, { color: dark });
  B.tube(m.paint, [x-7,h+1.77,z-6.4], [x-7,h+1.77,z-7], .23, 8, { color: glass });
}

// The back straight has no covered stands. Behind the service lane there
// are camera crews, hospitality tents, campers, utilities and a tree line.
function backstretch(root, B, m, R, night) {
  const flags = [];
  pad(B, m, 0, 734, 965, 7, -.31, asphalt);
  pad(B, m, 0, 740, 965, 4.7, -.32, tin);
  for (let x = -470; x < 480; x += 12) pad(B, m, x, 734, 4, .14, -.26, chalk);
  for (const [x, h] of [[-378,17], [-78,13], [242,20]]) lift(B, m, x, 745, h);
  for (let x = -465; x < 470; x += 16) {
    if ([-378,-78,242].some(k => Math.abs(k-x) < 16)) continue;
    if (x < -270 || (x > -50 && x < 120) || x > 350) stall(B, m, R, x, 745, 11, -1);
    else if (R() < .85) {
      vehicle(B, m, R, x, 749+R()*2, true, true);
      // Coolers, a few fans and flags between the motorhomes.
      const row = Math.floor(R()*4) / 4;
      B.quad(m.crowd, [x-2,.05,744], [x-6,.05,744], [x-6,1.43,744], [x-2,1.43,744],
        { uv: [.25, row+.004, .5, row+.246] });
      B.box(m.paint, .86, .55, .54, x-4.5, -.06, 743.4, { color: pick(R, tents), topColor: chalk });
      if (R() < .67) {
        const y = 5.6+R()*2.4;
        B.box(m.paint, .105, y-ground, .105, x-2, (y+ground)/2, 747, { color: tin });
        flags.push({ x: x-2, y, z: 747, w: 2.9, h: 1.7, k: 5+flags.length%3 });
      }
    }
    if (R() < .58) vehicle(B, m, R, x+7, 749, false, true);
  }
  root.add(flagMesh(flags, m.flag));
  for (const [i,x] of [-432, -195, 32, 216, 341, 449].entries()) {
    B.box(m.paint, .42, 10, .42, x+.22, 4.6, 758, { color: tin });
    B.box(m.paint, .34, 3.2, 6.2, x, 8.5, 758, { color: dark });
    B.quad(m.banner, [x-.2,7,755], [x-.2,7,761], [x-.2,10,761], [x-.2,10,755], { uv: [i/16,0,(i+1)/16,1] });
  }
  // Cross-arms, transformers and sagging service drops.
  for (let i = 0; i <= 23; i++) {
    const x = -460 + i*40;
    B.box(m.paint, .33, 14.3, .33, x, 6.75, 765, { color: lin('#634835') });
    B.box(m.paint, .17, .23, 3.64, x, 13, 765, { color: tin });
    if (!(i % 3)) {
      B.box(m.paint, .74, 1.2, .72, x, 11.45, 765.6, { color: tin });
      B.beam(m.paint, [x,10.5,765], [x,11.7,760], .16, { color: tin });
      B.box(night ? m.glow : m.paint, .67, .19, 1.49, x, 11.7, 760, { color: night ? lamps : chalk });
    }
    if (i) for (const z of [763.5, 766.5]) {
      B.beam(m.paint, [x-40,13,z], [x-20,11.96,z], .042, { color: dark });
      B.beam(m.paint, [x-20,11.96,z], [x,13,z], .042, { color: dark });
    }
  }
}

// City blocks and their driveways run up to the verges.
const residential = [-198, -296, 1020];
function streets(B, m) {
  for (const z of [georgetown, east, ...residential]) {
    const width = residential.includes(z) ? 8 : 15;
    pad(B, m, 0, z, 2620, width+4, -.34, tin);
    pad(B, m, 0, z, 2620, width, -.31, asphalt);
    if (width > 10) for (const offset of [-.21,.21]) {
      pad(B, m, 0, z+offset, 2560, .15, -.28, yellow);
    }
  }
  for (const x of [-1120, sixteenth, thirtieth, 1120]) {
    const major = x === sixteenth || x === thirtieth;
    const w = major ? 18 : 8;
    pad(B, m, x, 376, w+4, 1810, -.27, tin);
    pad(B, m, x, 376, w, 1810, -.24, asphalt);
    for (const z of [georgetown, east, ...residential]) {
      pad(B, m, x, z, w+4, residential.includes(z) ? 8 : 15, -.215, asphalt);
      if (major && !residential.includes(z)) {
        for (const side of [-1,1]) for (let i = -6; i <= 6; i++) {
          pad(B, m, x+side*12, z+i, 3, .45, -.19, chalk);
        }
      }
    }
    if (major) pad(B, m, x, 376, .55, 1800, -.18, yellow);
  }
}

function houses(B, m, R, night, z, side) {
  for (let x = -1080; x < 1100; x += 24) {
    if (Math.abs(Math.abs(x)-860) < 27 || R() < .13) continue;
    const w = 8 + R()*6, y = R() < .68 ? 3.2 : 5.8;
    const back = z + side*(23 + R()*7);
    const roof = pick(R, [dark, asphalt, glass]);
    B.box(m.paint, w, y-ground, 12, x, (ground+y)/2, back, { color: pick(R, siding), skip: 'tb' });
    for (const s of [-1,1]) {
      const a = x + s*(w/2+.4), b = back + s*6.4;
      B.quad(m.paint, [a,y,b], [a,y,back-s*6.4], [x,y+2.8,back-s*6.4], [x,y+2.8,b], { color: roof });
      B.quad(m.paint, [x-s*w/2,y-.12,b], [x+s*w/2,y-.12,b], [x+.01*s,y+2.8,b], [x-.01*s,y+2.8,b], { color: roof });
    }
    const d = back - side*6.05;
    const window = R() < .28 && night;
    for (let h = 1; h < y; h += 2.65) {
      B.quad(window ? m.glow : m.paint, [x+4*side,h,d], [x-4*side,h,d], [x-4*side,h+1.1,d], [x+4*side,h+1.1,d],
        { color: window ? [.7,.48,.23] : glass });
    }
    const run = Math.abs(back-z) - 10;
    pad(B, m, x+3, z+side*(4+run/2), 3.4, run, -.3, tin);
  }
}

function commerce(B, m, R) {
  pad(B, m, 0, -77, 1160, 24, -.31, tin);
  // Merchandise tents on the west concourse, with openings at the gates.
  for (let x = -520; x < 540; x += 16) {
    if (Math.abs(x % 130) > 32 && R() < .72) stall(B, m, R, x, -75, 9, -1);
  }
  for (let x = -732; x < 780; x += 72) {
    const w = 37 + R()*26, h = 4 + R()*6;
    const trim = pick(R, tents);
    pad(B, m, x, -128, w+5, 34, -.29, asphalt);
    B.box(m.paint, w, h+.4, 29, x, h/2-.2, -146, { color: R() < .4 ? brick : lin('#b5a588'), skip: 'b' });
    B.box(m.paint, w+1.6, .54, 30, x, h, -146, { color: trim, topColor: tin, skip: 'b' });
    B.box(m.paint, 6, 1.2, 5.8, x+w/4, h+.83, -152, { color: chalk, skip: 'b' });
    B.box(m.paint, w-4, 2.6, .45, x, 1.36, -131.5, { color: glass, skip: 'tbk' });
    B.box(m.paint, w-2, .55, 2.6, x, 3.12, -130.4, { color: trim });
    for (let k = -w/2+3; k < w/2-1; k += 4) {
      if (R() < .61) vehicle(B, m, R, x+k, -124, false);
    }
  }
}

// Public entrance on 16th Street, on the same axis as the museum road
// on the other side of the oval. The ramp disappears below the terrace.
function museumGate(B, m, night) {
  const [canvas, g] = cnv(1024, 128);
  g.fillStyle = '#102748'; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#bf2f35'; g.fillRect(0, 0, 268, 128);
  g.fillStyle = '#fffbea'; g.textAlign = 'center'; g.font = '900 86px Arial';
  g.fillText('GATE 2', 134, 95, 226);
  g.font = 'italic 900 84px Arial'; g.fillText('MUSEUM ENTRANCE', 646, 94, 709);
  const map = canvasTex(canvas);
  const sign = new THREE.MeshStandardMaterial({ map, vertexColors: true,
    ...(night && { emissiveMap: map, emissive: 0xd4d0bd }) });
  pad(B, m, -837.5, 352, 29, 68, -.19, tin);
  pad(B, m, -837.5, 352, 29, 25, -.16, asphalt);
  for (const side of [-1,1]) {
    const z = 352 + side*13;
    B.box(m.paint, 7, 9.6, 3.4, -826, 4.45, z, { color: brick });
    B.box(m.paint, 7.6, .56, 4, -826, 9.45, z, { color: chalk });
    B.box(m.paint, 5.6, 3.6, 2.8, -838, 1.55, z-side*6.8, { color: brick });
    B.box(m.paint, 5.7, 1.4, 2.9, -838, 2.13, z-side*6.8, { color: glass });
    B.box(m.paint, 6, .4, 3.2, -838, 3.42, z-side*6.8, { color: chalk });
    B.box(m.paint, 1, .66, 1, -830, 5.46, z-side*6.8, { color: dark });
    B.box(m.glow, .1, .45, .73, -830.5, 5.46, z-side*6.8, { color: side > 0 ? [.1,1,.3] : [1,.04,.02] });
    for (let k = 0; k < 10; k++) {
      B.box(m.paint, .16, 3, .16, -825, 1.3, z+side*(2+2*k), { color: navy });
    }
    B.box(m.paint, .22, .43, 20, -825, 2.81, z+side*11, { color: navy });
  }
  pad(B, m, -837.5, 352, 28, .32, -.12, yellow);
  B.box(m.paint, 6, 2.7, 23, -827, 7, 352, { color: navy, topColor: tin });
  B.box(m.paint, .6, 5.9, 23, -823, 2.67, 352, { color: lin('#101116') });
  B.quad(sign, [-830.1,5.68,341], [-830.1,5.68,363], [-830.1,8.3,363], [-830.1,8.3,341]);
}

// Grass campsites on the outside of each turn. Keep an aisle through
// the middle of each pair of rows for foot traffic.
function camps(B, m, R, side) {
  for (const z of [2, 719]) {
    for (let row = 0; row < 2; row++) for (let k = 0; k < 8; k++) {
      const x = side*(746+k*12), lane = z+row*24;
      if (R() < .12) continue;
      vehicle(B, m, R, x, lane, true);
      if (R() < .8) vehicle(B, m, R, x+6, lane+1, false);
    }
  }
  for (const z of [133, 484]) {
    const x = side*967;
    pad(B, m, x, z, 141, 142, -.29, asphalt);
    // Low industrial sheds and their loading bays beyond 16th and 30th.
    for (const s of [-1,1]) {
      const y = 7+R()*5;
      B.box(m.paint, 104, y, 42, x, y/2-.4, z+s*47, { color: pick(R, siding), skip: 'b' });
      B.box(m.paint, 106, .84, 44, x, y-.11, z+s*47, { color: navy, topColor: tin, skip: 'b' });
      for (let i = -40; i <= 40; i += 8) {
        B.box(m.paint, 5, 5, .45, x+i, 2, z+s*26, { color: glass, skip: 'tb' });
        if (R() < .35) B.box(m.paint, 2.7, 3.95, 13.5, x+i, 1.74, z+s*18, { color: chalk, skip: 'b' });
      }
    }
  }
}

// A compressed downtown silhouette to the southeast. Keep the twin
// aerials, the stepped red tower and the broad blue hotel distinct.
function downtown(B, m, R, night) {
  const x = -1370, z = 2730;
  const face = m.glass.clone();
  if (night) {
    face.emissiveMap = face.map;
    face.emissive.setHex(0xffca8a);
    face.emissiveIntensity = .68;
  }
  for (let i = 0; i < 28; i++) {
    const w = 20 + R()*24, h = 46 + R()*63;
    B.box(face, w, h, 35, x+i*45-600, h/2-16, z+70+R()*220, { uv: .095, color: pick(R, siding), skip: 'b' });
  }
  for (const [dx, dz, w, d, h, color] of [
    [-310,-68,59,38,119,chalk], [-228,80,37,46,142,tin], [-114,-41,47,48,112,tin],
    [0,0,47,48,170,chalk], [94,-27,39,44,134,brick], [208,38,33,39,129,chalk],
    [316,-49,102,28,108,lin('#77b1ce')], [419,44,40,31,81,brick],
  ]) {
    B.box(face, w, h+15, d, x+dx, h/2-7.5, z+dz, { color, uv: .085, skip: 'b' });
    for (const side of [-1,1]) B.box(m.paint, 2.1, h, d+1.4, x+dx+side*(w/2-1), h/2, z+dz, { color });
    B.box(m.paint, w-5, 4, d-4, x+dx, h+1.8, z+dz, { color });
  }
  for (let k = 0; k < 4; k++) {
    B.box(m.paint, 42-k*7, 6, 43-k*7, x, 176+k*6, z, { color: tin, skip: 'b' });
    B.box(m.paint, 32-k*5, 4, 36-k*5, x+94, 139+k*4, z-27, { color: brick, skip: 'b' });
  }
  for (const dx of [-8,8]) {
    B.box(m.paint, 1.55, 33, 1.55, x+dx, 210, z, { color: tin });
    if (night) B.box(m.glow, 2.1, 2.1, 2.1, x+dx, 227, z, { color: [2,.05,.02] });
  }
}

export function buildSpeedway(root, T, night) {
  const m = getVenue(root).mats, B = new Batch(), R = rng(1911);
  // Keep districts separately cullable in mirrors. Only the nearby
  // backstretch can cast shadows within reach of the racing line.
  const flush = (close = false) => B.flush(root, mat => ({
    cast: close && mat === m.paint, receive: close && mat !== m.glow, noAO: mat === m.crowd,
  }));
  backstretch(root, B, m, R, night);
  flush(true);
  streets(B, m);
  commerce(B, m, R);
  museumGate(B, m, night);
  waterTower(B, m, night);
  flush();
  for (const side of [-1,1]) {
    camps(B, m, R, side);
    flush();
  }
  for (const z of residential) {
    for (const side of [-1,1]) houses(B, m, R, night, z, side);
    flush();
  }
  downtown(B, m, R, night);
  flush();
}

export function plantSpeedway(T, spots) {
  const R = rng(1909);
  const tree = (x, z, scale) => {
    const type = R() > .52 ? 'oak' : 'beech';
    spots[type].push([x, ground-.25, z, scale, Math.PI*R()]);
  };
  // A staggered avenue frames the campers on the back straight. The
  // dense stands of trees break around the two trackside access gates.
  for (let i = 0; i < 460; i++) {
    const x = R()*1540-770, z = 779+R()*55;
    if (Math.abs(x-208) < 30 || Math.abs(x+393) < 36) continue;
    tree(x, z, .72+R()*.87);
  }
  for (const z of residential) {
    for (let x = -1080; x < 1100; x += 24) {
      if (Math.abs(Math.abs(x)-860) < 24) continue;
      for (const side of [-1,1]) {
        if (R() < .74) tree(x-5, z+side*11, .54+R()*.35);
        if (R() < .58) tree(x+12, z+side*28, .65+R()*.43);
      }
    }
  }
  for (const side of [-1,1]) {
    for (let i = 0; i < 230; i++) {
      const x = side * (1150+R()*193);
      tree(x, R()*1410-365, .67+R()*.84);
    }
    for (let i = 0; i < 330; i++) {
      const x = R()*2170-1085;
      if (Math.abs(Math.abs(x)-860) < 20) continue;
      tree(x, side > 0 ? 1080+R()*230 : -361-R()*180, .76+R()*.7);
    }
  }
}
