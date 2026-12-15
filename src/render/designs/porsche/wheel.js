import * as T from 'three';
import { sides, PI } from '../surfaces.js';
import { drawPorscheMark } from '../studies/markings.js';
import { face } from '../cockpit/controls.js';
import { gloves } from '../cockpit/gloves.js';
export { gloves };

const switches = [
  [-91,30,'RAD','#ff3533'], [91,30,'PIT','#ffc515'],
  [-63,12,'FL','#25baff'], [63,12,'WIP','#33e072'],
  [-91,-10,'BB −','#f2f6ff'], [91,-10,'BB +','#f2f6ff'],
  [-74,-42,'ACK','#ffe32d'], [74,-42,'DRK','#369fff'],
];
const rotaries = [[-44,-24,'TC','#23c6fc',-.54],[0,-36,'MAP','#ff3f2d',.15],[44,-24,'ABS','#ffe940',.5]];

export function racingWheel(k, spin, hardware, accent) {
  const {m, plate, tube, box} = k;
  const {bolt,button,dial} = hardware;
  const wheel = new T.Group();
  wheel.rotation.y = -PI/2;
  wheel.scale.setScalar(.001);
  spin.add(wheel);
  const paddles = sides.map(s => {
    const hinge = new T.Group();
    hinge.position.set(s*68,0,-34);
    wheel.add(hinge);
    const shape = [[-11,8],[33,71],[51,86],[65,74],[43,-25],[9,-11]];
    plate(m.mesh,shape.map(([x,y])=>[s*x,y]),0,5,2);
    box(m.light,[s*48,73,4],[14,2.6,1]);
    if(s>0) box(m.light,[s*48,73,4],[2.6,14,1]);
    k.flush(hinge);
    return hinge;
  });
  const right = [[46,31],[76,54],[99,54],[116,35],[113,3],[126,-29],
    [104,-61],[72,-61],[50,-74],[31,-74],[20,-66]];
  const outline = [...right,...right.map(([x,y])=>[-x,y]).reverse()];
  plate(m.rubber,outline,-5,20,3);
  plate(m.mesh,outline,8,3,1);
  face(k,outline,11,({ctx,label,ring,scale})=>{
    for(const [x,y,name,color] of switches) {
      ring(x,y,10.6,'#000',4); ring(x,y,11.5,color,1.3);
      label(name,x,y+(y===12?-16:16),6.1);
    }
    for(const [x,y,name,color] of rotaries) {
      scale(x,y,color);
      label(name,x,y-25,7.1,color);
    }
    label('M O T O R S P O R T',0,3,5.3,'#d8e2ed');
    ctx.translate(-47,-22);
    drawPorscheMark(ctx,94,11);
  });
  for(const [x,y,,ink] of switches) button(x,y,11,ink);
  for(const [x,y,,ink,angle] of rotaries) dial(x,y,11,ink,angle);

  // Swept thumb rests and a return under each palm.
  for(const s of sides) {
    for(const [x,y] of [[108,24],[43,25],[58,-57],[19,-13],[16,-59]]) bolt(x*s,y,11);
    box(m.metal,[s*70,0,-26],[14,24,24]);
    const grip=[[98,33,-4],[120,49,-6],[135,44,-3],[139,20,0],
      [140,-22,0],[127,-57,-6],[106,-68,-6],[75,-55,-5]];
    tube(m.rubber,grip.map(([x,y,z])=>[s*x,y,z]),17,false,44);
    tube(m.trim,[[s*118,49,10],[s*133,45,14],[s*139,27,17]],1.3,false,12);
    tube(m.trim,[[s*128,-52,11],[s*109,-68,11],[s*84,-60,11]],1.4,false,12);
  }
  gloves(k, accent);
  k.flush(wheel);

  let lastGear;
  return (gear,dt) => {
    for(const paddle of paddles) paddle.rotation.y *= Math.exp(-dt*21);
    if (gear > 0 && lastGear > 0 && gear !== lastGear) {
      const up = gear > lastGear;
      paddles[up ? 1 : 0].rotation.y = up ? -.28 : .28;
    }
    lastGear = gear;
  };
}
