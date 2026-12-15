import { sides, mix, PI, sin, cos, clamp } from '../surfaces.js';
import { foil } from '../aero.js';
import { line, between } from './curves.js';
import { wordmark, badge } from './graphics.js';

function induction(k,spec,shell) {
  const {m,surface,tube,plate,loft,rod}=k;
  const top=1.095;
  // The airbox tapers down to meet the deck, leaving the stabiliser
  // visible above it. Its rear edge must finish clear of the wing.
  const spine=loft(m.trim,[
    [-1.856,.57,.611,.122,0,.9],[-1.449,.575,.721,.272,0,.81],
    [-.889,.589,.907,.313,0,.86],[-.44,.758,1.031,.237,0,.64],
    [-.143,.987,1.088,.169,0,.49],[.038,1.009,top,.148,0,.44],
  ],1,56,44);
  const inlet=(u,v,d=0)=>[.055-.02*v+d,1.019+.073*v,(2*u-1)*(.144-.011*v)];
  surface(m.black,24,7,inlet);
  for(const u of [0,.31,.69,1]) rod(m.mesh,inlet(u,0,.002),inlet(u,1,.002),.005);
  for(const v of [0,1]) tube(m.trim,line(16,u=>inlet(u,v,.001)),.007);
  k.box(m.trim,[-.08,1.133,0],[.081,.079,.048]);
  if(!k.distant) {
    plate(m.inner,[[-.133,1.075],[-.129,1.177],[-.053,1.158],[-.042,1.071]],0,.057,.005);
    k.oval(m.carbon,[-.079,1.164,0],[.084,.024,.055],-.063);
    rod(m.lens,[-.034,1.164,0],[.008,1.164,0],.013);
    rod(m.inner,[-.116,1.175,0],[-.13,1.312,0],.0028,.0014);
  }
  const end=-2.066;
  plate(m.trim,[[end,.59],[end,top],[-.044,top],[-.172,.946],[-1.443,.59]],0,.012,.001);
  for(const s of sides) {
    if(!k.distant) {
      tube(m.edge,line(30,u=>spine(-1.59+1.319*u,s*.557)),.003);
      // Flush cooling louvres between the centre fairing and the tyres.
      const vent=(u,v,d=0)=>shell.deck(-2.22+.483*u,s*(.155+.04*u+.287*v),.005+d);
      surface(m.black,29,13,vent);
      if(!k.low) for(let i=0;i<13;i++) surface(m.mesh,3,9,(u,v)=>vent(.017+.073*i+.022*u,v,.003+.005*u));
      exhaust(k,shell,s);
    }
    if(k.clay) continue;
    const band=(mat,x,y,len,h)=>surface(mat,8,3,(u,v)=>[x-len*u-.137*(1-v),y+h*v,s*.021]);
    band(m.yellow,-.377,.94,.697,.064);
    band(m.yellow,-.824,.789,.488,.057);
    band(m.enamel,-1.256,.917,.601,.094);
    band(m.accent,-1.402,.837,.504,.043);
    band(m.blue,-1.512,.777,.386,.045);
    wordmark(k,(u,v)=>[-1.531+s*(u-.5)*.668,1.012+.082*v,s*.021]);
  }
  return {finTop:top,end,peak:top};
}

