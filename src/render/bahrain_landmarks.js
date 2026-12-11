// APEX GRAND PRIX
// Bahrain International Circuit — Sakhir venue overhaul.
// Original procedural architecture and circuit dressing.
// Coordinates: simulator (x,y,h) -> Three.js (x,h,-y).

import * as THREE from 'three';
import { Batch, lin } from './batch.js';
import {
  buildStand, getVenue, venueFlush
} from './grandstand.js';
import { trussZ } from './furniture.js';
import { ribbon } from './ribbons.js';

const PI = Math.PI;
const TAU = PI * 2;
const C = lin;

const WHITE = C('#e7e6df');
const IVORY = C('#d8d5cc');
const STEEL = C('#a5abb2');
const DARK = C('#32373f');
const RED = C('#b71932');
const STONE = C('#b8ae9e');
const GLASS = C('#8299a8');

function texture(w,h,draw){
  const canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=8;
  return t;
}

function seeded(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// Non-repeating decorative escape-area pavement atlas.
// Each panel is used across a complete corner, not a small tile.
export function bahrainRunoff(){
  const map=texture(512,4096,(g,W,H)=>{
    const random=seeded(9127);
    const ph=H/4;

    for(let panel=0;panel<4;panel++){
      g.save();
      g.translate(0,panel*ph);
      g.beginPath();
      g.rect(0,0,W,ph);
      g.clip();

      g.fillStyle='#777777';
      g.fillRect(0,0,W,ph);

      const palettes=[
        ['#a52637','#d0c6af','#ae914f'],
        ['#367881','#376c70','#c3c5af'],
        ['#a83a40','#d6c9b5','#ae8850'],
        ['#9d2833','#cac1ac','#b7995d']
      ];

      const [primary,light,gold]=palettes[panel];

      // Broad painted artwork separated from the driving line
      // by a substantial unpainted asphalt apron.
      g.save();
      g.beginPath();
      g.moveTo(W*.43,ph*.08);
      g.bezierCurveTo(
        W*.26,ph*.32,W*.57,ph*.63,W*.34,ph*.94
      );
      g.lineTo(W,ph*.98);
      g.lineTo(W,ph*.03);
      g.closePath();
      g.clip();

      g.fillStyle=primary;
      g.fillRect(0,0,W,ph);

      for(let k=-2;k<8;k++){
        const y=k*ph/5;
        g.beginPath();
        g.moveTo(W*.23,y);
        g.bezierCurveTo(
          W*.54,y+ph*.08,
          W*.68,y-ph*.17,
          W*1.1,y+ph*.03
        );
        g.lineWidth=panel===1?42:30;
        g.strokeStyle=light;
        g.stroke();

        g.beginPath();
        g.moveTo(W*.3,y+43);
        g.bezierCurveTo(
          W*.58,y+85,W*.75,y-95,W*1.1,y+64
        );
        g.lineWidth=8;
        g.strokeStyle=gold;
        g.stroke();
      }
      g.restore();

      // Worn rubber arcs on the paved escape road.
      for(let k=0;k<16;k++){
        const x=12+random()*125;
        g.strokeStyle='rgba(24,25,27,.095)';
        g.lineWidth=1+random()*5;
        g.beginPath();
        g.moveTo(x,0);
        g.bezierCurveTo(
          x+random()*15,ph*.35,
          x+random()*60,ph*.68,
          x+random()*40,ph
        );
        g.stroke();
      }

      // Blend the decorative area back into ordinary asphalt.
      for(const top of [true,false]){
        const a=top?0:ph;
        const b=top?ph*.16:ph*.84;
        const fade=g.createLinearGradient(0,a,0,b);
        fade.addColorStop(0,'#777777');
        fade.addColorStop(1,'rgba(119,119,119,0)');
        g.fillStyle=fade;
        g.fillRect(0,Math.min(a,b),W,Math.abs(b-a));
      }
      g.restore();
    }

    // Aggregate and surface weathering.
    const img=g.getImageData(0,0,W,H);
    for(let n=0;n<img.data.length;n+=4){
      const f=.89+random()*.18;
      for(let k=0;k<3;k++){
        img.data[n+k]=Math.min(255,img.data[n+k]*f);
      }
    }
    g.putImageData(img,0,0);
  });

  map.flipY=false;
  map.needsUpdate=true;

  return new THREE.MeshStandardMaterial({
    map,
    roughness:.91,
    metalness:0
  });
}

// Matching FIA-style contrast paint at selected entries/exits.
const BLUE_ZONES=[
  [-1,696,752],
  [1,1260,1340],
  [1,1396,1485],
  [1,1668,1720],
  [-1,2595,2678],
  [-1,3360,3475],
  [1,3995,4080],
  [1,4788,4840],
  [1,4840,4935]
];

export function buildBahrainEdges(
  root,T,side,runMat,stripedMat,gravelMat,vergeMat
){
  const w=T.width/2;
  const wall=side===1?T.wallL:T.wallR;
  const ro=side===1?T.runoffL:T.runoffR;
  const kerb=side===1?T.kerbL:T.kerbR;

  function add(options,material){
    const geo=ribbon(T,options);
    if(!geo.index.count){
      geo.dispose();
      return;
    }
    const mesh=new THREE.Mesh(geo,material);
    mesh.receiveShadow=true;
    root.add(mesh);
    return geo;
  }

  // Continuous foundation under every type of kerb.
  add({
    d0:()=>side*(w+.08),
    d1:()=>side*(w+1.46),
    cols:2,uScale:1/7,vScale:7,
    y:()=>-.009
  },runMat);

  // Plain tarmac before gravel traps.
  add({
    d0:()=>side*(w+1.4),
    d1:i=>side*Math.min(wall[i]+.05,w+9.03),
    cols:5,uScale:1/7,vScale:7,
    mask:i=>ro[i]===1||ro[i]===2,
    y:()=>-.017
  },runMat);

  add({
    d0:()=>side*(w+9),
    d1:i=>side*Math.max(w+9,wall[i]+.35),
    cols:6,uScale:1/7,vScale:7,
    mask:i=>(ro[i]===1||ro[i]===2)&&wall[i]>w+9,
    y:()=>-.031
  },gravelMat);

  // Large individually mapped painted escape roads.
  const cols=12;
  const art=add({
    d0:()=>side*(w+1.4),
    d1:i=>side*(wall[i]+.22),
    cols,
    mask:i=>ro[i]===3,
    y:()=>-.018
  },stripedMat);

  if(art){
    const uv=art.getAttribute('uv');
    let i=0;
    while(i<T.N){
      if(ro[i]!==3){i++;continue;}
      const start=i;
      while(i<T.N&&ro[i]===3)i++;
      const end=i-1;
      const m=(start+end)*.5*T.ds;

      const panel=m<1000?0:
        m<2350?2:
        m<3000?1:
        m<4200?2:3;

      const a=Math.max(0,start-1);
      const b=Math.min(T.N,end+1);

      for(let row=a;row<=b;row++){
        const v=(row-a)/Math.max(1,b-a);
        for(let col=0;col<=cols;col++){
          uv.setXY(
            row*(cols+1)+col,
            col/cols,
            (panel+.004+v*.992)/4
          );
        }
      }
    }
    uv.needsUpdate=true;
  }

  // Pale sand. A narrow landscaped strip is retained along
  // the spectator side of the pit straight.
  vergeMat.vertexColors=true;
  vergeMat.needsUpdate=true;

  add({
    d0:()=>side*(w+1.4),
    d1:i=>side*(wall[i]+.6),
    cols:3,uScale:1/20,vScale:14,
    mask:i=>!ro[i],
    y:(i,t)=>-.047-t*.045,
    color:i=>{
      const s=i*T.ds;
      const main=side===1&&(s<414||s>T.length-452);
      return main?[.13,.46,.24]:[.84,.89,.91];
    }
  },vergeMat);

  const blue=new THREE.MeshStandardMaterial({
    color:0x429aca,
    roughness:.72,
    polygonOffset:true,
    polygonOffsetFactor:-2,
    polygonOffsetUnits:-2
  });

  add({
    d0:()=>side*(w-.078),
    d1:()=>side*(w+.135),
    cols:2,
    mask:i=>BLUE_ZONES.some(([s,a,b])=>
      side===s&&i*T.ds>=a&&i*T.ds<=b
    ),
    y:(i,t)=>kerb[i] ? .022 + .024*t : .013
  },blue);

  // Red islands beside the pit entry and exit.
  if(side===-1){
    const P=T.pit;
    const red=new THREE.MeshStandardMaterial({
      color:0xb5242e,
      roughness:.78,
      polygonOffset:true,
      polygonOffsetFactor:-2
    });

    for(const [a,b] of [
      [P.e0+63,P.nose0-4],
      [P.nose1+3,P.x0+46]
    ]){
      add({
        d0:()=>-(w+.48),
        d1:i=>{
          const r=P.rel(i*T.ds);
          return -Math.max(w+.5,P.lat(r)-3.65);
        },
        cols:3,
        mask:i=>{
          const r=P.rel(i*T.ds);
          return r>=a&&r<=b;
        },
        y:()=>.002
      },red);
    }
  }
}

// Curved tensile fabric canopy, with independently formed bays.
function canopy(B,M,fabric,len,depth,base,bays,style=0){
  const bay=len/bays;
  const front=-3.4;
  const back=depth+1.7;
  const STEPS=10;
  const CROSS=7;

  for(let k=0;k<bays;k++){
    const x0=-len/2+k*bay;

    function point(u,v){
      const x=x0+u*bay;
      const z=front+(back-front)*v;
      const edge=Math.pow(Math.abs(u*2-1),2);
      const middle=Math.sin(v*PI);
      const tension=style===0
        ? 1.05*(1-v)+edge*(1.05+3.1*v)-middle*1.12
        : 3.7*Math.pow(Math.sin(PI*u)*Math.sin(PI*v),2)
          +edge*.28;

      return [x,base+tension,z];
    }

    for(let a=0;a<STEPS;a++){
      for(let b=0;b<CROSS;b++){
        const u=a/STEPS;
        const v=b/CROSS;
        const du=1/STEPS;
        const dv=1/CROSS;

        B.quad(
          fabric,
          point(u,v),point(u,v+dv),
          point(u+du,v+dv),point(u+du,v),
          {color:k%3===0?WHITE:IVORY}
        );
      }

      const u=a/STEPS;
      B.beam(
        M.paint,point(u,0),point(u+1/STEPS,0),
        .17,{color:WHITE}
      );
    }

    if(style===0){
      const tip=[x0,base+7.1,back];
      B.tube(
        M.steel,[x0,-1.5,back],tip,
        .22,8,{color:WHITE,r1:.125}
      );

      for(const u of [0,.44,.88]){
        B.tube(
          M.steel,tip,point(u,.02),
          .026,4,{color:STEEL}
        );
      }

      B.beam(M.paint,[x0,base-1,back],
        point(0,0),.23,{color:WHITE});

      if(k===bays-1){
        const x=x0+bay;
        B.tube(M.steel,[x,-1,back],
          [x,base+7.1,back],.22,8,
          {color:WHITE,r1:.125});
      }
    }else{
      const x=x0+bay*.5;
      const z=(front+back)/2;

      B.tube(
        M.steel,[x,9.5,z],
        [x,base+5.4,z],.12,7,
        {color:WHITE,r1:.055}
      );

      for(const z2 of [front+.8,back-.8]){
        B.tube(
          M.steel,[x0,9.5,z2],
          [x0,base+.35,z2],.09,6,
          {color:WHITE}
        );
      }
    }
  }
}

function buildTower(root,T,M,fabric,night,heightAt,idx){
  // Infield beyond the pit exit, towards the opening hairpin.
  const p=T.pit.pos(395,-76,{});
  const ground=heightAt(p.x,p.y).h;

  const G=new THREE.Group();
  G.name='Al Sakhir Tower';
  G.position.set(p.x,ground-.25,-p.y);

  const B=new Batch();

  function drum(mat,r,y,h,color,rTop=r){
    const geo=new THREE.CylinderGeometry(
      rTop,r,h,56,1,false
    );
    geo.translate(0,y+h/2,0);
    B.geo(mat,geo,null,color);
    geo.dispose();
  }

  const polar=(r,a,h)=>[
    Math.cos(a)*r,h,Math.sin(a)*r
  ];

  // Architectural plinth and ground-floor shade.
  drum(M.conc,24,-6,6.35,STONE,23.5);
  drum(M.paint,21,.35,.35,IVORY);
  drum(M.conc,15.7,.7,4.1,STONE);
  drum(M.paint,19.4,4.7,.45,WHITE,19.1);

  // Seven upper circular hospitality levels.
  for(let floor=0;floor<7;floor++){
    const y=5.15+floor*4.45;
    const r=14.1+floor*.075;

    drum(M.paint,r+1.15,y,.36,WHITE);
    drum(M.glass,r-.82,y+.36,3.7,GLASS);
    drum(M.paint,r+.8,y+4.04,.32,IVORY);

    for(let j=0;j<48;j++){
      const a=j/48*TAU;
      const b=(j+1)/48*TAU;

      B.tube(
        M.steel,
        polar(r-.72,a,y+.3),
        polar(r-.72,a,y+4.15),
        .055,5,{color:STEEL}
      );

      // Individual louvre panels form an illuminated circular
      // Bahrain-inspired ribbon rather than solid neon rings.
      const wave=Math.sin(a*2.0-floor*.43);
      const bright=wave>.58;

      const color=night
        ? bright?[1.42,1.28,1.11]:
          [.82+.17*Math.cos(a*4),.026,.044]
        : bright?WHITE:RED;

      B.quad(
        night?M.glow:M.paint,
        polar(r+1.18,a,y+.43),
        polar(r+1.18,a,y+1.42),
        polar(r+1.18,b,y+1.42),
        polar(r+1.18,b,y+.43),
        {color}
      );

      B.beam(
        M.steel,
        polar(r+.9,a,y+1.53),
        polar(r+.9,b,y+1.53),
        .05,{color:WHITE}
      );

      if(night){
        B.quad(
          M.glow,
          polar(r-.64,a,y+3.48),
          polar(r-.64,a,y+3.78),
          polar(r-.64,b,y+3.78),
          polar(r-.64,b,y+3.48),
          {color:[.88,.69,.44]}
        );
      }
    }
  }

  const top=36.3;
  drum(M.paint,16.5,top,.55,WHITE);

  // Scalloped sail crown.
  for(let k=0;k<16;k++){
    const a0=k*TAU/16;
    const a1=(k+1)*TAU/16;

    function sail(u,v){
      const a=a0+(a1-a0)*u;
      const r=5.5+v*12.2;
      const h=top+2.3+
        4.5*(1-v)+
        Math.pow(Math.abs(2*u-1),2)*2.0*v+
        .45*Math.sin(PI*v);
      return polar(r,a,h);
    }

    for(let u=0;u<6;u++){
      for(let v=0;v<5;v++){
        B.quad(
          fabric,
          sail(u/6,v/5),sail((u+1)/6,v/5),
          sail((u+1)/6,(v+1)/5),sail(u/6,(v+1)/5),
          {color:WHITE}
        );
      }
    }

    B.tube(M.steel,polar(14.8,a0,top),
      sail(0,1),.105,6,{color:WHITE});

    B.beam(M.paint,sail(0,0),
      sail(0,1),.14,{color:IVORY});
  }

  drum(M.paint,5.65,top+5.8,1.2,WHITE);

  B.tube(M.steel,[0,top+.5,0],[0,51,0],
    .14,8,{color:STEEL,r1:.055});

  B.flush(G,venueFlush(M));

  // National flag with five white serrations.
  const flagTex=texture(512,320,(g,W,H)=>{
    g.fillStyle='#bd1531';
    g.fillRect(0,0,W,H);
    g.fillStyle='#f3f2eb';
    g.beginPath();
    g.moveTo(0,0);
    g.lineTo(132,0);
    for(let q=0;q<5;q++){
      g.lineTo(202,(q+.5)*H/5);
      g.lineTo(132,(q+1)*H/5);
    }
    g.lineTo(0,H);
    g.closePath();
    g.fill();
  });

  const fg=new THREE.PlaneGeometry(6.4,4,20,6);
  const fp=fg.attributes.position;
  for(let i=0;i<fp.count;i++){
    const u=(fp.getX(i)+3.2)/6.4;
    fp.setZ(i,Math.sin(u*8)*u*.65);
    fp.setY(i,fp.getY(i)-u*u*.6);
  }
  fg.computeVertexNormals();

  const flag=new THREE.Mesh(fg,
    new THREE.MeshStandardMaterial({
      map:flagTex,
      side:THREE.DoubleSide,
      roughness:.95
    })
  );
  flag.position.set(3.2,48.8,0);
  G.add(flag);

  root.add(G);
  return {x:p.x,y:p.y,r:32};
}

function buildLights(
  root,T,M,night,heightAt,trackGeo,trackMat,bridges
){
  const batches=Array.from({length:8},()=>new Batch());
  const halos=[];
  const reserved=[];
  const illumination=new Float32Array(T.N*2);
  const matrix=new THREE.Matrix4();
  const lightColor=[3.65,3.72,3.8];

  const idx=m=>Math.round(
    ((m%T.length+T.length)%T.length)/T.ds
  )%T.N;

  function clearOfTrack(x,y){
    let best=Infinity;
    let nearest=0;

    for(let i=0;i<T.N;i++){
      const d=(x-T.x[i])**2+(y-T.y[i])**2;
      if(d<best){
        best=d;
        nearest=i;
      }
    }

    const lateral=(x-T.x[nearest])*T.nx[nearest]
      +(y-T.y[nearest])*T.ny[nearest];

    const wall=lateral>0
      ?T.wallL[nearest]:T.wallR[nearest];

    return Math.sqrt(best)>wall+1.1;
  }

  // Sample the actual barrier length, so a hairpin's outer
  // edge receives more posts than its inner edge.
  for(const side of [1,-1]){
    const wall=side===1?T.wallL:T.wallR;
    const count=side===1?248:247;
    const cum=new Float64Array(T.N+1);

    const positions=Array.from({length:T.N},(_,i)=>{
      let d=wall[i]+3.2;
      const r=T.pit.rel(i*T.ds);
      const rooftop=side===-1&&r>=-234&&r<=84;

      if(rooftop)d=T.pit.garageD+4.6;

      return {
        x:T.x[i]+T.nx[i]*side*d,
        y:T.y[i]+T.ny[i]*side*d,
        rooftop
      };
    });

    for(let i=0;i<T.N;i++){
      const a=positions[i];
      const b=positions[(i+1)%T.N];
      cum[i+1]=cum[i]+Math.hypot(b.x-a.x,b.y-a.y);
    }

    let i=0;

    for(let k=0;k<count;k++){
      const target=(k+(side===1 ? .18 : .66))
        *cum[T.N]/count;

      while(i<T.N-1&&cum[i+1]<target)i++;

      const p=positions[i];
      const m=i*T.ds;
      const r=T.pit.rel(m);

      if(bridges.some(b=>Math.abs(b-m)<5.5))continue;

      if(side===-1&&r>=-273&&r<-234)continue;

      if(!p.rooftop&&!clearOfTrack(p.x,p.y))continue;

      if(reserved.some(a=>
        (a[0]-p.x)**2+(a[1]+p.y)**2<7.5**2
      ))continue;

      const terrain=heightAt(p.x,p.y);
      const base=p.rooftop
        ?T.h[idx(-75.5)]+9.5
        :terrain.h-.7;

      const tall=Math.abs(T.kappa[i])>.006;
      const nearGrid=Math.abs(r)<330;

      const h=p.rooftop?13.6:
        nearGrid?22.8:tall?20.2:17.6;

      const yaw=Math.atan2(T.ty[i],T.tx[i])
        +(side===1?0:PI);

      matrix.makeRotationY(yaw);
      matrix.setPosition(p.x,base,-p.y);

      const B=batches[Math.min(
        7,Math.floor(i/T.N*8)
      )];

      B.setFrame(matrix);

      if(!p.rooftop){
        B.box(M.conc,1.05,1.65,1.05,
          0,.55,0,{color:STONE,skip:'b'});
      }

      B.tube(
        M.steel,[0,0,0],[0,h,0],
        .19,7,{color:STEEL,r1:.085}
      );

      B.beam(M.steel,[0,h-.6,0],
        [0,h+.15,.68],.12,{color:STEEL});

      const headWidth=tall?3.55:3.05;
      const headHeight=1.22;

      B.box(M.paint,headWidth,headHeight,.19,
        0,h+.18,.68,
        {color:DARK,rx:.55});

      const cs=Math.cos(.55);
      const sn=Math.sin(.55);

      function panelPoint(x,y,z){
        return [
          x,h+.18+y*cs-z*sn,
          .68+y*sn+z*cs
        ];
      }

      for(let a=0;a<4;a++){
        for(let b=0;b<2;b++){
          const x=(a-1.5)*headWidth/4;
          const y=(b-.5)*.56;
          const hw=headWidth*.105;
          const hh=.225;

          B.quad(
            night?M.glow:M.paint,
            panelPoint(x-hw,y-hh,.115),
            panelPoint(x+hw,y-hh,.115),
            panelPoint(x+hw,y+hh,.115),
            panelPoint(x-hw,y+hh,.115),
            {color:night?lightColor:C('#dce1e3')}
          );
        }
      }

      if(night){
        halos.push(
          p.x+Math.sin(yaw)*1.06,
          base+h+.15,
          -p.y+Math.cos(yaw)*1.06
        );

        const range=Math.ceil(34/T.ds);

        for(let q=-range;q<=range;q++){
          const j=(i+q+T.N)%T.N;
          const weight=Math.exp(
            -((q*T.ds)**2)/(2*10.8**2)
          );
          illumination[j*2+(side===1?0:1)]+=weight;
        }
      }

      reserved.push([p.x,-p.y]);
    }
  }

  for(const B of batches){
    B.setFrame(null);
    B.flush(root,mat=>({
      cast:!night&&mat===M.steel,
      receive:mat!==M.glow,
      noAO:mat===M.glow
    }));
  }

  root.userData.sakhirMasts=reserved;

  // Baked light pools: no hundreds of dynamic spotlights.
  if(night&&trackGeo&&trackMat){
    const count=trackGeo.attributes.position.count;
    const stride=count/(T.N+1);

    if(Number.isInteger(stride)){
      const values=new Float32Array(count*3);

      for(let v=0;v<count;v++){
        const row=Math.floor(v/stride)%T.N;
        const u=(v%stride)/Math.max(1,stride-1);

        const left=illumination[row*2];
        const right=illumination[row*2+1];

        const pool=left*(.33+.67*u)
          +right*(1-.67*u);

        const gain=.87+.28*Math.min(1.25,pool/1.5);

        values[v*3]=gain;
        values[v*3+1]=gain;
        values[v*3+2]=gain*1.012;
      }

      trackGeo.setAttribute('color',
        new THREE.BufferAttribute(values,3));

      trackMat.vertexColors=true;
      trackMat.needsUpdate=true;
    }
  }

  if(!night||halos.length===0)return;

  const halo=texture(128,128,(g,W,H)=>{
    const grad=g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'rgba(255,255,255,1)');
    grad.addColorStop(.09,'rgba(245,249,255,.68)');
    grad.addColorStop(.25,'rgba(230,240,255,.19)');
    grad.addColorStop(.56,'rgba(220,232,255,.044)');
    grad.addColorStop(1,'rgba(220,230,255,0)');
    g.fillStyle=grad;
    g.fillRect(0,0,W,H);
  });

  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',
    new THREE.Float32BufferAttribute(halos,3));

  const glow=new THREE.Points(geo,
    new THREE.PointsMaterial({
      map:halo,
      size:9.5,
      color:0xf3f6ff,
      opacity:.29,
      sizeAttenuation:true,
      transparent:true,
      blending:THREE.AdditiveBlending,
      depthWrite:false,
      depthTest:true,
      toneMapped:false
    })
  );

  glow.name='Sakhir stadium light glare';
  glow.userData.noAO=true;
  glow.renderOrder=5;
  root.add(glow);
}

