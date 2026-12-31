// Local X goes down the lane, +Z looks back out towards the speedway.
// Paint, paddles and equipment all follow the assisted pit path.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { cnv, canvasTex } from '../scenery_textures.js';
import { concreteTex, sheetTex, glazingTex, crowdStrips } from '../venue_textures.js';
import { addPerson } from '../figures.js';
import { FRONT_X, REAR_X } from '../carmodel.js';
import { TEAMS } from '../../teams.js';

const white = lin('#f5f4ed'), dark = lin('#1c242b'), steel = lin('#929da4'), rubber = lin('#16171a');
const red = lin('#d22d31'), gold = lin('#ffc31e'), blue = lin('#1468ad'), orange = lin('#ff6318');
const lamp = [2.3, 2.5, 2.6];

// One atlas for team names, box numbers, gate signs and telemetry screens.
// Leave a little bleed around each rectangle for the mipmaps.
function signs(teams, limit) {
  const [canvas, c] = cnv(2048, 1024);
  let next = 0;
  function label(words, bg, ink = '#fff', accent = bg) {
    const x = (next % 4) * 512, y = Math.floor(next++ / 4) * 128;
    c.fillStyle = bg;
    c.fillRect(x, y, 512, 128);
    c.fillStyle = accent;
    c.fillRect(x, y + 110, 512, 18);
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.font = 'italic 900 86px Arial, sans-serif';
    c.fillText(words, x + 256, y + 91, 462);
    return [(x + 6) / 2048, 1 - (y + 120) / 1024, (x + 506) / 2048, 1 - (y + 8) / 1024];
  }
  const stalls = teams.map((team, i) => ({
    name: label(team.name.toUpperCase(), team.color, team.numColor, team.color2),
    number: label('BOX ' + (i + 1), '#111923', '#fff', team.color),
  }));
  const pit = label('← PITS   200 m', '#124789', '#fff', '#ffbd1d');
  const fork = label('← PIT ENTRY', '#124789', '#fff', '#ffbd1d');
  const entry = label(limit ? limit + ' KM/H' : 'PIT ROAD', '#a91922');
  const exit = label(limit ? 'END LIMIT' : 'PIT EXIT', '#00734e');
  const merge = label('MERGE →', '#00734e');
  const venue = label('PELICAN', '#f2f1ec', '#ba1128', '#0077ab');
  const garage = label('GARAGES', '#104886', '#fff', '#ffc519');
  const control = label('RACE CONTROL', '#111923', '#fff', '#cb1f34');
  const fans = label('FAN ZONE', '#1a3f74', '#fff', '#ffbd1d');
  const media = label('MEDIA CENTER', '#1a3f74');
  const x = (next % 4) * 512, y = Math.floor(next / 4) * 128;
  const monitor = label('', '#0a1520');
  for (let j = 0; j < 4; j++) {
    const sx = x + 15 + j * 123;
    c.fillStyle = '#253c51';
    c.fillRect(sx, y + 12, 114, 104);
    for (let k = 0; k < 7; k++) {
      c.fillStyle = ['#7dceee', '#85e283', '#efb626', '#d6dce6'][k % 4];
      c.fillRect(sx + 4, y + 18 + k * 13, 9, 6);
      for (let m = 0; m < 4; m++) c.fillRect(sx + 19 + m * 24, y + 18 + k * 13, 18 - (j + 2 * k + m) % 8, 6);
    }
  }
  const victory = label('VICTORY LANE', '#202430', '#fff', '#ffb721');
  const mat = new THREE.MeshBasicMaterial({ map: canvasTex(canvas), vertexColors: true, toneMapped: false });
  return { mat, stalls, pit, fork, entry, exit, merge, venue, garage, control, fans, media, monitor, victory };
}

