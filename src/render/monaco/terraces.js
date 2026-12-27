// The spa and public gardens fill the space between Avenue de Monte-Carlo
// and the road at the tunnel exit. Plan adapted from © OpenStreetMap
// contributors, ways 160004394, 78149828, 92627427, 25179329 and
// 161752646 (ODbL 1.0). Heights and architecture are estimates.
import * as THREE from 'three';
import { lin } from '../batch.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';

const cream = lin(0xfff2db), sand = lin(0xd3b99a), clay = lin(0xbe6443);
const shadow = lin(0xbab3a5);
const metal = lin(0x555956), dark = lin(0x23292a), leaves = lin(0x516527);
const glass = [0x547588, 0x44697a, 0x335163, 0x597987].map(lin);

function limestone() {
  const [c, g] = cnv(512, 512), random = rng(742);
  g.fillStyle = '#807c6d'; g.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 18; j++) {
    const y = j*512/18, dy = 512/18-1;
    for (let i = 0; i <= 9; i++) {
      const x = (i - (j%2) * .5)*512/9, dx = 512/9-1;
      const v = Math.floor(165 + 67 * random());
      g.fillStyle = 'rgb(' + v + ',' + (v-7) + ',' + (v-23) + ')';
      g.fillRect(x, y, dx, dy);
      g.fillStyle = '#fffde473'; g.fillRect(x, y, dx, 2);
      g.fillStyle = '#523e2c39'; g.fillRect(x, y+dy-2, dx, 2);
    }
  }
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = random() < .52 ? '#664f341d' : '#fff7d72e';
    g.fillRect(random()*512, random()*512, 2+random()*5, 1+random()*3);
  }
  return new THREE.MeshLambertMaterial({ map: canvasTex(c, { repeat: true }), vertexColors: true });
}

