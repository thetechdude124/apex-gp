import { wings, astonMark } from './aston.js';
import { mix, PI, sides, sin } from '../surfaces.js';

// Longitudinal paint layouts. The same coordinates carry over the roof,
// flaps and bumper joints. Keep the technical paint view free of decals.
export function stripes(k,{id,livery:v},project,steps=42) {
  if(k.clay) return;
  const {m,surface}=k, p=id==='falke';
  const band=(mat,l,r)=>surface(mat,k.distant ? 1 : 6,steps,(u,t)=>project(mix(l,r,u),t));
  if(!p) {
    if(v===2) band(m.accent,-.016,.016);
    if(v===0) band(m.accent,-.074,.074);
    if(v===1) for(const s of sides) band(m.accent,s*.027,s*.061);
    if(v===3) {
      band(m.accent,-.068,.068);
      for(const s of sides) for(const q of [.083,.111,.142]) band(m.accent,s*q,s*(q+.014));
    }
    return;
  }
  if(v===0) band(m.accent,-.079,.079);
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

// Low, extended lettering for the windscreen, rear bridge and wing.
// Draw the counters into the vinyl so they show the panel underneath.
export function porscheMark(k,at,ink='#f5f7f9') {
  if(k.low || k.clay) return;
  k.graphic((g,w,h)=>drawPorscheMark(g,w,h,ink),at,12,52,6);
}

export function drawPorscheMark(g,w,h,ink='#f5f7f9') {
  g.save();
  g.fillStyle=ink; g.textAlign='center'; g.textBaseline='middle';
  g.font='bold '+h*.76+'px sans-serif';
  g.fillText('FLINTMERE',w/2,h/2,w*.94);
  g.restore();
}

function number(k,at) {
  k.graphic((g,w,h)=>{
    const white='#fcfcf9', black='#0b1016', red='#dc281c';
    g.fillStyle=red; g.fillRect(0,0,w,h);
    g.fillStyle=black;g.fillRect(0,0,w,.135*h);
    g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=white;g.font='900 65px Arial';g.fillText('K E R B S T O N E',w*.5,h*.075,w*.92);
    g.fillStyle=white;
    g.font='bold 557px Arial';g.fillText(k.number,w*.496,h*.548,w*.912);
    g.fillStyle=black;g.fillRect(0,.869*h,w,.131*h);
    g.fillStyle=white;g.font='bold 64px Arial';g.fillText('G T   P R O',w*.5,h*.94);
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
  if(!rsr) return vantagePaint(k,spec,{deck,nose,tail,back,roof,flank});
  stripes(k,spec,(z,u)=>{
    const [x,y]=deck(mix(roof[0]+.201,nose,1-(1-u)**2),z);
    return [x+.003*u**10,y+.003*(1-u**10),z];
  },76);
  stripes(k,spec,(z,u)=>front(z,mix(deck(nose,z)[1],mouth(z),u),.003),9);
  stripes(k,spec,(z,t)=>back(z,mix(exit(z),deck(tail,z)[1],t),.003),43);
  for(const s of sides) {
    const side=(x,y,d=.0035)=>flank(x,y,s,d);
    const low=-b+.361, high=a-.361;
    // Sweeping lower colour block and contrasting pinline on the doors.
    const stripe=(u,t)=>{
      const x=mix(low,high,u), arch=(1-u)**3;
      const y=.181+.137*arch+.024*u**5;
      return side(x,mix(.091,y+.046*(v===2),t),.004);
    };
    surface(m.trim,59,9,stripe);
    surface(m.accent,58,3,(u,t)=>stripe(u,1+.137*t));
    // The three strokes fold over the shoulder onto the top of the fender.
    const treatment=[.251,.573,.353,.455][v];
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
    if(v<2) {
      // The lower sill colour sweeps up to frame the induction port.
      // Both edges follow the door scallop, including its undercut.
      const sweep=(u,t)=>{
        const x=.24-.596*t-.18*sin(t*PI)-(.118+.186*t)*u;
        return side(x,.182+.514*t**1.45+.016*u,.006);
      };
      surface(m.trim,14,44,sweep);
      surface(m.accent,6,45,(u,t)=>sweep(-.061-.184*u,t));
      surface(m.accent,3,45,(u,t)=>sweep(-.314-.044*u,t));
    }
    if(v===2 || v===3) {
      const accent=(u,t)=>side(mix(.111,-.211,t)+u*treatment*.379,
        mix(.169,.636,t),.0045);
      surface(m.trim,12,27,accent);
      surface(m.accent,4,28,(u,t)=>accent(1.109+u*.142,t));
    }
    if(k.low) continue;
    const mid=.574;
    const decal=(x,y,w,h)=>(u,t)=>side(x+s*(u-.5)*w,y+h*(t-.5),.008);
    number(k,decal(mid,.463,.32,.294));
    teamMark(k,decal(mid,.643,.279,.059),contrast);
    // Contingency marks on the nose and small service marks at the rear.
    // These corners turn sharply away from the wheel opening. Repeat
    // the wing's three paint strokes in place of compressed lettering.
    for(const [j,mat] of [[0,m.trim],[1,m.accent],[2,m.trim]]) {
      surface(mat,7,11,(u,t)=>side(a+.412+.043*j+.026*u+.029*t,.268+.069*t,.006));
      surface(mat,7,11,(u,t)=>side(-b-.425-.062*j-.039*u+.033*t,.491+.062*t,.006));
    }
    k.label('NOVA',decal(.565,v===2?.282:.264,.205,.045),contrast,3.95,.974);
    // Keep the contingency marks between the door cut and the number.
    k.label('TYREX',decal(.804,.31,.126,.044),'#fff',3.5,.92,'#152a45');
    k.label('KERBSTONE',decal(.804,.361,.126,.034),contrast,4.8,1);
    k.label('Flintmere Quill',decal(v<2?.165:.265,.469,v<2?.336:.205,v<2?.067:.044),contrast,5.2,1.04);
  }
  if(v===1 || v===3) number(k,(u,t)=>deck(2.064-.211*t,(.5-u)*.238+.296,.007));
}

function vantagePaint(k,spec,{deck,nose,tail,back,roof,flank}) {
  const {livery:v}=spec, {m,surface}=k;
  stripes(k,spec,(z,u)=>deck(mix(roof[0]+.208,nose-.123,u),z,.004),52);
  stripes(k,spec,(z,t)=>deck(mix(tail,roof[3]-.18,t),z,.004),22);
  k.graphic(wings,(u,t)=>deck(nose-.064-.051*t,(.5-u)*.191,.006),4.5,24,9);
  k.graphic(wings,(u,t)=>back((u-.5)*.168,.682+.046*t,.008),4.5,24,7);
  astonMark(k,(u,t)=>back((u-.5)*.337,.588+.034*t,.006));
  // The launch finish has clean unnumbered flanks. Race entries keep
  // their own number, including when a custom paint is supplied.
  for(const s of sides) {
    const side=(x,y,d=.007)=>flank(x,y,s,d);
    if(v!==2) {
      for(const [j,mat] of [[0,m.trim],[1,m.accent]]) {
        surface(mat,56,6,(u,t)=>side(-.926+1.575*u,
          .191+.223*(1-u)**3+.04*u**5+.042*j+t*(j?.013:.043),.005));
      }
      if(v!==0) for(let j=0;j<3;j++) surface(m.accent,7,26,(u,t)=>
        deck(-1.42-.091*j+.038*u-.331*t,s*(.966-.217*t),.005));
    }
    if(k.low || (!k.racing && v===2)) continue;
    const decal=(x,y,w,h)=>(u,t)=>side(x+s*(u-.5)*w,y+h*(t-.5),.011);
    k.graphic((g,w,h)=>{
      g.fillStyle='#fafafa'; g.fillRect(0,0,w,h);
      g.fillStyle='#10161a'; g.fillRect(0,0,w,h*.167);
      g.textAlign='center';g.textBaseline='middle';
      g.fillStyle='#fff';g.font='bold 72px Arial';g.fillText('ALDERROOK GALE',w*.5,h*.09,w*.9);
      g.fillStyle='#10161a';g.font='bold 570px Arial';g.fillText(k.number,w*.5,h*.616,w*.936);
    },decal(.168,.473,.325,.304),1.07,24,22);
    astonMark(k,decal(-.337,.423,.444,.045),true);
  }
}

// Plain lettering on the body and nose.
export function mclarenMark(k,at,ink='#fff') {
  if(!k.low && !k.clay) k.label('SABLEWICK',at,ink,6);
}
