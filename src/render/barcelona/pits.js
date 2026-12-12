import * as T from 'three';
import { timing } from '../../sim/barcelona/layout.js';
import { offset, frame, pitDivider, pitLane, verge } from '../../sim/barcelona/surface.js';
import { canvas, local, site } from './kit.js';

const pit=timing.pit, upstream=-Math.PI/2;
const steel=0x899197, charcoal=0x20252a, white=0xe8e7df;

// Retroreflective faces stay readable in the shadow of the control tower.
function face(w,h,draw) {
  return new T.MeshBasicMaterial({map:canvas(w,h,draw),toneMapped:false});
}

function speedBoard(speed,end=false) {
  return face(384,384,(c,w,h)=>{
    c.fillStyle='#eee';
    c.fillRect(0,0,w,h);
    c.lineWidth=35;
    c.strokeStyle=end?'#afb2b4':'#e21a28';
    c.beginPath();c.arc(192,192,158,0,Math.PI*2);c.stroke();
    c.font='900 190px Arial, sans-serif';
    c.fillStyle=end?'#90959b':'#101116';c.textAlign='center';
    c.fillText(speed,192,258,255);
    if(end) {
      c.translate(192,192);c.rotate(-Math.PI/4);
      c.fillStyle='#20242a';
      for(let i=-2;i<=2;i++)c.fillRect(-169,i*22-6,338,12);
    }
  });
}

