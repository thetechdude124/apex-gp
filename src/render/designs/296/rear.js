import { abs, cos, mix, PI, sides, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { blend, ease, join, line } from '../studies/skin.js';

function wing(k,deck) {
  const {m,surface,plate,tube}=k;
  // Inverted cambered foil, with the lower face rising to the trailing
  // edge. Two swan necks pick up its top skin behind the leading edge.
  const foil=(u,t,s=1)=>{
    const z=.979*(2*u-1), chord=.371-.027*z*z;
    const thickness=.033*Math.sqrt(t)*(1-t)+.005*(1-t)+.002;
    return [-1.742-.032*z*z-chord*t,1.121+.052*t-.034*sin(PI*t)+s*thickness,z];
  };
  for(const s of sides) surface(m.carbon,57,28,(u,t)=>foil(u,t,s),s<0);
  for(const t of [0,1]) join(k,m.mesh,56,u=>foil(u,t),u=>foil(u,t,-1));
  surface(m.carbon,54,3,(u,t)=>{
    const [x,y,z]=foil(u,1);
    return [x,y+.012*t,z];
  });
  for(const s of sides) {
    const support=[[-1.508,.799],[-1.535,.989],[-1.555,1.073],[-1.584,1.119],
      [-1.622,1.148],[-1.687,1.16],[-1.783,1.16],[-1.861,1.143],[-1.883,1.115],
      [-1.781,1.11],[-1.748,1.132],[-1.706,1.127],[-1.675,1.092],[-1.659,.795]];
    plate(m.carbon,support,s*.393,.018,.004);
    plate(m.mesh,[[-1.482,.781],[-1.509,.826],[-1.687,.827],[-1.707,.782]],s*.393,.049);
    for(const x of [-1.527,-1.656]) {
      const [a,b,c]=deck(x,s*.414);
      k.rod(m.metal,[a,b,c],[a,.827,c],.008);
    }
    const end=[[-1.761,1.146],[-1.785,1.164],[-1.843,1.174],[-2.124,1.162],
      [-2.115,1.084],[-2.09,1.037],[-2.041,1.011],[-1.974,.996],[-1.899,1.002],
      [-1.835,1.024],[-1.785,1.056],[-1.767,1.092]];
    plate(m.carbon,end,s*.981,.012,.004);
    for(const x of [-1.829,-1.971,-2.061]) k.rod(m.mesh,[x,1.103,s*.985],[x,1.103,s*.993],.006);
    if(!k.clay && !k.distant) tube(m.accent,line(28,t=>foil(.5+.482*s,t)),.003);
  }
}

function diffuser(k) {
  const {m,surface,plate,tube}=k;
  // A continuous throat feeds the raised centre exit and two shallower
  // outboard tunnels. The fences stop short of the ground.
  const ramp=(z,u)=>{
    const q=abs(z), tip=ease((q-.699)/.235), step=ease((q-.47)/.031);
    return [-1.46-u*(.577-.143*tip),.068+(.215-.063*step+.019*tip)*u**1.57,z];
  };
  surface(m.carbon,104,26,(u,t)=>ramp((u*2-1)*.951,t));
  tube(m.mesh,line(103,u=>ramp(1.902*u-.951,1)),.005);
  join(k,m.mesh,104,u=>ramp(1.902*u-.951,1),u=>{
    const [x,y,z]=ramp(1.902*u-.951,1);
    return [x+.004,y-.013,z];
  });
  for(const s of sides) {
    for(const z of [.476,.704]) {
      const [x,y]=ramp(z,1);
      plate(m.carbon,[[-1.461,.059],[-1.46,.081],[-1.663,.146],[x+.044,y+.01],
        [x,y],[x,.044],[-1.954,.047]],s*z,.011,.003);
      tube(m.mesh,[[x,.046,s*z],[x,y,s*z]],.0035);
    }
    const duct=(u,t,d=0)=>[-1.864+.103*u*u+d,.251+.11*t-.025*u,s*(.581+.16*u)];
    aperture(k,duct,m.carbon,m.black,.126,.397);
    if(!k.low) for(let i=-8;i<=8;i++) surface(m.mesh,2,5,(u,t)=>duct(i*.095+.024*u,.711*(t*2-1),-.007));
  }
}

function exhaust(k,s) {
  const {m,surface,rod}=k;
  const circle=(u,r,x)=>[x,.558+r*sin(PI*2*u),s*.266+r*cos(PI*2*u)];
  for(const [mat,ra,rb,a,b] of [
    [m.inner,.086,.059,-1.842,-1.924],[m.mesh,.057,.051,-1.886,-1.95],
    [m.metal,.051,.048,-1.946,-1.986],[m.chrome,.048,.043,-1.986,-1.988],
    [m.inner,.043,.042,-1.988,-1.914],[m.black,.042,0,-1.914,-1.91]]) {
    surface(mat,44,5,(u,t)=>circle(u,mix(ra,rb,t),mix(a,b,t)));
  }
  if(!k.low) for(let i=0;i<8;i++) rod(m.mesh,circle(i/8,.07,-1.889),circle(i/8,.07,-1.898),.004);
}

export function tailwork(k,{deck,tail,flank}) {
  const {m,surface,tube,rod}=k;
  const face=(z,y,d=0)=>[deck(tail,z)[0]+.028*(.78-y)-d,y,z];
  const upper=z=>.497+.014*z*z+.144*ease((abs(z)-.081)/.173);
  const lower=z=>.437+.061*z*z+.057*ease((abs(z)-.732)/.119);
  const bottom=z=>.301+.078*ease((abs(z)-.271)/.163)-.121*ease((abs(z)-.74)/.15);
  const across=(fn,half=.948)=>(u,t)=>fn((2*u-1)*half,t);
  // Lip, black plinth, asymmetric depth at the kick-up. The central
  // tongue carrying the rain light drops between the two pipes.
  surface(m.carbon,96,18,across((z,t)=>blend(face(z,upper(z),.015),deck(tail,z),t)));
  surface(m.paint,96,9,across((z,t)=>{
    const [x,y]=deck(tail,z);
    return [x-.034*sin(.69*PI*t),y-.038*t+.016*sin(PI*t),z];
  }));
  surface(m.lens,86,5,across((z,t)=>face(z,.742+.028*t,.014),.838));
  const mesh=(z,t,d=0)=>face(z,mix(lower(z),upper(z),t),d-.042);
  surface(m.inner,91,12,across(mesh));
  for(const t of [0,1]) surface(m.mesh,89,6,across((z,v)=>blend(mesh(z,t),face(z,t?upper(z):lower(z),.015),v)));
  // Cavity behind the lower valance. The diffuser ramps and outboard
  // radiator recesses terminate on the undertray, never in open space.
  surface(m.inner,74,7,across((z,t)=>face(z,mix(.117,bottom(z)+.02,t),-.092)));
  surface(m.carbon,93,18,across((z,t)=>face(z,mix(bottom(z),lower(z),t),.016-.067*sin(PI*t))));
  surface(m.paint,96,5,across((z,t)=>face(z,lower(z)+.009*t,.02),.82));
  if(!k.low) {
    for(let j=-62;j<=62;j++) surface(m.mesh,2,6,(u,t)=>mesh(.0133*j+.0037*u,t,.004));
    for(let j=1;j<13;j++) surface(m.mesh,80,2,(u,t)=>mesh(.829*(2*u-1),(j+.218*t)/13,.004));
  }
  for(const s of sides) {
    // Scalloped corner returns finish the grille and leave a vertical
    // tyre wake outlet behind each quarter panel.
    const turn=(u,t)=>{
      const z=.85+.074*u-.078*(2*t-1)**4;
      return face(s*z,mix(lower(z)+.002,upper(z)+.018,t),.024-.039*u);
    };
    surface(m.carbon,12,22,turn);
    tube(m.paint,line(30,t=>turn(0,t)),.008);
    const skirt=(u,t)=>face(s*(.81+.138*u),mix(.204,.72,t),.008);
    join(k,m.carbon,15,u=>skirt(u,0),u=>[-1.784,.161,s*(.703+.229*u)]);
    surface(m.inner,12,27,(u,t)=>face(s*(.869+.079*u),mix(.209,.719,t),.009+.014*u));
    // The painted return closes on the actual trailing edge of the
    // fender. The inset black face continues down into the side tunnel.
    surface(m.paint,9,26,(u,t)=>blend(face(s*.948,mix(.215,.706,t),.024),
      [tail+.127,mix(.215,.706,t),s*(.948+.008*sin(t*PI)-.021*(1-t)**3)],u));
    surface(m.carbon,22,6,(u,t)=>{
      const x=tail+.356*u;
      const point=flank(x,.088+.127*ease((-x-1.48)/.35),s,.001);
      return [point[0]+.002*t,point[1]-.043*t,point[2]-s*.023*t];
    });
    // Two dark scallops under a single slim LED guide on each side.
    const lamp=(u,t,d=0)=>{
      const z=.521+.324*u-.023*(1-t)*(1-u);
      return face(s*z,.673+.074*t+.013*u-.006*u*u,.021+d);
    };
    aperture(k,(u,t,d)=>lamp(.5+.5*u,.5+.5*t,d),m.inner,m.lens,.053,.437);
    for(let j=0;j<2;j++) {
      aperture(k,(u,t,d)=>lamp(.27+.444*j+.216*u,.413+.356*t,.011+.41*d),m.inner,m.garnet,.103,.502);
      surface(m.red,18,4,(u,t)=>lamp(.066+.444*j+.419*u,.603+.197*t,.023));
      if(!k.distant) tube(m.red,line(19,u=>lamp(.076+.44*j+.399*u,.734,.023)),.003);
    }
    surface(m.cover,32,10,(u,t)=>lamp(.04+.915*u,.099+.828*t,.026));
    if(!k.low) for(let i=0;i<2;i++) {
      surface(m.garnet,18,3,(u,t)=>lamp(.087+.44*i+.371*u,.193+.26*t,.019));
      for(let j=0;j<7;j++) surface(m.mesh,2,4,(u,t)=>lamp(.123+.44*i+.047*j+.005*u,.199+.229*t,.02));
    }
    exhaust(k,s);
    if(!k.low) {
      for(const z of [.326,.537,.762]) rod(m.metal,face(s*z,.658,.013),face(s*z,.658,.021),.005);
      for(let j=0;j<3;j++) {
        const slot=(u,t,d=0)=>deck(-1.367-.078*j+.024*u,s*(.21+.175*t),.006+d);
        aperture(k,slot,m.trim,m.black,.077,.285);
      }
    }
  }
  k.box(m.inner,[-1.921,.577,0],[.029,.1,.121]);
  // The centre cluster is a wet-weather warning, separate from the
  // brake strips. Keep the unlit garnet lenses visible in the studio.
  if(!k.distant) {
    m.rain=m.garnet.clone();
    m.rain.emissive.set(0xff0801);
    m.rain.emissiveIntensity=0;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      rod(m.rain,[-1.936,.577+j*.026,i*.032],[-1.942,.577+j*.026,i*.032],.009);
    }
  }
  tube(m.enamel,[face(.331,.493,.033),[-1.975,.483,.336],[-1.971,.483,.412],face(.402,.493,.033)],.008);
  wing(k,deck);
  diffuser(k);
}
