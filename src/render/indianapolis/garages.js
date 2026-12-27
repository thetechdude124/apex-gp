// Indianapolis runs south along the pit straight. In Three coordinates the
// cars approach from +X, the apron is west (-Z) and the paddock is east.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { addPerson } from '../figures.js';
import { flagMesh, getVenue, indoorMaterial, venueFlush } from '../grandstand.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { glazingTex, screenTex } from '../venue_textures.js';
import { TEAMS } from '../../teams.js';

const stone = lin('#ede9db'), silver = lin('#bac2c6'), green = lin('#27534e');
const navy = lin('#112335'), charcoal = lin('#24282d'), tyre = lin('#151519');
const yellow = lin('#f9c340'), light = [1.8, 1.7, 1.55];

// Running bond in 2.4 m squares. Reuse the same brick on the garage piers,
// the ends of the suites and the gables along Gasoline Alley.
function brickwork() {
  const [c, g] = cnv(512, 512), random = rng(1911);
  g.fillStyle = '#c3a493';
  g.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 32; row++) for (let i = -1; i < 8; i++) {
    const x = i * 64 + row % 2 * 32, y = row * 16;
    g.fillStyle = 'hsl(' + (9 + random() * 6) + ',39%,' + (31 + random() * 14) + '%)';
    g.fillRect(x, y, 62, 14);
    g.fillStyle = '#260e0d55';
    g.fillRect(x, y + 12, 62, 2);
  }
  return new THREE.MeshStandardMaterial({ map: canvasTex(c, { repeat: true }), vertexColors: true, roughness: .94 });
}

// One row per pit stall. Use the same box order on the blade signs, garage
// headers, carts, transporters and flags as on the animated pit crew.
function signShop(teams, night) {
  const rows = teams.length + 2;
  const [c, g] = cnv(1024, rows * 128);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  function rect(x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }
  function label(text, x, y, size, w, color) {
    g.fillStyle = color;
    g.font = 'italic 900 ' + size + 'px Arial';
    g.fillText(text.toUpperCase(), x, y, w);
  }
  teams.forEach((team, i) => {
    const y = i * 128;
    const ink = new THREE.Color(team.color).getHSL({}).l > .55 ? '#102334' : '#ffffff';
    rect(0, y, 1024, 128, team.color);
    rect(6, y + 6, 116, 116, '#101b29');
    label(String(i + 1).padStart(2, '0'), 64, y + 70, 82, 100, '#ffffff');
    rect(128, y + 87, 640, 41, '#142638');
    rect(128, y + 84, 640, 5, team.color2);
    label(team.name, 448, y + 49, 60, 596, ink);
    label(team.livery?.partner || 'KERBSTONE GP', 448, y + 110, 29, 560, '#f9fafb');
    for (const b of [8, 110]) rect(768, y + b, 256, 10, team.color2);
    label(team.name.split(' ')[0], 896, y + 69, 52, 228, ink);
  });
  ['INDIANAPOLIS', 'GASOLINE ALLEY'].forEach((name, i) => {
    const y = (teams.length + i) * 128;
    rect(0, y, 1024, 128, '#102334');
    for (const b of [6, 116]) rect(0, y + b, 1024, 6, '#e9b440');
    for (const x of [12, 916]) for (let k = 0; k < 16; k++) {
      const r = k >> 2;
      if ((r + k) % 2) rect(x + (k % 4) * 24, y + 16 + r * 24, 24, 24, '#fffef9');
    }
    label(name, 512, y + 71, 85, 762, '#f9fafb');
  });
  const map = canvasTex(c);
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .48 });
  if (night) {
    material.emissiveMap = map;
    material.emissive.setHex(0xb6b3a5);
  }
  const uv = (row, a = 0, b = 1024) => [(a + 2) / 1024, 1 - (row + .98) / rows, (b - 2) / 1024, 1 - (row + .02) / rows];
  return { material, uv, venue: uv(teams.length), alley: uv(teams.length + 1) };
}