function pitKit(root, teams, limited, P, night) {
  const B = new Batch(), M = new THREE.Matrix4();
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .64 });
  const pad = new THREE.MeshLambertMaterial({ map: concreteTex(), vertexColors: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const lampMat = night ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : solid;
  if (night) lampMat.userData.floodlamp = true;
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const mat of [solid, glow, lampMat, paint]) mat.userData.noUV = true;
  const sign = signs(teams, limited && Math.round(P.speed * 3.6));
  function frame(r, d = 0, lift = 0) {
    const a = P.lanePos(r, d), b = P.lanePos(r + .25, d);
    B.setFrame(M.makeRotationY(Math.atan2(b.y - a.y, b.x - a.x)).setPosition(a.x, a.h + lift, -a.y));
  }
  function box(x, y, z, w, h, depth, color, mat = solid) {
    B.box(mat, w, h, depth, x, y, z, { color });
  }
  function board(x, y, z, w, h, uv, facingDriver = false) {
    const a = facingDriver ? 0 : w / 2, b = facingDriver ? w / 2 : 0;
    B.quad(sign.mat, [x-a, y-h/2, z-b], [x+a, y-h/2, z+b],
      [x+a, y+h/2, z+b], [x-a, y+h/2, z-b], { uv });
  }
  function finish() {
    B.flush(root, m => m === glow || (night && m === lampMat) || m === sign.mat ? { cast: false, receive: false } : m === paint ? { cast: false } : {});
  }
  return { B, solid, pad, paint, glow, lampMat, lampColor: night ? lamp : white, sign, frame, box, board, finish };
}

// Timing carts sit behind the crew wall, clear of the animated mechanics.
function station(kit, team, index) {
  const { B, box, solid, lampMat, lampColor, board, sign } = kit;
  const color = lin(team.color), trim = lin(team.color2);
  const decal = sign.stalls[index];
  box(0, .66, -2.5, 5.6, 1.28, 2.5, dark);
  box(0, 1.35, -2.5, 5.85, .17, 2.8, steel);
  box(0, 1.81, -1.3, 5.6, .77, .24, color);
  board(0, 1.81, -1.17, 5.54, .71, decal.name);
  for (const s of [-1, 1]) {
    box(2.74 * s, 1.8, -2.48, .12, 2, 2.36, color);
    box(s * 1.4, 2.35, -1.38, 2.71, .57, .16, dark);
    board(s * 1.4, 2.35, -1.295, 2.64, .5, sign.monitor);
    for (const z of [-1.3, -3.7]) box(s * 2.76, 2.6, z, .07, 2.4, .07, steel);
    B.beam(solid, [s * 2.76, 2.66, -3.7], [s * 2.76, 3.7, -2.59], .06, { color: steel });
  }
  for (let x = -2; x <= 2; x++) {
    box(x, 1.91, -2.57, .65, .1, .6, dark);
    box(x, 2.16, -2.86, .65, .59, .1, dark);
  }
  addPerson(B, solid, 'sit', index % 2 ? -1 : 1, 1.43, -2.6, -.12, { suit: team.color, lid: team.color2 });
  box(0, 3.67, -2.48, 6.1, .27, 3.16, color);
  box(0, 3.51, -2.48, 6.08, .065, 3.15, trim);
  box(0, 3.45, -1.38, 4.4, .06, .09, lampColor, lampMat);
  // Box paddle and high-pressure air mast.
  box(4.7, 2.05, -.57, .092, 4.1, .092, steel);
  box(4.7, 3.89, .32, .14, .12, 2, steel);
  box(4.7, 3.46, .53, .14, .75, 1.97, dark);
  board(4.62, 3.46, .53, 1.91, .71, decal.number, true);
  B.beam(solid, [4.7, 3.1, -.57], [4.7, 3.87, .14], .06, { color: steel });
  box(-4.7, 2.02, -.7, .1, 4.04, .1, steel);
  B.beam(solid, [-4.7, 3.95, -.7], [-2.45, 3.95, 2.6], .07, { color: steel });
  B.beam(solid, [-4.7, 3.05, -.7], [-3.85, 3.95, .5], .06, { color: steel });
  B.tube(solid, [-2.45, 3.95, 2.6], [-2.45, 2.65, 2.6], .02, 5, { color: gold });
  // Paired tyre stacks, fire bottle and tool chest.
  for (const x of [-3.5, -4.35]) {
    for (let j = 0; j < 4; j++) {
      B.tube(solid, [x, j * .33, -1.28], [x, j * .33 + .31, -1.28], .36, 12, { color: rubber });
      B.tube(solid, [x, j * .33 + .31, -1.28], [x, (j + 1) * .33, -1.28], .34, 12, { color: steel });
    }
    B.tube(solid, [x, 1.31, -1.28], [x, 1.32, -1.28], .34, 12, { color: rubber, r1: .18 });
  }
  B.tube(solid, [3.15, .03, -.7], [3.15, 1.12, -.7], .16, 8, { color: red });
  box(3.15, 1.15, -.7, .24, .13, .14, dark);
  box(4.49, .7, -1.39, 1.58, 1.14, .88, color);
  box(4.49, 1.3, -1.39, 1.64, .1, .94, dark);
  for (let j = 0; j < 5; j++) box(4.49, .42 + j * .17, -.94, 1.43, .038, .03, steel);
  for (const x of [3.89, 5.09]) box(x, .1, -1.39, .23, .2, .78, rubber);
  // Twin open-front awnings, each pitched over spare equipment.
  for (const s of [-1, 1]) {
    const x = s * 9.4;
    for (const dx of [-3.1, 3.1]) for (const z of [-1, -6]) box(x + dx, 1.45, z, .07, 2.9, .07, steel);
    for (const side of [-1, 1]) {
      B.box(solid, 6.62, .09, 2.99, x, 3.05, -3.5 + side * 1.415, { rx: side * .31, color: s > 0 ? white : color });
    }
    box(x, 2.59, -.71, 6.64, .42, .12, color);
    board(x, 2.58, -.64, 4.94, .39, decal.name);
    box(x, 1.28, -6, 6.25, 2.6, .09, steel);
    for (const dx of [-1.6, 1.6]) {
      box(x + dx, .79, -3, 2.57, 1.55, 1.52, dark);
      box(x + dx, 1.4, -3, 2.62, .2, 1.56, trim);
    }
  }
}

