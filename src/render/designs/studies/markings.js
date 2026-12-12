import { mix, PI, sides, sin } from '../surfaces.js';

// Longitudinal paint layouts. The same coordinates carry over the roof,
// flaps and bumper joints. Keep the technical paint view free of decals.
export function stripes(k,{id,livery:v},project,steps=42) {
  if(k.clay) return;
  const {m,surface}=k, p=id==='porsche';
  const band=(mat,l,r)=>surface(mat,k.distant ? 1 : 6,steps,(u,t)=>project(mix(l,r,u),t));
  if(v===0) band(m.accent,p?-.079:-.017,p?.079:.017);
  if(v===1) for(const s of sides) {
    band(m.trim,s*.021,s*.118);
    band(m.accent,s*.127,s*.147);
  }
  if(v===2) {
    band(m.accent,-.134,.134);
    for(const s of sides) band(m.trim,s*.141,s*.157);
  }
  if(v===3) {
    band(m.trim,-.149,-.057);
    band(m.accent,-.038,-.019);
  }
}

function number(k,at,rsr) {
  k.graphic((g,w,h)=>{
    const white='#fcfcf9', black='#0b1016', red='#dc281c';
    g.fillStyle=rsr?red:white; g.fillRect(0,0,w,h);
    g.fillStyle=black;g.fillRect(0,0,w,.135*h);
    g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=white;g.font='900 65px Arial';g.fillText('A P E X   G P',w*.5,h*.075);
    g.fillStyle=rsr?white:black;
    g.font='bold 557px Arial';g.fillText(k.number,w*.496,h*.548,w*.912);
    g.fillStyle=rsr?black:red;g.fillRect(0,.869*h,w,.131*h);
    g.fillStyle=white;g.font='bold 64px Arial';g.fillText(rsr?'G T E   P R O':'G T 3   P R O',w*.5,h*.94);
  },at,1.076,23,23);
}

function teamMark(k,point,ink) {
  k.graphic((g,w,h)=>{
    g.fillStyle=ink;
    for(let j=0;j<3;j++) {
      const x=j*w*.056;
      g.beginPath();g.moveTo(x,h*.858);g.lineTo(x+.04*w,h*.858);
      g.lineTo(x+.126*w,h*.065);g.lineTo(x+.086*w,h*.065);g.fill();
    }
    g.textAlign='left';g.textBaseline='middle';
    g.font='italic 1000 '+h*.977+'px "Arial Black",Arial,sans-serif';
    g.fillText(k.partner,w*.255,h*.521,w*.734);
  },point,5.04,26,7);
}

export function markings(k,spec,{rsr,deck,nose,tail,mouth,flank,front,back,exit,roof}) {
  const {m,surface,contrast}=k, {a,b,livery:v}=spec;
  stripes(k,spec,(z,u)=>{
    const [x,y]=deck(mix(roof[0]+.201,nose,1-(1-u)**2),z);
    return [x+.003*u**10,y+.003*(1-u**10),z];
  },76);
  stripes(k,spec,(z,u)=>front(z,mix(deck(nose,z)[1],mouth(z),u),.003),9);
  if(rsr) stripes(k,spec,(z,t)=>back(z,mix(exit(z),deck(tail,z)[1],t),.003),43);
  for(const s of sides) {
    const side=(x,y,d=.0035)=>flank(x,y,s,d);
    const low=-b+.361, high=a-.361;
    // Sweeping lower colour block and contrasting pinline on the doors.
    const stripe=(u,t)=>{
      const x=mix(low,high,u), arch=(1-u)**3;
      const y=.156+(rsr?.137:.188)*arch+.024*u**5;
      return side(x,mix(.091,y+.046*(v===2),t),.004);
    };
    surface(m.trim,59,9,stripe);
    surface(m.accent,58,3,(u,t)=>stripe(u,1+.137*t));
    // The three strokes fold over the shoulder onto the top of the fender.
    const treatment=rsr?[.251,.573,.353,.455][v]:[.274,.426,.397,.555][v];
    const slash=(u,t)=>{
      const x=-b+.157+.319*u-.382*t-.074*sin(t*PI);
      const z=mix(.979,.729,t)+.017*u;
      return deck(x,s*z,.004);
    };
    if(v!==0) {
      for(const [j,mat] of [[0,m.accent],[1,m.trim],[2,m.accent]]) {
        surface(mat,9,32,(u,t)=>slash((j*.284+.161*u)*treatment*2.1,.034+.962*t));
      }
    }
    if(v===2 || v===3) {
      const accent=(u,t)=>side(mix(rsr?.111:-.129,rsr?-.211:-.628,t)+u*treatment*.379,
        mix(.169,.636,t),.0045);
      surface(m.trim,12,27,accent);
      surface(m.accent,4,28,(u,t)=>accent(1.109+u*.142,t));
    }
    if(k.low) continue;
    const mid=rsr?.521:.066;
    const decal=(x,y,w,h)=>(u,t)=>side(x+s*(u-.5)*w,y+h*(t-.5),.008);
    number(k,decal(mid,.463,.32,.294),rsr);
    teamMark(k,decal(mid,.643,.279,.059),contrast);
    // Contingency marks on the nose and small service marks at the rear.
    if(rsr) {
      // These corners turn sharply away from the wheel opening. Repeat
      // the wing's three paint strokes in place of compressed lettering.
      for(const [j,mat] of [[0,m.trim],[1,m.accent],[2,m.trim]]) {
        surface(mat,7,11,(u,t)=>side(a+.412+.043*j+.026*u+.029*t,.268+.069*t,.006));
        surface(mat,7,11,(u,t)=>side(-b-.425-.062*j-.039*u+.033*t,.491+.062*t,.006));
      }
      k.label('NOVA',decal(.469,.266,.212,.053),contrast,3.95,.974);
    } else {
      k.label('NOVA',decal(a+.548,.283,.225,.068),contrast,3.65,1.03);
      k.label('V E L O C E',decal(a+.548,.201,.247,.057),'#fff',4.34,.722,'#141c25');
      k.label('NOVA',decal(-.485,v===2?.351:.287,.222,.062),contrast,3.56,1);
    }
  }
  if(k.low) return;
  if(rsr) {
    surface(m.inner,27,9,(u,t)=>deck(nose-.017-.082*t,(.5-u)*.481,.005));
    teamMark(k,(u,t)=>deck(nose-.024-.067*t,(.5-u)*.404,.007),'#fff');
  }
  if(v===1 || v===3) number(k,(u,t)=>deck(rsr?2.01-.223*t:1.61-.219*t,
    (.5-u)*.238+(rsr?.239:.085),.007),rsr);
}
