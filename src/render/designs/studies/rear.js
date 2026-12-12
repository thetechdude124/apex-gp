import { abs,mix,PI,sin,sides } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { foil } from '../aero.js';
import { blend,ease,join,line } from './skin.js';

function rainLight(k,x,y,height,cols,rows) {
  const {m,box}=k;
  const cell=height/rows;
  box(m.carbon,[x,y,0],[.044,height+.015,cols*cell+.012]);
  for(let i=0;i<rows;i++) for(let j=0;j<cols;j++) {
    box(m.red,[x-.024,y+cell*(i-(rows-1)/2),cell*(j-(cols-1)/2)],[.006,cell*.58,cell*.56]);
  }
}

function rsrTail(k,{variant:v},{deck,tail,back}) {
  const {surface,tube,m}=k;
  const lift=[.11,.139,.118,.091][v];
  // The ducktail is a painted bridge over a dark center outlet. The 991
  // lamps terminate at its sides, with a separate return below each lens.
  const lip=(f,t)=>{
    const z=f*.642, shape=1-ease((abs(f)-.67)/.33);
    const [x,y]=deck(tail+.018+.206*(1-t),z);
    return [x-.105*shape*t*t,y-.003+t*t*(lift*shape+.008),z];
  };
  const lower=(f,t)=>{
    const a=lip(f,1), z=a[2];
    const b=back(z,.722+.022*(1-f*f),-.005);
    return blend(a,b,t);
  };
  surface(m.paint,88,13,(u,t)=>lip(2*u-1,t));
  surface(m.paint,88,9,(u,t)=>lower(2*u-1,t));
  for(const s of v===1 || v===2 ? [-1,1] : [0]) {
    const band=u=>.081*(s?s*(.647+.269*u):2*u-1)/.642;
    surface(m.accent,8,16,(u,t)=>{
      const [x,y,z]=lip(band(u),t);
      return [x-.002*t,y+.003,z];
    });
    surface(m.accent,8,9,(u,t)=>{
      const [x,y,z]=lower(band(u),t*.344);
      return [x-.003,y+.003*(1-t),z];
    });
  }
  const grille=(u,t,d=0)=>{
    const f=.66*u*(1+.073*t);
    const [x,y,z]=lower(f,.344+.569*t+.105*u**12*(1-t));
    return [x-.006-d,y,z];
  };
  surface(m.black,64,12,(u,t)=>grille(2*u-1,t));
  tube(m.carbon,line(47,u=>grille(2*u-1,0)),.004);
  for(let j=0;j<3;j++) surface(m.mesh,52,3,(u,t)=>grille(u*1.97-.985,.171+.29*j+.056*t,.002));
  const rain=grille(0,.48,.02);
  rainLight(k,rain[0],rain[1],.041,6,3);
  for(const s of sides) {
    const lamp=(u,t,d=0)=>{
      const z=.429+.499*u-(.008+.012*t+.013*sin(PI*t))*(1-u);
      const f=1-ease((u-.572)/.428);
      const y=.672+.025*(1-u*u)-.043*u*(1-u)+(.043+.007*(v===1)-.009*(v===3))*t*f+.008*t*(1-u);
      return back(s*z,y,.008+d);
    };
    // Narrow at the outside and hooked at the engine cover, the light
    // follows the panel all the way round the haunch, including its seal.
    surface(m.inner,68,12,(u,t)=>lamp(u,2*t-1));
    const lens=(u,t,d=0)=>lamp(.019+.838*u,t,.006+d);
    surface(m.garnet,63,10,(u,t)=>lens(u,t*1.906-.953,.004*sin(u*PI)));
    surface(m.lens,52,5,(u,t)=>lens(u,-.528+.965*t,.011));
    const guide=(u,t,d=0)=>lens(.012+.866*u,.495+.387*t-.268*u*u,.014+d);
    surface(m.red,66,4,(u,t)=>guide(u,t,.003*sin(PI*t)));
    tube(m.red,line(47,u=>lens(.029+u*.717,-.627,.013)),.0034);
    surface(m.chrome,36,6,(u,t)=>lens(.074+.456*u,-.357+.237*t,.016));
    if(!k.low) {
      for(let j=0;j<21;j++) surface(m.metal,3,2,(u,t)=>lens(.075+.016*j+.005*u,-.381+.406*t,.018));
      surface(m.cover,49,8,(u,t)=>lens(u,t*2-1,.005+.024*sin(t*PI)));
    }
    const duct=(u,t,d=0)=>back(s*(.777+.116*u*(1+.146*t)-.012*t),
      .399+.033*t-.01*u+.01*u*u,.011+d);
    aperture(k,duct,m.paint,m.black,.077,.443);
    surface(m.carbon,24,5,(u,t)=>duct(1.7*u-.85,.537+.163*t,.009+.013*t));
    const latch=(u,t,d=0)=>back(s*(.904+.009*u+.005*t),.636+.027*t,.007+d);
    aperture(k,latch,m.mesh,m.inner,.122,.414);
    if(!k.low) for(const h of [-.574,.574]) k.rod(m.metal,latch(0,h),latch(0,h,.014),.003);
    // Three high-pressure outlets sit between the wing feet.
    for(let j=0;j<3;j++) {
      const slot=(u,t,d=0)=>deck(tail+.281+.068*j+.026*t,s*(.19+.173*u),.005+d);
      aperture(k,slot,m.mesh,m.inner,.081,.331);
      surface(m.carbon,22,4,(u,t)=>slot(1.856*u-.928,.251*t,.007+.015*t));
    }
  }
}

