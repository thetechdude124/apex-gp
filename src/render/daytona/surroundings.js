// Sim metres from the finish line. The broad land-use pattern and service
// roads follow OpenStreetMap. Lake extents estimated from the Volusia County
// elevation tiles. Campsites and structures are hand-placed approximations.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { macroNoise } from '../detail.js';
import { treeAtlas, rng } from '../scenery_textures.js';
import { foliageLight, foliageMaterial, treeGeometry } from '../nature.js';
import { getVenue, flagMesh } from '../grandstand.js';
import { midway } from './midway.js';

const lawn = -.08, water = -1.55;
const white = lin('#ecebe4'), steel = lin('#929ca3'), glass = lin('#263944');
const red = lin('#bc282a'), blue = lin('#1079b0'), gold = lin('#ffb632'), black = lin('#27292c');
const asphalt = lin('#737678'), apron = lin('#94958f'), wood = lin('#a9835a');

// Use exactly the same rounded rectangle for the terrain cut and the top
// of the sloping banks. The two bends nearest the speedway are broader.
const shore = [];
for (const [x, y, r, quarter] of [[449,-574,16,0],[-439,-574,16,1],[-416,-667,39,2],[426,-667,39,3]]) {
  for (let i = 0; i <= 9; i++) {
    const a = (quarter + i / 9) * Math.PI / 2;
    shore.push([x, y, r, Math.cos(a), Math.sin(a)]);
  }
}
function bankPoint(i, inset, h) {
  const [x, y, r, c, s] = shore[i % shore.length];
  return [x + (r - inset) * c, h, -y - (r - inset) * s];
}
export function lakeHole() {
  return new THREE.Path(shore.map((_, i) => {
    const [x, , z] = bankPoint(i, 0, lawn);
    return new THREE.Vector2(x, -z);
  }));
}

function lakeLloyd(root, B, paint, lamp, random) {
  const lake = new Batch();
  const pool = new THREE.MeshStandardMaterial({ color: 0x32615f, roughness: .25, metalness: .23,
    vertexColors: true, bumpMap: macroNoise(), bumpScale: .11 });
  const grass = lin('#789048'), tan = lin('#b6ab85'), wet = lin('#786d54');
  const deep = lin('#a1c7ca'), rim = lin('#fef7cb');
  for (let i = 0; i < shore.length; i++) {
    const strip = (mat, a, b, colorA, colorB) => {
      const [d, h] = a, [e, k] = b;
      const q = mat === pool ? lake : B;
      q.quad(mat, bankPoint(i,d,h), bankPoint(i+1,d,h), bankPoint(i+1,e,k), bankPoint(i,e,k),
        { colors: [colorA, colorA, colorB, colorB] });
    };
    strip(paint, [0,lawn], [3,-.68], grass, grass);
    strip(paint, [3,-.68], [5,-1.41], grass, tan);
    strip(paint, [5,-1.41], [5.6,water], tan, wet);
    strip(pool, [5.6,water], [11,water], rim, deep);
    const p = [5, water, 632];
    lake.quad(pool, bankPoint(i,11,water), bankPoint(i+1,11,water), p, p, { color: deep, normal: [0,1,0] });
  }
  const [surface] = lake.flush(root, () => ({ cast: false }));
  surface.name = 'Lake Lloyd';
  const { position, uv } = surface.geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 22, position.getZ(i) / 8);

  // Reeds along the break in the bank and a line of mooring buoys.
  for (let k = 0; k < 115; k++) {
    const x = random() * 826 - 410, south = k % 3 === 0;
    if (x > 65 && x < 147) continue;
    for (let j = 0; j < 13; j++) {
      const u = x + 5 * random(), z = (south ? 700 : 564) + (random() - .5) * 2;
      B.tube(paint, [u,water-.08,z], [u+.18,water+.25+random(),z+.17], .12, 3, { r1: .02, color: grass });
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = 21 + 16 * i;
    B.tube(paint, [x,water-.05,612], [x,water+.56,612], .36, 6, { r1: .04, color: i % 3 ? white : gold });
  }
  // Boardwalk Club, raised docks, finger piers and bollards.
  B.box(paint, 25, 6, 34, 107, 2.9, 505, { color: white });
  B.box(paint, 25.2, 1.8, 34.2, 107, 4, 505, { color: glass });
  for (const s of [-1, 1]) {
    const z = 505 + s * 17, peak = [107,8.2,z];
    B.quad(paint, [107-s*12.5,5.9,z], [107+s*12.5,5.9,z], peak, peak, { color: white });
    B.box(paint, 14.3, .32, 36, 107 + s * 6.9, 6.95, 505, { rz: -s * .18, color: blue });
    B.box(lamp, 24, .13, .13, 107, 5.66, z + s * .32, { color: white });
    B.box(paint, 2.5, .32, 13.2, 107 + s * 18, -.41, 562.5, { rx: .082, color: wood });
    B.box(paint, 2.5, .32, 24.5, 107 + s * 18, -.95, 581, { color: wood });
    for (let j = 0; j <= 4; j++) {
      B.box(paint, 10, .38, 1.35, 107 + s * 24, -.95, 570 + j * 5.6, { color: wood });
      B.box(paint, .33, 2, .33, 107 + s * 29, -1.02, 570 + j * 5.6, { color: white });
      B.box(lamp, .38, .18, .38, 107 + s * 29, .07, 570 + j * 5.6, { color: gold });
    }
  }
  B.box(paint, 47, .27, 4.3, 107, .12, 554, { color: wood });
}