function teamFlags(group, m, signs, flags) {
  const cloth = m.flag.clone();
  cloth.map = signs.material.map;
  cloth.onBeforeCompile = m.flag.onBeforeCompile;
  cloth.customProgramCacheKey = m.flag.customProgramCacheKey;
  const mesh = flagMesh(flags, cloth), uv = mesh.geometry.attributes.uv;
  const perFlag = uv.count / flags.length;
  flags.forEach((_, i) => {
    const [u0, v0, u1, v1] = signs.uv(i, 768);
    for (let j = i * perFlag; j < (i + 1) * perFlag; j++) {
      // All use column zero in the venue's eight-column flag atlas.
      uv.setXY(j, u1 - uv.getX(j) * 8 * (u1 - u0), v0 + uv.getY(j) * (v1 - v0));
    }
  });
  group.add(mesh);
}

// Faces towards traffic in the lane.
function blade(B, signs, uv, x, y, z, w, h, side = 1) {
  const a = z + side * w / 2, b = z - side * w / 2;
  B.quad(signs.material, [x, y, a], [x, y, b], [x, y + h, b], [x, y + h, a], { uv });
}

function front(B, mat, x, y, z, w, h, uv, color) {
  const a = x + w / 2, b = x - w / 2;
  B.quad(mat, [a, y, z], [b, y, z], [b, y + h, z], [a, y + h, z], { uv, color });
}

// Batch.tube is open-ended. Cap the wheels where their sidewalls show.
const wheel = new THREE.CylinderGeometry(1, 1, 2, 10).rotateX(Math.PI / 2);
function axle(B, m, x, y, z, r, w) {
  const frame = new THREE.Matrix4();
  B.geo(m.paint, wheel, frame.makeScale(r, r, w).setPosition(x, y, z), tyre);
  B.geo(m.steel, wheel, frame.makeScale(.55 * r, .55 * r, w + .016).setPosition(x, y, z), silver);
}

