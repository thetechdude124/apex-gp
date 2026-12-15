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
  g.scale(width/g.measureText(word).width,1); g.fillText(word,0,0); g.restore();
}
function shell(g) {
  const shell = new Path2D('M8 59 A42 44 0 1 1 92 59 L74 78 71 88 H29 L26 78 Z');
  g.lineWidth=8; g.strokeStyle=white; g.stroke(shell);
  g.lineWidth=5; g.strokeStyle='#c32218'; g.stroke(shell);
  g.fillStyle='#ffcb11'; g.fill(shell);
  g.fillStyle='#c32218';
  for (let i=-3;i<=3;i++) {
    const a=i*.41;
    g.beginPath(); g.moveTo(50+7*i,71);
    g.lineTo(50+40*Math.sin(a-.037),52-42*Math.cos(a-.037));
    g.lineTo(50+40*Math.sin(a+.037),52-42*Math.cos(a+.037)); g.fill();
  }
  g.fillRect(27,72,46,4);
}
export function horse(g) {
  g.fillStyle=black;
  g.fill(new Path2D('M31 35 L39 25 39 19 44 23 Q57 19 61 34 L56 30 62 40 57 38 Q55 49 64 53 Q73 57 76 43 L75 34 82 42 Q84 56 69 60 L66 68 61 72 68 81 62 82 54 72 58 65 48 63 43 70 50 78 46 82 36 71 45 55 40 47 26 47 23 58 18 58 21 43 37 39 26 37 22 46 18 46 22 33 44 39 46 30 42 29 35 38 Z'));
}
function shield(g) {
  const crest=new Path2D('M8 8 Q50 -2 92 8 L87 54 Q83 80 50 98 Q17 80 13 54 Z');
  g.fillStyle='#ffde18'; g.strokeStyle=black; g.lineWidth=4; g.fill(crest); g.stroke(crest);
  for(const [i,c] of ['#00854d',white,'#df2228'].entries()){
    g.strokeStyle=c; g.lineWidth=3;
    const y=11+i*3;g.beginPath();g.moveTo(11,y);g.quadraticCurveTo(50,y-9,89,y);g.stroke();
  }
  horse(g);
  lettering(g,'S F',50,82,31,12,'italic 900',black);
}
function wings(g,green=false) {
  g.fillStyle=green?'#31c12d':black;
  g.fill(new Path2D('M1 0 H17 L34 50 17 100 H1 L17 50 Z M21 0 H38 L56 31 57 0 H75 L91 50 75 100 H57 L56 69 38 100 H21 L38 50 Z M41 26 L49 50 41 74 55 58 H67 L69 77 78 50 69 23 67 42 H55 Z M79 0 H91 L100 50 91 100 H79 L95 50 Z'),'evenodd');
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
        g.scale(Math.min(96,value.length*48)/g.measureText(value).width,1);
        g.lineWidth=10;g.strokeStyle=black;g.strokeText(value,0,0);g.restore();
      }
      lettering(g,value,50,54,Math.min(96,value.length*48),124,'italic 900');
    }],
    [1,shell],[1,shield],[1,g=>wings(g,true)], [1,g=>wings(g)],
    [6,text('MISSION WINNOW',black,'italic 900')],
    [6,text('MISSION WINNOW',white,'italic 900')],
    [4,g=>{g.save();g.scale(.24,1);shell(g);g.restore();lettering(g,'V-Power',62,54,73,97,'italic 900');}],
    [4,text('RICHARD MILLE',white,'bold')],
    [2,g=>{g.fillStyle='#36201b'; g.strokeStyle='#ffbd22';g.lineWidth=5;
      const p=new Path2D('M8 12 Q43 0 92 12 V49 Q92 74 50 96 Q8 78 8 49 Z');g.fill(p);g.stroke(p);
      lettering(g,'ups',50,42,75,54,'bold','#ffbd22');}],
    [2,g=>{g.save();outline(g);g.translate(48,53);g.rotate(-.19);g.transform(1,0,-.22,1,0,0);
      g.font='bold italic 75px "Brush Script MT", "URW Chancery L", cursive';g.textAlign='center';
      g.fillStyle=white;g.fillText('Ray-Ban',0,0,95);g.restore();}],
    [6,text('brembo    NGK    Experis    MAHLE    SKF    VISTAJET',white,'bold')],
    [2,g=>{lettering(g,'kaspersky',50,15,92,32,'bold');
      g.fillStyle='#ffda29';g.fillRect(15,34,70,29);lettering(g,'PIRELLI',50,50,65,26,'italic 900','#dd1811');
      lettering(g,'MAHLE',50,85,84,29);}],
    [1,g=>{for(const [i,c] of ['#00854d',white,'#e52228'].entries()){
      g.fillStyle=c;g.fillRect(i*33,0,33,100);}
      g.fillStyle='#ffdc26';g.fillRect(0,28,100,45);
      lettering(g,'Ferrari',50,50,90,38,'bold',black);}],
    [1,g=>{g.fillStyle='#c91823';g.fillRect(0,0,100,100);
      g.strokeStyle=white;g.lineWidth=6;g.stroke(new Path2D('M15 20 L50 5 85 20 85 72 50 88 15 72 Z'));
      lettering(g,'R',50,49,44,61);}],
    [4,text('WEICHAI',white,'bold')], [4,text('kaspersky',white,'bold')],
    [4,text('MISSION',black,'italic 900')], [4,text('WINNOW',black,'italic 900')],
    [6,text('SCUDERIA FERRARI',white,'bold')],
  ];
}
const keys=['number','shell','shield','green','mark','mission','flap','fuel','mille','ups','ray','partners','nose','flag','riva','weich','kasp','upper','lower','team'];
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
    const material=moving===true ? vinyl.clone() : moving || vinyl;
    const [x,y,w,h]=tiles[key];
    const mesh=k.surface(material,n,m,point);
    const uv=mesh.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,(x+w*uv.getX(i))/width,1-(y+h*(1-uv.getY(i)))/height);
    return material;
  };
}

// Wrap the halo with a continuous carbon weave. The inside wall faces
// the driver's eye at v=.25 and rolls over the top at v=.5 for the TV pod.
export function haloFinish() {
  const map=canvasMap(2048,192,(g,w,h)=>{
    g.fillStyle='#15171b';g.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=4) for(let j=0;j<h;j+=4) {
      g.fillStyle=(i+j)%16<8 ? '#292b30':'#1c1f24';
      g.fillRect(i,j,4,3);
    }
    g.save();g.translate(881,106);g.scale(.32,.32);shell(g);g.restore();
    g.save();g.translate(979,104);g.scale(.9,.32);
    g.font='bold italic 92px "Brush Script MT",cursive';
    g.fillStyle=white;g.textAlign='center';g.fillText('Riva',50,79,88);
    g.strokeStyle=white;g.lineWidth=3;g.beginPath();g.moveTo(5,88);g.lineTo(98,80);g.stroke();g.restore();
    g.fillStyle='#101010';g.strokeStyle=white;g.lineWidth=1.5;
    g.beginPath();g.arc(1150,121,17,0,2*Math.PI);g.fill();g.stroke();
    lettering(g,'Estrella',1150,118,29,10,'bold');
    lettering(g,'Galicia',1150,127,26,8,'bold');
    lettering(g,'#WeRaceAsOne',667,117,155,19,'bold');
    lettering(g,'RICHARD MILLE',1381,117,152,18,'bold');
  });
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.14,
    side:T.DoubleSide,metalness:.18,roughness:.47});
}