export function buildBahrainLandmarks(root,T,options={}){
  const {
    heightAt,
    night=false,
    trackGeo,
    trackMat,
    sun,
    hemi,
    sky
  }=options;

  const M=getVenue(root).mats;
  const clearZones=[];

  const idx=m=>Math.round(
    ((m%T.length+T.length)%T.length)/T.ds
  )%T.N;

  const fabric=new THREE.MeshStandardMaterial({
    vertexColors:true,
    side:THREE.DoubleSide,
    roughness:.84,
    metalness:0,
    emissive:night?0xffe8cb:0x000000,
    emissiveIntensity:night ? .105 : 0
  });

  // A neutral illuminated racing surface and dark desert.
  if(night){
    if(sun){
      sun.color.setRGB(1,.985,.955);
      sun.intensity=1.94;
    }

    if(hemi){
      hemi.color.setRGB(.91,.95,1);
      hemi.intensity=1.14;
    }

    if(root.parent?.fog){
      root.parent.fog.density=.00039;
      root.parent.fog.color.setRGB(.016,.020,.032);
    }

    const u=sky?.material?.uniforms;
    if(u?.uDisc)u.uDisc.value=0;
    if(u?.uStars)u.uStars.value=.17;
    if(u?.uGlow)u.uGlow.value=.025;

    if(u?.uZen)u.uZen.value.setRGB(.002,.004,.012);
    if(u?.uHor)u.uHor.value.setRGB(.032,.034,.044);
  }

  let seed=300;

  function stand({
    name,m,side,len,rows,distance,
    y0=2.1,yaw=null,along=0,fill=.88
  }){
    const i=idx(m);
    const angle=yaw??Math.atan2(T.ty[i],T.tx[i]);

    const x=T.x[i]+T.nx[i]*side*distance+
      Math.cos(angle)*along;

    const y=T.y[i]+T.ny[i]*side*distance+
      Math.sin(angle)*along;

    const H=heightAt(x,y).h;
    const base=Math.max(H,T.h[i]-.8);

    const G=new THREE.Group();
    G.name=name;
    G.position.set(x,base,-y);
    G.rotation.y=angle+(side===1?PI:0);

    const rowD=.86;
    const rowH=.47;
    const depth=rows*rowD;

    const S=buildStand(M,{
      len,rows,rowD,rowH,y0,
      covered:false,
      customRoof:true,
      foot:12,
      accent:'#b41d31',
      accent2:'#dadbd8',
      seats:1,
      seed:seed++,
      fill
    });

    G.add(S);

    const B=new Batch();
    const roof=y0+rows*rowH+4.5;
    const bays=Math.max(2,Math.round(len/33));

    canopy(B,M,fabric,len+1.8,depth,roof,bays);

    // Hospitality glazing below the main seating deck.
    if(y0>3){
      B.box(M.clad,len,.38,1.1,
        0,y0-.2,-.65,{color:IVORY});

      B.quad(
        M.glass,
        [len/2,.44,-.48],
        [-len/2,.44,-.48],
        [-len/2,y0-.48,-.48],
        [len/2,y0-.48,-.48],
        {uv:[0,0,len/8,1],color:GLASS}
      );

      for(let x=-len/2;x<=len/2;x+=5){
        B.box(M.paint,.16,y0,.3,
          x,y0/2,-.63,{color:WHITE});
      }
    }

    if(night){
      // Warm light beneath the canopy, not bright neon.
      B.box(M.glow,len-.5,.09,.12,
        0,roof-.22,-2.75,
        {color:[1.15,1.08,.90]});
    }

    B.flush(G,venueFlush(M));

    G.userData.apexStand={len};
    root.add(G);

    for(let a=-len/2;a<=len/2;a+=12){
      const v=new THREE.Vector3(a,0,depth/2)
        .applyQuaternion(G.quaternion)
        .add(G.position);

      clearZones.push({
        x:v.x,y:-v.z,r:depth*.7+9
      });
    }
  }

  // Main grandstand: opposite the ten team garages.
  stand({
    name:'Main Grandstand',
    m:-76,side:1,len:324,rows:25,
    distance:25,y0:5.1,fill:.96
  });

  // First corner stand runs parallel with the braking zone.
  stand({
    name:'Turn 1 Grandstand',
    m:468,side:1,len:180,rows:19,
    distance:52,y0:2.6
  });

  // Three university seating sections outside T2/T3.
  for(const a of [-77,0,77]){
    stand({
      name:'University Grandstand',
      m:810,side:1,len:71,rows:16,
      distance:65,yaw:-.065,along:a
    });
  }

  stand({
    name:'Beyon Grandstand',
    m:2920,side:-1,len:157,rows:19,
    distance:43,y0:3.7
  });

  // Two Victory sections overlooking the final approach.
  for(const m of [4540,4660]){
    stand({
      name:'Victory Grandstand',
      m,side:1,len:104,rows:16,
      distance:m===4660?62:38
    });
  }

  clearZones.push(
    buildTower(root,T,M,fabric,night,heightAt,idx)
  );

  // A continuous sail canopy above the existing garage building.
  {
    const P=T.pit;
    const mid=(P.boxes[0]+P.boxes.at(-1))/2;
    const i=idx(mid);
    const pos=P.pos(mid,-P.garageD,{});
    const G=new THREE.Group();

    G.name='Sakhir Pit Hospitality Roof';
    G.position.set(pos.x,T.h[i],-pos.y);
    G.rotation.y=Math.atan2(T.ty[i],T.tx[i]);

    const B=new Batch();
    const length=(P.boxes[1]-P.boxes[0])*P.boxes.length+19;

    canopy(B,M,fabric,length,15,13.85,20,1);

    B.box(M.paint,length,.22,.38,
      0,13.68,-3.25,{color:WHITE});

    if(night){
      B.box(M.glow,length,.1,.18,
        0,13.51,-3.24,
        {color:[1.18,1.085,.91]});
    }

    B.flush(G,venueFlush(M));
    root.add(G);
  }

  // Slim steel advertising gantries instead of heavy buildings.
  const bridges=[345,1115,3060,4390];

  const banner=texture(2048,192,(g,W,H)=>{
    g.fillStyle='#a71932';
    g.fillRect(0,0,W,H);

    g.fillStyle='#e7e3dd';
    g.fillRect(0,H-7,W,7);

    g.fillStyle='#ffffff';
    g.font='italic 900 90px Arial';
    g.textAlign='center';
    g.textBaseline='middle';
    g.fillText('BAHRAIN',W*.24,H*.49);
    g.fillText('BAHRAIN',W*.76,H*.49);

    g.font='bold 33px Arial';
    g.fillText('SAKHIR',W*.5,H*.48);
  });

  const face=new THREE.MeshStandardMaterial({
    map:banner,
    roughness:.67,
    vertexColors:true,
    emissive:0xffffff,
    emissiveMap:banner,
    emissiveIntensity:night ? .35 : 0
  });

  for(const m of bridges){
    const i=idx(m);
    const left=T.wallL[i]+3.2;
    const right=T.wallR[i]+3.2;

    const G=new THREE.Group();
    G.name='Bahrain overhead bridge';
    G.position.set(T.x[i],T.h[i],-T.y[i]);
    G.rotation.y=Math.atan2(T.ty[i],T.tx[i]);

    const B=new Batch();

    trussZ(B,M.steel,0,1.65,6.85,9.35,
      -left,right,DARK,2.7,.105);

    for(const z of [-left,right]){
      B.box(M.conc,2.25,11.6,1.8,
        0,3.65,z,{color:STONE});

      const v=new THREE.Vector3(0,0,z)
        .applyQuaternion(G.quaternion)
        .add(G.position);

      clearZones.push({x:v.x,y:-v.z,r:9});
    }

    B.quad(face,
      [-.94,6.9,-left],
      [-.94,6.9,right],
      [-.94,9.36,right],
      [-.94,9.36,-left]
    );

    B.quad(face,
      [.94,6.9,right],
      [.94,6.9,-left],
      [.94,9.36,-left],
      [.94,9.36,right]
    );

    B.box(M.paint,2,.14,left+right,
      0,9.45,(right-left)/2,{color:WHITE});

    B.flush(G,venueFlush(M));
    root.add(G);
  }

  buildLights(
    root,T,M,night,heightAt,
    trackGeo,trackMat,bridges
  );

  return {clearZones};
}