// Keep the footprints of the campers and their canopies on the spectators'
// side of the measured barriers, including the unused stretches of speedway.
function clearance(T, lanes) {
  const pit = [];
  for (let r = T.pit.e0; r <= T.pit.x1; r += 5) pit.push(T.pit.lanePos(r));
  return (x, y, radius) => {
    for (const t of [T, T.oval]) {
      let blocked = false;
      t.hash.query(x, y, 85, i => {
        const dx = x - t.x[i], dy = y - t.y[i];
        const left = dx * t.nx[i] + dy * t.ny[i] > 0;
        const wall = left ? t.wallL[i] : t.wallR[i];
        if (dx * dx + dy * dy < (wall + radius + 2) ** 2) blocked = true;
      });
      if (blocked) return false;
    }
    if (pit.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < (radius + 15) ** 2)) return false;
    return !lanes.some(p => (p.x - x) ** 2 + (p.z + y) ** 2 < (radius + 3.5) ** 2);
  };
}

// Swept maintenance roads. The short kart circuit is behind the Le Mans
// Chicane and is closed to the player, like the service roads.
function access(B, paint, pts, { width = 6, loop = false, lanes, color = asphalt } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, lawn + .044, -y)), loop);
  const n = Math.ceil(curve.getLength() / (loop ? 3.6 : 8));
  let prev;
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
    lanes?.push(p);
    const row = d => [p.x + d * t.z, p.y, p.z - d * t.x];
    if (prev) {
      const w = width / 2;
      B.quad(paint, prev(w), prev(-w), row(-w), row(w), { color });
      if (loop) for (const s of [-1, 1]) {
        const a = s * (w + .33);
        B.quad(paint, prev(a+.33), prev(a-.33), row(a-.33), row(a+.33), { color: i % 2 ? white : red });
      }
    }
    prev = row;
  }
}