function workshop(B, m, signs, team, k, bay) {
  const paint = lin(team.color), trim = lin(team.color2), post = bay / 6;
  const name = signs.uv(k, 128, 768), number = signs.uv(k, 0, 128);
  // Three openings per team. A lit inner shell keeps daylight from washing
  // out the screens and shutters when the shadow map leaves the building.
  B.box(m.indoor, bay, .1, 17, 0, .005, 8.5, { color: lin('#606368'), skip: 'b' });
  B.box(m.indoor, .24, 4.25, 12, -bay / 2 + .12, 2.1, 6, { color: silver, skip: 'tb' });
  B.box(m.clad, bay, 4.2, 5, 0, 2.1, 14.5, { color: silver, skip: 'tbk' });
  front(B, m.indoor, 0, .02, 12, bay, 4.2, undefined, silver);
  front(B, m.indoor, 0, 1, 11.98, bay, .48, undefined, paint);
  B.box(m.brick, bay, 1.1, 17, 0, 4.7, 8.5, { uv: 1 / 2.4, skip: 't' });
  for (const i of [-1, 0, 1]) {
    const x = i * bay / 3;
    for (const d of [-1, 1]) {
      const xp = x + d * (post - .17);
      B.box(m.indoor, .075, .01, 9.5, x + d * 1.85, .061, 5, { color: stone, skip: 'b' });
      B.box(m.brick, .34, 4.15, .86, xp, 2.075, .43, { uv: 1 / 2.4, skip: 'tb' });
      B.box(m.paint, .36, .86, .94, xp, .43, .43, { color: stone, skip: 'b' });
      B.box(m.paint, .09, 4.1, .13, xp - d * .19, 2.05, .09, { color: yellow });
    }
    B.box(m.steel, post * 2 - .76, .38, .42, x, 3.93, .35, { color: silver });
    for (const z of [1.1, 5.6, 10.3]) B.box(m.glow, 5.6, .07, .21, x, 4.07, z, { color: light });
    B.box(m.indoor, 5.8, 1.08, .82, x, .59, 11.43, { color: paint, topColor: silver, skip: 'b' });
    for (let n = -1; n <= 1; n++) {
      const xc = x + n * 1.9;
      front(B, m.indoor, xc, .21, 10.99, 1.75, .82, undefined, charcoal);
      for (const y of [.44, .74, .98]) front(B, m.indoor, xc, y, 10.97, 1.6, .03, undefined, silver);
      B.box(m.indoor, 1.56, 1.02, .18, xc, 2.3, 11.77, { color: charcoal });
      front(B, m.broadcast, xc, 1.88, 11.66, 1.42, .84);
    }
    if (i) front(B, signs.material, x, 4.21, -.04, 6.9, 1, name);
  }
  // Trolleys of spare tools just inside the roller shutters.
  for (const side of [-1, 1]) {
    const x = side * post, z = 2.85 + ((k + side + 1) % 3);
    B.box(m.indoor, 1.67, 1.03, .86, x, .68, z, { color: paint, topColor: silver });
    for (let j = 0; j < 5; j++) {
      front(B, m.indoor, x, .32 + j * .17, z - .44, 1.42, .15, undefined, charcoal);
      front(B, m.indoor, x, .41 + j * .17, z - .45, 1.23, .022, undefined, silver);
    }
    for (const d of [-1, 1]) axle(B, m, x + d * .68, .15, z, .1, .36);
  }
  // Spare wheels in thermal blankets and a row of extinguishers.
  for (const side of [-1, 1]) {
    const x = side * (bay / 2 - 1.1);
    for (let j = 0; j < 3; j++) {
      const z = 1 + j * .85;
      for (let i = 0; i < 4; i++) {
        const y = .06 + .35 * i;
        B.tube(m.indoor, [x, y, z], [x, y + .335, z], .36, 10, { color: j === 1 ? paint : tyre });
      }
      B.box(m.indoor, .52, .03, .52, x, 1.44, z, { color: charcoal });
    }
    const xf = side * post;
    B.tube(m.paint, [xf, .03, -.27], [xf, .7, -.27], .13, 8, { color: lin('#cc2928') });
    B.box(m.steel, .24, .12, .17, xf, .75, -.27, { color: charcoal });
  }

  // Mobile timing cabinet under a team canopy. It sits beside the assigned
  // stall so the animated crew can approach from the open centre door.
  const cx = post * 2, z = -.56;
  B.box(m.paint, 3.6, .92, 1.05, cx, .7, z, { color: paint, topColor: charcoal });
  front(B, signs.material, cx, .32, z - .54, 3.42, .74, name);
  for (const d of [-1, 1]) {
    const x = cx + d * 1.54;
    axle(B, m, x, .17, z, .16, .59);
    B.box(m.steel, .075, 1.82, .075, x, 2.02, z + .25, { color: silver });
    B.beam(m.steel, [x, 2.3, z + .25], [x, 2.72, z - 1.1], .06, { color: silver });
    B.box(m.steel, .06, .28, .06, cx + d * .65, 1.26, z, { color: charcoal });
    B.box(m.indoor, 1.23, .78, .15, cx + d * .65, 1.74, z, { color: charcoal });
    front(B, m.glow, cx + d * .65, 1.4, z - .09, 1.14, .68, undefined, [.014, .032, .05]);
    for (let n = 0; n < 6; n++) {
      const width = .4 + .12 * ((k + n + d + 1) % 5);
      front(B, m.glow, cx + d * .65 - .5 + width / 2, 1.51 + n * .095, z - .11, width, .035,
        undefined, n === k % 6 ? [.95, .55, .12] : [.21, .63, .74]);
    }
  }
  B.box(m.paint, 4.8, .16, 2.35, cx, 2.87, z, { color: paint, rx: -.14 });
  B.box(m.paint, 4.82, .24, .12, cx, 2.58, z - 1.15, { color: trim });
  B.box(m.paint, .08, 1.04, .98, cx + 2.35, 2.21, z - .65, { color: charcoal });
  blade(B, signs, number, cx + 2.4, 1.69, z - .65, .94, .94);
  blade(B, signs, number, cx + 2.3, 1.69, z - .65, .94, .94, -1);
  addPerson(B, m.indoor, k % 2 ? 'hips' : 'idle', -cx, .06, 1.4 + k % 3, 2.9, { suit: team.color, lid: team.color2 });
  addPerson(B, m.indoor, 'stand', cx - 2.18, .06, .23, 2.88, { suit: team.color, lid: team.color2 });
  B.box(m.indoor, .38, .22, .04, cx - 2.1, 1.13, -.06, { color: charcoal, rx: .52, ry: -.26 });
}

