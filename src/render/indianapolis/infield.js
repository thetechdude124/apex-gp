// Turn 1 to Turn 2 museum, camping and spectator banks along the
// backstretch, the Turn 3 stage and four golf holes. Same world coordinates
// as the infield terrain mask: +x north and +z east, distances in metres.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { macroNoise } from '../detail.js';
import { lattice } from '../furniture.js';
import { flagMesh, getVenue, venueFlush } from '../grandstand.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';
import { screenTex } from '../venue_textures.js';
import { fairways, gates, lots } from './roadCourse.js';
import { stall, vehicle } from './speedway.js';

export { paintInfield } from './roadCourse.js';

const chalk = lin('#f2f0e5'), stone = lin('#d4d1c3'), zinc = lin('#a6acac');
const charcoal = lin('#252932'), black = lin('#151619'), navy = lin('#13233a');
const grass = lin('#699045'), gold = lin('#dfa337'), red = lin('#bb2c34');
const ground = -.4;

function sign(text, color, night) {
  const [canvas, g] = cnv(1024, 128);
  g.fillStyle = color;
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#efb53b';
  for (const y of [3,119]) g.fillRect(0, y, 1024, 6);
  g.fillStyle = '#ffffff';
  g.font = 'italic 900 92px Arial';
  g.textAlign = 'center';
  g.fillText(text, 512, 98, 950);
  const map = canvasTex(canvas);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: night ? 0xa8a796 : 0 });
}

// Local x runs along the frontage. The entrance and the checkered plaza
// face the short chute. The lobby remains visible from the tunnel road.
function museum(B, m, night) {
  B.setFrame(new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(-506, ground, 347));
  B.box(m.clad, 132, 10, 68, 0, 4.9, 0, { color: stone, skip: 'b' });
  B.box(m.paint, 134, .64, 70, 0, 10, 0, { color: chalk, topColor: zinc });
  B.box(m.paint, 111, 4, 45, 0, 12, 0, { color: stone });
  B.box(m.paint, 114, .52, 47, 0, 14.2, 0, { color: chalk, topColor: zinc });
  for (const s of [-1,1]) {
    B.box(m.glass, 131, 2.8, .45, 0, 7.65, 34*s, { uv: .14 });
    B.box(m.glass, 110, 2.7, .32, 0, 12, 22.5*s, { uv: .14 });
    B.box(m.glass, .4, 2.8, 68, 66*s, 7.65, 0, { uv: .14 });
    B.box(m.paint, 134, .42, .9, 0, 6.14, 34*s, { color: navy });
    for (let k = 0; k < 5; k++) {
      const x = s*(24+9*k);
      B.box(m.paint, 1.3, 9.8, 2, x, 4.9, -34.1, { color: chalk });
      B.box(m.clad, 6, 2.1, 4, x*.74, 15.5, 12*s, { color: zinc, topColor: charcoal });
      for (let j = 0; j < 3; j++) {
        B.box(m.paint, 7, .15, 1.8, x, .03, -53-j*8, { color: j%2 ? chalk : charcoal });
      }
    }
    for (let k = 0; k < 8; k++) {
      const x = s*(19+k*6);
      B.box(m.paint, .76, 10.4, .76, x, 5.2, -34.55, { color: zinc });
    }
  }
  B.box(m.glass, 35, 14.5, 11, 0, 7.25, -38, { uv: .09 });
  for (let x = -16; x <= 16; x += 4) {
    B.box(m.paint, .28, 14.5, .64, x, 7.25, -43.55, { color: charcoal });
  }
  B.box(m.paint, 39, .88, 14, 0, 14.75, -38, { color: stone });
  B.box(m.paint, 42, 1.12, 9.6, 0, 5.16, -47, { color: navy });
  for (const x of [-19,-14,14,19]) B.tube(m.paint,[x,0,-51],[x,5,-51],.4,8,{ color: chalk });
  const label = sign('SPEEDWAY MUSEUM','#12293d',night);
  B.quad(label, [17,10,-44],[-17,10,-44],[-17,14,-44],[17,14,-44]);
  B.quad(label, [37,14.57,-5],[-37,14.57,-5],[-37,14.57,5],[37,14.57,5]);
  for (let i = -4; i <= 4; i++) {
    B.box(m.glass, 3, .28, 8, i*3.5, 15.28, -38, { uv: .17 });
  }
  for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) {
    B.box(m.paint, 3, .16, 3, (i-5.5)*3, 0, -57-j*3, { color: (i+j)%2 ? chalk : charcoal, skip: 'b' });
  }
  B.setFrame(null);
}