function infieldRoads(B, paint) {
  const lanes = [];
  for (const road of [
    [[-213,-240],[-206,-251],[30,-252],[300,-252],[412,-257],[463,-277],[605,-411]],
    [[-55,-239],[-55,-252]], [[90,-239],[90,-252],[111,-270],[115,-342],[109,-484]],
    [[318,-252],[318,-417],[315,-524]],
    [[-354,-482],[104,-482],[414,-482],[478,-476],[543,-423],[654,-306]],
    [[-327,-432],[-210,-432],[-68,-432],[94,-416],[329,-416],[458,-420],[516,-457]],
    [[-317,-432],[-317,-481]], [[-67,-432],[-67,-481]], [[455,-268],[444,-420]],
    [[125,-252],[125,-415]], [[178,-252],[178,-415]], [[231,-252],[231,-415]], [[284,-252],[284,-415]],
    [[-441,-524],[15,-524],[81,-524],[91,-517],[91,-482]],
    [[121,-482],[121,-516],[130,-524],[397,-524],[489,-524]],
    [[-260,-482],[-260,-524]], [[-66,-482],[-66,-524]],
    [[-354,-482],[-433,-488],[-497,-561],[-593,-620],[-660,-618],[-738,-538],[-717,-453],[-604,-357],[-509,-258]],
    [[-497,-561],[-496,-664],[-450,-705],[-170,-714],[215,-710],[330,-713],[468,-712],[526,-665],[632,-620]],
    [[479,-473],[489,-529],[488,-636],[520,-670]],
    [[475,-475],[530,-526],[586,-588],[632,-620]],
  ]) access(B, paint, road, { lanes });
  access(B, paint, [[564,-503],[582,-489],[607,-523],[673,-517],[623,-466],[588,-471],[599,-438],
    [668,-362],[694,-382],[654,-439],[677,-463],[709,-452],[711,-560],[674,-603],[602,-574]],
    { width: 8.4, loop: true, lanes, color: lin('#494a4c') });
  // Recovery truck lay-by at the end of the service lane inside Turn 6.
  B.box(paint, 24, .15, 15, -511, lawn, 256, { color: apron, skip: 'b' });
  for (const x of [-517, -512]) {
    B.box(paint, 2.54, 2.8, 6.5, x, 1.4, 254, { color: red, topColor: white });
    B.box(paint, 2.6, 2.38, 2.8, x, 1.19, 258.6, { color: red, topColor: white });
    B.box(paint, 2.68, .95, 2.72, x, 1.84, 258.73, { color: glass });
    B.box(paint, 1.98, .23, .36, x, 2.49, 259.42, { color: gold });
  }
  return lanes;
}