function pavement(kit, T, teams) {
  const { B, paint, solid, pad } = kit;
  const P = T.pit;
  const stall = P.boxD - P.laneD, wall = P.garageD - P.laneD, edge = P.laneHalf;
  function at(r, d, h = .012) {
    const p = P.lanePos(r, d);
    return [p.x, p.h + h, -p.y];
  }
  function stripe(a, b, d, width, color, to = d) {
    const w = width * .5;
    B.quad(paint, at(a, d - w), at(b, to - w), at(b, to + w), at(a, d + w), { color });
  }
  // A yellow line separates the work area from the through lane. White
  // paint leads all the way round the inside of T1 to the merge.
  function merge(r) {
    const t = Math.max(0, 1 - (P.x1 - r) / 72);
    if (!t) return edge;
    const verge = T.halfWidth[P.lanePos(r).i] - P.lat(r) - .115;
    return edge + (verge - edge) * t * t * (3 - 2 * t);
  }
  for (let r = P.e0; r < P.x1; r += 2) {
    const next = Math.min(r + 2, P.x1);
    // Stop short of the double yellow line at the fork and the racing
    // surface where the two lanes rejoin on the infield straight.
    const inside = P.lat(r) - edge - T.halfWidth[P.pos(r, 0).i];
    if (inside > .55 && r < P.nose1 + 12) stripe(r, next, -edge, .16, white);
    stripe(r, next, merge(r), .17, r >= P.lim0 && r < P.lim1 ? gold : white, merge(next));
  }
  for (const [r, color] of [[P.lim0, white], [P.lim1, lin('#1cdb7d')]]) {
    stripe(r - .36, r + .36, 0, 2 * edge, color);
    stripe(r - 1.35, r - 1.2, 0, 2 * edge, white);
  }
  // Timing loop across pit road, in line with the stripe on the banking.
  for (const r of [-.35, .35]) stripe(r - .04, r + .04, 0, 2 * edge, dark);
  stripe(-.09, .09, 0, 2 * edge, white);
  for (let r = P.lim1 + 12; r < P.x1 - 42; r += 23) {
    for (const s of [-1, 1]) stripe(r, r + 1.6, s * .94, .31, white, 0);
  }
  // Meet the perimeter mesh at the first sample after each limit line.
  const snap = r => P.rel(Math.ceil(((r + T.length) % T.length) / T.ds) * T.ds);
  const start = snap(P.lim0), end = snap(P.lim1);
  function side(r, h, off = 0) {
    // The perimeter is sampled perpendicular to the bank. Join it with
    // a short taper where the two sets of normals diverge.
    if (r !== start && r !== end) return at(r, wall + off, h);
    const i = Math.round(((r + T.length) % T.length) / T.ds);
    const p = P.pos(r, T.wallL[i] + off);
    return [p.x, p.h + h, -p.y];
  }
  const seam = { uv: [0, .51, .5, 1], color: white };
  for (let a = start, b; a < end; a = b) {
    b = a === start ? a + 8 : end - a <= 12 ? end : a + 4;
    B.quad(pad, side(a,-.1), side(b,-.1), side(b,.86), side(a,.86), seam);
    B.quad(pad, side(b,-.1,.31), side(a,-.1,.31), side(a,.86,.31), side(b,.86,.31), seam);
    B.quad(solid, side(a,.86), side(b,.86), side(b,.86,.31), side(a,.86,.31), { color: white });
    // Rubber strip at the foot of the wall.
    B.quad(solid, side(a,.003,-.62), side(b,.003,-.62), side(b,.003), side(a,.003), { color: dark });
  }
  // Work in real metres for the tyre targets. A metre along the banking
  // covers less distance down the straight pit lane.
  function markLine(x, z, w, length, color, to = z) {
    const a = x - w / 2, b = x + w / 2, d = length / 2;
    B.quad(paint, [a,.012,z+d], [b,.012,to+d], [b,.012,to-d], [a,.012,z-d], { color });
  }
  P.boxes.forEach((mark, i) => {
    kit.frame(mark, stall);
    const color = lin(teams[i].color);
    for (const s of [-1, 1]) {
      markLine(0, s * 1.8, 7.8, .18, white);
      markLine(s * 4, 0, .2, 3.78, white);
      for (const axle of [FRONT_X, REAR_X]) markLine(axle, .8 * s, .6, .47, gold);
    }
    markLine(-6.1, 0, 3.8, .13, gold);
    markLine(-10, stall - edge - .26, 4, .13, gold, 0);
    B.setFrame(null);
    stripe(mark - 4, mark + 4, wall - .61, 1.17, color);
    B.quad(kit.sign.mat, at(mark-4, wall-.025, .05), at(mark+4, wall-.025, .05),
      at(mark+4, wall-.025, .8), at(mark-4, wall-.025, .8), { uv: kit.sign.stalls[i].name });
  });
}

