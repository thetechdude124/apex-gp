import * as T from 'three';
import { canvasMap, sides } from '../surfaces.js';
import { badge } from './paint.js';

// The screen is attached to the dash, above the wheel's rotating centre.
// Keep the game's actual shift lights, speed and gear, including in replays.
export function dashboard(k,spec) {
  if(k.low) return;
  const {m,rod,tube,box,loft,graphic}=k;
  const [x,y,z]=spec.eye;
  loft(m.carbon,[
    [x+.523,y-.205,y-.074,.114,-z,.26],
    [x+.549,y-.216,y-.066,.121,-z,.27],
    [x+.665,y-.198,y-.112,.099,-z,.44],
    [x+.756,y-.189,y-.162,.076,-z,.71],
  ],-1,24,36);
  for(const s of sides) {
    const foot=[-.245,.19,.623*s], corner=[-.205,.974,s*.522];
    tube(m.mesh,[foot,corner,[-.2,1.035,s*.411],[-.188,1.061,0]],.022);
    rod(m.mesh,corner,[-.247,.199,-s*.572],.023);
    rod(m.mesh,foot,[.938,.591,.64*s],.019);
    rod(m.mesh,[-.212,.66,s*.63],[.907,.204,.627*s],.019);
    // Small fasteners framing the instrument binnacle.
    for(const h of [-.101,-.17]) rod(m.metal,[x+.518,y+h,z+.102*s],[x+.527,y+h,z+.102*s],.0033);
  }
  // Raked centre stack, guarded red switches and backlit push-buttons.
  const consoleX=x+.365;
  box(m.carbon,[consoleX,.521,.052],[.043,.369,.182],-.203);
  const panel=(u,t)=>[consoleX-.025+.034*(t*2-1),.349+t*.346,.052+(u-.5)*.178];
  graphic((g,w,h)=>{
    g.fillStyle='#111217';g.fillRect(0,0,w,h);
    for(let j=0;j<4;j++) for(let i=0;i<4;i++) {
      g.strokeStyle=['#f34e45','#48ca61','#77adff','#f2be27'][j];
      g.lineWidth=7;g.beginPath();g.arc(w*(.183+.211*i),h*(.235+.112*j),47,0,Math.PI*2);g.stroke();
      g.fillStyle='#dbdfe8';g.font='bold 21px Arial';g.textAlign='center';
      g.fillText(['MAIN','PUMP','FAN','LIGHT','WASH','PIT','WIPER','RAIN','FUEL','IGN','ABS','MAP','RADIO','TC','ACK','AUX'][4*j+i],w*(.183+.211*i),h*(.291+.112*j));
    }
  },panel,.53,4,4);
  for(let i=0;i<4;i++) box(m.enamel,[consoleX-.006,.659,.052+.037*(i-1.5)],[.033,.043,.022],-.203);
  for(const [i,r] of [.052,.045,.037].entries()) rod([m.mesh,m.metal,m.black][i],
    [consoleX-.065-i*.003,.408,.052],[consoleX-.029,.408,.052],r,r,24);
}

export function ferrariWheel(wheel,sw,display,G,S,own) {
  const map=canvasMap(1024,554,(g,w,h)=>{
    g.translate(w/2,h/2);
    g.fillStyle='#ffce00';g.beginPath();g.arc(0,0,75,0,Math.PI*2);g.fill();
    g.save();g.translate(-61,-71);g.scale(1.22,1.22);
    badge(g,100,128,null,'#111');g.restore();
    for(const s of sides) {
      for(let j=0;j<5;j++) {
        const x=348*s, y=(j-2)*99;
        g.strokeStyle=['#ec382e','#36ed40','#2485ff','#ffc117','#16fa40'][j];
        g.lineWidth=9;g.beginPath();g.arc(x,y,37,0,Math.PI*2);g.stroke();
        g.fillStyle='white';g.font='bold 20px Arial';g.textAlign='center';
        g.fillText((s<0?['RADIO','SCROLL','PIT','WIPER','FLASH']:['START','DRINK','MARK','MAIN','RAIN'])[j],x-s*88,y+6);
      }
      for(const j of [-1,1]) {
        g.fillText((s<0?['ABS','PEDAL']:['TC','ENGINE'])[j===1?1:0],s*145,j*179);
      }
    }
  });
  const label=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  const plate=new T.PlaneGeometry(.215,.117);
  own.push(plate,label,map);
  const face=new T.Mesh(plate,label);
  face.rotation.y=-Math.PI/2; face.position.x=-.0146;
  wheel.add(face);
  for(const s of sides) {
    for(const j of [-1,1]) {
      const dial=new T.Mesh(G.wheelKnob,S.wheelKnob);
      dial.position.set(-.023,.022*j,.031*s);
      wheel.add(dial);
    }
    for(let i=-2;i<=2;i++) {
      const button=new T.Mesh(G.wheelButton,S.wheelBody);
      button.scale.set(.75,1,.75);
      button.position.set(-.016,i*.021,s*.073);
      wheel.add(button);
    }
  }
  display.scale.set(1.75,1.59,1);
  display.position.set(.117,.072,0);
  sw.add(display);
}