function vantageTail(k,{variant:v},{deck,back,tail,exit}) {
  const {surface,tube,rod,m}=k;
  // Continuous kick-up at the center with an S bend into each light.
  const crest=z=>.744+[.115,.138,.12,.095][v]*(1-ease((abs(z)-.311)/.268))-.054*(abs(z)/.878)**4-.017*(z/.63)**2;
  const trailing=(z,d=0)=>{
    const [x]=back(z,.728);
    return [x-.039-d,crest(z),z];
  };
  const shoulder=(u,t)=>{
    const z=(u*2-1)*.87;
    const a=deck(tail+.303,z,-.003), b=trailing(z);
    const [x,y]=blend(a,b,t);
    return [x,y-.025*sin(t*PI),z];
  };
  surface(m.paint,112,14,shoulder);
  const underside=(z,t)=>blend(trailing(z),back(z,.605+.037*(1-(z/.87)**4),.011),t);
  const lip=(u,t)=>underside((u*2-1)*.87,t);
  surface(m.paint,112,14,lip);
  for(const f of [0,1]) join(k,m.trim,27,t=>lip(f,t),t=>back((2*f-1)*.87,lip(f,t)[1]));
  const ledge=(u,t)=>{
    const z=(u*2-1)*.583, [x,y]=underside(z,.863+t*.137);
    return [x-.007,y,z];
  };
  surface(m.inner,66,5,ledge);
  if(v===0 || v===3) surface(m.accent,5,10,(u,t)=>{
    const z=(u*2-1)*.019;
    const [x,y]=shoulder(.5+z/1.74,.76+.24*t);
    return [x-.002*t,y+.004,z];
  });
  const lamp=(z,f,d=0)=>{
    const t=(.009+f*(.041+.021*ease((abs(z)-.571)/.229)))/(crest(z)-.642+.037*(z/.87)**4);
    const [x,y]=underside(z,t);
    return [x-.007-d,y,z];
  };
  surface(m.lens,159,10,(u,t)=>lamp((2*u-1)*.865,t));
  for(let j=0;j<3;j++) {
    const mat=(j===0 || v===2 && j===2)?m.red:m.garnet;
    surface(mat,169,4,(u,t)=>lamp(.82*(2*u-1),.065+.317*j+.205*t,.005+.003*sin(PI*t)));
  }
  tube(m.mesh,line(135,u=>lamp(.862*(2*u-1),1,.004)),.0032);
  surface(m.cover,122,7,(u,t)=>lamp(.851*(2*u-1),t,.012+.004*sin(PI*t)));
  for(const s of sides) {
    const split=t=>lamp(s*.562,t,.016);
    tube(m.inner,line(9,split),.005);
    // Open louver stacks form the two outboard corners of the bumper.
    const outlet=(u,t,d=0)=>back(s*(.849+.055*u-.011*t),.502+.167*t-.008*u,.008+d);
    aperture(k,outlet,m.carbon,m.black,.082,.292);
    for(let j=0;j<6;j++) surface(m.mesh,14,7,(u,t)=>outlet(1.79*u-.894,-.822+.292*j+.11*t-.048*u,.009+.027*t));
    const socket=(u,t,d=0)=>back(s*.728+.033*u,.562+.033*t,.003+d);
    aperture(k,socket,m.paint,m.inner,.211,.959);
    rod(m.mesh,socket(0,0),socket(0,0,.013),.01,.013,12);
  }
  // Folded bumper recess with a trapezoidal center pod and rain light.
  const valance=(f,t,d=0)=>{
    const z=f*mix(.489,.343,t),y=mix(.501,exit(z)+.024,t);
    return back(z,y,.005+.046*(1-t)*(1-f**6)+d);
  };
  surface(m.trim,66,9,(u,t)=>valance(2*u-1,t));
  join(k,m.trim,66,u=>valance(2*u-1,0),u=>back(.489*(2*u-1),.513));
  const pod=(u,t)=>{
    const [x,y,z]=valance((2*u-1)*(.352-.207*t),.698*t);
    return [x-.024,y,z];
  };
  surface(m.paint,44,7,pod);
  for(const f of [0,1]) join(k,m.trim,26,t=>pod(f,t),t=>valance((2*f-1)*(.352-.207*t),.698*t));
  rainLight(k,pod(.5,.08)[0]-.006,.441,.094,3,5);
  const camera=back(0,.589,.014);
  rod(m.black,camera,back(0,.589,.061),.02,.019,18);
  rod(m.lens,back(0,.589,.06),back(0,.589,.064),.011,.011,18);
}

