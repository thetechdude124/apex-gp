import * as T from 'three';
import { canvasMap } from '../surfaces.js';

// Both articulated arms share one tapered sleeve and fabric map. Concentric
// folds compress near the elbow and under the glove's extended gauntlet.
export function sleeve(k,team) {
  const profile = [[.046,0],[.048,.06],[.044,.115],[.046,.14],[.043,.17],
    [.041,.27],[.042,.30],[.040,.33],[.038,.54],[.037,.68],[.039,.70],
    [.037,.73],[.038,.77],[.040,.78],[.039,.82],[.036,.94],[.035,1]];
  const geometry = new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),k.count(24));
  const uv = geometry.attributes.uv;
  for(let i=0; i<uv.count; i++) uv.setY(i,profile[i%profile.length][1]);
  const map = canvasMap(384,512,(g,w,h)=>{
    g.fillStyle=team.color;
    g.fillRect(0,0,w,h);
    g.fillStyle='#0005';
    g.fillRect(0,0,w,h);
    const stripe=(y,height,ink)=>{
      g.fillStyle=ink;
      g.fillRect(0,y,w,height);
    };
    const white='#f0f2f8', trim=team.color2 || white;
    for(let i=0; i<4; i++) {
      g.save();
      g.translate(i*w/4,0);
      g.strokeStyle='#090f2066';
      g.lineWidth=3;
      g.beginPath();
      g.moveTo(0,h);
      g.lineTo(0,307);
      g.lineTo(49,195);
      g.lineTo(49,95);
      g.stroke();
      g.lineWidth=1;
      g.setLineDash([6,4]);
      g.strokeStyle='#e8f2ff97';
      g.stroke();
      g.restore();
    }
    for(let y=354;y<h;y+=44) {
      stripe(y,4,'#080d1a70');
      stripe(y+4,2,'#f0f4ff4a');
    }
    stripe(0,118,'#171a21');
    stripe(95,9,trim);
    stripe(112,6,white);
    stripe(154,26,trim);
    stripe(187,6,white);
    stripe(301,5,white);
    for(let i=0;i<w;i+=10) for(const y of [24,83,204,291]) {
      g.fillStyle='#ffffff9c'; g.fillRect(i,y,5,2);
    }
    g.textAlign='center';
    g.font='italic 900 38px Arial';
    for(let i=0;i<3;i++) {
      g.fillStyle=white;
      g.fillText('GP',64+i*128,70);
    }
    for(let y=0;y<h;y+=4) for(let x=y%8;x<w;x+=6) {
      g.fillStyle='#0002'; g.fillRect(x,y,2,2);
    }
  });
  const material=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.15,roughness:.87});
  // Continue the quilted part of the suit over the upper arm, without
  // repeating the wrist markings at the elbow.
  const upper=new T.CylinderGeometry(.044,.05,1,k.count(24)).translate(0,.5,0);
  const elbow=new T.SphereGeometry(.037,k.count(24),k.count(16));
  for(const piece of [upper,elbow]) {
    const uv=piece.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setY(i,uv.getY(i)*.31);
  }
  for (const item of [geometry,material,upper,elbow]) k.own.add(item);
  return {geometry,material,upper,elbow};
}