function signs(kit,speed) {
  const {box,led,beam,picture,label}=kit;
  const entry=face(1024,256,(c,w,h)=>{
    c.fillStyle='#124588';c.fillRect(0,0,w,h);
    c.strokeStyle='#fff';c.lineWidth=6;
    c.strokeRect(10,10,w-20,h-20);
    c.fillStyle='#fff';
    c.font='900 144px Arial, sans-serif';c.fillText('PIT ENTRY',46,179,704);
    c.lineWidth=32;c.lineJoin='miter';c.beginPath();
    c.moveTo(879,53);c.lineTo(879,187);
    c.moveTo(803,116);c.lineTo(879,192);c.lineTo(955,116);c.stroke();
  });
  // Cantilever the board over the dashed peel-off, keeping its foot behind the fence.
  const p=site(pit.split,pitLane(pit.split)+.55);
  const support=verge(pit.split,1).wall-pitLane(pit.split);
  box(p,0,2.25,support,.42,8.6,.42,steel);
  for(const y of [5.22,6.33])box(p,0,y,(support-3)/2,.31,.18,support+3,steel);
  for(let z=-3;z<support;z+=1.5)
    beam(local(p,0,5.22,z),local(p,0,6.33,Math.min(z+1.5,support)),.12,steel);
  beam(local(p,0,2.5,support),local(p,0,5.22,support-4),.25,steel);
  box(p,-.27,5.78,0,.22,1.88,7.22,charcoal);
  picture(p,-.39,5.78,0,7.1,1.78,entry,upstream);
  led(p,-.4,6.7,0,.12,.055,7.1);

  // A second indication on the approach, visible before turning off.
  const advance=site(pit.split-25,verge(pit.split-25,1).wall-.3);
  const turn=face(768,192,(c,w,h)=>{
    c.fillStyle='#124588';c.fillRect(0,0,w,h);
    c.strokeStyle=c.fillStyle='#fff';c.lineWidth=6;c.strokeRect(9,9,w-18,h-18);
    c.font='900 123px Arial, sans-serif';c.fillText('PITS',55,141,322);
    c.font='bold 103px Arial, sans-serif';c.fillText('25 m',423,139,288);
  });
  box(advance,0,2,0,.18,5,.18,steel);
  box(advance,0,3.9,0,.2,1.44,5.5,charcoal);
  picture(advance,-.11,3.9,0,5.4,1.35,turn,upstream);

  // The splitter and wall end have depth even when viewed along the barrier.
  for(const s of [pit.nose,pit.tail]) {
    const q=site(s,pitDivider(s));
    const direction=s===pit.nose?1:-1;
    for(let j=0;j<4;j++)box(q,direction*(.24+j*.48),.55,0,.47,1.13,.88,j%2?charcoal:0xffac18);
    box(q,direction*.96,1.12,0,1.92,.09,.9,white);
    if(s===pit.nose) {
      box(q,-.02,.57,0,.09,1.15,.88,0xf9ad13);
      for(const side of [-1,1])for(const y of [.28,.74])
        box(q,-.07,y,side*.21,.02,.17,.51,charcoal,side*.6);
    }
  }

  for(const metres of [150,100,50]) {
    const s=pit.limit-metres, q=site(s,verge(s,1).wall-.38);
    box(q,0,1.61,0,.12,.74,1.13,white);
    box(q,0,1.18,0,.12,.45,.12,steel);
    picture(q,-.07,1.61,0,1.05,.68,label(String(metres),'#163e78','#fff',1.6),upstream);
  }

  const limit=speed ? speedBoard(speed) : label('OPEN','#134482','#fff',1);
  const end=speed ? speedBoard(speed,true) : label('EXIT','#085742','#fff',1);
  const gate=site(pit.limit,pit.lane),right=verge(pit.limit,1).wall-pit.lane-.4;
  const left=pit.wall-pit.lane-.38;
  for(const z of [left,right])box(gate,0,2.96,z,.32,6,.32,steel);
  for(const y of [4.88,5.96])box(gate,0,y,(right+left)*.5,.28,.16,right-left+.32,steel);
  for(let z=left;z<right;z+=1.32)
    beam(local(gate,0,4.88,z),local(gate,0,5.96,Math.min(z+1.32,right)),.095,steel);
  box(gate,-.21,5.42,0,.21,1.55,6.53,charcoal);
  const header=text=>face(1024,256,(c,w,h)=>{
    c.fillStyle='#123b73'; c.fillRect(0,0,w,h);
    c.fillStyle='#fff'; c.font='900 154px Arial, sans-serif';
    c.textAlign='center'; c.fillText(text,w/2,181,w*.94);
  });
  const start=header('PIT ENTRY');
  picture(gate,-.33,5.42,-.72,4.94,1.4,header('PIT LANE'),upstream);
  picture(gate,-.33,5.42,2.49,1.4,1.4,limit,upstream);
  led(gate,-.32,4.65,0,.18,.07,6.54);
  for(const [s,d] of [[pit.limit,pit.wall],[pit.limit,pit.lane+right],[pit.release,19.7]]) {
    const q=site(s,d);
    box(q,0,1.62,0,.15,3.26,.15,steel);
    box(q,0,.54,0,.43,1.08,.43,charcoal);
    box(q,-.23,2.29,0,.18,1.71,1.71,charcoal);
    picture(q,-.33,2.29,0,1.61,1.61,s===pit.limit?limit:end,upstream);
    if(s===pit.limit) {
      box(q,-.23,3.53,0,.18,.76,2.62,charcoal);
      picture(q,-.33,3.53,0,2.56,.69,start,upstream);
      led(q,-.33,3.91,0,.08,.075,2.6,0xffbc33);
    }
  }
  const exit=site(pit.release,pit.wall+.24);
  box(exit,0,1.97,0,.18,3.96,.18,steel);
  box(exit,-.12,2.61,0,.4,1.65,.88,charcoal);
  box(exit,-.1,3.87,0,.2,.68,2.38,charcoal);
  picture(exit,-.21,3.87,0,2.32,.62,label('PIT EXIT','#085742','#fff',4),upstream);
  // Two hooded lenses. The lane is open whenever the simulation releases a car.
  const lens=new T.CircleGeometry(1,32);
  const rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),exit.yaw+upstream);
  const light=new T.MeshBasicMaterial({toneMapped:false});
  for(const [y,color] of [[3,0x690e16],[2.23,0x18ff85]]) {
    box(exit,-.5,y+.34,0,.48,.06,.78,0x111317);
    for(const z of [-.38,.38])box(exit,-.47,y+.19,z,.35,.3,.045,0x111317);
    kit.place(lens,light,local(exit,-.33,y,0),rotation,[.337,.337,1],0x08090b,false);
    kit.place(lens,light,local(exit,-.34,y,0),rotation,[.294,.294,1],color,false);
  }
}