// The ramp starts on the flat floor behind the axle. Its full-width
// trailing face is visible from below and links the vertical strakes.
function tunnel(k,{b,variant:v},{tail,back,exit,rsr,width,flank,bottom}) {
  const {m,surface,tube}=k;
  const half=rsr?.557+.041*(v===1):.732+.028*(v===2);
  const depth=rsr?.156:.122;
  const exitX=tail-(rsr?.113:.094), level=rsr?.279:.241;
  const ramp=(f,t,d=0)=>{
    const turn=ease((abs(f)-.88)/.12);
    return [mix(-b-.134,exitX+.039*turn,t),.048+(level-.048-.044*turn)*t*t+d,
      f*half*(.927+.073*t)];
  };
  surface(m.carbon,66,35,(u,t)=>ramp(2*u-1,t));
  const roof=(f,d=0)=>back(f,exit(f),d);
  const opening=rsr?.722:.838;
  join(k,m.carbon,106,u=>roof(opening*(2*u-1)),u=>roof(opening*(2*u-1),-depth));
  join(k,m.black,98,u=>roof(opening*(2*u-1),-depth),u=>ramp(2*u-1,.748));
  const edge=f=>ramp(f,1);
  join(k,m.mesh,73,u=>edge(2*u-1),u=>ramp(2*u-1,1,.014));
  tube(rsr?m.mesh:m.accent,line(74,u=>ramp(2*u-1,1,.014)),rsr?.006:.009);
  const spacing=rsr?(v===2?[.221,.597,1]:[.466,1]):(v===2?[.337,.67,1]:[.213,.424,.703,1]);
  for(const s of sides) {
    for(const f of spacing) {
      const blade=(t,u,d=0)=>{
        const [x,y,z]=ramp(s*f,.22+.78*t,.008);
        return [x+.032*u*t,mix(y,.041+.023*t,t>.08?u:u*t/.08),z+s*(d+.018*u*t*sin(PI*u))];
      };
      for(const h of sides) surface(m.carbon,32,7,(t,u)=>blade(t,u,h*.005));
      join(k,m.mesh,14,u=>blade(1,u,-.005),u=>blade(1,u,.005));
      tube(!rsr && f===1?m.accent:m.mesh,line(13,u=>blade(1,u)),f===1?.007:.004);
    }
    const fence=u=>{
      const [x,y,z]=edge(s);
      const foot=roof(s*opening);
      return [mix(x,foot[0],u),mix(y,foot[1],u)-.061*sin(PI*u),mix(z,foot[2],u)];
    };
    join(k,m.carbon,32,fence,u=>roof(s*mix(half,opening,u),-.008));
    tube(rsr?m.carbon:m.accent,line(25,fence),.005);
    // Connect the ramp to the rear wheel liner through the return under
    // the bumper. The outer edge follows the actual paint cut line.
    const border=u=>{
      if(u<.6) {
        const x=mix(-b-.362,tail,u/.6);
        return flank(x,bottom(x),s);
      }
      return roof(s*mix(width(tail),opening,(u-.6)/.4));
    };
    const junction=u=>u<.6?ramp(s,mix(.223,1,u/.6)):fence((u-.6)/.4);
    join(k,m.carbon,65,border,junction,12);
    join(k,m.inner,12,t=>blend(border(0),junction(0),t),t=>[-b-.362,.075,s*mix(.946,.526,t)]);
  }
}