function bridge(k,spec,s) {
  const {m,rod,tube,surface}=k;
  // Load is carried to the rear fenders through the kink in each
  // endplate. Both faces are connected along the four exposed edges.
  const edge=(u,v,d=0)=>{
    const knee=clamp(v/.345);
    const aft=-2.276-.127*knee;
    return [mix(aft,-2.036+.072*knee-.088*v,u),.748+.341*v-.027*u,s*(.912+.063*knee+d)];
  };
  for(const d of [-.009,.009]) surface(m.carbon,12,22,(u,v)=>edge(u,v,d));
  for(const j of [0,1]) {
    surface(m.mesh,20,2,(u,v)=>edge(j,u,.018*v-.009));
    surface(m.mesh,12,2,(u,v)=>edge(u,j,.018*v-.009));
  }
  if(k.distant) return;
  tube(m.enamel,line(14,v=>edge(0,.282+.718*v,.009)),.004);
  for(const x of [-2.321,-2.147]) rod(m.metal,[x,.988,s*.978],[x,.988,s*.989],.005);
  if(!k.clay) {
    const place=(x,y,w,h)=>(u,v)=>[x+(u-.5)*w*s,y+h*v,s*.987];
    k.label('HY',place(-2.279,.934,.157,.142),'#fff',1.1,.98,'#d82825');
    badge(k,place(-2.18,.855,.172,.056));
  }
}

// Two shrouded, oval outlets in the engine cover. A heat shield, inside
// wall and return lip give each opening a real shadow at chase height.
function exhaust(k,shell,s) {
  const {surface,m,tube}=k;
  const hood=(u,v,d=0)=>{
    const x=-1.674+.558*u;
    const z=.369+.113*(2*v-1);
    const p=shell.deck(x,s*z);
    p[1]+=(.102*(1-u**1.63)+.006)*Math.sqrt(Math.max(0,1-(2*v-1)**2))+d;
    return p;
  };
  surface(m.trim,26,20,hood);
  surface(m.black,4,19,(u,v)=>between(hood(0,v),hood(0,v,-.117),u));
  const mouth=(t,u,r=1)=>[-1.715+.19*u,.634+.037*r*sin(t*PI*2),s*(.369+.064*r*cos(t*PI*2))];
  surface(m.mesh,32,7,(t,u)=>mouth(t,u,1.09));
  surface(m.inner,32,7,(t,u)=>mouth(t,u));
  surface(m.black,32,2,(t,u)=>mouth(t,.32,u));
  surface(m.metal,32,3,(t,u)=>mouth(t,0,1+.09*u));
  if(!k.low) {
    tube(m.gold,line(32,t=>mouth(t,0,1.05)),.002);
    tube(m.mesh,line(24,v=>hood(0,v)),.003);
  }
}

function tunnels(k) {
  const {surface,m,tube,plate}=k;
  const roof=(u,v,s,d=0)=>{
    const duct=clamp((.715-v)/.292);
    return [-2.333+u*1.316,.046+(.17+.212*duct)*(1-u)**1.71+d,s*(.975-.296*u)*v];
  };
  for(const s of sides) {
    for(const d of [0,.015]) surface(m.carbon,25,26,(u,v)=>roof(u,v,s,d));
    surface(m.edge,26,2,(u,v)=>roof(0,u,s,.015*v));
    for(const z of [0,.534,.951]) {
      if(!z && s<0) continue;
      const y=roof(0,z,s)[1];
      plate(m.carbon,[[-2.332,.05],[-1.902,.05],[-1.692,.064],[-2.16,y*.89],[-2.332,y+.003]],s*z,.012,.002);
    }
    const floor=(u,v)=>[-2.335+.174*v,.226-.036*u*u+.037*v,.954*u*s];
    surface(m.carbon,21,5,floor);
    tube(m.edge,line(20,u=>floor(u,0)),.006);
    tube(m.edge,line(15,u=>roof(0,u,s,.01)),.004);
    // The outer floor kicks out behind each rear tyre.
    surface(m.carbon,15,8,(u,v)=>[-2.292+.398*u,.056+.182*v,s*(.954+.027*v-.044*sin(PI*v))]);
  }
}