function serviceBoom(B, m, signs, team, k, reach) {
  const body = lin(team.color);
  B.box(m.steel, .22, .24, reach, 0, 4.42, -reach / 2, { color: charcoal });
  B.beam(m.steel, [0, 5.07, -1.95], [0, 4.48, -reach], .1, { color: silver });
  B.box(m.paint, 4.8, .56, .32, 0, 4.34, -reach, { color: body });
  B.box(m.glow, 4.43, .075, .26, 0, 4.03, -reach, { color: light });
  front(B, signs.material, 0, 4.07, -reach - .17, 4.65, .54, signs.uv(k, 128, 768));
  B.box(m.paint, .22, 1.25, 1.25, 2.44, 4.16, -reach, { color: charcoal });
  blade(B, signs, signs.uv(k, 0, 128), 2.56, 3.56, -reach, 1.2, 1.2);
  blade(B, signs, signs.uv(k, 0, 128), 2.32, 3.56, -reach, 1.2, 1.2, -1);
  // Retracted air lines for the wheel guns curve back to the apron side.
  for (const x of [-1.77, 1.77]) {
    const line = [[x, 4.12, -reach], [x, 2.7, -reach], [x, 2.31, -reach + .23],
      [x, 2.21, -reach + .58], [x, 2.34, -reach + .87], [x, 3.1, -reach + 1.2], [x, 4.08, -reach + 1.5]];
    for (let j = 1; j < line.length; j++) B.tube(m.paint, line[j - 1], line[j], .029, 5, { color: yellow });
    B.beam(m.steel, [x, 4.06, -reach + 1.5], [0, 4.4, -reach + 1.5], .085, { color: charcoal });
  }
}

// Double-deck suites. The upper balcony steps back to leave a clear line
// of sight from each row. Open sides expose the columns and roof trusses.
function suites(B, m, signs, k, bay) {
  for (const row of [0, 1]) {
    const y = 5.25 + row * 3.9, z = -2.35 + row * 1.1;
    B.box(m.paint, bay, .42, 17 - z, 0, y + .21, (17 + z) / 2, { color: stone, botColor: silver });
    B.box(m.paint, bay, .14, .09, 0, y + .14, z, { color: green });
    B.box(m.clad, bay, 3.48, 10, 0, y + 2.16, 12, { color: stone, skip: 'tb' });
    front(B, m.windows, 0, y + .45, 6.92, bay, 3.2, [0, .22, bay / 8, .97]);
    B.box(m.windows, bay - .8, 2.23, .13, 0, y + 2.04, 17.06, { uv: .13 });
    for (const height of [.87, 1.46]) B.box(m.steel, bay, .06, .06, 0, y + height, z + .18, { color: silver });
    for (let i = 0; i < 12; i++) B.box(m.steel, .05, 1.04, .05, (i / 12 - .5) * bay, y + .94, z + .18, { color: silver, skip: 'tb' });
    for (const side of [-1, 1]) {
      const x = side * bay / 4, w = bay / 2 - 1.6;
      for (let step = 0; step <= row + 1; step++) {
        const top = y + .87 + step * .44, depth = z + 1.2 + step * .95;
        const strip = (step + k + row + side + 1) % 4;
        B.box(m.paint, w, top - y - .42, .95, x, (y + .42 + top) / 2, depth, { color: navy, skip: 'b' });
        front(B, m.crowd, x, top, depth, w, 1.25, [w / 16, strip * .25 + .005, 0, (strip + 1) * .25 - .005]);
      }
      B.box(m.steel, .22, 3.55, .22, x, y + 2.18, z + 1.67, { color: stone });
      B.box(m.brick, .61, 3.5, 9.6, side * (bay / 2 - .31), y + 2.16, 6.05, { uv: 1 / 2.4 });
    }
    if (row === 1 && k % 2 === 0) {
      B.box(m.paint, 10.7, 1.23, .14, 0, y + .86, z + .04, { color: navy });
      front(B, signs.material, 0, y + .25, z - .04, 10.65, 1.21, signs.venue);
    }
  }
  B.box(m.sheet, bay, .24, 19.8, 0, 13.28, 7.1, { color: green, rx: .02 });
  B.box(m.paint, bay, .49, .35, 0, 13.37, -2.69, { color: stone });
  B.box(m.paint, bay, .14, .4, 0, 13.22, -2.69, { color: green });
  for (const x of [-bay / 4, bay / 4]) {
    B.beam(m.steel, [x, 12.22, .42], [x, 13.25, -2.6], .14, { color: silver });
    B.beam(m.steel, [x, 12.22, .42], [x, 13.12, 6.9], .14, { color: silver });
    B.box(m.glow, 3.6, .11, .35, x, 13.06, -2.62, { color: light });
    B.box(m.paint, 3.5, .93, 2.6, x, 13.74, 13.6, { color: silver, topColor: charcoal });
  }
  B.tube(m.steel, [0, 13.44, -2.62], [0, 18, -2.62], .063, 7, { color: silver, r1: .035 });
}

