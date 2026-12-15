import * as T from 'three';
import { canvasMap, PI, cos, sin, sides } from '../surfaces.js';
import { face } from '../cockpit/controls.js';
import { wheelLetters } from './markings.js';
import { gauntlets, shiftMechanism } from './gloves.js';

const caps = [
  [-110,70,'N','#bdfa15'], [110,70,'P','#ff2224'],
  [-89,63,'PC','#fafaff'], [89,63,'+1','#45baff'],
  [-70,54,'RADIO','#ff3925'], [70,54,'−10','#ffdd14'],
  [-118,46,'OK','#37a9ff'], [118,46,'K2','#ffcf0a'],
  [-70,21,'CHR','#f8f6ea'], [70,21,'OIL','#f8f6ea'],
];
const settings = ['RACE','BOX','FS2','FS4','FS6','PW','SLO','PSH','CHR','SC','WET','K1'];
const spectrum = ['#ec2823','#ec2823','#185fea','#185fea','#1cbd53','#1cbd53','#ffb010','#f7dc00','#f7dc00','#1f9ae5','#c73077','#ec2823'];
const dials = [[-41,-20,'BS',.64],[41,-20,'TRQ',-.39],[-57,-55,'SAT',-.8],[57,-55,'ENG',.51],[0,-64,'PHASE',-.19]];