function signals(kit, T) {
  const { B, box, solid, glow, board, sign, frame } = kit;
  const P = T.pit;
  function placard(uv, width) {
    // Clear the top of the catch fencing with the entire sign.
    box(0, 2.2, 0, .12, 4.8, .12, steel);
    box(-.11, 4.53, 0, .14, width / 3, width, dark);
    board(-.19, 4.53, 0, width - .1, width / 3 - .1, uv, true);
  }
  for (const r of [P.e0 - 200, P.e0 - 38]) {
    const i = P.pos(r, 0).i;
    const base = P.pos(r, T.wallL[i] + .36);
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i])).setPosition(base.x, base.h, -base.y));
    placard(r === P.e0 - 200 ? sign.pit : sign.fork, 4.5);
  }
  frame(P.x0 - 22, 4.45);
  placard(sign.merge, 3.8);
  function footing(r, d) {
    const p = P.lanePos(r, d), f = ((r + T.length) % T.length) / T.ds - p.i;
    frame(r, d, T.contactHeight(T, p.i, f, P.lat(r) + d));
  }
  for (const start of [true, false]) {
    // Black-lidded impact barrels and flexible cones on both wall noses.
    const r = start ? P.nose0 : P.nose1;
    const d = P.dividerAt(r) - P.lat(r);
    for (let i = 0; i < 4; i++) {
      footing(r + (start ? -1 : 1) * (.4 + i * .68), d);
      for (const [y, h, color] of [[0,.37,gold], [.37,.18,dark], [.55,.4,gold]]) {
        B.tube(solid, [0,y,0], [0,y+h,0], .32, 10, { color });
      }
      B.tube(solid, [0,.95,0], [0,1.04,0], .34, 10, { color: dark, r1: 0 });
    }
    for (let i = 0; i < 5; i++) {
      footing(r + (start ? -1 : 1) * (7 + 6 * i), -3.49);
      box(0, .045, 0, .52, .09, .52, rubber);
      B.tube(solid, [0,.09,0], [0,.85,0], .2, 8, { color: orange, r1: .04 });
      B.tube(solid, [0,.46,0], [0,.61,0], .127, 8, { color: white, r1: .095 });
    }
    // Cantilever from behind the crew wall, clear of the through lane.
    const gate = start ? P.lim0 : P.lim1;
    const center = P.lanePos(gate), side = P.lanePos(gate, 1);
    const yaw = Math.atan2(center.x - side.x, side.y - center.y);
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(center.x, center.h, -center.y));
    const z = -(P.garageD - P.laneD) - .7;
    box(0, 2.82, z, .42, 5.8, .42, steel);
    for (const h of [4.68, 5.6]) box(0, h, (z + 3) / 2, .32, .14, 3 - z, steel);
    for (let j = 0; j < 10; j++) {
      const a = z + j * (3 - z) / 10;
      B.beam(solid, [0, j % 2 ? 4.68 : 5.6, a], [0, j % 2 ? 5.6 : 4.68, a + (3 - z) / 10], .1, { color: steel });
    }
    B.beam(solid, [0, 2.18, z], [0, 4.68, z + 4], .23, { color: steel });
    box(-.26, 5.14, 0, .22, 1.61, 5.86, dark);
    board(-.38, 5.14, 0, 4.6, 1.43, start ? sign.entry : sign.exit, true);
    for (const dz of [-2.58, 2.58]) {
      box(-.43, 5.14, dz, .1, .38, .38, start ? [2.4, .42, .03] : [.04, 2.2, .35], glow);
    }
  }
}

