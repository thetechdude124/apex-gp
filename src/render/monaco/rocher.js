// View across the pool to the old town. The bastions break up the profile
// of the Rock, with the palace and its square towers at the western end.
import * as THREE from 'three';
import { lin } from '../batch.js';
import { rng, cnv, canvasTex } from '../scenery_textures.js';

const ochre = lin(0xdcb590), cap = lin(0xf3e3c4), clay = lin(0xb6583a);
const slit = lin(0x333635), stone = lin(0xb3a592), flag = lin(0xdf2031);

function masonry() {
  const [sheet, c] = cnv(512, 512), r = rng(913);
  c.fillStyle = '#746a5a'; c.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 32; j++) {
    for (let x = -32*r(); x < 512;) {
      const width = 18 + r()*34, light = 154 + Math.round(64*r());
      c.fillStyle = 'rgb(' + light + ',' + (light-8) + ',' + (light-19) + ')';
      c.fillRect(x, j*16, width-.8, 15);
      x += width;
    }
  }
  return new THREE.MeshLambertMaterial({ map: canvasTex(sheet, { repeat: true }), vertexColors: true });
}

// Northern edge of the terrace, falling to the quays of Port Hercule.
export function parapet(x) {
  return 188 - .068*x + 6*Math.sin(x*.039) + 3*Math.cos(x*.081);
}

// Pale, fractured limestone. Cut longer vertical seams with shorter beds,
// then soften the joins with uneven colour from the surrounding vegetation.
function cliff(B, ground) {
  const r = rng(2038), [sheet, c] = cnv(512,512);
  c.fillStyle = '#dbd3be'; c.fillRect(0,0,512,512);
  for (let i = 0; i < 8200; i++) {
    const x = 512*r(), y = 512*r(), w = 1+13*r(), h = 1+36*r()**4;
    c.fillStyle = r() > .51 ? '#fff1d425' : '#37312816';
    c.beginPath(); c.moveTo(x,y); c.lineTo(x+w,y-2); c.lineTo(x+w-.2*h,y+h);
    c.lineTo(x-.4*h,y+h+1); c.fill();
  }
  const rock = new THREE.MeshLambertMaterial({ vertexColors: true, map: canvasTex(sheet,{ repeat: true }) });
  const brush = lin(0x7a8547);
  let last;
  for (let x = -52; x <= 436; x += 4) {
    const row = [];
    const seam = .3 + .15*Math.cos(x*.38) + .21*r();
    for (let j = 0; j <= 14; j++) {
      const t = j/14, edge = j === 0 || j === 14;
      const y = parapet(x) + 3 + 50*t + (edge ? 0 : 2*r());
      const base = ground.height(x, y);
      const h = edge ? base - 1.1 : base + .58 + r()*3.7 + 2*Math.sin(x*.24+4*t)**2;
      const value = seam + .43*r();
      const v = [x, h, -y], tint = r() < t*.29 ? brush : [value,value,value];
      row.push([v,tint]);
      if (last && j > 0) {
        const corners = [last[j-1],row[j-1],row[j],last[j]];
        B.quad(rock, ...corners.map(p=>p[0]), {
          uv: [x/18, (j-1)/3, (x+4)/18, j/3], colors: corners.map(p=>p[1]),
        });
      }
    }
    last = row;
  }
}

export function rocher(B, trim, ground) {
  const wall = masonry(), frame = new THREE.Matrix4(), r = rng(922);
  cliff(B, ground);
  for (let x = -48; x < 428; x += 14) {
    const a = parapet(x), b = parapet(x+14), w = Math.hypot(14,b-a);
    B.setFrame(frame.makeRotationY(Math.atan2(a-b, -14)).setPosition(x+7, 61, -(a+b)/2));
    B.box(wall, w+1, 27, 8, 0, -12.7, 0, { color: cap, uv: .078, skip: 'b' });
    B.box(trim, w+1, .65, 8.5, 0, .86, 0, { color: stone });
    if (r() < .22) {
      B.tube(wall, [0,-30,2], [0,1.7,2], 8.1, 9, { r1: 5.9, color: cap, uv: .075 });
      B.box(trim, 9, .45, 8, 0, 1.69, 2, { color: stone });
    }
  }
  B.setFrame(frame.makeRotationY(2.74).setPosition(11,61,-144));
  const box = (x,y,z,w,h,d,color) => B.box(trim, w,h,d, x,y,z, { color, skip: 'b' });
  // Warm plastered wings enclosing the courtyard. Shuttered openings on
  // the piano nobile, followed by the smaller windows under the eaves.
  for (const [x,z,w,h,d] of [[0,17,83,15,16],[-33,-1,15,13,36],[33,-1,15,13,36],[2,-18,64,14,13]]) {
    box(x,h/2-2,z,w,h+4,d,ochre);
    box(x,h,z,w+1,.8,d+1,cap);
    box(x,h+.8,z,w+.5,1.2,d+.5,clay);
    for (let u = -w/2+2; u < w/2; u += 3.6) {
      for (const [v,height] of [[3,2.3],[8,3.1],[11.9,1.55]]) {
        box(x+u,v,z+d/2,1.84,height+.65,.28,cap);
        box(x+u,v,z+d/2+.2,1.27,height,.22,slit);
      }
    }
  }
  for (const [x,z,w,h] of [[-41,17,9,22],[-19,24,10,24],[16,25,12,29],[41,20,9,21],[35,-13,8,19]]) {
    B.box(wall,w,h+9,w,x,(h-9)/2,z,{ color: cap, uv: .06, skip: 'b' });
    box(x,h,z,w+1,1.2,w+1,stone);
    box(x,h-2,z,w+.53,.55,w+.53,cap);
    for (let u = -w/2; u <= w/2; u += w/4) {
      for (const sign of [-1,1]) {
        box(x+u,h+1.2,z+sign*w/2,1.4,1.45,1.25,stone);
        box(x+sign*w/2,h+1.2,z+u,1.25,1.45,1.4,stone);
        if (Math.abs(u) < w/2-.5) box(x+u,h-5,z+sign*w/2,.8,2.4,.25,slit);
      }
    }
  }
  box(16,36,25,.21,16,.21,cap);
  box(19,43,25,6,1.6,.13,flag);
  box(19,41.4,25,6,1.6,.13,cap);
  B.setFrame();
}