function fascia(k,{deck,rear},s) {
  const {m,surface,tube,rod}=k;
  const face=(t,v,d=0)=>{
    const [x,y,z]=deck(rear,s*t);
    return [x+.023*(1-v)-d,mix(.498-.049*t*t+.142*clamp((t-.641)/.146),y,v),z];
  };
  surface(m.paint,48,9,face);
  surface(m.carbon,44,4,(u,v)=>face(u,.15*v,.004));
  const inset=t=>.08+.14*t;
  surface(m.black,36,10,(u,v)=>[face(u,0)[0]+inset(u),mix(.176,face(u,0)[1]+.006,v),s*.977*u]);
  surface(m.inner,28,3,(u,v)=>face(u,0,-inset(u)*v));
  if(!k.distant) {
    // The louvres terminate on a sloped return, behind the light.
    const louvre=(i,u,v)=>{
      const h=.245+.049*i;
      const inner=.548+.033*i;
      return [-2.282+.127*v,h+.009*v,s*mix(inner,.943,u)];
    };
    surface(m.inner,8,9,(u,v)=>louvre(6.9*u,0,v));
    for(let i=0;i<7;i++) {
      surface(m.inner,9,3,(u,v)=>louvre(i,u,v));
      if(!k.low) tube(m.mesh,[louvre(i,0,0),louvre(i,1,0)],.003,false,3);
    }
    for(let i=0;i<22;i++) {
      const z=(.018+.025*i)*s;
      rod(m.inner,[-2.217,.343,z],[-2.217,.49,z],.004);
    }
  }
  const post=(v,z,d=0)=>[-2.303+.011*v-d,.24+.49*v,s*(.936+.039*z-.005*v)];
  surface(m.garnet,5,21,(u,v)=>post(v,u));
  surface(m.red,4,20,(u,v)=>post(v,.211+.578*u,.009));
  surface(m.carbon,16,6,(u,v)=>between(post(u,1),[deck(rear,1)[0]+.043,.227+.514*u,s*.977],v));
  if(!k.low) {
    for(let i=0;i<24;i++) surface(m.garnet,3,2,(u,v)=>post((i+.248*v)/24,u,.01));
    tube(m.enamel,line(18,u=>post(u,1,.003)),.006);
    surface(m.cover,4,16,(u,v)=>post(v,u,.013));
  }
}

export function tail(k,spec,shell) {
  const {m,tube,rod}=k;
  const profile=induction(k,spec,shell);
  // Seal the rear of the flat floor into both diffuser throats.
  k.surface(m.carbon,18,5,(u,v)=>[-1.084+.13*v,.049,(2*u-1)*.689]);
  tunnels(k);
  for(const s of sides) {
    fascia(k,shell,s);
    bridge(k,spec,s);
  }
  k.box(m.carbon,[-2.268,.32,0],[.113,.147,.17]);
  if(!k.distant) {
    // Upper endplate lamps follow the game's rain circuit, independently
    // of the vertical running and brake strips on the rear fenders.
    m.rain=m.garnet.clone();
    m.rain.emissive.set(0xff0801);
    m.rain.emissiveIntensity=0;
    tube(m.enamel,line(19,u=>[-2.345,.356-.075*sin(PI*u),.055*cos(PI*u)]),.008);
    for(const s of sides) rod(m.metal,[-2.291,.356,.055*s],[-2.351,.356,.055*s],.014);
    for(const s of sides) {
      k.box(m.garnet,[-2.396,.936,s*.971],[.013,.088,.024]);
      k.box(m.rain,[-2.407,.936,s*.971],[.006,.078,.019]);
    }
  }
  const wing=foil(k,m.carbon,.974,t=>[-2.099-.015*t*t,.906+.009*t*t,.221-.003*t*t,.054,.059],60);
  const flap=foil(k,m.carbon,.974,t=>[-2.303-.01*t*t,.98+.008*t*t,.098-.011*t*t,.029,.026],44);
  tube(m.edge,line(52,u=>flap(2*u-1,1)),.004);
  if(!k.distant) for(const z of [-.92,-.46,.46,.92]) {
    rod(m.mesh,wing(z,.932),flap(z,.44),.005);
  }
  if(!k.clay) wordmark(k,(u,v)=>{
    const [x,y,z]=wing(1.52*u-.76,.885-.741*v);
    return [x,y+.003,z];
  },9.2);
  return {...profile,wing};
}