// Helicopter and windsock at the medical landing pad between the tunnel
// and the paddock. Stationary rotors, with a yellow tip on each blade.
function helipad(B, m, night) {
  B.setFrame(new THREE.Matrix4().makeTranslation(-352, ground, 130));
  B.box(m.paint, 36, .15, 36, 0, 0, 0, { color: zinc, skip: 'b' });
  const circle = (i,r) => [r*Math.cos(i*Math.PI/18), .11, r*Math.sin(i*Math.PI/18)];
  for (let i = 0; i < 36; i++) {
    B.quad(m.paint,circle(i,13.5),circle(i,12.5),circle(i+1,12.5),circle(i+1,13.5),{ color: chalk });
  }
  for (const side of [-1,1]) {
    B.box(m.paint, 1.8,.08,14,side*4,.11,0,{ color: chalk });
    for (const k of [-1,1]) {
      B.box(night ? m.glow : m.paint,.54,.4,.54,side*16,.22,k*16,{ color: gold });
    }
  }
  B.box(m.paint,7,.08,1.9,0,.11,0,{ color: chalk });
  B.box(m.paint,.12,8.6,.12,-17,4.2,17,{ color: chalk });
  for (let i = 0; i < 5; i++) {
    const p = j => [-17+j*.68,8.5-.048*j*j,17];
    B.tube(m.paint,p(i),p(i+1),.43-i*.055,8,{ color: i%2 ? chalk : red, r1: .375-i*.055 });
  }
  B.setFrame(new THREE.Matrix4().makeRotationY(.62).setPosition(-352,ground+.16,130));
  // Skids, belly and wrap-around dark windscreen.
  for (const side of [-1,1]) {
    B.beam(m.paint,[-2,.12,side],[2,.12,side],.13,{ color: charcoal });
    B.beam(m.paint,[-2,.12,side],[-2.4,.31,side],.13,{ color: charcoal });
    for (const x of [-1.2,1.2]) B.beam(m.paint,[x,.12,side],[x,1,side*.7],.11,{ color: chalk });
  }
  const shell = new THREE.SphereGeometry(1,14,9);
  B.geo(m.paint, shell, new THREE.Matrix4().makeScale(3.3,1.26,1.08).setPosition(0,1.81,0), chalk);
  B.geo(m.paint, shell, new THREE.Matrix4().makeScale(1.65,.86,1).setPosition(-1.68,2.15,0), navy);
  shell.dispose();
  B.box(m.paint, 2.4, .85, 2.16, .13, 1.98, 0, { color: navy });
  B.box(m.paint, 2.9, .42, 2.12, .33, 1.32, 0, { color: red });
  B.tube(m.paint, [1.8,2,0],[7.9,3.1,0],.59,9,{ color: red, r1: .19 });
  B.box(m.paint,.83,1.8,.22,7.9,3.57,0,{ color: red, rz: -.33 });
  B.box(m.paint,1.94,.11,.09,7.86,3.5,.28,{ color: charcoal, rz: .7 });
  B.box(m.paint,1.94,.11,.09,7.86,3.5,.28,{ color: charcoal, rz: .7+Math.PI/2 });
  B.box(m.paint,2.3,.54,1.4,.17,2.97,0,{ color: red });
  B.box(m.paint,.26,.78,.26,0,3.45,0,{ color: charcoal });
  for (let k = 0; k < 4; k++) {
    const a = k*Math.PI/2+.32, p = r => [r*Math.cos(a),3.81,r*Math.sin(a)];
    B.beam(m.paint,p(.02),p(5.5),.14,{ color: charcoal, t2: .24 });
    B.beam(m.paint,p(5.5),p(5.95),.14,{ color: gold, t2: .24 });
  }
  B.setFrame(null);
}

