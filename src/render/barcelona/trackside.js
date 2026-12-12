import * as T from 'three';
import {site,canvas} from './kit.js';
import {verge, frame, offset, pitDivider, pitTrackFace} from '../../sim/barcelona/surface.js';
import {timing} from '../../sim/barcelona/layout.js';

const brands=[
  ['aramco','ocean'],['Globant ›','#151917'],['QATAR AIRWAYS','#662339'],
  ['LOUIS VUITTON','#271e1b'],['DHL','#ffcf16','#d71725'],
  ['MSC CRUISES','#121e39'],['TAG HEUER','#171c1b'],
  ['Heineken    0.0','#007538'],['PIRELLI','#ffd729','#d90b1a'],
];
function sponsor(s) {
  return s<211?0:s<645?1:s<1000?2:s<1350?3:s<1790?4:s<2040?5:
    s<2675?6:s<2910?8:s<3260?3:s<3730?7:0;
}

function weave() {
  const tex=canvas(512,512,(c,w,h)=>{
    c.strokeStyle='#3d4041'; c.lineWidth=1.3;
    c.beginPath();
    for(let i=0;i<=512;i+=16) {
      c.moveTo(i,0);c.lineTo(i,h); c.moveTo(0,i);c.lineTo(w,i);
    }
    c.stroke();
    c.fillStyle='#393c3a';[2,224,454].forEach(y=>c.fillRect(0,y,w,3));
  });
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  return new T.MeshLambertMaterial({map:tex,side:T.DoubleSide,transparent:true,depthWrite:false});
}

function pitConcrete() {
  const map=canvas(1024,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#e5e4df');g.addColorStop(.12,'#cacac6');
    g.addColorStop(.72,'#b5b6b4');g.addColorStop(1,'#868a8b');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.fillStyle='#737778';c.fillRect(0,0,4,h);
    c.fillStyle='#e1e1da';c.fillRect(4,0,3,h);
    c.fillStyle='#606363';
    for(const x of [54,w-54])for(const y of [56,193]) {
      c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill();
    }
    c.fillStyle='#45484a';c.fillRect(482,25,60,23);
    c.fillStyle='#f0bc42';c.fillRect(485,28,54,17);
  });
  map.wrapS=T.RepeatWrapping;
  return new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.16});
}