function copies(root, paint, positions, build) {
  if (!positions.length) return;
  const template = new Batch({ uv: false });
  build(template);
  const [part] = template.flush(new THREE.Group());
  const group = new THREE.InstancedMesh(part.geometry, paint, positions.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  positions.forEach(([x, y, yaw, shade, length], i) => {
    m.makeRotationY(yaw).scale(new THREE.Vector3(1, 1, length)).setPosition(x, lawn, -y);
    group.setMatrixAt(i, m);
    group.setColorAt(i, c.set(shade));
  });
  root.add(group);
}

function motorCoach(B, paint) {
  B.quad(paint, [-1.49,.024,5.44], [1.49,.024,5.44], [1.49,.024,-5.44], [-1.49,.024,-5.44],
    { color: lin('#354026') });
  B.box(paint, 2.6, 2.97, 10.5, 0, 1.91, 0, { color: white, skip: 'b' });
  B.box(paint, 2.67, .61, 10.45, 0, .87, 0, { color: steel, skip: 'tb' });
  B.box(paint, 2.62, 1.31, 1.74, 0, 2.32, 4.43, { color: glass, skip: 'tbk' });
  const axle = new THREE.CylinderGeometry(.48,.48,2.68,8).rotateZ(Math.PI / 2);
  for (const z of [-3.4, 3.42]) B.geo(paint, axle, new THREE.Matrix4().makeTranslation(0, .47, z), black);
  for (const side of [-1, 1]) {
    for (const z of [-3.49, -1.45, .59, 2.63]) {
      const x = side * 1.32, a = z + side * .89, b = z - side * .89;
      B.quad(paint, [x,1.79,a], [x,1.79,b], [x,2.73,b], [x,2.73,a], { color: glass });
    }
    for (const z of [-3.4, 3.42]) {
      B.box(paint, .08, .37, .37, side * 1.33, .47, z, { color: steel, skip: side > 0 ? 'tbkfl' : 'tbkfr' });
    }
    B.box(paint, 1.19, .28, 1.4, 0, 3.52, side * 2.13, { color: white, topColor: steel, skip: 'b' });
    const x = side * 1.32, d = side * 5;
    B.quad(paint, [x,1.27,d], [x,1.27,-d], [x,1.49,-d], [x,1.49,d], { color: blue });
  }
}

function marquee(B, paint, x, y, size, fabric) {
  const r = size / 2, edge = [[r,r],[r,-r],[-r,-r],[-r,r]];
  B.box(paint, size, .38, size, x, 2.61, -y, { color: fabric });
  for (let k = 0; k < 4; k++) {
    const [u, v] = edge[k], [a, b] = edge[(k + 1) % 4];
    const top = [x, 2.8 + size * .29, -y];
    B.quad(paint, [x+u,2.8,-y+v], [x+a,2.8,-y+b], top, top, { color: fabric });
    B.box(paint, .105, 2.7, .105, x + u, 1.26, -y + v, { color: white, skip: 'tb' });
  }
  B.box(paint, size * .76, .8, 1.04, x, .4, -y, { color: steel, topColor: white });
}

function camping(root, B, paint, lamp, clear, random) {
  const coaches = [], flags = [];
  const tents = [blue, white, red, white, steel, blue, gold];
  const shades = ['#efeeec','#dfd6c5','#f9fafb','#bfccd3','#e7e1d8'];
  for (const [start, end, y, yaw] of [
    [-387,-85,-416,0],[-390,-84,-451,Math.PI],[-423,55,-499,0],[151,466,-500,0],
    [-53,329,-449,Math.PI],[-364,266,-466,0],[146,292,-433,0],
    [-661,-562,-348,0],[-717,-592,-376,0],[-736,-624,-404,0],[-760,-668,-432,0],
    [-449,454,-540,Math.PI],[-270,45,-732,Math.PI],[380,443,-732,Math.PI],
    [365,495,-304,0],[377,518,-341,Math.PI],[363,506,-385,Math.PI],[339,429,-446,0],
    [-689,-549,-659,Math.PI],[-664,-535,-685,Math.PI],[494,614,-269,0],[390,520,-212,Math.PI],
  ]) {
    for (let k = start; k < end; k += 11.8) {
      if (random() < .12 || (Math.abs(k - 107) < 92 && y < -480 && y > -555)) continue;
      const x = k + random() * .8, v = y + random() * 1.85, size = .88 + .28 * random();
      if (!clear(x, v, 10)) continue;
      const shade = shades[Math.floor(random() * shades.length)];
      coaches.push([x, v, yaw + (random() - .5) * .12, shade, size]);
      if (random() > .32) marquee(B, paint, x + 4.6, v, 4.7, tents[Math.floor(random() * tents.length)]);
      if (random() > .6) {
        const h = 6 + random() * 4;
        B.box(paint, .08, h, .08, x - 2, h / 2 - .11, -v, { color: steel, skip: 'tb' });
        flags.push({ x: x-2, y: h-.11, z: -v, w: 2.48, h: 1.52, k: 5 + Math.floor(random() * 3) });
      }
    }
  }
  copies(root, paint, coaches, geometry => motorCoach(geometry, paint));
  // Scattered warm windows in the lakefront camps. Use the same light
  // fade as the boardwalk, so they come on as the sun sets.
  const amber = lin('#b88751'), frame = new THREE.Matrix4();
  if (lamp.userData.floodlamp) for (const [i, [x, y, yaw, , length]] of coaches.entries()) {
    if (i % 3 === 0) continue;
    B.setFrame(frame.makeRotationY(yaw).setPosition(x, lawn, -y));
    const s = i % 2 ? 1 : -1;
    const z = length * (i % 5 ? .59 : -1.45);
    B.box(lamp, 2.71, .88, 1.44 * length, 0, 2.28, z, { color: amber, skip: 'tbkf' });
    B.box(lamp, .35, .13, .13, s * .9, 2.98, 5.32 * length, { color: amber });
  }
  B.setFrame(null);
  const { crowd, flag } = getVenue(root).mats;
  if (flags.length) root.add(flagMesh(flags, flag));
  const people = new Batch();
  for (const [x, y, n] of [[135,-268,19],[135,-392,19],[330,-360,11],[340,-270,10],[51,-544,5],[125,-544,6]]) {
    for (let i = 0; i < n; i++) {
      const u = x + i * 7.6;
      if (!clear(u, y, 4)) continue;
      marquee(B, paint, u, y, 6.5, i % 5 ? white : blue);
      B.box(lamp, 4.6, .13, .26, u, 2.35, -y+1, { color: white });
      const v = (i % 4) * .25, z = -y - .56;
      people.quad(crowd, [u-2,.76,z], [u+2,.76,z], [u+2,1.98,z], [u-2,1.98,z],
        { uv: [.13, v+.005, .38, v+.245] });
    }
  }
  // Low aluminium bleachers facing the International Horseshoe.
  for (const z of [302, 322, 342, 362]) {
    for (let row = 0; row < 9; row++) {
      const x = 138 + row * .83, h = 1.25 + row * .43;
      B.box(paint, .84, .22, 18, x, h-.11, z, { color: steel });
      const v = (row % 4) / 4;
      people.quad(crowd, [x,h,z-9], [x,h,z+9], [x,h+1.14,z+9], [x,h+1.14,z-9],
        { uv: [0,v+.004,1.125,v+.246] });
    }
    for (let i = -9; i <= 9; i += 3) {
      B.beam(paint, [137.5,.87,z+i], [145.2,4.72,z+i], .21, { color: steel });
      for (const x of [138,141,144]) {
        const h = 1.25 + (x - 138) * .5;
        B.box(paint, .16, h+.1, .16, x, h*.5-.05, z+i, { color: steel });
      }
    }
    B.box(paint, .13, .93, 18, 137.55, .86, z, { color: blue });
    B.box(paint, .13, .2, 18, 137.5, 1.29, z, { color: white });
    for (let i = 0; i < 18; i++) {
      const h = (i + 1) * .25;
      B.box(paint, .42, h + .1, 1.7, 137.78 + i * .415, h * .5 - .05, z - 10, { color: steel, skip: 'b' });
    }
  }
  people.flush(root, () => ({ cast: false, noAO: true }));
}

// Broad aprons on both sides of the oval, with the parking stalls in
// opposing pairs. Distant cars have a two-piece body and tinted roof.
function parking(root, B, paint, random) {
  const spurs = [];
  const cars = [], shades = ['#d7dcde','#ede8e6','#333b40','#666771','#37495e','#bb3131','#e9e9e7','#838989'];
  // Perimeter drive passes behind the grandstand entrances. The shorter
  // spurs lead from the lot entrances to the boulevard and airport roads.
  access(B, paint, [[-317,-849],[-575,-845],[-769,-746],[-854,-603],[-851,-418],[-789,-272],[-638,-122],
    [-450,44],[-290,106],[-103,161],[136,160],[410,74],[624,-97],[782,-257],[854,-443],
    [835,-649],[706,-779],[488,-849],[275,-851],[-317,-849]], { width: 10 });
  for (const spur of [
    [[-450,44],[-458,76],[-432,213]], [[629,-100],[664,-29],[709,26]],
    [[-255,-850],[-255,-1040]], [[400,-848],[410,-938],[431,-1060]],
    [[850,-429],[974,-408],[1040,-134]], [[-855,-558],[-968,-548],[-1080,-765]],
  ]) access(B, paint, spur, { width: 9, lanes: spurs });
  // Short dirt oval outside speedway turns one and two.
  access(B, paint, [[-963,-389],[-931,-302],[-905,-293],[-885,-317],[-917,-406],[-947,-413]],
    { width: 11, loop: true, color: lin('#a07755') });
  for (const [x, y, cols, rows, yaw] of [
    [-522,126,65,6,.19], [660,-32,52,8,-.45], [-166,-895,104,6,0],
    [413,-936,62,6,.27], [922,-407,60,8,1.22], [-964,-548,58,6,.8],
    [205,-330,31,4,Math.PI/2], [258,-330,31,4,Math.PI/2],
  ]) {
    const w = cols * 2.9, d = rows * 8;
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, lawn, -y));
    B.box(paint, w + 18, .123, d + 6, 0, 0, 0, { color: asphalt, skip: 'b' });
    for (let j = 0; j < rows; j++) {
      const v = (j - rows / 2) * 8 + (j % 2 ? 2.91 : 5.09);
      for (let i = 0; i < cols; i++) {
        if (i % 27 < 2 || random() < .32) continue;
        const u = (i + .5) * 2.9 - w / 2 + random() * .22;
        const p = new THREE.Vector3(u,0,v).applyMatrix4(B.frame);
        if (spurs.some(q => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 8 ** 2)) continue;
        cars.push([p.x,-p.z,yaw + (random() - .5) * .17,shades[Math.floor(random() * shades.length)],.9 + random() * .23]);
      }
    }
    B.setFrame(null);
  }
  copies(root, paint, cars, G => {
    G.box(paint, 1.87, .93, 4.65, 0, .515, 0, { color: white, skip: 'b' });
    G.box(paint, 1.69, .63, 2.51, 0, 1.25, .14, { color: glass, topColor: white, skip: 'b' });
  });
}

