import * as T from 'three';
import { canvasMap, cos, PI, sections, sides, sin } from '../surfaces.js';
import { face } from '../cockpit/controls.js';
import { drawWheel, sample } from './instruments.js';

// Looking into the JOTA 07 at Silverstone. The four lower dials are on
// staggered centres, leaving the thumb recesses and LCD clear at full lock.
const keys = [
  [-113,45,'RAD','#29e176'],[-92,53,'FL','#fe4036'],[-93,21,'ACK','#2a9aff'],[-92,-10,'WIP','#ffd831'],
  [113,45,'N','#2de773'],[92,53,'PIT','#ff3924'],[93,21,'PAGE','#298fff'],[92,-10,'DRK','#ffe337'],
];
const knobs = [[-59,-42,'MAP','#ffeb34',.38],[-23,-62,'TC','#36bcff',-.3],
  [23,-62,'MIX','#ff9629',.53],[59,-42,'BB','#66ff9e',-.62]];

export function orecaWheel(k,spin,hardware,accent) {
  const {m,box,tube,rod,add,plate}=k;
  const {button,bolt,dial}=hardware;
  const wheel=new T.Group();
  spin.add(wheel);
  wheel.rotation.y=-PI/2;
  wheel.scale.setScalar(.001);

  const paddles=sides.map(side=>{
    const hinge=new T.Group();
    hinge.name=side===1?'Upshift paddle':'Downshift paddle';
    hinge.position.set(side*63,3,-38);
    wheel.add(hinge);
    const shape=[[0,14],[25,51],[45,69],[58,64],[59,48],[44,-14],[7,-13]];
    plate(m.mesh,shape.map(([x,y])=>[side*x,y]),0,4,1);
    plate(m.black,[[10,-33],[41,-26],[52,-39],[32,-67],[11,-60]].map(([x,y])=>[side*x,y]),-4,4,1);
    box(m.light,[side*45,54,3],[12,2,1]);
    if(side===1) box(m.light,[45,54,3],[2,12,1]);
    k.flush(hinge);
    return hinge;
  });

  rod(m.mesh,[0,0,-109],[0,0,-24],35,26,24);
  rod(m.gold,[0,0,-39],[0,0,-20],32,32,20);
  const red=new T.MeshStandardMaterial({color:0xae1820,metalness:.56,roughness:.29,emissive:0x450509});
  const half=[[0,81],[69,81],[80,74],[87,65],[116,62],[128,51],[122,27],[108,17],
    [106,-11],[86,-31],[72,-67],[45,-82],[0,-87]];
  const outline=[...half,...half.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  plate(red,outline,-6,26,2.3);
  plate(m.black,outline,8,3,.8);
  face(k,outline,10.8,({ctx,ring,label,scale})=>{
    for(const [x,y,name,color] of keys) {
      ring(x,y,10.3,'#07080b',4);
      ring(x,y,10.5,color,1.2);
      label(name,x,y-13.7,6.7);
    }
    for(const [x,y,name,color] of knobs) {
      scale(x,y,color);
      label(name,x,y+(Math.abs(x)>40?-24:24),7.3,color);
    }
    ctx.fillStyle='#e5e6df';ctx.beginPath();ctx.ellipse(0,31,19,11,0,0,2*PI);ctx.fill();
    ctx.fillStyle='#131a23';ctx.font='italic 1000 9px Arial';ctx.fillText('Rillstone',0,34,33);
  });
  for(const [x,y,,color] of keys) button(x,y,11,color);
  for(const [x,y,,color,angle] of knobs) dial(x,y,11,color,angle);
  const map=canvasMap(512,288,g=>drawWheel(g,sample));
  map.generateMipmaps=false;
  map.minFilter=T.LinearFilter;
  const lcd=new T.MeshBasicMaterial({map,toneMapped:false});
  box(m.black,[0,28,11],[159,94,4]);
  // Raised lip and smoked light guides surround the laminated screen.
  box(m.rubber,[0,29,13],[155,90,2.6]);
  add(lcd,new T.PlaneGeometry(152,85.5).translate(0,29,14.5));
  for(const s of sides) {
    for(const [x,y] of [[78,63],[78,-13],[115,58],[79,-33],[43,-69],[9,-76]]) bolt(s*x,y,11);
    box(m.metal,[s*68,3,-27],[19,19,18]);
    rod(m.black,[s*65,2,-42],[s*65,2,-15],8);
    const grip=[[104,45,-4],[125,49,-4],[138,34,-2],[138,7,0],[134,-34,1],[116,-56,-2],[74,-55,-5]];
    tube(m.rubber,grip.map(([x,y,z])=>[s*x,y,z]),16,false,34);
    tube(m.black,[[s*110,56,7],[s*129,56,11],[s*139,41,14],[s*142,24,16]],2,false,16);
    tube(m.trim,[[s*128,-51,12],[s*112,-58,14],[s*84,-54,10]],1.7,false,16);
    // Knurled thumb roller in its own scallop.
    rod(m.black,[s*101,1,12],[s*117,1,12],8,8,18);
    for(let i=0;i<6;i++) rod(m.mesh,[s*(102+i*2.5),1,12],[s*(103.5+i*2.5),1,12],8.6,8.6,14);
  }
  gloves(k,accent);
  const screen=k.flush(wheel).get(lcd);
  let lastGear;
  function shift(gear,dt) {
    for(const paddle of paddles) paddle.rotation.y*=Math.exp(-dt*23);
    if(gear>0 && lastGear>0 && gear!==lastGear) {
      const up=gear>lastGear;
      paddles[up?1:0].rotation.y=up?-.3:.3;
    }
    lastGear=gear;
  }
  return {screen,shift};
}

// A gusset behind the thumb and four separately curled fingers follow
// the grip. The cuff centres match the moving wrist joints in carmodel.
function gloves(k,accent) {
  const {surface,tube,m,oval}=k;
  const palm=sections([[-32,137,-3,6,29],[-10,155,0,18,43],[11,158,1,22,46],
    [35,154,-1,28,42],[56,157,-6,29,34],[72,161,-9,31,32],[84,164,-10,32,34]]);
  const texture=canvasMap(512,384,(g,w,h)=>{
    g.fillStyle='#141821';g.fillRect(0,0,w,h);
    g.fillStyle='#e2e6e7';g.fillRect(0,0,128,h);g.fillRect(372,0,140,h);
    for(const s of sides) {
      g.fillStyle=accent;g.fillRect(256+s*142-11,0,22,h);
      g.fillStyle='#606875';
      for(let j=0;j<h;j+=9) g.fillRect(256+s*122-1,j,3,6);
    }
    g.fillStyle='#101216';g.fillRect(0,0,w,64);
    g.fillStyle=accent;g.fillRect(0,55,w,13);
    g.fillStyle='#f7f7f7';g.fillRect(0,42,w,6);
    for(let i=0;i<w;i+=6) for(let j=0;j<h;j+=5) {
      g.fillStyle='#0a101b44';g.fillRect(i+j%2*3,j,2,2);
    }
  });
  const cloth=new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,roughness:.92,
    emissiveMap:texture,emissive:0xffffff,emissiveIntensity:.18});
  for(const s of sides) {
    const hand=(u,v)=>{
      const z=-32+116*v,[x,y,rx,ry]=palm(z);
      return [s*(x+rx*cos(2*PI*u)),y+ry*sin(2*PI*u),z];
    };
    surface(cloth,28,21,hand);
    for(const v of [.85,1]) tube(m.black,Array.from({length:24},(_,i)=>hand(i/24,v)),1.7,true,24);
    oval(m.rubber,[s*164,-10,83],[32,34,5]);
    for(let i=0;i<4;i++) {
      const y=30-i*20;
      tube(m.rubber,[[s*163,y,5],[s*157,y,-16],[s*138,y,-28],[s*120,y,-20],[s*113,y,-6]],9.8,false,14);
      tube(m.mesh,[[s*163,y,15],[s*165,y,-4],[s*150,y,-26],[s*132,y,-35]],1.4,false,10);
    }
    oval(m.rubber,[s*143,9,26],[19,23,16]);
    tube(m.rubber,[[s*153,8,27],[s*137,18,35],[s*123,22,31],[s*113,17,24]],12,false,18);
    oval(m.rubber,[s*113,17,24],[11.7,11.7,11.7]);
    for(const [dy,material] of [[0,m.trim],[-5,m.mesh]]) {
      tube(material,[[s*150,14+dy,40],[s*136,22+dy,46],[s*123,26+dy,42],[s*112,21+dy,35]],1.5,false,14);
    }
  }
}
