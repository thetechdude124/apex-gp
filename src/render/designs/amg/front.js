import { cos, mix, PI, sides, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { join, line } from '../studies/skin.js';
import { star } from './identity.js';

function grille(k,{front,mouth,chin,opening}) {
  const {surface,m,tube,rod}=k;
  const grillePoint=(u,v,d=0)=>{
    const z=opening*u;
    return front(z,mix(chin(z),mouth(z),v),d);
  };
  // Recess the screen behind the painted return. The bumper carries
  // around both lower corners to the bottom of the centre intake.
  surface(m.black,106,22,(u,v)=>grillePoint(2*u-1,v,-.081));
  for(const t of [0,1]) {
    surface(m.inner,126,6,(u,v)=>grillePoint(2*u-1,t,-.084*v));
    surface(m.paint,126,4,(u,v)=>grillePoint(2*u-1,t,-.009*v+.002*sin(PI*v)));
  }
  if(!k.low) {
    for(let j=-39;j<=39;j++) {
      const x=j/40;
      join(k,m.mesh,10,u=>grillePoint(x,u,-.078),u=>grillePoint(x+.003,u,-.078),1);
    }
    for(let j=1;j<24;j++) {
      const y=.116+.019*j;
      surface(m.mesh,80,1,(u,v)=>{
        const z=(u*2-1)*opening;
        return front(z,Math.min(mouth(z),Math.max(chin(z),y+v*.0017)),-.077);
      });
    }
  }
  const divider=(u,d=0)=>grillePoint(u,Math.min(1,.084/Math.max(.001,mouth(opening*u)-chin(opening*u))),d);
  tube(m.inner,line(60,u=>divider(2*u-1,-.005)),.009);
  if(k.distant) return;
  // The blades are bowed through their height and have a deep black
  // chord terminating in a rounded machined leading edge.
  for(let j=-6;j<=6;j++) {
    const z=j*.0915;
    const vane=(u,d=0,w=0)=>{
      const y=mix(chin(z)+.08,mouth(z)+.002,u);
      return front(z*(1.012-.039*u)+w,y,.003+.013*sin(PI*u)+d);
    };
    if(!j) continue;
    for(const s of sides) surface(m.inner,22,3,(u,t)=>vane(u,-.081*t,s*(.006+.009*t)));
    surface(m.metal,26,6,(u,t)=>vane(u,.003*sin(PI*t),.008*cos(PI*t)));
    tube(m.chrome,line(19,u=>vane(u,.004,-.003)),.0023,false,20);
  }
  const x=front(0,.377)[0]+.027;
  rod(m.black,[x-.096,.377,0],[x,.377,0],.133,.129,52);
  star(k,(u,v,d)=>[x+.002+d,.377+v,-u],.128);
  if(!k.low) {
    star(k,(u,v,d)=>[2.266-v,.647+.392*v+d,-u],.035);
    for(const s of sides) {
      const [a,b,c]=divider(.563*s);
      k.box(m.carbon,[a-.037,b-.04,c],[.081,.079,.042]);
      rod(m.metal,[a,b-.036,c],[a+.008,b-.036,c],.007);
    }
    const hook=front(.487,.416,.03);
    rod(m.black,[hook[0]-.118,hook[1],hook[2]],hook,.015);
    tube(m.enamel,line(18,t=>[hook[0]+.032+.039*cos(2*PI*t),hook[1]+.024*sin(2*PI*t),hook[2]-.023*sin(2*PI*t)]).slice(0,-1),.007,true,24);
  }
}

function lamp(k,spec,{front},s) {
  const {surface,m,tube}=k;
  // A hooked DRL enclosing the LED blades on the Evo. Both edges bow
  // independently so the lamp narrows to a tip on the wheelhouse.
  const lens=(u,v,d=0)=>{
    const z=.601+.314*u+.034*(v-.5)+.013*u*(1-u);
    const low=.421+.028*u+.067*u**5;
    const high=.536+.097*u+.009*sin(PI*u)-.026*u**7;
    return front(z*s,mix(low,high,v),d+.003+.005*sin(PI*u)*sin(PI*v));
  };
  const at=(u,v,d)=>lens(.5+.499*u,.5+.499*v,d);
  aperture(k,at,m.inner,m.lens,.062,.46);
  if(s>0) spec.lampAt=lens(.41,.58,.039);
  if(!k.distant) {
    for(let j=0;j<4;j++) {
      const x=.243+j*.132;
      const module=(u,v,d)=>lens(x+.099*u+.027*v,.32+.359*v,d+.011);
      surface(m.metal,7,6,(u,v)=>module(u,v,.006*sin(PI*u)));
      surface(m.inner,5,5,(u,v)=>module(.11+.76*u,.11+.79*v,.009));
      for(const a of [.08,.74]) surface(m.chrome,3,6,(u,v)=>module(a+u*.154,v,.013));
      surface(m.light,5,3,(u,v)=>module(.069+.862*u,.063+.101*v,.012));
    }
    for(let i=0;i<5;i++) {
      const x=.205+.118*i;
      surface(m.mesh,5,4,(u,v)=>lens(x+.083*u,.141+.086*v,.012+.006*sin(PI*v)));
    }
    tube(m.mesh,line(25,u=>lens(.064+.809*u,.862,.016)),.004);
  }
  const path=[...line(28,t=>lens(.869-.749*t,.764,.024)),
    ...line(12,t=>lens(.12-.065*sin(PI*t),.565+.199*cos(PI*t),.024)).slice(1),
    ...line(19,t=>lens(.12+.387*t,.366-.039*t,.024)).slice(1)];
  tube(m.light,path,.0073,false,60);
  if(k.distant) return;
  surface(m.cover,36,18,(u,v)=>lens(.5+(u-.5)*(.964-.228*(2*v-1)**4),.062+.861*v,.031));
  // Optional endurance light cassette, set low in the front corner.
  const pod=(u,t,d=0)=>front(s*(.786+.102*u-.036*t),.291+.088*t-.007*u,.007+d);
  aperture(k,pod,m.inner,m.lens,.091,.38);
  for(const a of [-1,1]) for(const b of [-1,1]) {
    const cell=(u,v,d=0)=>pod(a*.382+.316*u,b*.407+.318*v,d+.009);
    aperture(k,cell,m.metal,m.mesh,.177,.73);
    surface(m.chrome,8,7,(u,v)=>cell(u*1.34-.67,v*1.37-.686,.016+.004*sin(PI*v)));
    for(const edge of [-1,1]) surface(m.metal,3,8,(u,v)=>cell(edge*(.46+.195*u),v*1.36-.68,.024+.004*v));
    surface(m.light,7,3,(u,v)=>cell(u*1.09-.544,v*.31-.12,.022));
  }
  surface(m.cover,20,9,(u,v)=>pod(u*1.79-.895,v*1.76-.88,.036));
}

function splitter(k,{front,width,nose}) {
  const {surface,m}=k;
  const perimeter=(u,t)=>{
    const a=u*PI*.5;
    return [1.729+.729*Math.sign(cos(a))*Math.pow(Math.abs(cos(a)),.572),
      .064+.028*t+.013*u**6,1.021*Math.sign(sin(a))*Math.abs(sin(a))**.515];
  };
  for(const t of [0,1]) surface(m.carbon,94,11,(u,v)=>{
    const [x,y,z]=perimeter(2*u-1,t);
    return [mix(1.725,x,v),y+.006*sin(PI*v),z];
  });
  surface(m.carbon,94,4,(u,v)=>perimeter(2*u-1,v));
  if(k.distant) return;
  k.tube(m.mesh,line(78,u=>perimeter(2*u-1,.76)),.003);
  for(const s of sides) {
    const trim=(u,v)=>{
      const p=front(s*(.536+.375*u),.102+.012*v,.005);
      return [p[0]+.053*(1-v),p[1],p[2]+s*.026*(1-v)];
    };
    surface(m.paint,14,3,trim);
    const flick=(u,v)=>{
      const p=front(s*(.681+(width(nose)-.681)*sin(u*PI*.5)),.155+.129*u**3,.002);
      const span=.138*sin(PI*u)**.79;
      return [p[0]+v*span*(1-u*u),p[1]+v*span*(u-.43)*.59+.014*sin(PI*v)*sin(PI*u),p[2]+s*.818*span*u*v];
    };
    surface(m.carbon,36,9,flick);
    join(k,m.inner,36,u=>flick(u,1),u=>flick(u,.97).map((n,i)=>i===1?n-.009:n));
    k.tube(m.mesh,line(36,u=>flick(u,1)),.0025);
    surface(m.carbon,40,5,(u,v)=>{
      const p=front(s*mix(.677,width(nose),u),.091+.078*v+.012*u,.008);
      return [p[0]+.039*(1-v),p[1],p[2]+s*.019*(1-v)];
    });
  }
}

export function amgFront(k,spec,shell) {
  grille(k,shell);
  splitter(k,shell);
  for(const s of sides) lamp(k,spec,shell,s);
  if(k.distant) return;
  const {m,surface,tube,rod}=k, {deck}=shell;
  // The radiator ramp is sunk into the centre of the bonnet.
  const vent=(u,t,d=0)=>deck(1.588+.107*t+.027*u*u,u*(.334-.022*t),.006+d);
  surface(m.black,48,18,(u,t)=>vent(2*u-1,t));
  for(let j=-6;j<=6;j++) {
    join(k,m.mesh,11,u=>vent(j*.142,u,.002),u=>vent(j*.142+.006,u,.002),1);
  }
  for(const s of sides) {
    const slot=(u,v,d=0)=>deck(1.134+.487*u-.074*v,s*(.747+.174*v-.019*u),.006+d);
    surface(m.inner,28,14,slot);
    for(let j=0;j<6;j++) {
      const blade=(u,v)=>slot(.022+.153*j+.156*u,.037+.923*v,.003+.024*u*sin(v*PI)**.43);
      surface(m.carbon,6,13,blade);
      tube(m.mesh,line(14,v=>blade(1,v)),.002,false,14);
    }
    if(k.low) continue;
    const shut=line(54,u=>deck(.557+1.678*u,s*(.641-.069*u-.048*u**8),.003));
    tube(m.inner,shut,.0021);
    for(const x of [.762,2.037]) {
      const z=x>1?.518:.591;
      const pin=(u,v,d=0)=>deck(x+.053*u,s*(z+.029*v),.004+d);
      aperture(k,pin,m.inner,m.black,.132,.93);
      rod(m.gold,pin(-.28,0,.009),pin(.34,0,.01),.006);
    }
  }
  tube(m.inner,line(64,u=>deck(2.235+.022*sin(PI*u),1.048*(u-.5),.003)),.002);
}
