import * as T from 'three';
import { sides, PI, cos, sin } from '../surfaces.js';
import { face } from '../cockpit/controls.js';
import { gloves } from '../cockpit/gloves.js';
import { star } from './identity.js';

// The C190 wheel is an open double bow with a shallow bridge below the DDU.
// The thumb buttons sit on colour-coded collars around black plungers.
const controls = [
  [-112,59,'FLASH','#ffcd34'], [112,59,'PIT','#297fff'],
  [-79,32,'WIPE','#f3f6fc'], [79,32,'ACK','#ff574c'],
  [-85,2,'BB −','#dce6f3'], [85,2,'BB +','#dce6f3'],
  [-53,-7,'DRINK','#22e1a0'], [53,-7,'START','#ff383a'],
  [-81,-40,'RADIO','#ff8725'], [81,-40,'LIM','#66cdff'],
];

export function amgWheel(k, spin, hardware, accent) {
  const {m, plate, box, rod, tube, oval} = k;
  const {bolt,dial} = hardware;
  const wheel = new T.Group();
  wheel.rotation.y = -PI/2;
  wheel.scale.setScalar(.001);
  spin.add(wheel);

  const paddles = sides.map(s=>{
    const hinge=new T.Group();
    hinge.position.set(61*s,0,-39);
    wheel.add(hinge);
    const outline=[[0,9],[21,88],[43,103],[59,93],[58,39],[47,-29],[23,-19],[0,-9]];
    plate(m.mesh,outline.map(([x,y])=>[s*x,y]),0,5,2);
    box(m.light,[s*41,90,5],[14,2.4,1]);
    if(s>0) box(m.light,[s*41,90,5],[2.4,14,1]);
    k.flush(hinge);
    return hinge;
  });

  const right=[[37,33],[52,35],[64,42],[76,60],[89,71],[103,77],[119,76],[132,70],
    [141,55],[132,43],[119,43],[111,49],[104,49],[97,40],[98,24],[106,18],
    [125,17],[125,-5],[107,-6],[101,-13],[96,-36],[94,-57],[102,-72],
    [88,-81],[77,-69],[68,-62],[49,-64],[30,-63],[19,-52]];
  const outline=[...right,...right.map(([x,y])=>[-x,y]).reverse()];
  plate(m.mesh,outline,-4,17,1.9);
  plate(m.inner,outline,7,3,.7);
  face(k,outline,9.5,({label,ring,scale})=>{
    for(const [x,y,name,ink] of controls) {
      ring(x,y,10,'#020406',4);
      ring(x,y,9.1,ink,3.9);
      label(name,x,y+14.4,6.5);
    }
    for(const s of sides) {
      scale(s*42,-43,s<0?'#f8b339':'#59baff');
      label(s<0?'TC':'ABS',s*65,-51,6.5);
      for(const [x,y,r] of [[55,24,4],[69,-21,4.6],[23,12,2.5]]) {
        ring(x*s,y,r,'#696d71',1.1);
        ring(x*s,y,r*.46,'#010203',r);
      }
    }
    ring(0,1,29.5,'#080a0d',3);
  });
  star(k,(x,y,h)=>[x,y+1,10+h],29,false);
  for(const [x,y] of controls) {
    rod(m.metal,[x,y,9],[x,y,12],7.9,7.4,20);
    rod(m.black,[x,y,12],[x,y,16],6.7,5.8,20);
    oval(m.inner,[x,y,16],[5.8,5.8,2.3]);
    rod(m.light,[x,y+2,18],[x,y+2,18.4],1.25,1.2,8);
  }
  for(const s of sides) {
    dial(s*42,-43,9.5,s<0?'#ffb029':'#409bff',s*.61);
    for(const [x,y] of [[29,27],[26,-23],[66,-34],[106,7]]) bolt(x*s,y,10);
    box(m.metal,[s*61,0,-24],[13,21,26]);
    const path=[[132,53,0],[140,33,1],[142,-3,0],[139,-43,-2],
      [131,-65,-1],[114,-76,1],[97,-77,1],[87,-71,0]];
    tube(m.rubber,path.map(([x,y,z])=>[x*s,y,z]),16,false,42);
    tube(m.rubber,[[141*s,5,0],[124*s,5,2],[110*s,5,0]],14,false,14);
    for(const [a,b] of [[0,1],[5,6]]) {
      const [x,y,z]=path[a], [dx,dy]=path[b];
      const theta=Math.atan2(dy-y,dx-x);
      tube(m.inner,Array.from({length:18},(_,j)=>{
        const t=j*PI/9;
        return [s*(x+16*sin(theta)*cos(t)),y-16*cos(theta)*cos(t),z+16*sin(t)];
      }),1.25,true,18);
    }
  }
  gloves(k,accent,{cuff:163});
  k.flush(wheel);

  let previous;
  return (gear,dt)=>{
    for(const paddle of paddles) paddle.rotation.y *= Math.exp(-dt*21);
    if(previous>0 && gear>0 && gear!==previous) {
      const up=gear>previous;
      paddles[up?1:0].rotation.y=up?-.28:.28;
    }
    previous=gear;
  };
}
