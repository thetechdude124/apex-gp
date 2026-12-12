import * as T from 'three';
import {canvas,site,local} from './kit.js';
import {verge,frame,offset} from '../../sim/barcelona/surface.js';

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

function seating(kit) {
  const {box,beam,picture,rng}=kit, crowd=spectators(rng);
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

function paddock(kit) {
  const {box,beam,label,picture}=kit, p=site(3989,25);
  // 49 numbered garage bays, six roof modules, hospitality and two glazed
  // galleries. The pit speed lines are at the two ends of the garage block.
  const span=320, step=span/49;
  box(p,0,-1,14,span,10,27,0x555552);
  box(p,0,7.5,14,span,7,25,0x88908e);
  for(let i=0;i<49;i++) {
    const x=-span/2+(i+.5)*step;
    box(p,x,1.8,.33,step-.2,4.4,.56,0x252932);
    box(p,x-step*.5,1.9,.26,.22,4.5,.96,0xc9c6b9);
    box(p,x,4.17,0,step,.56,.87,[0xb73127,0x286d76,0xdd7c20,0x294e82,0xddd5c7][Math.floor(i/5)%5]);
    box(p,x,6.33,.4,step-.08,2.9,1.2,0x414f55);
    box(p,x,9.7,.48,step-.08,2.4,1.25,0x36454c);
    for(const xx of [-step*.47,0])
      box(p,x+xx,7.8,-.26,.12,6.31,.14,0xc5c8bf);
    if(i%2===0 && i>0 && i<48) {
      // Leave both control posts visible from the fast lane.
      for(const u of [-4.5,4.5]) box(p,x+u,1.56,-14.15,.12,3.18,.14,0xbcbcbc);
      box(p,x,3.14,-14.1,step*1.76,.12,2.45,0xe2e2e0);
      box(p,x,1.28,-14.1,step*1.54,1.4,1.35,0x45484b);
      box(p,x,1.97,-13.42,step*1.54,.12,.09,0xb7bbc0);
    }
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
    picture(p,x,4.16,-.47,1.15,.45,label(String(i).padStart(2,'0'),'#282e35','#fff',2),Math.PI);
    if(i===0)continue; // Both window trims are inside race control.
    box(p,x,6.9,-.24,step-.35,.072,.11,0xa9b5bc);
    box(p,x,10,-.24,step-.35,.075,.11,0xa9b5bc);
  }
  const title=label('Circuit de Barcelona-Catalunya','#c31320','#fff',10);
  for(const x of [-109,-20,70,137])picture(p,x,8.1,-3.7,48,1.71,title,Math.PI);
  // Race control wraps around the near end of the pits.
  for(let n=0;n<4;n++) {
    box(p,-158,5.7+n*3.2,10,19,2.9,24,0x466069);
    box(p,-158,7.2+n*3.2,10,21,.44,26,0xe9e6de);
  }
  box(p,-167,7.75,4,4,18,7,0xad2730);
  picture(p,-169.1,11.8,10,18,3.35,label('BARCELONA','#b22026'),-Math.PI/2);
  box(p,135,5.3,-3.1,5.8,12,2,0xc92129);
  // Timing pylon by the far end.
  const mast=site(4194,21.4);
  box(mast,0,14,0,3.2,30,3.4,0x3a3644);
  for(let i=0;i<20;i++) {
    picture(mast,-1.62,25-i*1.17,0,3.16,1.1,label(String(i+1).padStart(2,'0')+'   '+[81,4,1,16,63,44,12,14,55,23,22,6,10,27,18,5,30,31,87,43][i],'#221d2a','#ffb979',3),-Math.PI/2);
  }
  box(mast,0,30,0,4,6.3,6.4,0x23202d);
  picture(mast,-2.02,30,0,6.39,6.24,label('GP','#a8182e','#fff',1),-Math.PI/2);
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
  picture(p,-9.55,12.55,0,35,1.42,label('Circuit de Barcelona-Catalunya','#c71426','#fff',12),-Math.PI/2);
}

export function venue(kit) {
  seating(kit);paddock(kit);rooftop(kit);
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
    picture(p,0,7.3,-side*.51,15,8.5,label('CATALUNYA','#7c1527','#fff',2),side>0?Math.PI:0);
  }
  for(const [s,side,gap=10] of [[100,-1],[680,1],[1306,1],[1847,-1],[2210,1],[2678,1],[3122,1],[3390,-1],[3730,-1],[4250,1,2]]) {
    const p=site(s,side*(verge(s,side).wall+gap));
    beam(local(p,0,-4,0),local(p,0,21,0),.31,0x989892);
    box(p,0,20.7,0,3.3,1.6,.45,0x636769);
    for(let j=-2;j<=2;j++)box(p,j*.65,20.7,-side*.28,.54,1.35,.12,0xe3e4dc);
  }
}
