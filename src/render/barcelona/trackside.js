import * as T from 'three';
import {site,canvas,local} from './kit.js';
import {verge, frame, offset} from '../../sim/barcelona/surface.js';
import {timing} from '../../sim/barcelona/layout.js';

const brands=[
  ['aramco','ocean'],['Globant ›','#151917'],['QATAR AIRWAYS','#662339'],
  ['LOUIS VUITTON','#271e1b'],['DHL','#ffcf16','#d71725'],
  ['MSC CRUISES','#121e39'],['TAG HEUER','#171c1b'],['Circuit de Barcelona','#cd0e24'],
  ['Heineken    0.0','#007538'],['PIRELLI','#ffd729','#d90b1a'],
];
function sponsor(s) {
  return s<211?0:s<645?1:s<1000?2:s<1350?3:s<1790?4:s<2040?5:s<2450?6:
    s<2675?6:s<2910?9:s<3260?3:s<3730?8:0;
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

// Faces are stretched directly between successive physics wall endpoints.
// Texture distance runs in metres rather than along the survey station.
export function trackside(group,kit,track) {
  const {beam,box,picture,label}=kit;
  const fence=weave(), ads=brands.map(b=>label(...b));
  for(const mat of ads) mat.map.wrapS=T.RepeatWrapping;
  const cement=new T.MeshLambertMaterial({color:0xbdbbb2});
  const cut=new T.MeshLambertMaterial({color:0x796f4d});
  const steel=new T.MeshLambertMaterial({color:0x828986});
  const dark=new T.MeshLambertMaterial({color:0x292b2a});
  const batches=new Map();
  function quad(mat,a,b,bottom,top,side,u,v) {
    let bucket=batches.get(mat);
    if(!bucket) batches.set(mat,bucket={pos:[],uv:[],idx:[]});
    const {pos,uv,idx}=bucket,k=pos.length/3;
    pos.push(a[0],a[1]+bottom,a[2], b[0],b[1]+bottom,b[2],
      a[0],a[1]+top,a[2], b[0],b[1]+top,b[2]);
    uv.push(-side*u,0,-side*v,0,-side*u,1,-side*v,1);
    if(side===1)idx.push(k,k+2,k+1,k+2,k+3,k+1);
    else idx.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  let distance=0;
  for(const {a,b,s,side,divider} of track.rails) {
    const pit=side===1 && !divider && s>=3500&&s<=4220;
    const concrete=divider||(s>3760&&s<4390)||pit||s>2450&&s<2650;
    const impact=!concrete && verge(s,side).gravel>verge(s,side).paved+.4;
    const tall=divider||s>3760&&s<4620||impact;
    const ad=ads[sponsor(s)];
    const len=Math.hypot(a[0]-b[0],a[2]-b[2]);
    const next=distance+len;
    const high=concrete?1.08:impact?1.15:.89;
    if(!divider)quad(cut,a,b,-12,-.08,side,0,1);
    quad(impact?dark:concrete?cement:steel,a,b,-.10,.13,side,0,1);
    const show=!pit && (divider||impact||concrete||s%247<184);
    if(show)quad(ad,a,b,.13,high,side,distance/6,next/6);
    else if(!concrete) {
      quad(dark,a,b,.13,high,side,0,1);
      for(let j=0;j<3;j++) {
        const y=.2+j*.25;
        beam([a[0],a[1]+y,a[2]],[b[0],b[1]+y,b[2]],.14,0x969c9b);
      }
    } else quad(cement,a,b,.13,high,side,0,1);
    const fenceTop=tall?4.7:3.25;
    if(!pit && (!divider || s<3800)) {
      quad(fence,a,b,high,fenceTop,side,distance/4,next/4);
      if(s%4===0 || len>3) {
        const f=frame(s), [x,,z]=offset(f,-side*.68);
        const top=[a[0],a[1]+fenceTop,a[2]];
        beam(a,top,.104,0x444c4f);
        beam(top,[a[0]+x-f.x,top[1]+.62,a[2]+z-f.z],.085,0x555b58);
      }
    }
    if(divider) {
      quad(cement,a,b,-.15,high,-side,0,1);
      beam([a[0],a[1]+high,a[2]],[b[0],b[1]+high,b[2]],.14,0xdcd7ca);
    }
    distance=next;
  }
  for(const [material,{pos,uv,idx}] of batches) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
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
    const p=site(s), l=verge(s,-1).wall+.35,r=s===4003?10.65:verge(s,1).wall+.35;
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