// Low spectator mounds with footpaths between groups on the bank.
// Local +z faces the track. The tips grade back to the grass at both ends.
function viewingBank(B, m, R, x, z, yaw, length) {
  B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground, z));
  const a = length/2;
  const profile = [[-14,-.1],[-6,4.8],[-2,4.8],[14,-.1]];
  for (let j = 1; j < profile.length; j++) {
    const [u,h] = profile[j-1], [v,k] = profile[j];
    const p = [-a,h,u], q = [a,h,u], r = [a,k,v], s = [-a,k,v];
    B.quad(m.turf, s,r,q,p, { color: grass, uv: [0,v/15,length/15,u/15] });
    B.quad(m.turf, p,[-a-9,0,u],[-a-9,0,v],s, { color: grass });
    B.quad(m.turf, r,[a+9,0,v],[a+9,0,u],q, { color: grass });
  }
  for (let u = -a+15.5; u <= a-2; u += 34) {
    B.quad(m.paint,[u-1,.08,14],[u+1,.08,14],[u+1,4.89,-2],[u-1,4.89,-2], { color: stone });
    B.beam(m.paint,[u,1.04,14],[u,5.85,-2],.09,{ color: zinc });
    for (let i = 0; i <= 4; i++) B.box(m.paint,.09,1,.09,u,5.35-i*1.2,-2+4*i,{ color: zinc, skip: 'tb' });
  }
  for (let j = 0; j < 9; j++) {
    const w = j * 1.56, v = w-2, y = 4.8 - w * 4.9/16;
    for (let u = -a; u < a-5; u += 17) {
      if (R() < .12) continue;
      const end = Math.min(a, u+14), t = Math.floor(R()*4)/4;
      B.quad(m.crowd, [u,y,v],[end,y,v],[end,y+1.4,v],[u,y+1.4,v],
        { uv: [0,t+.004,(end-u)/16,t+.246], normal: [0,.4,.92] });
    }
  }
  for (let u = -a; u <= a; u += 3) B.box(m.paint, .1,1.15,.1,u,5.35,-5, { color: zinc, skip: 'tb' });
  B.box(m.paint,length,.1,.1,0,5.92,-5,{ color: zinc });
  B.setFrame(null);
}

function stage(B, m, R, night) {
  B.setFrame(new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(506, ground, 559));
  B.box(m.paint, 50, 2.4, 19, 0, 1.12, 0, { color: black });
  B.box(m.paint, 56, 2, 23, 0, 19, 0, { color: charcoal });
  B.box(m.paint, 50, 16, 1, 0, 10, 9, { color: black });
  for (const s of [-1,1]) {
    lattice(B, m.paint, 25*s, -9, 1.45, 0, 18, zinc, 2.5, .19);
    B.box(m.paint, 2.5, 19, 20, 25*s, 9.5, 1, { color: charcoal });
    for (let k = 0; k < 8; k++) {
      B.box(m.paint, 3, 1.14, 2.2, s*21, 16.7-k*1.24, -9.6, { color: black });
      B.box(night ? m.glow : m.paint, .42, 11-k*.35, .6, s*(5+k*1.7), 9, -2+.34*k,
        { color: k%3 ? gold : red });
    }
  }
  B.box(m.paint, 10, 2.3, 3, 0, 3.45, -5, { color: navy });
  B.quad(sign('INFIELD STAGE','#471328',night), [17,15,-11.6],[-17,15,-11.6],[-17,20,-11.6],[17,20,-11.6]);
  const display = new THREE.MeshBasicMaterial({ map: screenTex(), toneMapped: false });
  B.quad(display, [-13,3,9.6],[13,3,9.6],[13,17.6,9.6],[-13,17.6,9.6]);
  // Narrow strips face the stage, with a central walkway down the middle.
  for (let j = 0; j < 24; j++) for (const s of [-1,1]) {
    const z = -16-j*1.6, l = s*1.8, r = s*(R()*9+17), t = Math.floor(R()*4)/4;
    const u = Math.min(l,r), v = Math.max(l,r);
    B.quad(m.crowd, [u,.12,z],[v,.12,z],[v,1.66,z],[u,1.66,z], { uv: [0,t+.004,(v-u)/16,t+.246] });
  }
  B.setFrame(null);
}

