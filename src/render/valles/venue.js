import * as T from 'three';
import {canvas,site,local} from './kit.js';
import {verge,frame,offset} from '../../sim/valles/surface.js';

// Span, side, aisle depth in rows, elevation of the front row, roof and setback.
// The stadium bowl follows the outside of T12 rather than a straight bleacher.
const stands = [
  [3815,4095,-1,29,4,true,9], // Principal
  [4249,4376,-1,18,2,false,5], [4404,4530,-1,22,2,false,5], [4538,4641,-1,25,2,false,6],
  [22,47,-1,16,4,true,18], [106,134,1,17,6,true,6], [170,215,1,14,6,true,8],
  [631,794,1,13,4,false,13],[1018,1120,-1,10,4,false,11],
  [1203,1270,-1,11,2,true,6],[1432,1490,-1,15,3,false,6],
  [1510,1572,-1,14,3,false,7],[1793,1881,-1,20,3,false,7],
  [1930,2020,-1,15,4,true,8],[2100,2195,-1,9,4,false,9],
  [2596,2651,1,16,3,true,7],
  [2910,2970,-1,17,3,false,6],[2978,3108,-1,25,3,false,6],
  [3114,3202,-1,24,3,false,6],[3210,3256,-1,22,3,false,7],
  [3350,3412,-1,18,3,false,8],[3430,3484,-1,19,3,true,9],
];