// Both parapets, gantry legs and the timing stands share the survey frame.
// Booths stop at d=10.26, behind the continuous concrete face at d=10.4.
function timingStands(kit) {
  const {box,picture,led}=kit;
  const consoles=face(768,196,(c,w,h)=>{
    c.fillStyle='#191d23'; c.fillRect(0,0,w,h);
    for(let i=0;i<4;i++) {
      const x=i*192+9;
      c.fillStyle='#294157';c.fillRect(x,10,174,174);
      c.fillStyle='#e4edea';c.fillRect(x+6,17,68,9);
      for(let j=0;j<9;j++) {
        c.fillStyle=['#74cace','#8bc885','#a3aeba','#e9cb56'][j%4];
        c.fillRect(x+6,38+j*15,10,8);
        for(let k=0;k<4;k++)c.fillRect(x+24+k*37,38+j*15,15+(i+j*k)%12,6);
      }
    }
  });
  for(let s=3842;s<4140;s+=13) {
    if(Math.abs(s-timing.grid)<6 || Math.abs(s-4003)<6)continue;
    const p=site(s,9.37);
    kit.litBox(p,0,1.34,0,9.92,.62,1.44,0x414b52);
    box(p,0,1.69,0,10,.11,1.56,0x939a9e);
    for(const x of [-4.93,0,4.93]) {
      for(const z of [-.7,.7])box(p,x,2.07,z,.106,1.99,.106,steel);
      if(x)kit.litBox(p,x,2.14,0,.08,1.71,1.37,0x314251);
    }
    box(p,0,2.1,-.56,9.8,.86,.22,charcoal);
    for(const x of [-2.45,2.45])picture(p,x,2.1,-.43,4.65,.77,consoles);
    box(p,0,3.08,0,10.38,.15,1.78,white);
    box(p,0,2.93,.75,10.25,.16,.17,0x263a4a);
    led(p,0,2.86,.59,9.63,.06,.09);
    for(const x of [-4.3,-3.1,-1.9,-.7,.7,1.9,3.1,4.3]) {
      box(p,x,1.63,.34,.64,.16,.62,0x252b35);
      kit.litBox(p,x,1.95,.64,.62,.62,.115,0x303741);
    }
  }
}

// The two paved service yards run along the back of the access-road fence.
// Share their extent with the terrain cut so banks and trees stay outside.
export const serviceYards=[[3638,3830],[4148,4340]];
export const yardEdge=62;

function serviceAprons(group) {
  const map=canvas(2048,512,(c,w,h)=>{
    c.scale(w/192,h/48);
    c.translate(0,-14);
    c.fillStyle='#888784';c.fillRect(0,14,192,48);
    c.fillStyle='#737574';c.fillRect(0,23,180,7);
    c.fillStyle='#7f7f7d';c.fillRect(0,43,192,7);
    c.fillStyle='#d6d2c5';
    for(const d of [23,30,43,50])c.fillRect(0,d,d<40?180:192,.15);
    for(let x=0;x<180;x+=5)c.fillRect(x,26.5,2.4,.13);
    for(let x=0;x<192;x+=2.65)
      for(const d of [30,38,50])c.fillRect(x,d,.13,5);
    for(const x of [1,180])c.fillRect(x,23,.36,7);
    c.fillRect(0,61.35,192,.21);
    // Crosshatched clearance behind the signalling posts.
    c.save();
    c.beginPath();c.rect(0,15,192,5.7);c.clip();
    c.transform(1,0,-.6,1,0,0);
    for(let x=0;x<208;x+=2.4)c.fillRect(x,15,.25,6);
    c.restore();
    c.fillStyle='#d3ac54';c.fillRect(0,20.7,192,.19);
    for(let x=0;x<192;x+=16) {
      c.fillStyle='#4b4e4f';c.fillRect(x,22.5,1.15,.36);
      c.fillStyle='#666767';c.fillRect(x,14,.042,48);
    }
  });
  const pad=new T.MeshLambertMaterial({map});
  for(const [start,end] of serviceYards) {
    const pos=[],uv=[],idx=[];
    for(let s=start;s<=end;s+=2) {
      const f=frame(s), wall=verge(s,1).wall;
      const i=pos.length/3;
      for(const d of [wall,yardEdge]) {
        const [x,y,z]=offset(f,d);
        pos.push(x,y-.06,z);
        uv.push((s-start)/(end-start),1-(d-14)/48);
      }
      if(s>start)idx.push(i-2,i-1,i,i,i-1,i+1);
    }
    function retainingWall(a,b) {
      const i=pos.length/3;
      for(const k of [a,b]) {
        const [x,y,z]=pos.slice(3*k,3*k+3);
        pos.push(x,y,z,x,y-5,z);
        uv.push(.1,.05,.1,.05);
      }
      idx.push(i,i+1,i+2,i+1,i+3,i+2);
    }
    const last=pos.length/3-1;
    retainingWall(0,1);
    retainingWall(last,last-1);
    for(let i=1;i<last;i+=2)retainingWall(i,i+2);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();
    const mesh=new T.Mesh(g,pad);
    mesh.receiveShadow=true;
    group.add(mesh);
  }
}