// International Speedway Boulevard faces the grandstand. The low hangars,
// apron and control tower of Daytona Beach airport face the backstretch.
function city(B, paint, lamp, random) {
  const sand = lin('#c5b6a2');
  for (const off of [-10, 10]) {
    access(B, paint, [[-1400,61+off],[-565,216+off],[120,271+off],[505,131+off],[1350,-260+off]], { width: 15 });
    access(B, paint, [[-1400,-675+off],[-525,-876+off],[-73,-1118+off],[380,-1090+off],[1150,-677+off]], { width: 13 });
  }
  for (let i = 0; i < 49; i++) {
    const a = i * Math.PI * 2 / 49;
    const x = 1390 * Math.cos(a), y = 984 * Math.sin(a) - 400;
    if (y < -880 || (x > 1000 && y < 0)) continue;
    const h = random() > .67 ? 18 + 21 * random() : 6 + 7 * random();
    const w = 54 + random() * 58, d = 28 + random() * 28;
    B.box(paint, w, h, d, x, h * .5 - .1, -y, { color: i % 2 ? sand : white, topColor: steel, skip: 'b' });
    for (let k = 2; k < h - 1; k += 3.5) {
      B.box(paint, w+.23, 1.59, d+.23, x, k, -y, { color: glass, skip: 'tb' });
      if (i % 3 && random() > .5) B.box(lamp, w*.16, 1, d+.28, x+w*.23, k, -y, { color: sand, skip: 'tb' });
    }
    for (let j = 0; j < 5; j++) {
      B.box(paint, 4+random()*7, 1.58, 4, x+w*(j-2)/5.8, h+.59, -y, { color: steel, skip: 'b' });
    }
  }
  B.setFrame(new THREE.Matrix4().makeRotationY(.35).setPosition(861, lawn, 1085));
  B.box(paint, 1370, .14, 308, 0, 0, 0, { color: apron });
  B.box(paint, 3200, .24, 47, 0, 0, 209, { color: asphalt });
  for (let i = -48; i <= 48; i++) {
    B.box(paint, 14, .02, 1, i*32, .16, 209, { color: white });
    for (const z of [186,232]) B.box(lamp, 1, .5, 1, i*32, .27, z, { color: white });
  }
  for (let i = -5; i <= 5; i++) {
    const x = i * 118;
    B.box(paint, 92, 15, 81, x, 7.4, -68, { color: white, topColor: steel, skip: 'b' });
    B.box(paint, 84, 12, .66, x, 6, -27, { color: i%3 ? steel : glass });
    B.box(paint, 94, 1.2, 83, x, 13.5, -68, { color: blue });
    // Regional aircraft on the ramp, looking towards the terminal.
    const z = 39 + 35 * random();
    B.tube(paint, [x,3,z-17], [x,3,z+13], 1.85, 10, { color: white });
    B.tube(paint, [x,3,z-17], [x,3,z-21], 1.85, 10, { color: white, r1: .2 });
    B.tube(paint, [x,3,z+13], [x,4,z+19], 1.85, 10, { color: white, r1: .4 });
    B.box(paint, .32, 1.15, .35, x, 1.02, z-13, { color: steel });
    B.box(paint, .68, .81, .81, x, .41, z-13, { color: black });
    B.box(paint, .6, 7.3, 5, x, 6.1, z+15, { rx: .45, color: i%2 ? red : blue });
    B.box(paint, 12, .43, 3.6, x, 4.65, z+16, { color: white });
    for (const s of [-1, 1]) {
      B.box(paint, 17.6, .53, 4.35, x+s*8, 2.5, z+3.4, { ry: -s*.4, color: white });
      B.tube(paint, [x+s*6,1.65,z-2], [x+s*6,1.65,z+2], 1.25, 8, { color: steel });
      B.box(paint, .47, 1.82, .51, x+s*2.5, 1.41, z+2, { color: steel });
      B.box(paint, 1.11, .96, 1.2, x+s*2.5, .48, z+2, { color: black });
    }
  }
  B.tube(paint,[59,0,-94],[59,47,-94],5,10,{ r1: 4, color: white });
  B.tube(paint,[59,45,-94],[59,50,-94],5,10,{ r1: 9, color: steel });
  B.tube(paint,[59,50,-94],[59,55,-94],9,10,{ r1: 10.5, color: glass });
  B.box(paint, 22, 1.35, 22, 59, 55, -94, { color: white });
  B.box(paint, .48, 10, .48, 59, 60, -94, { color: steel });
  B.box(lamp, 1.2, 1, 1.2, 59, 65, -94, { color: red });
  B.setFrame(null);
}