function transporter(B, m, signs, team, k, x, z) {
  const paint = lin(team.color);
  B.box(m.paint, 15, 3.15, 2.62, x, 2.65, z, { color: paint, topColor: stone });
  B.box(m.steel, 20.4, .38, 2.24, x - 2.7, .88, z, { color: charcoal });
  B.box(m.paint, 15, .18, 2.65, x, 1.24, z, { color: lin(team.color2) });
  front(B, signs.material, x, 1.51, z - 1.33, 13.8, 2.45, signs.uv(k, 128, 768));
  B.box(m.paint, 3.45, 2.8, 2.5, x - 9.52, 2.3, z, { color: paint });
  B.box(m.paint, 1.9, 1.24, 2.44, x - 12, 1.42, z, { color: paint });
  B.box(m.steel, .23, .94, 1.65, x - 12.94, 1.42, z, { color: silver });
  B.box(m.glass, 2.26, .88, 2.56, x - 10.18, 2.55, z, { color: silver });
  for (const dx of [-11.74, -7.4, -6.2, 4.54, 5.76, 6.98]) {
    axle(B, m, x + dx, .56, z, .54, 1.26);
  }
}

function paddock(B, m, signs, teams, centres, mid, len) {
  // Cross street under the Gasoline Alley gate. Park haulers parallel to
  // the garage blocks on both sides of it, leaving the middle unobstructed.
  B.box(m.conc, len, .72, 113, mid, -.33, 99.5, { color: lin('#979795'), uv: .12, skip: 'b' });
  for (const z of [57, 146]) {
    for (const [i, x] of centres.entries()) {
      transporter(B, m, signs, teams[i], i, x + 2.7, z);
      for (const d of [-1, 1]) B.box(m.paint, 22, .025, .13, x, .05, z + d * 2, { color: stone });
    }
  }
  const width = len / 2 - 24;
  for (const side of [-1, 1]) {
    const xp = mid + 6.6 * side;
    B.box(m.brick, 1.3, 7.7, 1.3, xp, 3.85, 67, { uv: 1 / 2.4 });
    B.box(m.paint, 1.8, .35, 1.8, xp, 7.8, 67, { color: stone });
    B.box(m.glow, .84, .64, .84, xp, 8.22, 67, { color: light });
    B.box(m.paint, .16, .02, 99, mid + 5.2 * side, .05, 101, { color: yellow });
    const x = mid + side * (10 + width / 2);
    for (const z of [82, 120]) {
      B.box(m.brick, width, 5, 18, x, 2.5, z, { uv: 1 / 2.4, skip: 'b' });
      B.box(m.sheet, width + .6, .36, 20.6, x, 5.16, z, { color: stone });
      B.box(m.windows, width - 1.4, 1.05, 14, x, 5.85, z, { uv: .13, v0: .36 });
      for (const d of [-1, 1]) {
        B.box(m.sheet, width, .22, 8.3, x, 6.89, z + d * 4, { color: green, rx: d * .14 });
        B.box(m.paint, width, .42, .16, x, 4.65, z + d * 9.08, { color: green });
        for (let j = 0; j < 14; j++) {
          const dx = x + (j - 6.5) * width / 14;
          B.box(m.clad, 6, 3.92, .11, dx, 2, z + d * 9.04, { color: j % 4 === 0 ? charcoal : silver });
          B.box(m.glass, 5.8, .71, .12, dx, 2.86, z + d * 9.12, { uv: .15, v0: .36 });
          B.box(m.glow, 1.35, .09, .41, dx, 4.92, z + d * 9.56, { color: light });
        }
      }
      B.box(m.sheet, width, .19, .43, x, 7.48, z, { color: silver });
      blade(B, signs, signs.alley, x - side * (width / 2 + .03), 2.31, z, 15.5, 1.95, -side);
    }
  }
  B.box(m.paint, 13.2, 1.55, .76, mid, 6.48, 67, { color: navy });
  front(B, signs.material, mid, 5.72, 66.6, 12, 1.5, signs.alley);
  for (const z of [50, 101, 137]) {
    for (let x = mid - 4.2; x < mid + 5; x += 1.4) B.box(m.paint, .66, .02, 3.8, x, .049, z, { color: stone });
  }
}

