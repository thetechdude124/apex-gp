import {abs,cos,mix,PI,sides,sin} from '../surfaces.js';
import {aperture} from '../cabin.js';
import {ease,join,line} from './skin.js';
import {mclarenMark} from './markings.js';

// A teardrop in plan. The point lies on the inboard lip of the bumper,
// the widest part under the six cells at the top of each recess.
function socket(u) {
  const half=.247*(.133+u)*Math.sqrt(Math.max(0,4*u*(1-u)));
  return [2.506-.293*u+.054*sin(PI*u),half];
}
export function socketDepth(x,z) {
  const u=(abs(z)-.371)/.552;
  if(u<=0 || u>=1) return 0;
  const [cx,r]=socket(u);
  return .047*ease((r-abs(x-cx))/.065)*ease(u/.207)*ease((1-u)/.103);
}

function eyes(k,h,s) {
  const {m,surface,tube,rod}=k;
  const recess=(u,t,d=.01,lens=false)=>{
    const [cx,r]=socket(u);
    const x=cx-r*t, z=s*(.371+.552*u);
    const [px,y,pz]=h.deck(x,z);
    const rise=d+(lens?socketDepth(x,z):0);
    return [px+.31*rise,y+rise,pz];
  };
  const across=u=>(1-cos(PI*u))*.5;
  surface(m.black,68,38,(u,v)=>recess(across(u),2*v-1));
  for(const side of sides) {
    surface(m.carbon,57,8,(u,t)=>recess(across(u),side*(1-.22*t),.011));
    tube(m.inner,line(53,u=>recess(across(u),side,.009)),.004);
  }
  if(!k.low) {
    surface(m.cover,58,18,(u,t)=>recess(across(u),t*2-1,.013+.014*sin(t*PI)*sin(u*PI),true));
    // The lower throat carries air under the light blade.
    for(let i=0;i<10;i++) tube(m.mesh,line(10,u=>recess(.344+i*.049,-.66+.314*u,.013)),.002);
  }
  const blade=(u,t,d)=>recess(.086+.812*u,.133-.566*u+.097*t,.019+d,true);
  surface(m.mesh,44,6,(u,t)=>blade(u,t*2-1,0));
  surface(m.chrome,42,5,(u,t)=>blade(u,.72*t-.255,.004));
  tube(m.light,line(33,u=>blade(.021+.94*u,.097,.005)),.0055);
  const top=(u,t,d=0)=>recess(.397+.551*u,.314+.493*t+.066*u,.019+d);
  surface(m.lens,34,13,top);
  tube(m.metal,line(32,u=>top(u,1,.006)),.003);
  for(let i=0;i<6;i++) {
    const cell=(u,t,d)=>top(.16+i*.133+.102*u+.033*t,.092+.768*t,d);
    surface(m.chrome,7,6,(u,t)=>cell(u,t,.008+.003*sin(u*PI)));
    surface(m.light,7,5,(u,t)=>cell(.098+.81*u,.143+.79*t,.012+.005*sin(u*PI)));
  }
  if(!k.low) rod(m.chrome,recess(.176,-.142,.023,true),recess(.176,-.142,.028,true),.004);
}

// A boxed carbon floor, rising to the outside of the tyre. Both faces
// and the exposed edge share the same leading radius.
function splitter(k,{splitter}) {
  const {m,surface}=k;
  const lip=(u,t,v)=>{
    const z=1.048*sin(PI*(u-.5)),r=abs(z)/1.048;
    const x=splitter-.175*r*r-.401*(1-Math.sqrt(1-r**6));
    const y=.045+.031*r**8+.012*t+.014*v;
    return [mix(x,1.89,t),y,z*(1-.036*t)];
  };
  for(const f of [0,1]) {
    surface(m.pan,112,9,(u,t)=>lip(u,t,f));
    surface(m.carbon,112,3,(u,v)=>lip(u,f,v));
  }
  if(!k.clay) surface(m.accent,106,8,(u,t)=>{
    const [x,y,z]=lip(u,t*.087,1);return [x,y+.002,z];
  });
  for(const s of sides) join(k,m.carbon,23,u=>lip(s>0?1:0,u,0),u=>lip(s>0?1:0,u,1));
}