function serviceBuildings(kit) {
  const {box,beam,place,solid}=kit;
  // Low concrete stops at the two blind ends of the service road.
  for(const s of [serviceYards[0][0]+.5,serviceYards[1][0]+181]) {
    const q=site(s,26.5);
    box(q,0,.25,0,.55,.67,8,0xaaa9a4);
    for(let j=-3;j<=3;j++)box(q,0,.63,j,.36,.15,.96,j%2 ? white : 0xb2212c);
  }
  // Blue tensile roofs immediately beyond the last garage.
  const roof=new T.ConeGeometry(Math.SQRT1_2,1,4,1,true).rotateY(Math.PI/4);
  for(let j=0;j<8;j++) {
    const q=site(4165+j*8,37.5);
    const blue=[0x589acc,0x427cb5,0x72add3,0x3664a0][j%4];
    const rotation=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),q.yaw);
    place(roof,solid,local(q,0,5.95,0),rotation,[8,3.1,12],blue);
    box(q,0,4.23,0,8,.38,12,white);
    box(q,0,2,3,7.85,4,5.9,0xc4c9c9);
    for(const z of [-5.65,5.65]) {
      box(q,-3.9,2,z,.15,4.4,.15,white);
      beam(local(q,-3.9,3,z),local(q,-2.5,4.15,z),.1,steel);
    }
    box(q,0,1.92,-.04,7.4,2.55,.14,0x344652);
    box(q,0,1.02,-1.65,5.5,2,1.25,0x868e94);
    box(q,0,7.65,0,.12,.4,.12,white);
  }
  // Equipment bays with roller shutters, clerestory and plant on the roof.
  for(const [s,d,n] of [[3687,49,6],[3786,49,4],[4301,38,7]]) {
    const q=site(s,d), width=n*6;
    box(q,0,2.24,0,width,6.5,15,0xa5a6a1);
    box(q,0,5.6,0,width+.8,.34,15.8,white);
    box(q,0,5.25,-7.56,width,.41,.25,0x9c252a);
    for(let j=0;j<n;j++) {
      const x=(j+.5)*6-width/2;
      box(q,x,1.83,-7.54,5.35,3.8,.12,0x626970);
      box(q,x,4.35,-7.53,5.63,.84,.15,0x384a56);
      box(q,x,2.92,-7.64,4.98,.38,.09,0x8ca2ac);
      if(j%3===0) {
        box(q,x,6.18,2,3.2,.91,2.3,0xbabbb9);
        box(q,x,6.21,.79,2.86,.53,.14,0x616768);
      }
    }
  }
  const axle=new T.CylinderGeometry(.46,.46,2.38,10).rotateX(Math.PI/2);
  for(const [s,d,color] of [[3654,35,0xb82326],[3736,39,0x244572],[3750,39,0x007568],
                             [3773,35,0xc7232d],[4242,37,0x376897],[4258,37,0xb5242c]]) {
    const q=site(s,d), rot=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),q.yaw);
    box(q,0,1.99,0,8,2.86,2.48,white);
    box(q,0,1.17,0,8.03,.51,2.51,color);
    box(q,5.32,1.6,0,2.37,2.48,2.36,color);
    box(q,5.57,2.02,0,1.94,.94,2.39,0x283943);
    box(q,5.33,2.99,0,2.53,.4,2.49,white);
    box(q,1,.61,0,10.3,.39,1.89,charcoal);
    for(const x of [-3,-1.84,5.35])place(axle,solid,local(q,x,.43,0),rot,[1,1,1],0x242526);
  }
  // Small clusters of support vehicles in the marked bays, clear of the
  // truck loading areas and through roads.
  const colors=[0xc7c8c5,0x38434a,white,0x516787,0x8a2829];
  const cabin=new T.BoxGeometry(), corners=cabin.attributes.position;
  for(let i=0;i<corners.count;i++)if(corners.getY(i)>0) {
    corners.setX(i,corners.getX(i)*.83);
    corners.setZ(i,corners.getZ(i)*.64+.04);
  }
  cabin.computeVertexNormals();
  for(const [start,row,bays] of [
    [serviceYards[0][0],32.5,[11,12,14,18,19,20,21,33,35,36,55,57,58,61]],
    [serviceYards[1][0],52.5,[6,7,8,12,14,15,22,26,27,33,34,35,42,45,48,52,53,65,66]],
  ]) {
    for(const i of bays) {
      const q=site(start+(i+.5)*2.65,row);
      const color=colors[i%colors.length];
      const rot=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),q.yaw);
      box(q,0,.54,0,1.84,.71,4.42,color);
      place(cabin,solid,local(q,0,1.13,.17),rot,[1.8,.56,3.12],0x293743);
      box(q,0,1.43,.29,1.5,.09,2,color);
      for(const x of [-.64,.64])box(q,x,.74,-2.21,.48,.14,.04,0xe5e5da);
      rot.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2));
      for(const z of [-1.4,1.4])place(axle,solid,local(q,0,.26,z),rot,[.69,.69,.81],0x1c1c20);
    }
  }
}

export function pits(group,kit,speed) {
  serviceAprons(group);
  serviceBuildings(kit);
  timingStands(kit);
  signs(kit,speed);
}
