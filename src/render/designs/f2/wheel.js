import * as T from 'three';
import { PI, sides, canvasMap } from '../surfaces.js';
import { gloves } from '../cockpit/gloves.js';
import { face } from '../cockpit/controls.js';
import { drawDisplay, sample } from './display.js';

const keys = [
  [ -113,72,'DRS','#35f794'], [113,72,'PIT','#ff352d'],
  [ -85,53,'RAD','#34adff'], [85,53,'N','#ffe638'],
  [ -87,15,'ACK','#fff'], [87,15,'DRK','#4accff'],
  [ -92,-23,'BB−','#ff9f1d'], [92,-23,'BB+','#ff403e'],
];
const selectors = [[-51,-57,'PAGE',-.5],[0,-62,'MAP',.23],[51,-57,'CLUTCH',.68]];
const symmetric = path => [...path, ...path.map(([x,y])=>[-x,y]).reverse()];

function shiftPaddle(k, wheel, s) {
  const {m,plate,box} = k;
  const hinge = new T.Group();
  hinge.position.set(s*64,0,-42);
  wheel.add(hinge);
  // Shift, DRS and clutch blades fan out behind the carbon spokes.
  const blade = [[-9,6],[34,55],[43,57],[55,47],[46,8],[29,-3],[8,-7]];
  plate(m.mesh,blade.map(([x,y])=>[s*x,y]),0,4,1);
  box(m.light,[s*41,42,3],[13,2,1]);
  if (s>0) box(m.light,[s*41,42,3],[2,13,1]);
  k.flush(hinge);
  return hinge;
}

export function xapWheel(k, spin, hardware, accent) {
  const {m,plate,tube,box,rod} = k;
  const {button,bolt,dial} = hardware;
  const wheel = new T.Group();
  wheel.rotation.y = -PI/2;
  wheel.scale.setScalar(.001);
  spin.add(wheel);
  const paddles = sides.map(s => shiftPaddle(k,wheel,s));
  // Batch the stationary pivots, clutch and DRS blades with the wheel.
  for (const s of sides) {
    rod(m.metal,[s*64,-15,-42],[s*64,20,-42],5);
    box(m.black,[s*64,2,-29],[20,29,25]);
    plate(m.carbon,[[62,-8],[81,-7],[120,-43],[109,-68],[95,-64]].map(([x,y])=>[s*x,y]),-42,4,1);
    if(s<0) plate(m.carbon,[[-57,22],[-110,67],[-119,61],[-101,35],[-65,13]],-57,4,1);
  }
  // Curved shoulders rise either side of the rev lights. The lower bridge
  // and the rubber rim leave two openings either side of the switch plate.
  const outline = symmetric([[50,67],[72,71],[97,85],[119,86],[136,73],[132,53],[111,52],
    [104,46],[103,29],[109,13],[129,10],[131,-15],[111,-20],[90,-64],[93,-74],
    [124,-77],[123,-92],[108,-98],[68,-92],[36,-90]]);
  plate(m.rubber,outline,-7,26,3);
  plate(m.mesh,outline,8.5,3,1);
  face(k,outline,11,({ring,label,ctx})=>{
    for(const [x,y,name,ink] of keys) {
      ring(x,y,10.8,'#090b0e',4);
      ring(x,y,11,ink,1.2);
      label(name,x,y+(y===72?-15:15),6.6);
    }
    ctx.fillStyle='#0d1116';
    ctx.fillRect(-75,-64,150,93);
    label('XAP',0,-32,9);
    label('−',-109,-10,11);
    label('+',109,-10,11);
  });
  for (const [x,y,,ink] of keys) button(x,y,11,ink);
  for (const s of sides) {
    for(const [x,y] of [[69,64],[99,74],[105,-84],[26,-85]]) bolt(x*s,y,11);
    const path = [[123,69,-2],[135,61,-4],[143,41,-4],[144,15,-1],[143,-24,-2],
      [134,-63,-6],[120,-83,-5],[106,-86,-4]];
    tube(m.rubber,path.map(([x,y,z])=>[x*s,y,z]),17.5,false,40);
    tube(m.rubber,[[s*109,-3,0],[s*132,0,0],[s*144,10,0]],17,false,14);
    tube(m.mesh,path.map(([x,y,z])=>[x*s,y,z+17]),1.1,false,30);
    rod(m.trim,[s*134,63,-4],[s*139,55,-4],18.6,18.6,24);
    // Machined shoulder encoders just under the thumb buttons.
    for(let j=0;j<6;j++) {
      const x=(134+j*.86)*s, y=63-j*1.4;
      rod(m.black,[x,y,-4],[x+.28*s,y-.45,-4],18.8,18.8,16);
    }
  }
  const selectorPlate = symmetric([[20,-39],[57,-34],[71,-36],[81,-47],[75,-65],[63,-76],[18,-83]]);
  plate(m.inner,selectorPlate,12,2,1);
  face(k,selectorPlate,14.3,({ctx,label,ring,scale})=>{
    for (const [x,y,name] of selectors) {
      ctx.fillStyle='#242832';
      ctx.beginPath(); ctx.arc(x,-y,18.7,0,2*PI); ctx.fill();
      ring(x,y,19,'#818794',1);
      scale(x,y,'#dadfe8');
      label(name,x,y+21,6.6);
    }
  });
  for(const [x,y,,angle] of selectors) dial(x,y,14.5,'#ff3124',angle);
  for(const s of sides) bolt(s*27,-50,14.5);
  box(m.black,[0,17,12],[149,91,2]);
  const map = canvasMap(576,348,g=>drawDisplay(g,sample));
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const lcd = new T.MeshBasicMaterial({map,toneMapped:false});
  k.add(lcd,new T.PlaneGeometry(144,87).translate(0,17,14));
  if (accent) gloves(k,accent);
  const screen = k.flush(wheel).get(lcd);

  let lastGear;
  function shift(gear,dt) {
    for(const hinge of paddles) hinge.rotation.y *= Math.exp(-dt*22);
    if (gear > 0 && lastGear > 0 && lastGear !== gear) {
      const up = gear > lastGear;
      paddles[up?1:0].rotation.y = up ? -.24 : .24;
    }
    lastGear = gear;
  }
  return {screen,shift};
}