function rearWing(k,{variant:v},{rsr,tail,deck}) {
  const {m,surface,tube,plate,rod}=k;
  const x=tail-[.207,.182,.236,.195][v], span=(rsr?.947:1.001)+[0,.012,.05,.023][v];
  const chord=(rsr?.383:.343)+[0,.012,.033,-.021][v];
  const height=(rsr?1.29:1.168)+[0,.027,.052,-.034][v], rise=rsr?.104:.086;
  const blade=foil(k,rsr && !v?m.paint:m.carbon,span,t=>[x+chord+.016*t*t,height-rise+.007*t*t,chord,rise,.057],80);
  join(k,m.carbon,78,u=>blade(2*u-1,1),u=>{
    const [x,y,z]=blade(2*u-1,1);return [x,y+.014,z];
  });
  const base=tail+(rsr?.435:.416), mount=rsr?.452:.536;
  for(const s of sides) {
    const foot=(u,t,d=0)=>deck(base+.12*u,s*(mount+.043*t),.002+d);
    aperture(k,foot,m.carbon,m.mesh,.111,.441);
    const y=foot(0,0)[1]-.027, f=s*mount/span;
    const [px,py]=blade(f,.507,-1),[lead,low]=blade(f,0);
    const strut=rsr ? [[base+.098,y],[base-.05,y],[px-.064,py+.004],[px+.107,py+.018]] :
      [[base+.036,y],[base-.045,y],[lead+.032,low-.031],[lead+.015,low+.039],
      [px+.043,py+.056],[px-.024,py+.037],[px-.021,py+.091],[lead+.032,low+.115],
      [lead+.093,low+.071],[lead+.1,low+.017]];
    plate(m.carbon,strut,s*mount,.024,.004);
    if(v===2) {
      const gusset=[[base-.144,y-.011],[base+.043,y-.011],
        [mix(base,rsr?px:lead,.68),mix(y,rsr?py:low,.68)]];
      plate(m.trim,gusset,s*mount,.029,.003);
    }
    // Two cheek plates carry the wing setting pins. The feet follow
    // the deck camber and the saddle follows the local foil chord.
    const point=(u,t,d=0)=>[mix(base,rsr?px:lead+.063,t)+u*.032,mix(y,rsr?py:low,t),s*(mount+.016+d)];
    surface(m.mesh,7,23,(u,t)=>point(u*1.742-.871,.133+t*.742,.001+.004*sin(PI*u)));
    for(const t of [.218,.797]) rod(m.metal,point(0,t),point(0,t,.011),.007,.007,8);
    for(const j of sides) rod(m.metal,foot(.714*j,.61,.002),foot(.714*j,.61,.016),.005);
    surface(m.mesh,19,8,(u,t)=>blade((mount+.077*(t-.5))*s/span,.361+.293*u,rsr?-1.088:1.084));
    const z=span*s;
    const shape=rsr ? [[x-.018,height+.022],[x+chord*.439,height+.014],[x+chord+.014,height-.064],
      [x+chord+.069,height-.109],[x+chord+.074,height-.224],[x+.054,height-.184],[x-.017,height-.151]] :
      [[x-.011,height+.013],[x+chord+.028,height-.011],[x+chord+.049,height-.144],[x+.011,height-.227]];
    plate(m.carbon,shape,z,.014,.004);
    if(!rsr || v===2) {
      for(let j=0;j<2;j++) {
        const at=([x,y])=>[x-.003,y-.003,z+s*.011];
        rod(m.accent,at(shape[j]),at(shape[j+1]),.005);
      }
    }
    if(!k.low) for(const t of [.132,.471,.837]) {
      const [a,b]=blade(s,t);
      rod(m.metal,[a,b,z],[a,b,z+s*.016],.006,.006,6);
    }
  }
  if(rsr && !v) surface(m.accent,14,40,(u,t)=>blade((2*u-1)*.088,t,1.13));
}

export function tailDetails(k,spec,skin) {
  if(skin.rsr) rsrTail(k,spec,skin);
  else vantageTail(k,spec,skin);
  tunnel(k,spec,skin);
  rearWing(k,spec,skin);
}