export function evoFront(k,spec,h) {
  const {m,surface,rod,tube}=k, {deck,sweep,nose}=h;
  const color=spec.livery===1||spec.livery===2?m.trim:m.paint;
  spec.lampAt=[2.434,.513,.733];
  splitter(k,h);
  const rim=(z,v,d=0)=>{
    const [x,y]=deck(nose,z);
    return [x+d-.021*v*v,y-.041*v+.003,z];
  };
  surface(color,128,7,(u,t)=>rim(.997*sin(PI*(u-.5)),t));
  // Set the radiator back from the opening. Narrow fences extend to
  // the floor, with diagonals behind the perforated guard.
  const intake=(z,t,d=0)=>{
    const [x,y]=rim(z,1);
    return [x-.102+d,mix(.064,y,t),z];
  };
  surface(m.inner,92,8,(u,t)=>intake(1.987*(u-.5),t));
  join(k,m.carbon,92,u=>rim(1.986*(u-.5),1),u=>intake(1.986*(u-.5),1),7);
  if(!k.low) {
    for(let j=-40;j<=40;j++) {
      const z=.015*j;
      rod(m.mesh,intake(z,0,.006),intake(z,1,.006),.0025,.0025,5);
    }
    for(let j=1;j<14;j++) tube(m.mesh,line(26,u=>intake(1.21*(u-.5),j/14,.009)),.0018);
    rod(m.metal,intake(0,0,.015),intake(0,1,.015),.009);
  }
  for(const s of sides) {
    eyes(k,h,s);
    for(const z of [.595,.718,.867]) {
      const wall=(u,t)=>intake(s*(z-.04*t),t,.143*u);
      surface(m.carbon,8,11,wall);
      tube(m.carbon,line(13,t=>wall(1,t)),.009);
    }
    if(!k.low) for(const q of [0,1]) {
      tube(m.mesh,line(18,u=>intake(s*(.024+.544*u),q?u:1-u,.013)),.006);
    }
    const cheek=(u,t,d=0)=>{
      const z=s*mix(.737+.041*(1-t)-.032*sin(t*PI),.997,u);
      const [x,y]=rim(z,1);
      return [x+d-.032*(1-t),mix(.069+.019*u,y,t),z*(1-.04*u*(1-t))];
    };
    surface(color,40,17,cheek);
    join(k,m.carbon,16,t=>cheek(0,t),t=>intake(.731*s,t),6);
    // Auxiliary endurance light cassette inside the brake inlet.
    join(k,m.pan,34,t=>cheek(1,t),t=>h.flank(nose,mix(.08,h.edge(nose),t),s));
    const fog=(u,v,d=0)=>cheek(.314+.239*u,.488+.446*v,d+.004);
    aperture(k,fog,m.carbon,m.inner,.11,.544);
    if(!k.low) for(const i of [-1,1]) for(let j=-1;j<=1;j++) {
      const p=fog(i*.365,j*.515,.009);
      rod(m.mesh,p,[p[0]+.01,p[1],p[2]],.019,.021);
      rod(m.chrome,[p[0]+.01,p[1],p[2]],[p[0]+.014,p[1],p[2]],.014);
    }
    // Two concave flicks wrap from bumper to wheel opening. The higher
    // element climbs more steeply and projects beyond the lower one.
    for(const j of [0,1]) {
      const flick=(u,v,d=0)=>{
        const z=.842+.147*sin(PI*.5*u);
        const x=sweep(nose,z/.997)-.359*u**4;
        const over=.087*v*(.25+.75*sin(PI*u)**.56);
        return [x+over*(1-u),.132+j*.104+.028*(1-u)**2+(.117+.044*j)*u**3+.027*v*v+d,
          s*(z-.019+over*u+.029*u**3)];
      };
      for(const d of [0,.009]) surface(m.carbon,37,7,(u,v)=>flick(u,v,d));
      join(k,m.mesh,37,u=>flick(u,1),u=>flick(u,1,.009));
      tube(m.carbon,line(26,u=>flick(u,1,.005)),.005);
    }
    // Bonnet shut line, flush catches and the radiator duct wall.
    if(!k.low) {
      tube(m.inner,line(66,t=>deck(1.122+1.397*t,s*(.571-.18*t-.241*t**10),.006)),.0021);
      const fastener=(u,v,d)=>deck(2.336+.061*u,s*(.198+.026*v-.023*u),.005+d);
      aperture(k,fastener,m.carbon,m.black,.107,.731);
      rod(m.metal,fastener(-.46,0,.008),fastener(.16,0,.007),.006);
    }
  }
  const vent=(u,v,d=0)=>{
    const z=.405*(2*u-1)*(1-.057*v);
    return deck(1.254+.068*z*z+.169*v,z,.01+d);
  };
  surface(m.black,76,21,vent);
  for(const s of sides) join(k,m.inner,24,t=>vent(s>0?1:0,t),t=>deck(1.254+.169*t,s*(.439-.018*t),.004),7);
  if(!k.low) for(let j=1;j<39;j++) tube(m.mesh,line(12,t=>vent(j/39,t,.004)),.002);
  tube(m.carbon,line(53,t=>vent(t,0,.003)),.007);
  tube(m.enamel,[[2.43,.304,.397],[2.581,.313,.397],[2.608,.26,.397],[2.477,.267,.397]],.012);
  if(!k.clay) mclarenMark(k,(u,t)=>deck(2.412-.038*t,(.5-u)*.171,.011),'#f4f4f5',true);
}