// Faces are stretched directly between successive physics wall endpoints.
// Texture distance runs in metres rather than along the survey station.
export function trackside(group,kit,track) {
  const {beam,box,picture,label}=kit;
  const fence=weave(), parapet=pitConcrete(), ads=brands.map(b=>label(...b));
  for(const mat of ads) mat.map.wrapS=T.RepeatWrapping;
  const cement=new T.MeshLambertMaterial({color:0xbdbbb2});
  const cut=new T.MeshLambertMaterial({color:0x796f4d});
  const steel=new T.MeshLambertMaterial({color:0x828986});
  const dark=new T.MeshLambertMaterial({color:0x292b2a});
  const batches=new Map();
  function quad(mat,a,b,bottom,top,side,u,v,c=a,d=b) {
    let bucket=batches.get(mat);
    if(!bucket) batches.set(mat,bucket={pos:[],uv:[],idx:[]});
    const {pos,uv,idx}=bucket,k=pos.length/3;
    pos.push(a[0],a[1]+bottom,a[2], b[0],b[1]+bottom,b[2],
      c[0],c[1]+top,c[2], d[0],d[1]+top,d[2]);
    if(mat.map)uv.push(-side*u,0,-side*v,0,-side*u,1,-side*v,1);
    if(side===1)idx.push(k,k+2,k+1,k+2,k+3,k+1);
    else idx.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  let distance=0;
  for(const rail of track.rails) {
    const {s,side,divider}=rail;
    let {a,b}=rail;
    const garage=side===1 && !divider && s>=3828 && s<4150;
    const concrete=divider||(s>3760&&s<4390)||(side===1&&s>=3420&&s<3820)||s>2450&&s<2650;
    const impact=!concrete && verge(s,side).gravel>verge(s,side).paved+.4;
    const tall=divider||s>3760&&s<4620||impact;
    const ad=ads[sponsor(s)];
    const len=Math.hypot(a[0]-b[0],a[2]-b[2]);
    const next=distance+len;
    const high=concrete?1.08:impact?1.15:.89;
    // The garage threshold is flush with the working apron. A low wall
    // across these bays would hide the shutters and the lower cabinets.
    if(garage) {
      quad(cut,a,b,-12,0,side,0,1);
      continue;
    }
    if(divider) {
      // Separate the two faces and close the top. Coplanar advertising
      // and concrete used to flicker when viewed from inside the lane.
      const end=Math.min(s+2,timing.pit.tail), w=timing.pit.wallHalf;
      const edge=(u,d)=>offset(frame(u),pitDivider(u)+d);
      a=offset(frame(s),pitTrackFace(s)); b=offset(frame(end),pitTrackFace(end));
      const c=edge(s,w), d=edge(end,w);
      quad(parapet,c,d,-.15,high,-side,s/4,end/4);
      quad(cement,a,b,high,high,side,0,1,c,d);
      const lift=(p,y)=>[p[0],p[1]+y,p[2]];
      beam(lift(c,high),lift(d,high),.105,0xdeddd5);
      beam(lift(a,4.7),lift(b,4.7),.075,0x636971);
      if(end===timing.pit.tail)beam(b,lift(b,4.7),.12,0x444c4f);
    } else quad(cut,a,b,-12,-.08,side,0,1);
    quad(impact?dark:concrete?cement:steel,a,b,-.10,.13,side,0,1);
    const show=divider||impact||concrete||s%247<184;
    if(show)quad(ad,a,b,.13,high,side,distance/6,next/6);
    else if(!concrete) {
      quad(dark,a,b,.13,high,side,0,1);
      for(let j=0;j<3;j++) {
        const y=.2+j*.25;
        beam([a[0],a[1]+y,a[2]],[b[0],b[1]+y,b[2]],.14,0x969c9b);
      }
    } else quad(cement,a,b,.13,high,side,0,1);
    const fenceTop=tall?4.7:3.25;
    quad(fence,a,b,high,fenceTop,side,distance/4,next/4);
    if(s%4===0 || len>3) {
      const f=frame(s), [x,,z]=offset(f,-side*.68);
      const top=[a[0],a[1]+fenceTop,a[2]];
      beam(a,top,.104,0x444c4f);
      beam(top,[a[0]+x-f.x,top[1]+.62,a[2]+z-f.z],.085,0x555b58);
    }
    distance=next;
  }
  for(const [material,{pos,uv,idx}] of batches) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    if(material.map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,material);
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  for(const [end,side] of [[4657,-1],[854,-1],[1275,1],[1707,1],[2018,-1],[2659,1]]) {
    for(const m of [150,100,50]) {
      const s=end-m;
      const p=site(s,(verge(s,side).wall-.75)*side);
      box(p,0,1.2,0,.13,1.3,1.55,0xecebe3);
      picture(p,-.07,1.2,0,1.46,1.18,label(String(m),'#f5f4ed','#111',1.4),-Math.PI/2);
      box(p,0,.26,0,.09,.62,.16,0x4a5052);
    }
  }
  for(const zone of timing.drs) {
    const p=site(zone.start,-verge(zone.start,-1).wall+.95);
    picture(p,0,1.18,0,1.7,1.18,label('DRS','#fff','#161b1e',1.5),-Math.PI/2);
  }
  for(const [s,b] of [[823,2],[1501,4],[1930,5],[2553,6],[4003,0]]) {
    const p=site(s), l=verge(s,-1).wall+.35,r=s===4003?9.2:verge(s,1).wall+.35;
    const w=l+r,center=(r-l)/2;
    for(const z of [-l,r])box(p,0,2,z,.68,12,.68,0x5a5b5e);
    box(p,0,7.05,center,2.2,2.05,w+.9,0x373a3b);
    const panels=s===4003?1:Math.max(1,Math.round(w/17));
    for(let i=0;i<panels;i++)picture(p,-1.11,7.05,-l+(i+.5)*w/panels,w/panels,2.05,ads[b],-Math.PI/2);
    if(s===4003) {
      box(p,0,5.53,2.6,.55,1.25,4.4,0x1a1c1f);
      for(let i=0;i<5;i++) for(let j=0;j<2;j++)
        box(p,-.3,5.25+j*.49,1+i*.79,.13,.36,.36,j?0x591311:0x2e0808);
    }
  }
  // Race status light panels, service openings and marshals' posts.
  for(const s of [40,187,350,556,805,1003,1206,1450,1724,1850,2005,2220,2460,2670,2850,3030,3220,3471,3660,4186,4465]) {
    const side=(s%3===0)?1:-1;
    const p=site(s,side*(verge(s,side).wall+.6));
    box(p,0,1.9,0,.14,6,.14,0x646965);
    box(p,0,3.9,-side*1.2,.16,1.27,1.62,0x25292a);
    box(p,0,4.6,-side*.9,.12,.12,2.4,0xa5a59d);
    box(p,4,1.2,side*1.4,3.7,4,2.2,0xd4d3bf);
    box(p,4,2.27,side*.25,3.2,1.31,.25,0x454c51);
    box(p,4,3.3,side*1.4,4,.24,3.5,0xb6332c);
    for(const u of [3.4,4.2]) box(p,u,1.98,side*.12,.42,.66,.29,0xff6814);
  }
}
