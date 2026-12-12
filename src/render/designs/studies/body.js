import { cos,mix,PI,sides,sin } from '../surfaces.js';
import { aperture,cabin } from '../cabin.js';
import { skin,panels,join } from './skin.js';
import { noseDetails } from './nose.js';
import { tailDetails } from './rear.js';

// Side exits leave the full width of the rear floor for the diffuser.
function exhaust(k,s,x,z) {
  const {m,surface,rod}=k;
  const wall=(t,d,r)=>[x+.069*r*cos(2*PI*t)-.018*d,.151+.047*r*sin(2*PI*t),s*(z+.1*d)];
  for(const [mat,a,b,r0,r1] of [[m.mesh,-1.12,.71,1.18,1.09],[m.metal,.71,.79,1.09,1],
      [m.chrome,.79,.798,1,.898],[m.inner,.798,.468,.898,.83]]) {
    surface(mat,38,3,(u,t)=>wall(u,mix(a,b,t),mix(r0,r1,t)));
  }
  surface(m.black,34,2,(u,t)=>wall(u,.47,t*.849));
  rod(m.inner,[x,.154,s*(z-.181)],[x,.154,s*z],.048);
}

function door(k,spec,shell,s) {
  const {a,b}=spec, {rsr,flank,edge,roof}=shell, {m,tube,surface,rod}=k;
  const side=(x,y,d=.003)=>flank(x,y,s,d);
  const behind=-b+.381, ahead=a-.373;
  const sill=(u,t,d=0)=>{
    const x=mix(behind-.011,ahead+.009,u);
    const high=rsr?.165+.039*(1-u)**6:.159+.129*sin(PI*u)**.68;
    return [x,mix(.039,high,t),s*(.999+.016*(1-u)**6-.131*t*t+d)];
  };
  surface(m.carbon,64,12,sill);
  join(k,m.carbon,53,u=>sill(u,0),u=>[sill(u,0)[0],.047,.747*s]);
  for(const u of [0,1]) join(k,m.carbon,12,t=>sill(u,t),t=>[sill(u,t)[0],sill(u,t)[1],s*.751]);
  surface(m.accent,52,4,(u,t)=>sill(u,.089+.173*t,.001));
  const hinge=roof[0]-.032, latch=rsr?-.272:-.658;
  const seam=[[latch,edge(latch)-.002],[latch-.019,.632],[latch+.003,.514],[latch+.038,.417],
    [latch+.112,.279],[latch+.153,.235],[latch+.207,.212],[latch+.31,.204],
    [hinge-.083,.199],[hinge-.028,.21],[hinge+.01,.251],[hinge+.031,.381],
    [hinge+.038,.524],[hinge,edge(hinge)-.004]];
  // Sample the door line on the recessed skin instead of taking a chord
  // through it, particularly around the Vantage's concave door scallop.
  const gap=seam.flatMap(([x,y],i)=>{
    const [a,b]=seam[i+1] || [x,y];
    return Array.from({length:i===seam.length-1?1:6},(_,j)=>side(mix(x,a,j/6),mix(y,b,j/6),.002));
  });
  tube(m.inner,gap,.0023,false,91);
  aperture(k,(u,t,d)=>side(latch+.134+.087*u,.671+.016*t,.004+d),m.mesh,m.paint,.133,.531);
  if(rsr) {
    const inlet=(u,t,d=0)=>side(behind+.169+.134*u*(1+.142*t)-.063*t,.515+.181*t+.027*u,.006+d);
    aperture(k,inlet,m.paint,m.black,.119,.578);
    surface(m.mesh,21,6,(u,t)=>inlet(u*1.726-.863,.176+.067*t,.019));
    // A rolled inner duct wall tapers forward into the door recess.
    surface(m.carbon,8,34,(u,t)=>inlet(.625+.222*u,-.71+1.427*t,.012+.024*sin(PI*u)));
    const port=(u,t,d)=>side(behind+.109+.098*u,.159+.068*t,.021+d);
    aperture(k,port,m.carbon,m.black,.118,.87);
    exhaust(k,s,behind+.109,.927);
    for(let j=0;j<3;j++) {
      const dz=latch+.125+.046*j;
      rod(m.black,side(dz,.593-.077*j),side(dz,.593-.077*j,.011),.014,.014,12);
    }
    // The short carbon cut-out vents the wheel well at the floor.
    surface(m.carbon,9,14,(u,t)=>side(ahead-.001-.081*u,.106+.303*t-.086*u,.006));
  } else {
    const gill=(u,t,d=0)=>side(ahead-.132-.163*u*(1.045+.268*t)-.086*t,
      .496+.21*t+.022*u,.009+d);
    aperture(k,gill,m.trim,m.black,.063,.277);
    const vane=(u,t,d=0)=>gill(.43+.245*u+.129*t-.809*u**8,-.794+1.634*u+.085*t*u**7,.022+d);
    surface(m.accent,36,5,(u,t)=>vane(u,t,.005*sin(PI*t)));
    join(k,m.carbon,33,u=>vane(u,0),u=>vane(u,0,-.036));
    for(let j=0;j<3;j++) surface(m.mesh,13,4,(u,t)=>gill(-.693+u*1.269,.574-.328*j+.061*t,.01+.018*t));
    const exit=(u,t,d=0)=>side(ahead-.186+.167*u,.152+.077*t-.011*u,.025+d);
    aperture(k,exit,m.metal,m.inner,.127,.522);
    exhaust(k,s,ahead-.186,.907);
    const fuel=(u,t,d=0)=>side(-b+.379+.064*u,.716+.064*t,.005+d);
    aperture(k,fuel,m.mesh,m.black,.13,.994);
    aperture(k,(u,t,d)=>fuel(.722*u,.721*t,.009+d),m.metal,m.mesh,.15,.986);
  }
  // A single racing number stays legible in the game team's paint.
  const mid=rsr?.474:-.031;
  k.graphic((g,w,h)=>{
    g.fillStyle=rsr?'#c61e21':'#f2f4f3';g.fillRect(0,0,w,h);
    g.fillStyle=rsr?'white':'#0b1012';
    g.textAlign='center';g.textBaseline='middle';g.font='bold 525px Arial';
    g.fillText(k.number,w*.5,h*.52,w*.923);
  },(u,t)=>side(mid+s*(u-.5)*.351,.463+.297*(t-.5),.005),1.182,23,20);
  if(!k.low) k.label(k.partner,(u,t)=>side(mid+s*(u-.5)*.259,.65+.045*(t-.5),.005),k.contrast,5.65);
}