// The south end of pit road is a protected working area below Pit Road
// Terrace. Keep the walk level with the stall slab and the Pagoda steps.
function serviceWalk(B, m, signs, start, end) {
  const red = lin('#c82f29');
  for (const [a, b] of [[-402, start], [end, 425]]) {
    const width = b - a, mid = (a + b) / 2;
    B.box(m.conc, width, .58, 7, mid, -.29, 30.5, { color: silver, uv: .16, skip: 'b' });
    // Brick piers, white concrete coping and a removable rail at the
    // Yard of Bricks for the crossing to Victory Circle.
    for (let left = a; left < b; left += 6) {
      const w = Math.min(6, b - left), x = left + w / 2;
      if (Math.abs(x) < 6) continue;
      B.box(m.conc, w - .02, .84, .4, x, .41, 27.21, { color: stone, uv: .21, skip: 'tb' });
      B.box(m.paint, w, .16, .48, x, .9, 27.24, { color: navy });
      B.box(m.brick, .32, 1.05, .54, left + .16, .52, 27.25, { uv: .42 });
      if (w === 6 && ((left - a) / 6) % 4 === 1)
        front(B, signs.material, x, .075, 26.97, 5.48, .68, signs.venue);
    }
  }
  for (const x of [-6, -3, 3, 6]) B.box(m.steel, .105, .99, .105, x, .51, 27.24, { color: silver });
  for (const y of [.4, .9]) B.box(m.steel, 12, .08, .08, 0, y, 27.24, { color: silver });
  // Fire and recovery stations behind the yellow line. The pickups
  // have equipment beds, roller shutters, light bars and side steps.
  for (const x of [-362, -238, -108, 363]) {
    const z = 30.8;
    B.box(m.paint, 5.86, .78, 2.16, x, .89, z, { color: red });
    B.box(m.paint, 2.07, .8, 2.05, x - .74, 1.62, z, { color: navy });
    B.box(m.paint, 2.19, .12, 2.14, x - .74, 2.04, z, { color: stone });
    B.box(m.steel, 2.52, .69, 2.1, x + 1.61, 1.6, z, { color: silver });
    B.box(m.paint, .28, .14, 1.6, x - .56, 2.18, z, { color: charcoal });
    for (const side of [-1, 1]) {
      const outside = z + side * 1.09;
      B.box(m.glow, .29, .17, .47, x - .56, 2.2, z + side * .58, { color: [2, .67, .02] });
      B.box(m.paint, 5.86, .18, .03, x, 1.14, outside, { color: yellow });
      B.box(m.steel, 2.92, .09, .29, x, .45, outside, { color: silver });
      B.box(m.glow, .09, .2, .5, x - 2.93, .95, z + side * .76, { color: light });
      for (let k = 0; k < 5; k++) B.box(m.steel, 2.33, .035, .1, x + 1.6, 1.36 + k * .125, outside, { color: charcoal });
      for (const dx of [-1.94, 1.94]) axle(B, m, x + dx, .42, z + side * .95, .42, .17);
    }
    for (const dx of [-3.7, -3.28, 3.7]) {
      const a = x + dx;
      B.tube(m.paint, [a, 0, 27.84], [a, 1.04, 27.84], .16, 9, { color: red });
      B.box(m.steel, .26, .13, .21, a, 1.1, 27.84, { color: charcoal });
      B.box(m.paint, .33, .23, .025, a, .69, 27.68, { color: stone });
    }
    addPerson(B, m.paint, 'hips', x - 1, 0, 28.06, 2.66, { suit: '#ea5921', lid: '#ffffff' });
    addPerson(B, m.paint, 'stand', x + 1.3, 0, 28.29, 3.34, { suit: '#ea5921', lid: '#ffffff' });
  }
}

