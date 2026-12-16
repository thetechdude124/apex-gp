import { PI, sin, cos, mix, sides } from './surfaces.js';
import { tireHalfWidth } from './wheels.js';

export function runningGear(k,spec,mono) {
  const {m,rod,oval}=k;
  const {a,b,radius:r,track}=spec;
  const senior=spec.id==='formA', detailed=senior || spec.id==='formB' && !k.low;
  // The inner face is shared with the wheel builder. Uprights overlap the
  // backing plate, and every arm starts inside the sampled chassis surface.
  for(const front of [true,false]) for(const s of sides) {
    const x=front?a:-b;
    const brake=track-2*tireHalfWidth(spec,front);
    const p=(dx,dy,inset=0)=>[x+dx,r+dy,s*(brake-inset)];
    const upper=p(-.009,.102,.039), lower=p(.017,-.102,.04);
    const link=p(-.063,.006,.036);
    rod(m.inner,p(0,0,.024),p(0,0,-.04),.167,.181,40);
    rod(m.metal,p(0,0,.038),p(0,0,.008),.044,.077,20);
    rod(m.carbon,lower,upper,.033,.028);
    rod(m.carbon,p(0,0,.023),link,.024);
    for(const joint of [upper,lower,link]) oval(m.mesh,joint,[.026,.026,.023]);
    const mount=(dx,theta)=>{
      const [px,y,z]=mono(x+dx,s*theta);
      const socket=[px,y,z-s*.009];
      oval(m.carbon,socket,[.043,.024,.025]);
      return socket;
    };
    // The wishbones, steering link and diagonal all terminate in the
    // same three upright joints, even on the short-wheelbase car.
    for (const [dx,t,joint,radius] of [
      [front ? .184:.316,.951,upper,.017],[-.397,.937,upper,.017],
      [front ? .229:.285,2.379,lower,.019],[-.421,2.32,lower,.018],
      [-.236,1.52,link,.012],[front?-.475:.469,.461,lower,.016]
    ]) {
      const root=mount(dx,t), r0=radius*(senior?1.21:1);
      const at=t=>root.map((v,i)=>mix(v,joint[i],t));
      if(detailed && joint!==link) {
        // A thin trailing edge and a fuller leading edge at the tub.
        k.surface(m.carbon,9,16,(u,v)=>{
          const [x,y,z]=at(u), ang=2*PI*v, w=r0*(1-.18*u);
          return [x+w*(1.8-.52*u*u)*cos(ang),y+w*sin(ang)*(1+.22*cos(ang)),z];
        });
      } else rod(m.carbon,root,joint,r0,r0*.8);
      if(detailed && !k.low) {
        rod(m.mesh,at(.01),at(.106),r0*1.29,r0*1.13,16);
        rod(m.metal,at(.092),at(.113),r0*1.15,r0*1.13,16);
        rod(m.mesh,at(.865),joint,r0*.95,r0*.83,16);
      }
    }
    if(!detailed) continue;
    // Steering arm, bearing caps and the rear half-shaft with CV boots.
    rod(m.mesh,lower,link,.018,.017);
    rod(m.mesh,link,upper,.017,.018);
    if(!k.low) for(const [x,y,z] of [upper,lower,link]) {
      rod(m.metal,[x,y,z],[x,y,z-s*.031],.016,.014,6);
      rod(m.inner,[x,y,z-s*.03],[x,y,z-s*.033],.008,.008,6);
    }
    if(!front) {
      rod(m.mesh,[x,r,0],p(0,0),.025);
      for(const offset of [.205,brake-.087]) {
        rod(m.rubber,[x,r,s*(offset-.05)],[x,r,s*(offset+.045)],.041,.032);
        if(!k.low) for(let i=0;i<4;i++) {
          const z=offset-.046+.021*i;
          rod(m.carbon,[x,r,s*z],[x,r,s*(z+.012)],.046-i*.002);
        }
      }
    }
  }
}