function greenery(root, clear, random) {
  foliageLight.bind(root.parent ?? root);
  for (const kind of ['palm','oak']) {
    const locations = [];
    const palm = kind === 'palm';
    if (palm) {
      for (const [x, end, y, step] of [
        [-412,439,-554,18], [-392,456,-490,25], [146,378,-407,18],
        [-353,-12,-405,27], [138,546,-279,23], [-377,290,183,20],
      ]) {
        for (let u = x; u < end; u += step) {
          if ((Math.abs(u - 107) < 35 && y < -480) || (Math.abs(u - 342) < 31 && y === -279)) continue;
          const x = u + random() * 3, v = y + random() * 1.5, s = .87 + random() * .68;
          if (clear(x, v, 4 * s)) locations.push([x, v, s]);
        }
      }
    }
    // The view beyond the oval is low and wooded. Keep gaps between
    // the groups so hotels and the airport still break the skyline.
    const n = palm ? 496 : 1670;
    for (let k = 0; k < n; k++) {
      const a = k * Math.PI * 2 / n;
      const x = (1150 + random() * 137) * Math.cos(a), y = (808 + random() * 83) * Math.sin(a) - 400;
      if ((x > 355 && y < -690) || (Math.sin(13 * a) < -.5 && random() < .88)) continue;
      locations.push([x, y, .71 + random() * 1.12]);
    }
    const { map, w, h } = treeAtlas(kind);
    const trees = new THREE.InstancedMesh(treeGeometry(w,h,kind,palm ? 0 : 1),
      foliageMaterial(map), locations.length);
    const m = new THREE.Matrix4(), scale = new THREE.Vector3(), color = new THREE.Color();
    locations.forEach(([x,y,s],i) => {
      trees.setMatrixAt(i, m.makeRotationY(random()*6.28).scale(scale.set(s, s*(.91+random()*.17), s)).setPosition(x,lawn-.14,-y));
      trees.setColorAt(i, color.setScalar(.75 + random() * .54));
    });
    trees.onBeforeRender = renderer => foliageLight.update(renderer);
    trees.userData.noAO = true;
    root.add(trees);
  }
}

export function surroundings(root, T, night) {
  const B = new Batch({ uv: false }), random = rng(1962);
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true, color: night ? new THREE.Color(3, 2.8, 2.6) : 0xababab });
  lamp.userData.floodlamp = night;
  lakeLloyd(root, B, paint, lamp, random);
  const clear = clearance(T, infieldRoads(B, paint));
  camping(root, B, paint, lamp, clear, random);
  midway(root, paint, night, 340, -312);
  parking(root, B, paint, random);
  city(B, paint, lamp, random);
  greenery(root, clear, random);
  B.flush(root, () => ({ cast: false }));
}