export function buildGarages(root, T, night) {
  const P = T.pit;
  const assigned = root.userData.apexTeams ?? [];
  const others = TEAMS.filter(t => !assigned.some(a => a?.name === t.name));
  const teams = P.boxes.map((_, i) => assigned[i] ?? others.shift());
  const signs = signShop(teams, night);
  const group = new THREE.Group(), B = new Batch(), flags = [];
  group.name = 'Gasoline Alley';
  const m = { ...getVenue(root).mats, brick: brickwork(), indoor: indoorMaterial() };
  m.broadcast = new THREE.MeshBasicMaterial({ map: screenTex(), vertexColors: true });
  m.windows = m.glass;
  if (night) {
    m.windows = m.glass.clone();
    m.windows.map = m.windows.emissiveMap = glazingTex(.56);
    m.windows.emissive.setHex(0xe0ad7c);
  }
  const centres = P.boxes.map(r => P.pos(r, P.side * P.garageD).x);
  const bay = centres[0] - centres[1], len = bay * centres.length, mid = (centres[0] + centres.at(-1)) / 2;
  const frame = new THREE.Matrix4();
  centres.forEach((x, k) => {
    B.setFrame(frame.makeTranslation(x, 0, P.garageD));
    workshop(B, m, signs, teams[k], k, bay);
    serviceBoom(B, m, signs, teams[k], k, P.garageD - P.boxD);
    suites(B, m, signs, k, bay);
    flags.push({ x, y: 17.9, z: P.garageD - 2.62, w: 3, h: 1.62, k: 0 });
  });
  B.setFrame();
  B.box(m.conc, len, 2, 17, mid, -1, P.garageD + 8.5, { color: silver, skip: 'tb' });
  for (const side of [-1, 1]) {
    const x = mid + side * (len / 2 - .18);
    B.box(m.brick, .38, 13.2, 16.9, x, 6.58, P.garageD + 8.5, { uv: 1 / 2.4, skip: 'tb' });
    blade(B, signs, signs.venue, x + side * .21, 5.42, P.garageD + 8.5, 15.2, 2, side);
  }
  paddock(B, m, signs, teams, centres, mid, len);
  serviceWalk(B, m, signs, mid - len / 2, mid + len / 2);
  const flush = venueFlush(m);
  B.flush(group, mat => mat === m.indoor || mat === m.broadcast ? { cast: false, receive: false } :
    mat === signs.material ? { cast: false } : flush(mat));
  teamFlags(group, m, signs, flags);
  root.add(group);
}
