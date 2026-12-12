import { PI, cos, sin, mix, signedPow } from './surfaces.js';

// Trace a seal and lens on the actual panel, with local coordinates for the
// optics. The reflective bowl and light guide are separate from the emitter.
export function lampCase(k,point,shape=.57) {
  const {m,surface}=k;
  const ring=(a,r,d)=>point(signedPow(cos(a*2*PI),shape)*r,signedPow(sin(a*2*PI),shape)*r,d);
  surface(m.inner,64,3,(u,v)=>ring(u,1.044-.059*v,.001+.007*v));
  surface(m.mesh,64,3,(u,v)=>ring(u,.986-.037*v,.009+.003*sin(v*PI)));
  surface(m.lens,64,13,(u,v)=>ring(u,.955*(1-v),.009+.002*v));
  if (!k.low) surface(m.cover,64,12,(u,v)=>ring(u,.986*v,.009+.036*(1-v**3)));
  return ring;
}

export function projector(k,point,x,y,rx,ry) {
  const {m,surface}=k;
  function ring(u,r,d) {
    const a=u*PI*2;
    return point(x+rx*r*cos(a),y+ry*r*sin(a),d);
  }
  const shell=(mat,r0,r1,d0,d1)=>surface(mat,26,2,(u,v)=>ring(u,mix(r0,r1,v),mix(d0,d1,v)));
  shell(m.black,1.105,1,.008,.019);
  shell(m.chrome,1,.89,.019,.02);
  shell(m.metal,.89,.677,.02,.012);
  if (k.low) {
    shell(m.light,.67,0,.018,.02);
    return;
  }
  // Faceted reflector, a convex projection lens and an inset bright pupil.
  surface(m.chrome,48,3,(u,v)=>ring(u,.836-.176*v,.019-.004*v+.0017*cos(u*24*PI)));
  shell(m.inner,.679,.589,.016,.021);
  surface(m.lens,32,8,(u,v)=>ring(u,v*.598,.031-.012*v*v));
  shell(m.light,.398,.35,.027,.028);
  surface(m.light,24,5,(u,v)=>ring(u,.254*v,.032-.001*v*v));
  surface(m.chrome,14,2,(u,v)=>ring(.043+.293*u,.478+.039*v,.025));
}

// Small individual optical cells inside a shared lamp housing.
export function led(k,point,x,y,rx,ry,lit=true) {
  const {m,surface}=k;
  const shape=(u,v,d)=>point(x+u*rx,y+v*ry,d);
  surface(m.metal,4,4,(u,v)=>shape(2*u-1,2*v-1,.014+.005*(2*u-1)**2));
  surface(lit?m.light:m.lens,5,4,(u,v)=>shape(1.61*u-.805,1.44*v-.72,.021+.002*sin(u*PI)));
}

// Project the perimeter onto the fairing. The optical cells themselves
// sit on one inclined carrier so they stay round in a head-on view.
export function prototypeLamp(k,spec,top,end) {
  const {m,tube,surface}=k, {p2,variant:v}=spec;
  const cx=end-(p2?.181:.206), width=p2?.127:.119;
  const height=p2?.116:.109;
  const [,cy,cz]=top(cx,.03), s=Math.sign(cz);
  const skew=(v===3?.034:.018);
  const at=(u,t,d=0)=>{
    const x=cx-(p2?.102:.137)*t-skew*u;
    const [px,y,z]=top(x,.024+u*(p2?.646:.718)*(1-.077*t));
    const flat=Math.max(0,1-Math.max(Math.abs(u),Math.abs(t))**4);
    return [px+.005+d*.81,mix(y,cy+height*t,flat)+.006+d*.64,
      mix(z,cz+s*u*width,flat)];
  };
  const edge=lampCase(k,at,p2?.482:.387);
  const guide=(lo,hi,r,mat,w)=>tube(mat,Array.from({length:45},(_,i)=>
    edge(mix(lo,hi,i/44),r,.019)),w);
  guide(.107,.413,.865,m.metal,.003);
  if(!p2) {
    // Paired, individually recessed endurance LED reflectors under a
    // common lens. The lower cornering row has its own separator.
    for(let j=0;j<3;j++) {
      const y=.512-j*.497;
      for(const x of [-.399,.188]) {
        surface(m.mesh,8,4,(u,t)=>at(x+.542*(u-.5),y+.448*(t-.5),.014));
        for(const dx of [-.126,.126]) {
          projector(k,at,x+dx,y,.112,.145);
        }
      }
      if(j<2) tube(m.inner,[at(-.68,y-.244,.019),at(.45,y-.244,.019)],.004);
    }
    guide(-.247,.074,.796,m.light,.005);
    for(let j=0;j<5;j++) led(k,at,.622,.552-.253*j,.045,.057);
  } else {
    const rows=v===2 ? [[-.136,.344],[-.136,-.356]] :
      v===3 ? [[-.39,.351],[.278,.351],[-.062,-.326]] :
      [[-.402,.282],[.235,.282],[-.402,-.347],[.235,-.347]];
    for(const [x,y] of rows) {
      const r=v===2?.296:.246;
      projector(k,at,x,y,r,r*1.106);
    }
    if(v===1 || v===3) guide(-.346,.034,.807,m.light,.005);
    else for(let j=0;j<6;j++) led(k,at,.679,.536-j*.21,.063,.071);
    for(let j=0;j<5;j++) led(k,at,-.525+j*.236,.718,.078,.038);
  }
  if(s>0) spec.lampAt=at(0,0,.036);
}