export function streetTerraces(B, { trim, shops, facades }, ground) {
  const { T } = ground;
  const stone = limestone();
  const beam = (a, b, r, color) => B.beam(trim, a, b, r, { color });
  const bar = (x, y, z, w, h, d, color) => B.box(trim, w, h, d, x, y, z, { color });
  const lift = ([x, , z], h) => [x, h, z];
  const interpolate = (a, b, t) => a.map((v, i) => v + t * (b[i]-v));
  function rail(a, b) {
    const height = ([x, y, z], dh) => [x, y+dh, z];
    for (const h of [.52, 1.05]) beam(height(a, h), height(b, h), .065, metal);
    const count = Math.ceil(Math.hypot(a[0]-b[0], a[2]-b[2])/2.5);
    for (let i = 0; i < count; i++) {
      const p = interpolate(a, b, i/count);
      beam(p, height(p, 1.08), .08, metal);
    }
  }
  function face(a, b, bottom) {
    const w = Math.hypot(a[0]-b[0], a[2]-b[2]);
    B.quad(stone, lift(a, bottom), lift(b, bottom), b, a, {
      uv: [0, 0, w/8, (a[1]-bottom)/8], colors: [shadow, shadow, cream, cream],
    });
    beam(a, b, .4, cream);
  }
  function slab(rim, base, top, color) {
    const corners = rim.map(([x, y]) => [x, top, -y]);
    const plan = rim.map(([x,y]) => new THREE.Vector2(x,y));
    for (const [i,j,k] of THREE.ShapeUtils.triangulateShape(plan, []))
      B.quad(trim, corners[i], corners[j], corners[k], corners[k], { color });
    for (let i = 0; i < rim.length; i++) {
      const a = corners[i], b = corners[(i+1)%rim.length];
      face(a, b, base);
      rail(a, b);
    }
  }

  // Mirabeau Haute descends on an embankment which the terrain grid
  // can't resolve. In places the two roads are just two metres apart,
  // with eleven metres of drop between their opposing barriers.
  for (const side of [-1, 1]) {
    const left = side > 0;
    const wall = left ? T.wallL : T.wallR;
    let last;
    for (let i = Math.round(1130/T.ds); i*T.ds <= 1247; i++) {
      if (T.edges[side].escape?.[i]) continue;
      const point = d => [T.x[i]+T.nx[i]*d*side, T.h[i]-.24, -T.y[i]-T.ny[i]*d*side];
      const inside = point(wall[i]+.16), outside = point(wall[i] + (left ? .75 : 2.4));
      if (last) {
        const [a, b] = last;
        if (left) {
          B.quad(trim, a, inside, outside, b, { color: sand });
          face(outside, b, 17);
          beam(lift(outside, outside[1]-.84), lift(b, b[1]-.84), .24, sand);
          if (i % 4 === 0) beam(outside, lift(outside, 17), .53, sand);
        } else {
          B.quad(trim, a, b, outside, inside, { color: sand });
          face(b, outside, 17);
          rail(b, outside);
        }
      }
      last = [inside, outside];
    }
  }

  // The lower floors of Le Mirabeau close the wedge between the streets.
  // Continue the shop windows under the pool, stepping down with the grade.
  const front = [[744.6,1216], [747.8,1218.7], [754.5,1224.8], [761.6,1229.4]];
  slab([[743,1225], ...front, [764,1236], [740,1241]], 14, 32.4, sand);
  const pool = 30.7;
  const rim = [front.at(-1), [770,1229.5], [778,1232], [778,1258]];
  slab([...rim,[761,1258]], 14, pool, sand);
  const podium = [...front, ...rim.slice(1)];
  for (let i = 1; i < podium.length; i++) {
    const [x,y] = podium[i-1], [u,v] = podium[i], w = Math.hypot(u-x,v-y);
    const top = i < front.length ? 32.4 : pool, sign = i/8;
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(v-y,u-x)).setPosition(x, top, -y));
    B.quad(facades[2], [0,-6,.06], [w,-6,.06], [w,-.3,.06], [0,-.3,.06],
      { uv: [0,0,w/22,.4] });
    B.quad(shops, [0,-11.4,.1], [w,-11.4,.1], [w,-6,.1], [0,-6,.1],
      { uv: [0,sign+.001,1,sign+.124] });
    for (const h of [-6,-.45]) bar(w/2, h, .52, w+.23, .52, 1.18, cream);
    bar(w/2, -6.8, .93, w-.35, .24, 1.84, i%2 ? clay : leaves);
    bar(0, -6, .2, .42, 12, .64, cream);
    bar(w/2, .24, -1.02, w, .6, .84, cream);
    bar(w/2, .77, -1.02, w, .69, .93, leaves);
  }
  B.setFrame();
  const end = t => [770 + 5.75*Math.cos(t), pool+.07, -1243 - 11.35*Math.sin(t)];
  const water = lin(0x3aacc2), turquoise = lin(0x88e2e5);
  for (let i = 0; i < 32; i++) {
    const a = end(i*Math.PI/16), b = end((i+1)*Math.PI/16);
    B.quad(trim, [770,pool+.07,-1243], a, b, b, { colors: [water, turquoise, turquoise, turquoise] });
    beam(a, b, .45, cream);
  }
  for (let j = 0; j < 6; j++) bar(776.96, pool+.26, -1236-j*2.4, .8, .48, 1.84, cream);
  // Extend Avenue des Citronniers on the far side of the escape road.
  let verge;
  for (let y = 1296; y <= 1352; y += 4) {
    const x = 718 + (y-1296)/14;
    const edge = d => [x+d, ground.surface(x+d, y)+.1, -y];
    const a = edge(-3.5), b = edge(3.5);
    if (verge) {
      const [c,d] = verge;
      B.quad(trim, c, d, b, a, { color: metal });
      beam(c, a, .2, cream); beam(d, b, .2, cream);
    }
    verge = [a,b];
  }
  for (let y = 1258; y <= 1290; y += 8) {
    bar(726, 33.2, -y, 2.5, .8, 5.8, cream);
    bar(726, 33.8, -y, 2.3, .6, 5.6, leaves);
  }

  // Carry the pavement and railing on from the end of the Beau Rivage
  // viaduct. The upper terrace follows the grade, the lower one is level.
  let previous;
  for (let i = Math.round(584/T.ds); i*T.ds < 787; i++) {
    const s = i*T.ds;
    const point = (d, h) => [T.x[i]-T.nx[i]*d, h, -T.y[i]+T.ny[i]*d];
    const edge = T.wallR[i], h = T.h[i];
    const inside = point(edge+.16, h-.15);
    const outside = point(edge+2.3 + 2*THREE.MathUtils.smoothstep(s, 585, 605), h-.02);
    const terrace = point(18.7, 30.2);
    if (previous) {
      const [a,b,c] = previous;
      B.quad(trim, a, b, outside, inside, { color: sand });
      face(b, outside, 2);
      rail(b, outside);
      if (s > 604) {
        B.quad(trim, lift(b, 30.2), c, terrace, lift(outside, 30.2), { color: sand });
        face(c, terrace, 2);
        rail(c, terrace);
        if (i%4 === 0) {
          beam(c, lift(c, 3), .62, sand);
          beam(b, lift(b, 30.2), .46, sand);
        }
        const planter = point(17.4, 30.55);
        const last = previous[3];
        beam(last, planter, .9, cream);
        beam(lift(last, 31.04), lift(planter, 31.04), .73, leaves);
      }
    }
    previous = [inside, outside, terrace, point(17.4, 30.55)];
  }
  // Boulevard du Larvotto, between the covered sections under the spa
  // and the gardens. The parapet drops down to the track at Louis II.
  B.setFrame(new THREE.Matrix4().makeRotationY(.475).setPosition(614, 15, -863));
  bar(0, -6, 0, 69, 12, 10.8, dark);
  face([-34, 0, 5.41], [34, 0, 5.41], -12);
  rail([-34, 0, 5.41], [34, 0, 5.41]);
  for (const z of [-4.6, 4.6]) bar(0, .08, z, 69, .16, 1.6, sand);
  for (let i = -28; i < 31; i += 6) bar(i, .016, 0, 2.6, .02, .13, cream);
  for (const x of [-29, 26]) {
    bar(x, 2.4, 0, 1.6, 4.8, 10, dark);
    bar(x, 5.1, 0, 2, .6, 11.6, cream);
    for (const z of [-5, 5]) bar(x, 2.4, z, 2, 4.8, .9, cream);
  }
  B.setFrame();
  slab([[570,848],[587,854],[632,878],[651,892],[680,927],[649,944],
    [628,904],[597,885],[573,869]], 2, 25.2, leaves);
  // Thermes Marins. The long glazed frontage curves around to the east.
  // Recess each level to leave a sun deck overlooking the harbour.
  slab([[521,826],[540,830],[563,836],[579,842],[587,845],[591,855],
    [581,867],[525,864]], 1, 14.6, cream);
  const arc = [[522,829],[542,833],[564,839],[575,843],[582,847],[584,851],[580,857],[566,864],[524,863]];
  const deck = 29.83;
  slab(arc, 14.6, deck, sand);
  for (let i = 0; i < arc.length; i++) {
    const [x,y] = arc[i], [u,v] = arc[(i+1)%arc.length], span = Math.hypot(u-x, v-y);
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(v-y,u-x)).setPosition(x, 14.6, -y));
    const count = Math.ceil(span/2.4), w = span/count;
    for (let k = 0; k < 4; k++) {
      const h = k*3.8;
      for (let j = 0; j < count; j++) {
        const p = j*w;
        bar(p+w/2, h+1.88, .14, w, 3.8, .14, glass[(j+k)%4]);
        bar(p, h+1.88, .26, .1, 3.8, .28, cream);
      }
      bar(span/2, h+.45, .25, span, .65, .15, metal);
      bar(span/2, h+3.1, .25, span, .12, .16, cream);
      bar(span/2, h+3.65, 1, span+.2, .32, 2.2, cream);
      if (k < 3) rail([0, h+3.81, 1.95], [span, h+3.81, 1.95]);
    }
  }

  // Ribbed skylight and lime-coloured sunshades on the roof.
  B.setFrame(new THREE.Matrix4().makeRotationY(.25).setPosition(549, deck, -849));
  const arch = (x, angle) => [x, .1+3.4*Math.cos(angle), 5.5*Math.sin(angle)];
  for (let i = -7; i < 7; i++) {
    const a = i*Math.PI/14, b = (i+1)*Math.PI/14;
    B.quad(trim, arch(-12,b), arch(12,b), arch(12,a), arch(-12,a), { color: glass[i < 0 ? 2 : 0] });
    for (let x = -12; x <= 12; x+=3) beam(arch(x,a), arch(x,b), .15, cream);
    for (const sign of [-1,1]) {
      const x = 12*sign;
      B.quad(trim, [x,0,0], arch(x,a*sign), arch(x,b*sign), arch(x,b*sign), { color: glass[1] });
    }
  }
  for (let x = -18; x <= 24; x += 5) {
    B.tube(trim, [x, 0, 9], [x, 2.35, 9], .05, 5, { color: clay });
    B.tube(trim, [x, 2.2, 9], [x, 2.85, 9], 1.8, 8, { color: cream, r1: .09 });
    bar(x, .43, 9, 1.36, .07, 1.36, cream);
    for (const side of [-1,1]) bar(x+side*1.1, .32, 9, .45, .6, .53, clay);
  }
  B.setFrame();
}

// Hand-planted rows stand on the intermediate decks, above the ground mesh.
// Reuse the hillside tree instances so these don't add separate draw calls.
export function plantTerraces({ T }, plant) {
  const random = rng(567);
  for (let s = 615; s <= 750; s += 6 + random()*3) {
    const { x, y } = T.pit.pos(s, -15);
    plant(x, y, 30.2, random() < .55 ? 'cypress' : 'palm', 9 + random()*7);
  }
  for (const [x,y] of [[591,861],[600,866],[609,873],[614,871],[617,878],
    [623,883],[629,887],[637,889],[641,897],[647,898],[650,904],[653,910],
    [660,917],[668,923],[655,931],[664,929]]) {
    plant(x, y, 25.2, random() < .45 ? 'cypress' : 'umbrella', 8 + random()*9);
  }
  for (let y = 1258; y <= 1290; y += 8) plant(726, y, 34, 'palm', 11+random()*3);
  for (const [x,y] of [[746,1221],[748,1228],[751,1232],[757,1233]])
    plant(x, y, 32.4, 'palm', 10+random()*4);
}