// Infield service yards. Building positions and footprints are estimated
// from OpenStreetMap. The club, fan deck and garages are separated from
// the hot pits by an access road and rows of parked transporters.
function paddock(kit, teams, night) {
  const { B, box, solid, pad, paint, glow, lampMat, lampColor, board, sign } = kit;
  const sheet = new THREE.MeshStandardMaterial({ map: sheetTex(), vertexColors: true, roughness: .54 });
  const glass = new THREE.MeshStandardMaterial({
    map: glazingTex(.12), vertexColors: true, roughness: .14, metalness: .4,
    ...(night ? { emissiveMap: glazingTex(.55), emissive: 0xffe1b0, emissiveIntensity: .85 } : {}),
  });
  const crowd = new THREE.MeshLambertMaterial({ map: crowdStrips(), vertexColors: true, alphaTest: .5, side: THREE.DoubleSide });
  const yard = lin('#a6a9aa'), asphalt = lin('#747777');
  B.setFrame(null);
  box(-9, -.062, 161, 470, .08, 160, yard, pad);
  box(273, -.062, 182, 94, .08, 118, yard, pad);
  box(-9, -.017, 99, 438, .024, 8, asphalt, paint);
  for (const x of [-210, -55, 90]) {
    box(x, -.017, 172, 8, .024, 138, asphalt, paint);
    for (let z = 108; z < 240; z += 7) box(x, .021, z, .12, .01, 3, white, paint);
  }
  for (let x = -225; x < 209; x += 7) box(x, .021, 99, 3, .01, .12, white, paint);
  const site = (x, z, turn = 0) => B.setFrame(new THREE.Matrix4().makeRotationY(Math.PI + turn).setPosition(x, 0, z));

  // Twin rows of garages and the angled hall on the entry side.
  function garages(x, z, count, turn, trim) {
    site(x, z, turn);
    const width = count * 6;
    box(0, 2.3, 0, width, 4.8, 21, white, sheet);
    for (const s of [-1, 1]) {
      B.box(sheet, width + 2.2, .27, 12.6, 0, 5.44, s * 6.2, { rx: s * .11, color: white });
      box(0, 4.6, s * 12.3, width + 2.2, .47, .29, trim);
      for (let i = 0; i < count; i++) {
        const dx = (i + .5) * 6 - width / 2;
        const open = (i + s + 1) % 4 !== 0;
        box(dx, 2, s * 10.57, 5.4, 4.1, .17, open ? dark : steel, open ? solid : sheet);
        box(dx - 2.88, 2.28, s * 12.1, .18, 4.61, .18, steel);
        box(dx, 4.22, s * 11.64, 4.46, .1, .13, lampColor, lampMat);
        if (open) box(dx + 1.33, .61, s * 11.41, 1.52, 1.22, 1.21, trim);
        else box(dx, 2.75, s * 10.71, 4.65, .52, .09, dark);
      }
    }
    for (let dx = 6 - width / 2; dx < width / 2; dx += 18) box(dx, 6.34, 0, 4, .86, 2.1, steel);
    box(0, 5.8, 12.18, 12.8, 2, .21, dark);
    board(0, 5.8, 12.3, 12.6, 1.85, sign.garage);
  }
  garages(-108, 204, 14, 0, red);
  garages(11, 204, 20, 0, gold);
  garages(241, 156, 22, -.37, blue);
  garages(239, 211, 21, 0, blue);

  // Victory Lane between pit road and the 500 Club. The chequered floor
  // stays open at the front for the winning car.
  site(-11, 109.5);
  box(0, -.035, 0, 23, .075, 12, dark);
  for (let row = 0; row < 10; row++) {
    const z = (row - 4.5) * 1.15;
    for (let j = row % 2; j < 20; j += 2) {
      const x = (j - 9.5) * 1.15;
      B.quad(paint, [x-.575,.01,z+.575], [x+.575,.01,z+.575],
        [x+.575,.01,z-.575], [x-.575,.01,z-.575], { color: white });
    }
  }
  box(0, 2.31, -5.6, 22, 4.6, .42, blue);
  board(0, 3.81, -5.36, 21.6, 1.56, sign.victory);
  for (const side of [-1, 1]) {
    board(side * 5.4, 1.5, -5.36, 10.4, 2.54, sign.venue);
    for (let j = 0; j < 4; j++) {
      const x = side * (12 + j * 1.1), y = (j + 1) * .46;
      box(x, y / 2, 0, 1.1, y, 11.5, steel);
      const z = -side * 5.68;
      B.quad(crowd, [x,y,z], [x,y,-z], [x,y+1.5,-z], [x,y+1.5,z], { uv: [0,0,.75,.25] });
    }
  }
  // Club terrace and glass race control booth.
  site(-14, 133);
  box(0, 5.3, 0, 66, 10.8, 25, white);
  for (const level of [3.1, 8.3]) {
    box(0, level, 0, 66.32, 3.86, 25.3, white, glass);
    box(0, level + 1.94, 0, 67.4, .44, 26.1, blue);
  }
  box(0, 5.36, 14, 67.4, .46, 5, white);
  for (let x = -33; x <= 33; x += 6) box(x, 3.22, 16, .27, 6.7, .27, white);
  for (const y of [5.91, 6.47]) box(0, y, 16, 66.4, .085, .09, steel);
  for (let x = -32; x < 32; x += 16) {
    B.quad(crowd, [x,5.6,15.6], [x+16,5.6,15.6], [x+16,7.2,15.6], [x,7.2,15.6], { uv: [0,.25,1,.5] });
  }
  box(0, 11, 0, 68, .68, 27, white);
  box(0, 13.26, 2.5, 28, 4, 13, white, glass);
  box(0, 15.25, 2.5, 30, .4, 15, white);
  box(0, 11.36, 13.6, 19, 2.48, .48, white);
  board(0, 11.36, 13.86, 18.77, 2.31, sign.venue);
  board(0, 14.47, 9.19, 13, 1.28, sign.control);
  for (const s of [-1, 1]) {
    box(s * 12, 17.5, 0, .12, 4.24, .12, steel);
    box(s * 12, 19.74, 0, .23, .22, .23, [2.5, .09, .03], glow);
  }
  site(141, 210);
  box(0, 4.3, 0, 34, 8.8, 54, white, sheet);
  box(0, 6.7, 0, 34.2, 3.35, 54.2, white, glass);
  box(0, 8.66, 0, 35, .5, 55, white);
  board(0, 3.77, 27.1, 21, 2.38, sign.media);
  for (const x of [-11, 11]) for (const z of [-18, 0, 18]) {
    box(x, 9.6, z, 4, 1.52, 6.5, steel);
    box(x, 10.33, z, 3.62, .17, 6.12, dark);
  }

  // Open-sided fan zone with peaked tensile roofs and a viewing deck.
  site(128, 139);
  box(0, 2.1, 0, 36, 4.24, 17, white);
  box(0, 2.44, 0, 36.2, 2.74, 17.2, white, glass);
  box(0, 4.31, 0, 38, .26, 19, white);
  box(0, 4.24, 9.71, 17, 1.94, .46, dark);
  board(0, 4.24, 9.96, 16.8, 1.86, sign.fans);
  const canopy = new THREE.ConeGeometry(9, 3.62, 4, 1, true).rotateY(Math.PI / 4);
  for (const x of [-13, 0, 13]) {
    B.geo(solid, canopy, new THREE.Matrix4().makeTranslation(x, 9.35, 0), white);
    for (const s of [-1, 1]) for (const z of [-6, 6]) box(x + 6 * s, 6, z, .14, 3.4, .14, steel);
    B.quad(crowd, [x-6,4.4,5.8], [x+6,4.4,5.8], [x+6,6,5.8], [x-6,6,5.8], { uv: [0,0,.75,.25] });
  }
  canopy.dispose();

  // Each transporter has a coloured enclosed trailer, tractor unit and
  // tandem rear bogie. Leave the fire lanes between the two blocks clear.
  const axle = new THREE.CylinderGeometry(.52, .52, 2.54, 10).rotateX(Math.PI / 2);
  function hauler(x, z, i) {
    site(x, z, Math.PI / 2);
    const color = lin(teams[i % teams.length].color);
    for (const side of [-1, 1]) {
      box(0, -.005, side * 2.65, 21, .01, .11, white, paint);
      box(-9.85, .1, side * .96, .3, .22, 1.22, gold);
    }
    B.quad(paint, [-9,-.014,1.23], [9,-.014,1.23], [9,-.014,-1.23], [-9,-.014,-1.23], { color: dark });
    box(0, .81, 0, 18, .51, 2.16, dark);
    box(-1.7, 2.65, 0, 15.4, 3.38, 2.62, color);
    box(-1.7, 1.28, 0, 15.45, .32, 2.67, white);
    box(-1.7, 4.34, 0, 15.5, .15, 2.68, white);
    board(-1.7, 2.89, 1.33, 8.6, 1.58, sign.stalls[i % teams.length].name);
    box(7.59, 2.3, 0, 2.81, 2.85, 2.52, white);
    box(7.87, 2.76, 0, 2.38, .93, 2.56, dark);
    box(7.65, 3.85, 0, 2.71, .44, 2.55, color);
    box(9.01, 1.64, 0, .14, .75, 1.48, steel);
    for (const dx of [-7.7, -6.46, 4.78, 7.8]) {
      B.geo(solid, axle, new THREE.Matrix4().makeTranslation(dx, .5, 0), rubber);
    }
  }
  for (let i = 0; i < 18; i++) {
    hauler(-197 + 7.4 * i, 125, i);
    if (i % 5 !== 1) hauler(-197 + 7.4 * i, 161, i + 4);
  }
  for (let i = 0; i < 15; i++) {
    if (i !== 7) hauler(-40 + 8 * i, 164, i + 1);
  }
  axle.dispose();
}

export function pits(root, T, limited, night, boxTeams = []) {
  const P = T.pit;
  const reserves = TEAMS.filter(team => !boxTeams.some(t => t?.name === team.name));
  const teams = P.boxes.map((_, i) => boxTeams[i] || reserves.shift());
  const kit = pitKit(root, teams, limited, P, night);
  pavement(kit, T, teams);
  signals(kit, T);
  P.boxes.forEach((r, i) => {
    kit.frame(r, P.garageD - P.laneD);
    station(kit, teams[i], i);
  });
  paddock(kit, teams, night);
  kit.finish();
}