function water(B, m, R) {
  const lake = new THREE.MeshStandardMaterial({ color: 0x3f6970, roughness: .27,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3,
    metalness: .22, vertexColors: true, bumpMap: macroNoise(), bumpScale: .028 });
  const reed = lin('#716e39'), bank = lin('#a9b879');
  for (const [a,b,z] of [[-207,21,481],[66,237,477]]) {
    const edge = (i,k) => {
      const t = i/48, w = Math.sin(Math.PI*t)**.56 * (22 + Math.cos(t*10)*6);
      return [a+(b-a)*t, ground+.07, z+6*Math.sin(t*8)+k*w];
    };
    for (let i = 1; i <= 48; i++) for (const s of [-1,1]) {
      const j = s < 0 ? i : i-1, k = s < 0 ? i-1 : i;
      B.quad(lake, edge(j,s),edge(k,s),edge(k,0),edge(j,0), {
        colors: [bank,bank,chalk,chalk], uv: [j/7,0,k/7,2], normal: [0,1,0],
      });
      if (R() > .58) {
        const [x,y,u] = edge(i,s);
        for (let n = 0; n < 3; n++) {
          const px = x+R()*1.4;
          B.tube(m.paint,[px,ground,u],[px+.14,y+R()*.68,u+.15],.16,4,{ color: reed, r1: .025 });
        }
      }
    }
  }
  for (const hole of fairways) {
    const [x,z] = hole.at(-1);
    B.box(m.paint,.085,2.7,.085,x,ground+1.35,z,{ color: chalk });
    B.quad(m.sheet,[x,ground+2,z],[x,ground+2.7,z],[x+.98,ground+2.55,z],[x+.96,ground+2,z], { color: red });
  }
}

// Footbridge between the paddock and the infield, with a stair landing
// on each side of the road-course straight.
function crossing(B, m, night) {
  B.setFrame(new THREE.Matrix4().makeTranslation(-63, ground, 335));
  B.box(m.paint, 5, .62, 29, 0, 6.35, 0, { color: charcoal });
  B.box(m.sheet, 5.7, .3, 29.3, 0, 9.95, 0, { color: chalk });
  for (const s of [-1,1]) {
    B.box(m.paint, .22, 1.5, 29, 2.45*s, 7.1, 0, { color: navy });
    const x = s*2.6;
    B.quad(m.banner,[x,6.4,14*s],[x,6.4,-14*s],[x,7.8,-14*s],[x,7.8,14*s], { uv: [.25,0,.75,1] });
    for (let k = 0; k <= 8; k++) {
      B.box(m.paint, .16, 2.2, .16, 2.45*s, 8.8, (k-4)*3.5, { color: zinc, skip: 'tb' });
    }
    B.box(m.conc, 4.9, 6.1, 2.7, 0, 3, 13*s, { color: stone });
    B.box(m.paint, 4.55, .38, 12.8, 0, 3.09, 20*s, { color: zinc, rx: s*.56 });
    for (const side of [-1,1]) {
      B.beam(m.paint,[side*2.1,7.7,14*s],[side*2.1,1,25.5*s],.12,{ color: zinc });
      for (let k = 0; k < 7; k++) {
        B.box(m.paint,.1,1.4,.1,2.1*side,7-1.1*k,s*(14+k*1.9),{ color: zinc });
      }
    }
    B.box(night ? m.glow : m.paint, 3.4, .12, .32, 0, 5.98, s*6, { color: chalk });
  }
  B.setFrame(null);
}

// Deliberate tree lines preserve the holes, paddock and spectator sightlines.
export function plantInfield(T, spots) {
  const R = rng(1911);
  for (const [x,z,u,v,n] of [
    [-292,106,-148,107,9], [-395,153,-388,256,11], [-389,159,-319,157,6],
    [-376,219,-308,237,6], [-381,301,-289,310,7], [-557,273,-472,273,7],
    [-559,423,-469,419,7], [-611,244,-608,339,8], [-611,374,-618,470,8],
    [-325,346,-331,465,9], [-248,423,-238,477,5], [-201,417,-78,426,9],
    [-229,510,-71,516,10], [72,510,172,503,9], [195,402,205,445,5],
    [305,425,418,417,8], [446,444,535,443,7], [253,455,262,493,6],
    [338,546,414,545,6], [609,557,646,494,7], [588,530,608,519,4],
    [511,348,628,335,9], [662,328,665,419,8], [632,281,559,265,6],
    [474,276,410,296,4], [409,232,365,207,6], [258,220,281,206,4],
    [-35,194,-32,260,7], [-662,179,-661,220,4], [-627,563,-520,589,10],
    [-499,606,-450,608,4], [-414,603,-400,626,3],
    [355,650,545,647,16], [-327,643,-301,639,3],
  ]) {
    for (let i = 0; i < n; i++) {
      const t = (i+R()*.55)/n;
      const kind = R() < .68 ? 'oak' : 'beech';
      spots[kind].push([x+(u-x)*t+R()*9-4.5, ground-.24, z+(v-z)*t+R()*9-4.5,
        .69+R()*.58, R()*Math.PI]);
    }
  }
}

