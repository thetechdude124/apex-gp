import { PI, cos, sin, mix } from './surfaces.js';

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
