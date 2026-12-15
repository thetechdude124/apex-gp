import * as T from 'three';
import { canvasMap, sections, sides, PI, sin, cos } from '../surfaces.js';

// The driver pulls the right paddle for an upshift. Animate the index
// finger with the lever, easing the fingertip back into the wrap at rest.
export function shiftMechanism(k, wheel) {
  const {m,plate,box,tube,rod}=k;
  const moving=(x,y,z,draw)=>{
    const part=new T.Group();
    part.position.set(x,y,z);
    wheel.add(part);
    draw();
    k.flush(part);
    return part;
  };
  const shifts=sides.map(s=>moving(s*43,0,-38,()=>{
    plate(m.carbon,[[0,-8],[32,-10],[61,0],[78,26],[72,42],[58,40],[33,13],[0,8]].map(([x,y])=>[s*x,y]),0,4,1.4);
    box(m.metal,[s*6,0,5],[12,15,9]);
    // The knuckle remains within the palm as the tip follows the paddle.
    tube(m.cloth,[[s*124,26,38],[s*113,28,16],[s*97,26,4],[s*78,24,-6],[s*61,25,-9]],10,false,16);
  }));
  // #16's single forked clutch arm under the right hand.
  const clutch=moving(32,-37,-41,()=>{
    plate(m.carbon,[[0,-4],[15,-3],[67,11],[80,7],[82,-10],[70,-26],[48,-28],[9,-15],[0,-14]],
      0,4,1,[[16,-9],[59,2],[65,-10],[53,-19]]);
    rod(m.metal,[0,0,0],[0,0,28],5);
  });
  let previous;
  return (gear,launch,dt)=>{
    const decay=Math.exp(-Math.max(0,dt)*24);
    for (const p of shifts) p.rotation.y*=decay;
    if (previous!=null && gear!==previous) {
      const up=gear>previous;
      shifts[up ? 1:0].rotation.y=up ? -.13:.13;
    }
    clutch.rotation.y+=(Number(launch)*-.17-clutch.rotation.y)*(1-decay);
    previous=gear;
  };
}

// Local Y runs from the elbow to the wrist. Shape the fabric itself so
// bends in the driver's arm still catch the light on the cuff and folds.
export function raceSleeve(k,color) {
  const geometry=new T.CylinderGeometry(.033,.046,1,24,44).translate(0,.5,0);
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    const a=Math.atan2(x,z);
    const fold=sin(38*y+1.4*sin(2*a+6*y))*.032+sin(73*y+cos(3*a+3*y))*.017;
    const radius=1+(y>.74 ? .04+.012*cos(a) : fold);
    pos.setXYZ(i,x*radius,y,z*radius);
  }
  geometry.computeVertexNormals();
  const map=canvasMap(512,512,(g,w,h)=>{
    g.fillStyle=color;g.fillRect(0,0,w,h);
    g.fillStyle='#14151b';g.fillRect(0,0,w,130);
    g.fillStyle='#b9141b';g.fillRect(0,42,w,55);
    g.fillStyle='#ebe8dc';g.fillRect(0,37,w,6);
    for(let x=0;x<w;x+=128) {
      g.beginPath();g.moveTo(x,100);g.bezierCurveTo(x+54,82,x+64,55,x+117,41);
      g.quadraticCurveTo(x+55,86,x+50,99);g.fill();
    }
    for(let x=0;x<w;x+=8) {
      g.fillStyle='#e7d9b8';g.fillRect(x,117,5,1.5);
      g.fillStyle='#14151859';g.fillRect(x,135,6,3);
    }
    for(let x=0;x<w;x+=128) {
      g.fillStyle='#20060b66';g.fillRect(x,138,5,h);
      g.fillStyle='#ffefed5c';g.fillRect(x+5,138,2,h);
      for(let y=152;y<h;y+=7)g.fillRect(x+10,y,2,4);
    }
    for(let j=0;j<h;j+=4) for(let i=0;i<w;i+=4) {
      g.fillStyle='#14151b40';g.fillRect(i+(j%8)/2,j,2,1.5);
    }
  });
  const material=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,
    emissiveIntensity:.17,roughness:.95});
  k.own.add(geometry);
  k.own.add(material);
  return {geometry,material};
}

