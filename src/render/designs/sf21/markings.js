// One masked atlas per car. Patches are parameterised on the actual skin so
// they follow its curvature from either side and at the lighter tessellations.
import * as T from 'three';
import {canvasMap} from '../surfaces.js';

const white='#fffaf2', black='#131219';
function lettering(g,word,x,y,width,h,font='900',ink=white) {
  g.fillStyle=ink;
  g.font=font+' '+h+'px Arial, sans-serif';
  g.textAlign='center'; g.textBaseline='middle';
  g.save(); g.translate(x,y);
  g.scale(width/(g.measureText(word).width||width),1); g.fillText(word,0,0); g.restore();
}
export function wheelLetters(g) {
  lettering(g,'GP',50,50,80,60);
}
function designs(number,outlined) {
  // The custom paint beneath a transfer can be any colour. A narrow
  // contrast keyline keeps the digits legible even on a white fin.
  const outline=(g,ink=white)=>{
    if(!outlined) return;
    g.shadowColor=ink===white?'#100e19':'#fffaf2';g.shadowBlur=6;
  };
  const text=(word,ink,font)=>g=>{outline(g,ink);lettering(g,word,50,53,97,113,font,ink);};
  return [
    [2,g=>{
      const value=String(number);
      if(outlined) {
        g.save();g.font='italic 900 124px Arial, sans-serif';
        g.textAlign='center';g.textBaseline='middle';g.translate(50,54);
        g.scale(Math.min(96,value.length*48)/(g.measureText(value).width||1),1);
        g.lineWidth=10;g.strokeStyle=black;g.strokeText(value,0,0);g.restore();
      }
      lettering(g,value,50,54,Math.min(96,value.length*48),124,'italic 900');
    }],
    [5,text('REDSHIFT',white,'bold')],
  ];
}
const keys=['number','flap'];
export function markings(k) {
  if (k.low || k.clay) return ()=>{};
  const tiles={}, width=2048, height=1024;
  const map=canvasMap(width,height,g=>{
    designs(k.number,k.teamPaint).forEach(([aspect,draw],i)=>{
      const w=aspect>=4?496:aspect===2?380:210,h=aspect>=4?118:186;
      const x=512*(i%4)+(512-w)/2, y=204*Math.floor(i/4)+(204-h)/2;
      tiles[keys[i]]=[x,y,w,h];
      g.save();g.translate(x,y);g.scale(w/100,h/100);
      g.beginPath();g.rect(0,0,100,100);g.clip();draw(g);g.restore();
    });
  });
  const vinyl=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.48,metalness:.05,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3});
  return (key,point,n=18,m=8,moving=false)=>{
    if(!tiles[key]) return;
    const material=moving===true ? vinyl.clone() : moving || vinyl;
    const [x,y,w,h]=tiles[key];
    const mesh=k.surface(material,n,m,point);
    const uv=mesh.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,(x+w*uv.getX(i))/width,1-(y+h*(1-uv.getY(i)))/height);
    return material;
  };
}