export function buildInfield(root, T, night) {
  const turf = new THREE.MeshStandardMaterial({ map: macroNoise(), roughness: 1, vertexColors: true });
  const m = { ...getVenue(root).mats, turf }, B = new Batch(), R = rng(1994);
  const flags = [];
  function mast(x,z,h) {
    B.box(m.paint,.15,h+.4,.15,x,ground+h/2,z,{ color: zinc, skip: 'tb' });
    flags.push({ x, y: ground+h, z, w: 3.4, h: 2.1, k: 5+flags.length%3 });
  }
  water(B,m,R);
  museum(B,m,night);
  helipad(B,m,night);
  stage(B,m,R,night);
  crossing(B,m,night);
  // The road course is closed on oval weekends. Red and white blocks
  // back onto the old entries and the cones leave a route for the crews.
  for (const [x,z,yaw] of gates) {
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw).setPosition(x,ground,z));
    for (let i = -5; i <= 5; i++) {
      B.box(m.paint,1.69,1.12,.55,i*1.7,.54,.35,{ color: i%2 ? red : chalk, skip: 'b' });
      B.box(m.paint,1.69,.32,1,i*1.7,.14,.35,{ color: i%2 ? red : chalk, skip: 'b' });
    }
    for (const s of [-1,1]) for (let i = 0; i < 4; i++) {
      const u = s*(5+i), v = 3+i*3;
      B.tube(m.paint,[u,0,v],[u,.8,v],.24,6,{ color: red, r1: .04 });
      B.box(m.paint,.55,.08,.55,u,.05,v,{ color: black, skip: 'b' });
    }
  }
  B.setFrame(null);
  for (const z of [315,327,367,379]) mast(-587,z,12);
  for (const x of [-218,-72,74,220]) {
    viewingBank(B,m,R,x,657,0,117);
    mast(x-55,650,12);
    mast(x+55,650,12);
  }
  for (const z of [286,409]) viewingBank(B,m,R,-668,z,-Math.PI/2,85);
  viewingBank(B,m,R,692,398,Math.PI/2,121);
  for (const z of [604,630]) {
    for (let x = -314; x < 322; x += 10.6) {
      if (R() < .29) continue;
      vehicle(B,m,R,x,z+R()*2-1,true);
      if (R() < .12) mast(x-2.5,z,9);
    }
  }
  for (const [start,z,count] of [[-264,305,12],[-101,304,3],[91,306,8],
    [328,569,9],[429,603,7],[470,516,6],[-342,624,2],[331,636,6]]) {
    for (let j = 0; j < count; j++) stall(B,m,R,start+j*11,z,9.5,1);
  }
  for (const [x,z,cols,rows] of lots) for (const side of [-1,1]) {
    const u = x+side*(1.5*cols+5), v = z+side*(7.5*rows-4);
    B.box(m.paint, .22, 9.2, .22, u, 4.15, v, { color: zinc, skip: 'b' });
    B.box(m.paint, 2.6, .26, .65, u-side, 8.85, v, { color: charcoal });
    B.box(night ? m.glow : m.paint, 1.65, .12, .58, u-side*1.3, 8.68, v, { color: chalk });
  }
  for (const mesh of B.flush(root, venueFlush(m))) mesh.name = 'Indianapolis infield';
  root.add(flagMesh(flags,m.flag));
  // Parked cars use two low-poly shells. Separate them from the spectators
  // and buildings to keep their geometry out of the shadow pass.
  for (const [x,z,cols,rows] of lots) {
    for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) for (const s of [-1,1]) {
      if (R() < .28) continue;
      vehicle(B,m,R,x+3*(k-(cols-1)/2),z+15*(j-(rows-1)/2)+s*2.8,false);
    }
  }
  B.flush(root, () => ({ cast: false }));
}
