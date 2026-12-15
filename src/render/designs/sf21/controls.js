// Rotary scales and legends share one sheet. Mount the label plane between
// the carbon plate and buttons, and the pointers just above the knob faces.
import * as T from 'three';

export function wheelLabels(wheel,own) {
  const sheet=document.createElement('canvas');
  sheet.width=1024;sheet.height=512;
  const g=sheet.getContext('2d');
  g.translate(512,256);g.scale(3200,3200);
  const stamp=(label,x,y,height,color='#faf8ee')=>{
    g.save(); g.translate(x,y); g.scale(.001,.001);
    g.font='bold '+height+'px Arial'; g.fillStyle=color;
    g.textAlign='center';g.textBaseline='middle';g.fillText(label,0,0);g.restore();
  };
  const paints=['#ffbe1b','#5adefe','#ff4930'];
  for(const s of [-1,1]) {
    const words=s<0 ? ['DRS','K1','RAD'] : ['PIT','K2','OK'];
    for(let i=0;i<3;i++) {
      const x=s*[.1,.104,.1][i],y=-.036+.028*i;
      g.strokeStyle='#c2c6ce';g.lineWidth=.00085;
      g.beginPath();g.arc(x,y,.0108,0,Math.PI*2);g.stroke();
      stamp(words[i],s*.079,y,7.8);
    }
  }
  for(let i=0;i<3;i++) {
    const x=.05*(i-1),y=x?.04:.046;
    g.save();g.translate(x,y);
    for(let j=0;j<12;j++) {
      g.beginPath();g.arc(0,0,.016,-1.79,-1.34);
      g.lineWidth=.0038;g.strokeStyle=paints[(i+Math.floor(j/4))%3];g.stroke();
      g.rotate(Math.PI/6);
    }
    g.restore();
    stamp(['SOC','STRAT','ENG'][i],x,y-.021,5.8);
  }
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  const geo=new T.PlaneGeometry(.32,.16);
  const face=new T.Mesh(geo,material);
  face.rotation.y=-Math.PI/2;face.position.x=-.0144;
  wheel.add(face);
  own.push(geo,map,material);
  const needle=new T.BoxGeometry(.002,.018,.004);
  const ivory=new T.MeshBasicMaterial({color:0xfff5de});
  own.push(needle,ivory);
  for(const s of [-1,0,1]) {
    const bar=new T.Mesh(needle,ivory);
    bar.rotation.x=s*1.08+.25;bar.position.set(-.0285,s?-.04:-.046,s*.05);
    wheel.add(bar);
  }
}