function mirrors(k,spec,{rsr,roof,deck}) {
  const {m,loft,surface}=k;
  const x=roof[0]-.096, y=rsr?.925:.948, z=1.018;
  spec.mirror=[x-.052,y,z];
  for(const s of sides) {
    const root=deck(x,s*.833);
    // Sweep an elliptical stay into the underside of the mirror housing.
    // The section follows the bend so it also has thickness head-on.
    const stay=(u,t)=>{
      const angle=PI*2*t;
      const dy=y-.014-root[1]-.023*PI*cos(u*PI);
      const dz=z-.833+.021*PI*cos(u*PI);
      const cross=(rsr?.012:.015)*sin(angle)/Math.hypot(dy,dz);
      return [mix(root[0],x+.004,u)+(.031+.009*(1-u))*cos(angle),
        mix(root[1]-.009,y-.023,u)-.023*sin(u*PI)+cross*dz,
        s*(mix(.833,z,u)+.021*sin(PI*u)-cross*dy)];
    };
    aperture(k,(u,t,d)=>deck(x+.052*u,s*(.833+.027*t),d+.002),m.trim,m.carbon,.17,.635);
    surface(m.carbon,25,16,stay);
    const lens=loft(m.trim,[[x-.049,y-.047,y+.047,.107,z,.287],
      [x+.02,y-.056,y+.057,.108,z,.411],[x+.084,y-.029,y+.025,.093,z,.623],
      [x+.096,y-.009,y+.006,.072,z,.836]],s,27,31);
    surface(rsr?m.paint:m.accent,21,19,(u,t)=>lens(x-.047+.135*u,2.03*(t-.5)).map((n,i)=>i===1?n+.003:n));
  }
}

function livery(k,{variant:v},{rsr,nose,tail,deck,front,back,roof,mouth,exit}) {
  const {m,surface}=k;
  const stripe=(point,w)=>{
    const bands=v===1 || v===2 ? [-1,1] : [0];
    for(const s of bands) surface(m.accent,9,66,(u,t)=>point(s?w*s*(.647+.269*u):w*(2*u-1),t));
  };
  const w=rsr?.081:.019;
  stripe((z,t)=>deck(mix(roof[0]+.201,nose,t),z,.003),w);
  stripe((z,t)=>front(z,mix(deck(nose,z)[1],mouth(z),t),.004),w);
  if(rsr) {
    stripe((z,t)=>back(z,mix(exit(z),.75,t),.005),w);
    stripe((z,t)=>deck(mix(tail+.128,tail+.375,t),z,.004),w);
  }
}

export function buildStudy(k,spec) {
  const shell=skin(spec);
  spec.track=shell.rsr?.997:.991;
  panels(k,spec,shell);
  cabin(k,spec,shell.roof,shell.deck);
  for(const s of sides) door(k,spec,shell,s);
  mirrors(k,spec,shell);
  noseDetails(k,spec,shell);
  tailDetails(k,spec,shell);
  livery(k,spec,shell);
}