function spectators(rng) {
  const cloth=['#24262c','#b42820','#dc5942','#ef4421','#f7efde','#deb845','#355689','#bdafa3','#71393a'];
  const map=canvas(1024,512,(ctx,w,h)=>{
    ctx.fillStyle='#6d6264';ctx.fillRect(0,0,w,h);
    for(let r=0;r<12;r++)for(let j=0;j<38;j++) {
      const x=14+j*27+(rng()-.5)*8,y=r*43+14+rng()*6;
      ctx.fillStyle='#332e2e';ctx.fillRect(x-12,y-6,24,34);
      ctx.fillStyle=rng()<.4?'#a55459':'#827064';ctx.fillRect(x-10,y,20,18);
      if(rng()<.08)continue;
      ctx.fillStyle=cloth[Math.floor(rng()*cloth.length)];
      ctx.beginPath();ctx.roundRect(x-11,y,22,26,8);ctx.fill();
      ctx.fillStyle=rng()<.7?'#d2a088':'#90634e';
      ctx.beginPath();ctx.arc(x,y-5,7,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=rng()<.62?'#453332':cloth[Math.floor(rng()*cloth.length)];
      ctx.fillRect(x-7,y-12,15,6);
    }
    ctx.fillStyle='#b7aba1';ctx.fillRect(0,0,35,h);
    for(let y=0;y<h;y+=19){ctx.fillStyle='#635b51';ctx.fillRect(0,y,35,6);}
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return new T.MeshLambertMaterial({map,side:T.DoubleSide});
}

function seating(kit,night) {
  const {box,beam,picture,rng}=kit, crowd=spectators(rng);
  if(!night) crowd.emissiveIntensity=.36; // (a crowd under a roof in daylight is in open shade, not in the dark)
  for(const [start,end,side,rows,h,roof,gap] of stands) {
    const count=start===22?3:Math.max(1,Math.round((end-start)/17)),main=start===3815;
    const step=(end-start)/count;
    for(let i=0;i<count;i++) {
      const s=start+step*(i+.5),wall=verge(s,side).wall;
      const p=site(s,side*(wall+gap));
      const span=(u)=>offset(frame(u),side*(verge(u,side).wall+gap));
      const a=span(s-step/2), b=span(s+step/2);
      p.yaw=Math.atan2(a[2]-b[2],b[0]-a[0]);
      p.x=(a[0]+b[0])*.5;p.z=(a[2]+b[2])*.5;
      const w=Math.hypot(a[0]-b[0],a[2]-b[2])+(main?0:2.4);
      const rise=rows*.42, depth=rows*.78, angle=Math.atan2(rise,depth);
      const roofY=h+rise+(main?7:4.5);
      box(p,0,h/2-3,side*depth*.5,w+.15,h+6,depth,0x958d81);
      box(p,0,h+rise/2,side*depth*.5,w,.65,Math.hypot(depth,rise),0x7b7772,-side*angle);
      for(let k=0;k<rows;k+=10) {
        const n=Math.min(10,rows-k),mid=k+n/2;
        picture(p,0,h+mid*.42+.57,side*mid*.78,w+.05,n*Math.hypot(.42,.78),
          crowd,side>0?Math.PI:0,angle-Math.PI/2);
        box(p,0,h+k*.42+.35,side*k*.78,w,.12,.17,0xc9beb0);
      }
      for(const x of [-w*.43,w*.43]) {
        box(p,x,h+rise/2-3,side*(depth-.3),.46,rise+6,.48,0x918777);
        beam(local(p,x,h-.25,0),local(p,x,h+rise+.3,side*depth),.096,0xdfdcd0);
        if(roof) {
          box(p,x,roofY*.5-2,side*depth,.42,roofY+4,.42,0x575c5d);
          beam(local(p,x,roofY-4,side*depth),local(p,x,roofY+.36,side*depth*.26),.21,0x575b5b);
          beam(local(p,x,roofY+.15,-side*2),local(p,x,roofY-.1,side*depth),.26,0xb1b6ad);
        }
      }
      if(main) {
        // Stepped, braced end cheeks and a continuous green roof edge.
        for(const x of [-w*.45,w*.45]) {
          for(let j=0;j<6;j++) {
            const t=(j+.5)/6;
            box(p,x,h+rise*t/2,side*depth*t,.38,rise*t,depth/6+.1,0x807f79);
          }
          beam(local(p,x,h-2,side*(depth-3)),local(p,x,roofY+.74,-side*1.6),.3,0x616b69);
          beam(local(p,x,h,side*depth),local(p,x,roofY+.3,side*4),.27,0x6b7373);
        }
        box(p,0,roofY+.32,-side*(depth*.08+4.35),w+.2,1,.4,0x396663);
        box(p,0,roofY-.26,-side*(depth*.08+3.91),w+.2,.34,.8,0x64958e);
        box(p,0,2.9,.27,w,1.95,.2,0x484f50);
        box(p,0,roofY-3.1,side*(depth-4),w,3.6,9,0x475457);
        box(p,0,roofY-4.7,side*(depth-5),w,.43,12,0xd2d0c8);
        box(p,0,roofY-2.35,side*(depth-8.65),w,.18,.15,0xc5d1d1);
      }
      const roofZ=depth*.42-1.6, roofPitch=.039;
      if(roof) {
        // Principal's green-tinted cantilever, swept down around the rear.
        box(p,0,roofY+.5,side*roofZ,w+.25,.48,depth+5.7,0x9aa6a3,side*roofPitch);
        box(p,0,roofY+.97,-side*(depth*.08+4.4),w+.26,.63,.38,main?0x477777:start===2596?0xbf1b22:0x604d46);
        box(p,0,roofY-.04,side*(depth+2),w+.26,.4,6,0x748783,side*.34);
      }
      if(rng()>.53) {
        box(p,0,h+rise+2.5,side*depth,.07,5,.07,0x999895);
        if(main)continue; // The Principal's gallery encloses the flag above the pole.
        const roofAtFlag=roofY+.5-(depth-roofZ)*Math.tan(roofPitch);
        for(let n=0;n<9;n++) {
          const y=h+rise+4.87-n*.18;
          // Omit only stripes entirely inside the sloping roof at the rear.
          if(roof && Math.abs(y-roofAtFlag)+.185/2+.018*Math.tan(roofPitch)<.48/2)continue;
          box(p,1.32,y,side*depth,2.64,.185,.036,n%2?0xc61c24:0xffc329);
        }
      }
    }
  }
}

// Sectional shutters and the illuminated clerestory use a single shared map.
function shutter() {
  const map=canvas(768,512,(c,w,h)=>{
    const panel=c.createLinearGradient(0,0,0,h);
    panel.addColorStop(0,'#fff');panel.addColorStop(.33,'#d2d4d4');panel.addColorStop(1,'#979b9f');
    c.fillStyle=panel;c.fillRect(0,0,w,h);
    for(let y=10;y<500;y+=82) {
      c.fillStyle='#606163';c.fillRect(0,y,w,3);
      c.fillStyle='#e2e1dd';c.fillRect(0,y+3,w,3);
    }
    for(let x=7;x<760;x+=126) {
      c.fillStyle='#e6e6e1';c.fillRect(x,14,121,74);
      c.fillStyle='#47535b';c.fillRect(x+5,19,111,64);
      c.fillStyle='#b8c0c2';c.fillRect(x+10,22,101,13);
    }
    c.strokeStyle='#727577';c.lineWidth=3;c.strokeRect(68,171,126,323);
    c.fillStyle='#272c30';c.fillRect(164,307,24,7);
    c.fillStyle='#f5f3ea';c.fillRect(0,500,w,12);
    c.transform(1,0,1,1,0,0);c.fillStyle='#c1252c';
    for(let x=-520;x<270;x+=39)c.fillRect(x,500,20,12);
  });
  return new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.42});
}

function paddock(kit,night) {
  const {box,beam,label,picture,led}=kit, p=site(3989,25);
  function panel(text,bg,fg,aspect,level) {
    const mat=label(text,bg,fg,aspect);
    mat.emissiveMap=mat.map;mat.emissive.set(0xffffff);mat.emissiveIntensity=level;
    return mat;
  }
  const span=320, step=span/49, door=shutter();
  // Recess the workshop behind the garage face. The service strip extends
  // beneath the balcony to the garage threshold.
  box(p,0,-1,17,span,10,21,0x838689);
  box(p,0,7.5,14,span,7,25,0x88908e);
  kit.litBox(p,0,-.55,3.18,span,.89,7.54,0xbcbab1);
  kit.litBox(p,0,4.15,3.18,span,.4,7.54,0xe1dfd7);
  for(let i=0;i<49;i++) {
    const x=-span/2+(i+.5)*step, accent=[0xb73127,0x196969,0xdb8322,0x294e82,0x353a41][Math.floor(i/5)%5];
    kit.litBox(p,x-step*.5,1.9,3.22,.22,4.5,7.16,0xc9c6b9);
    kit.litBox(p,x,4.17,0,step,.56,.87,accent);
    if(i%5===0 || i===48) {
      kit.litBox(p,x,1.74,.33,step-.2,4.4,.56,0x848a8d);
      picture(p,x,1.86,.02,step-.2,4.06,door,Math.PI);
    } else {
      // Back cabinets, a pair of wheeled tool chests and overhead strip lights.
      kit.litBox(p,x,2.21,5.95,step-.25,3.75,.9,0xd3d5d4);
      kit.litBox(p,x,2.38,5.46,step-.28,.71,.14,accent);
      for(const u of [-1,1]) {
        const dx=x+u*2.2;
        kit.litBox(p,dx,.64,1.68,1.39,1.34,1.47,0x373d47);
        kit.litBox(p,dx,1.35,1.68,1.44,.11,1.52,0xd5d4cb);
        for(let k=0;k<4;k++)kit.litBox(p,dx,.36+k*.25,.92,1.25,.19,.08,accent);
        kit.litBox(p,dx,2.28,5.28,1.63,1.44,.38,0x283039);
        led(p,dx,2.45,5.075,1.44,.59,.04,0x67879c);
        led(p,x+u*1.66,3.88,2.88,.23,.09,5.5);
      }
      kit.litBox(p,x,3.52,.15,step-.22,.71,.48,0xbcc1c1);
      kit.litBox(p,x,3.27,-.11,step-.26,.08,.06,0x535c60);
    }
    box(p,x,4.36,-1.66,step*.84,.14,.41,0x595d5b);
    led(p,x,4.28,-1.66,step*.81,.075,.34);
    box(p,x,6.33,.4,step-.08,2.9,1.2,0x414f55);
    box(p,x,9.7,.48,step-.08,2.4,1.25,0x36454c);
    if(night) {
      led(p,x,4.69,-3.68,step*.84,.095,.08);
      if(i%4!==2)led(p,x,6.4,-.22,step*.84,1.81,.032,i%3?0xbbac92:0x8499ab);
      if(i%7<3)led(p,x,9.66,-.19,step*.81,1.78,.03,0x968e7b);
    }
    for(const xx of [-step*.47,0])
      box(p,x+xx,7.8,-.26,.12,6.31,.14,0xc5c8bf);
  }
  for(const y of [4.61,8.06,11.1]) {
    box(p,0,y,11,span+.6,.34,29,0xe2dfd4);
    box(p,0,y+.3,-3.55,span,.65,.23,0xcac9c3);
    box(p,0,y+.83,-3.39,span,.06,.14,0x969991);
    for(let j=-158;j<=158;j+=3.7) {
      // The red tower encloses the lower two railings at this point.
      if(y<11 && Math.abs(j-135)<2.8)continue;
      box(p,j,y+.6,-3.42,.054,.65,.068,0x6d7475);
    }
  }
  for(let i=0;i<6;i++) {
    const x=(i-2.5)*49;
    box(p,x,11.95,10,45,1.9,24,0x515756);
    box(p,x,13,10,46,.55,28,0xe8e6db);
    for(let j=0;j<5;j++)box(p,x,13.42,1+j*4.5,39,.34,3.6,0x3a4650,.13);
    for(const xx of [-22,22])beam(local(p,x+xx,10.54,0),local(p,x+xx,12.76,-3.9),.21,0xdddccf);
  }
  for(let i=0;i<49;i++){
    const x=-span/2+(i+.5)*step;
    const sign=panel(String(i).padStart(2,'0'),'#222830','#fff',2,.82);
    picture(p,x,4.98,-3.68,1.06,.5,sign,Math.PI);
    if(i===0)continue; // Both window trims are inside race control.
    box(p,x,6.9,-.24,step-.35,.072,.11,0xa9b5bc);
    box(p,x,10,-.24,step-.35,.075,.11,0xa9b5bc);
  }
  const title=panel('Copper Loom Circuit','#c31320','#fff',10,night ? .41 : .08);
  for(const x of [-109,-20,70,137])picture(p,x,8.1,-3.7,48,1.71,title,Math.PI);
  // Race control wraps around the near end of the pits.
  for(let n=0;n<4;n++) {
    box(p,-158,5.7+n*3.2,10,19,2.9,24,0x466069);
    box(p,-158,7.2+n*3.2,10,21,.44,26,0xe9e6de);
  }
  box(p,-167,7.75,4,4,18,7,0xad2730);
  picture(p,-169.1,11.8,10,18,3.35,panel('COPPER LOOM','#b22026','#fff',5,.43),-Math.PI/2);
  box(p,135,7.95,-3.1,5.8,6.7,2,0xc92129);
  // Timing pylon by the far end.
  const mast=site(4194,21.4);
  box(mast,0,14,0,3.2,30,3.4,0x3a3644);
  for(let i=0;i<20;i++) {
    const number=[81,4,1,16,63,44,12,14,55,23,22,6,10,27,18,5,30,31,87,43][i];
    const display=panel(String(i+1).padStart(2,'0')+'   '+number,'#14171b','#ffb979',3,night ? 1.3 : .24);
    picture(mast,-1.62,25-i*1.17,0,3.16,1.1,display,-Math.PI/2);
  }
  box(mast,0,30,0,4,6.3,6.4,0x23202d);
  picture(mast,-2.02,30,0,6.39,6.24,panel('GP','#a8182e','#fff',1,night ? .91 : .1),-Math.PI/2);
  for(let j=0;j<9;j++) {
    const q=site(3740+j*47,74);
    box(q,0,1,0,37,9,19,0xb4b1a9);
    box(q,0,4,0,38,2.7,20,0x52626a);
    box(q,0,6,0,39,.8,21,0xe8e6df);
  }
}

function rooftop(kit) {
  const {box,beam,picture,label}=kit;
  const p=site(2553,0);
  // The long red-glazed hospitality bridge joining the paddock to the stadium.
  box(p,0,8.85,2,18.5,1.1,72,0xeeece5);
  box(p,0,10.85,2,16.2,3.3,70,0x455457);
  box(p,0,12.66,2,19,.73,73,0xc71a2a);
  box(p,0,9.39,2,19,.59,73,0xc91f2f);
  for(let i=-32;i<=35;i+=2.4)box(p,0,10.9,i,16.5,3.3,.095,0xaab5b7);
  for(const side of [-1,1]){
    box(p,1,3,side*21,11,11,6.6,0xe7e6df);
    for(const x of [-7,7]) {
      beam(local(p,x,-2,side*18),local(p,x,8.55,side*12),.75,0xddddda);
      beam(local(p,x,-2,side*18),local(p,x,8.55,side*25),.75,0xddddda);
    }
    box(p,0,3.65,side*26,19,8.7,13,0xb5b8b6);
    box(p,0,5.6,side*26,19.5,2.5,13.5,0x3e4849);
  }
  picture(p,-9.55,12.55,0,35,1.42,label('Copper Loom Circuit','#c71426','#fff',12),-Math.PI/2);
}

export function venue(kit,night) {
  seating(kit,night);paddock(kit,night);rooftop(kit);
  const {box,beam,picture,label}=kit;
  for(let i=0;i<17;i++) {
    const s=3609+i*6,p=site(s,-verge(s,-1).wall-2);
    box(p,0,4.6,0,.087,11,.087,0xc0c6cb);
    for(let j=0;j<9;j++)
      box(p,1.1,9.7-j*.147,0,2.2,.15,.04,j%2?0xbc151d:0xffbc24);
  }
  for(const [s,side,gap=6] of [[48,-1],[232,1],[850,1],[1240,1],[1715,1],[2061,1],[2680,1],[2955,1],[3305,-1],[3720,1,16]]) {
    const p=site(s,side*(verge(s,side).wall+gap));
    for(const x of [-4,4])box(p,x,1,0,.48,13,.66,0x666462);
    box(p,0,7.3,0,16,9.5,1,0x26272b);
    for(let j=0;j<5;j++) box(p,0,3.5+1.85*j,side*.62,16,.16,.23,0x49484c);
    picture(p,0,7.3,-side*.51,15,8.5,label('CIRCUIT','#7c1527','#fff',2),side>0?Math.PI:0);
  }
  if(night)return;
  for(const [s,side,gap=10] of [[100,-1],[680,1],[1306,1],[1847,-1],[2210,1],[2678,1],[3122,1],[3390,-1],[3730,-1],[4250,1,2]]) {
    const p=site(s,side*(verge(s,side).wall+gap));
    beam(local(p,0,-4,0),local(p,0,21,0),.31,0x989892);
    box(p,0,20.7,0,3.3,1.6,.45,0x636769);
    for(let j=-2;j<=2;j++)box(p,j*.65,20.7,-side*.28,.54,1.35,.12,0xe3e4dc);
  }
}