export function gauntlets(k) {
  const {m,surface,tube,add}=k;
  // A tapered cuff meets the articulated sleeve at [186, -9, 72].
  const profile=sections([[-31,148,1,7,21],[-18,158,0,19,40],[0,164,0,21,46],
    [16,163,-1,24,44],[31,160,-2,26,40],[48,167,-7,29,33],
    [57,174,-9,29,31],[64,179,-9,32,33],[78,186,-9,33,33]]);
  const knit=canvasMap(512,384,(g,w,h)=>{
    g.fillStyle='#d4141c';g.fillRect(0,0,w,h);
    g.fillStyle='#1b1a1c';g.fillRect(184,0,209,h);
    for (const [x,width,ink] of [[148,35,'#f3f2e9'],[174,6,'#17181e'],[186,6,'#efeded'],[394,16,'#ecedeb']]) {
      g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+92,97,x-88,253,x+5,h);
      g.strokeStyle=ink;g.lineWidth=width;g.stroke();
    }
    for(let i=0;i<4;i++) {
      g.beginPath();g.moveTo(40+i*22,188);g.quadraticCurveTo(98+i*19,163,81+i*22,128);
      g.lineWidth=8;g.strokeStyle='#a20912';g.stroke();
    }
    g.fillStyle='#1b171a';g.fillRect(0,0,w,60);
    g.fillStyle='#f4efe7';g.fillRect(0,13,w,6);
    g.fillStyle='#dc1d20';g.fillRect(0,27,w,21);
    for(let y=1;y<h;y+=4) for(let x=0;x<w;x+=4) {
      g.fillStyle='#10050848';g.fillRect(x+(y%8)/2,y,2,2);
    }
  });
  const fabric=new T.MeshStandardMaterial({map:knit,emissiveMap:knit,emissive:0xffffff,
    emissiveIntensity:.24,roughness:.96,side:T.DoubleSide});
  const seam=new T.MeshStandardMaterial({color:0xfff3e0,emissive:0x726960,roughness:.9});
  for(const s of sides) {
    const hand=(u,v)=>{
      const z=-31+109*v,[x,y,a,b]=profile(z);
      return [s*(x+a*cos(2*PI*u)),y+b*sin(2*PI*u),z];
    };
    surface(fabric,32,23,hand);
    const ellipsoid=(mat,x,y,z,w,h,d,angle=0)=>add(mat,new T.SphereGeometry(1,16,10)
      .scale(w,h,d).rotateZ(s*angle).translate(x*s,y,z));
    ellipsoid(m.black,186,-9,77,33,33,6);
    for(const v of [.85,.994]) tube(m.black,Array.from({length:24},(_,i)=>hand(i/24,v)),1.6,true,24);
    for(let i=0;i<3;i++) {
      const y=7-18*i;
      tube(m.cloth,[[s*167,y,4],[s*159,y,-18],[s*136,y,-27],[s*118,y,-19],[s*115,y,-6]],9.7,false,14);
    }
    // Reinforced thumb pad with raised piping over the inner seam.
    ellipsoid(m.black,150,-8,15,19,30,16,-.18);
    ellipsoid(m.cloth,148,10,26,24,18,15,-.5);
    tube(m.cloth,[[s*151,-24,26],[s*149,-14,32],[s*152,2,37]],6,false,10);
    tube(m.cloth,[[s*155,6,26],[s*139,15,30],[s*125,19,29],[s*112,18,24]],11.5,false,20);
    ellipsoid(m.cloth,111,18,24,11.5,11.5,11.5);
    tube(m.black,[[s*159,4,39],[s*144,12,41],[s*127,17,40],[s*112,16,35],[s*101,15,30]],2,false,20);
    tube(seam,[[s*161,8,38],[s*143,17,42],[s*128,22,40],[s*113,21,36],[s*102,20,31]],1.4,false,20);
    tube(m.black,[[s*126,28,33],[s*124,23,39],[s*123,17,40],[s*123,8,34]],.7,false,12);
    for(let j=0;j<8;j++) {
      const x=116+4*j;
      tube(seam,[[s*x,12,37+j*.65],[s*(x+1),13,37.5+j*.65]],.45,false,2);
    }
  }
}