// Stepped shoulders with two cutaways above the spokes. The display is
// integral with the face, unlike the fixed instrument pod in the GT cars.
export function sf21Wheel(k, wheel, hardware) {
  const {m,plate,box,rod,tube,add} = k;
  const {bolt,button} = hardware;
  const shift = shiftMechanism(k,wheel);
  const right = [[47,96],[71,92],[111,84],[121,81],[136,66],[145,47],[145,36],
    [138,28],[108,30],[100,36],[85,36],[81,29],[81,4],[90,-3],[128,-3],
    [133,-10],[129,-21],[94,-20],[83,-26],[76,-60],[70,-71],[54,-77],[18,-85]];
  const outline = [...right,...right.map(([x,y])=>[-x,y]).reverse()];
  plate(m.rubber,outline,-5,22,2.4);
  plate(m.mesh,outline,8,3.8,1);
  face(k,outline,11,({ctx,ring,label})=>{
    for(const [x,y,,ink] of caps) {
      ring(x,y,10.6,'#08090b',3.5);
      ring(x,y,11,ink,1.3);
    }
    for(const s of sides) {
      ring(s*92,46,5.4,'#111',1.8);
      label(s<0 ? 'DIF IN' : 'D MID',s*108,34,4.5);
      label(s<0 ? 'BB −' : 'BB +',s*71,-3,5.2);
    }
    const band=(x,y,r,w,main=false)=>{
      for(let i=0;i<12;i++) {
        const a=i*PI/6-PI/2;
        ctx.beginPath(); ctx.arc(x,-y,r,a-.24,a+.24);
        ctx.lineWidth=w; ctx.strokeStyle=spectrum[i]; ctx.stroke();
        ctx.save();
        ctx.translate(x+r*cos(a),-y+r*sin(a));ctx.rotate(a+PI/2+(i>3&&i<9 ? PI : 0));
        label(main ? settings[i] : i+1,0,0,main ? 3.35 : 4.2,i>=6&&i<=8 ? '#000000' : '#ffffff');
        ctx.restore();
      }
    };
    band(0,-21,20.3,7.6,true);
    for(const [x,y,name] of dials) {
      band(x,y,13.1,5);
      label(name,x,y+(y===-64?-17:16.8),4.8);
    }
    label('P',27,-52,5.1);label('S',27,-70,5.1);
    label('WET',-27,-52,4.9);
  });

  // One atlas for the raised, backlit pushbutton legends and the manettino.
  const map=canvasMap(1024,256,g=>{
    g.textAlign='center';g.textBaseline='middle';
    caps.forEach(([,,word],i)=>{
      g.fillStyle=i===1||i===4?'#ffffff':'#101214';
      g.font='900 '+(word.length===1 ? 94 : 67)+'px Arial';
      g.fillText(word,64+128*(i%5),65+128*Math.floor(i/5),115);
    });
    g.translate(640,0);g.scale(2.56,2.56);
    wheelLetters(g);
  });
  const ink=new T.MeshBasicMaterial({map,alphaTest:.37});
  const stamp=(i,x,y,z,size)=>{
    const geo=new T.PlaneGeometry(size,size), uv=geo.attributes.uv;
    const big=i===10;
    for(let j=0;j<uv.count;j++) uv.setXY(j,
      ((big ? 5 : i%5)+uv.getX(j)*(big ? 2 : 1))/8,
      big ? uv.getY(j) : (1-Math.floor(i/5)+uv.getY(j))/2);
    add(ink,geo.translate(x,y,z));
  };
  caps.forEach(([x,y,,c],i)=>{
    button(x,y,11,c);
    stamp(i,x,y,18.6,i<2 ? 12 : 11.6);
  });
  const yellow = new T.MeshStandardMaterial({color:0xffcd03,emissive:0xffcb04,emissiveIntensity:.42,roughness:.34});
  rod(m.black,[0,-21,11],[0,-21,15],16.5,16.3,36);
  rod(yellow,[0,-21,15],[0,-21,25],15.6,14.5,36);
  for(let i=0;i<12;i++) {
    const x=14.5*sin(i*PI/6), y=-21+14.5*cos(i*PI/6);
    rod(yellow,[x,y,15],[x,y,24],1.55,1.1,6);
  }
  stamp(10,0,-21,25.1,28);
  plate(m.red,[[-3,-9],[0,-3],[3,-9]],25.3,.7,0);
  for(const [x,y,,a] of dials) {
    rod(m.black,[x,y,11],[x,y,18],10.2,9.6,16);
    rod(m.rubber,[x,y,18],[x,y,20],9.6,8.7,16);
    const tab=[[-3.8,-7],[0,-9],[3.8,-7],[3,6],[0,10],[-3,6]];
    plate(m.mesh,tab.map(([u,v])=>[x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a)]),22,5,.8);
    box(m.light,[x-5*sin(a),y+5*cos(a),25.4],[1.9,7,.4],a);
  }
  for(const s of sides) {
    for(const [x,y] of [[65,81],[131,53],[70,4],[66,-35],[21,-44],[41,-73]]) bolt(s*x,y,11);
    rod(m.metal,[27*s,-61,11],[27*s,-61,15],5,4.6,6);
    rod(m.black,[27*s,-61,15],[27*s,-61,17],4,3);
    rod(m.metal,[27*s,-61,17],[27*s,-61+4*s,25],1.5,2.4);
    rod(m.black,[92*s,46,11],[92*s,46,14],5,4.5);
    rod(m.indicator,[92*s,46,14],[92*s,46,15],3.2,2.9);
    // Gold anodised knurled rollers, horizontal and vertical.
    for(const vertical of [true,false]) {
      const pt=(t,y,z)=>vertical ? [s*(77+y),-19+t,z] : [s*(111+t),24+y,z];
      rod(m.black,pt(-13,0,8),pt(13,0,8),6.6,6.6,16);
      rod(m.gold,pt(-10,0,12),pt(10,0,12),5.4,5.4,16);
      for(let i=-4;i<=4;i++) rod(m.metal,pt(i*2-.32,0,12),pt(i*2+.32,0,12),5.5,5.5,12);
    }
    const grip=[[120,51,-3],[133,39,-2],[136,15,1],[134,-19,0],[126,-53,-2],[118,-75,-3]];
    tube(m.rubber,grip.map(([x,y,z])=>[s*x,y,z]),15.4,false,32);
    rod(m.rubber,[118*s,-75,-3],[116*s,-80,-3],15.4,12.5,18);
    tube(m.black,[[s*134,-20,15],[s*125,-53,13],[s*118,-75,12]],1.2,false,12);
  }
  // Gold quick release on the steering shaft.
  rod(m.mesh,[0,0,-52],[0,0,-12],26,37,32);
  rod(m.gold,[0,0,-51],[0,0,-36],32,32,32);
  for(let i=0;i<12;i++) {
    const point=r=>[r*sin(i*PI/6),r*cos(i*PI/6),-43];
    rod(m.black,point(30),point(32.4),3.2,3.2,8);
  }
  gauntlets(k);
  return shift;
}
