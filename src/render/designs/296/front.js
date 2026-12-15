import { abs, mix, PI, sides, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { blend, ease, join, line } from '../studies/skin.js';

function lamps(k,deck,s) {
  const {m,surface,tube}=k;
  // The taper follows the fender in both elevation and plan. Parameter t
  // runs from the lower edge to the hood shutline. Keep a black margin
  // around the light guide even with the headlamps illuminated.
  const lens=(u,t,d=0)=>{
    const corner=(1-u)**7+u**7;
    const round=(.383-.227*t)*corner;
    const span=mix(round,1-.485*corner,t);
    const x=2.446-.046*u-.178*u**3-(.074+.153*u+.095*sin(PI*u))*span;
    const z=.54+.388*u-.014*t+.021*(1-t)**3*(1-2*u);
    const [a,b,c]=deck(x,z*s);
    return [a+.48*d,b+.005+d,c+s*.19*d];
  };
  surface(m.lens,52,14,(u,t)=>lens(u,t));
  for(const t of [0,1]) tube(m.black,line(42,u=>lens(u,t,.002)),.004);
  const guide=(u,t,d=0)=>lens(.028+.512*u,.619+.281*t+.045*u+.113*(2*u-1)**4,.008+d);
  surface(m.light,28,4,guide);
  tube(m.chrome,line(23,u=>guide(u,0)),.0035);
  if(k.distant) return;

  // Smoked projector, separate iris and a staggered LED matrix. A
  // single clear cover returns to the black gasket along the perimeter.
  const optic=(u,t,d=0)=>lens(.78+.114*u,.524+.302*t,.006+d*.56);
  aperture(k,optic,m.mesh,m.inner,.085,.846);
  aperture(k,(u,t,d)=>optic(.667*u,.759*t,d+.011),m.chrome,m.lens,.128,1);
  for(let i=0;i<3;i++) for(let j=0;j<4;j++) {
    const led=(u,v)=>lens(.554+.039*i+.019*u,.219+.153*j+.085*v,.013);
    surface(i+j===2?m.light:m.chrome,3,3,led);
  }
  surface(m.cover,38,15,(u,t)=>lens(u,t,.009+.019*sin(PI*u)*sin(PI*t)));
  const pin=(u,t,d=0)=>deck(2.065+.061*u,s*(.427+.026*t-.008*u),d+.003);
  aperture(k,pin,m.trim,m.inner,.134,.736);
  k.rod(m.mesh,pin(.368,0,.004),pin(.368,0,.012),.012);
  k.rod(m.enamel,pin(.39,0,.009),pin(-.401,0,.012),.006);
}

export function nosework(k,spec,{deck,nose}) {
  const {m,surface,tube}=k;
  spec.lampAt=[2.173,.522,.742];
  const lip=(z,t)=>{
    const [x,y]=deck(nose,z);
    return [x+.009*sin(PI*t)-.017*t,y-t*(.056+.005*z*z),z];
  };
  surface(m.paint,96,8,(u,v)=>lip(.944*(2*u-1),v));
  // The splitter is an inverted shallow gull wing. Roll the leading edge
  // back under itself and close the floor against the radiator throat.
  const blade=(z,t)=>{
    const q=abs(z), ledge=.059*(1-ease((q-.34)/.315));
    return [mix(2.493-.212*q**2-.281*q**10,1.82,t),
      .083+ledge*(1-.73*t)-.015*t+.009*sin(PI*t),z];
  };
  surface(m.carbon,94,14,(u,t)=>blade((2*u-1)*1.021,t));
  const hem=(z,t)=>{
    const [x,y]=blade(z,0);
    return [x+.004*sin(PI*t)-.011*t,y-.021*t,z];
  };
  surface(m.carbon,96,6,(u,t)=>hem((2*u-1)*1.021,t));
  tube(m.mesh,line(77,u=>hem((2*u-1)*1.02,.12)),.003);
  join(k,m.inner,78,u=>hem((2*u-1)*1.021,1),u=>[1.793,.058,1.021*(2*u-1)]);
  const mouth=(z,v,d=0)=>{
    const q=abs(z), t=q/.944, top=lip(z,1), low=blade(z,.241);
    return [top[0]-.123+.074*t**3-.032*v+d,
      mix(low[1],top[1],v),z];
  };
  surface(m.black,96,12,(u,v)=>mouth((2*u-1)*.944,v));
  join(k,m.carbon,90,u=>lip((2*u-1)*.944,1),u=>mouth((2*u-1)*.944,1));
  const outline=(z,t)=>blend(blade(z,.061),mouth(z,0),t);
  surface(m.carbon,86,6,(u,t)=>outline(.942*(2*u-1),t));
  if(!k.low) {
    for(let i=-54;i<=54;i++) {
      const z=i*.014;
      surface(m.mesh,2,5,(u,t)=>mouth(z+.003*u,t,.003));
    }
    for(let i=1;i<=13;i++) surface(m.mesh,62,2,(u,t)=>mouth(.78*(2*u-1),(i+.183*t)/14,.002));
  }
  for(const s of sides) {
    lamps(k,deck,s);
    // Brake ducts and their carbon dividers project forward of the mesh.
    for(const z of [.39,.548,.821,.937]) {
      const wall=(u,t,d=0)=>{
        const w=s*(z-.031*(1-t)+d), inner=mouth(w,t);
        return blend(inner,blend(blade(w,.115),lip(w,1),t),u);
      };
      for(const d of [0,.012]) surface(m.carbon,7,10,(u,t)=>wall(u,t,d));
      join(k,m.mesh,10,t=>wall(1,t),t=>wall(1,t,.012));
    }
    const aux=(u,t,d=0)=>mouth(s*(.666+.122*u-.026*t),.477+.435*t,.075+d);
    aperture(k,aux,m.carbon,m.lens,.098,.38);
    if(!k.distant) for(let j=0;j<5;j++) {
      surface(m.mesh,12,2,(u,t)=>aux(1.61*u-.811,.57-.253*j+.03*t,.007));
    }
    // Two canted dive planes wrap from the duct lip into the wheel arch.
    for(const high of [0,1]) {
      const plane=(u,v,d=0)=>{
        const z=.711+.253*sin(PI*u/2)+v*(.051+.009*sin(PI*u));
        return [(high?2.252:2.326)-.455*u**1.68+.061*v*(1-u),
          (high?.258:.156)+.161*u**2-.013*sin(PI*u)+.022*v*v+d,s*z];
      };
      surface(m.carbon,34,10,plane);
      join(k,m.carbon,26,u=>plane(u,0),u=>{
        const [x,y,z]=plane(u,0);
        return [x-.064,y+.017,z-s*.107];
      });
      join(k,m.mesh,32,u=>plane(u,1),u=>plane(u,1,-.011));
      join(k,m.inner,32,u=>plane(u,0),u=>plane(u,1,-.011));
      tube(m.carbon,line(26,u=>plane(u,1)),.003);
    }
    // Close the outer wall from the curved nose to the front arch.
    const corner=(u,t)=>{
      const z=s*(.718+.226*u), [x,y]=lip(z,1);
      return [x-.09*t+.025*sin(PI*t),mix(y,.098+.034*u,t),
        z+s*.046*t*(1-u)];
    };
    surface(m.inner,23,13,corner);
    join(k,m.carbon,17,t=>corner(1,t),t=>[1.839,mix(.371,.098,t),s*.991]);
    const cheek=(u,t)=>{
      const [x,y,z]=lip(s*(.793+.151*u),1);
      return [x-.061*t,y-.128*t+.058*u*t,z+s*.03*t];
    };
    surface(m.paint,14,9,cheek);
    join(k,m.trim,14,u=>cheek(u,1),u=>corner(.325+.675*u,.64));
    // Undertray returns continuously around the bumper to the arch.
    const apron=(u,t)=>{
      const x=1.826+.642*u;
      const [a,,z]=deck(x,s*(1.014-.07*u**2));
      return [a-.006*t,.069+t*(.232-.144*u+.045*sin(PI*u)),z+s*.009*t];
    };
    surface(m.carbon,31,9,apron);
    join(k,m.carbon,31,u=>apron(u,0),u=>[1.829+.226*u,.058,s*.826]);
    // End fence on the splitter. In plan it follows the upturned corner.
    surface(m.carbon,25,6,(u,t)=>{
      const [x,y,z]=blade(s*1.012,.048+.858*u);
      return [x,y+t*(.041+.04*sin(PI*u)),z];
    });
    if(k.distant) continue;
    tube(m.inner,line(41,t=>deck(mix(2.331,1.286,t),s*(.548+.073*t),.002)),.0022);
  }
  // Recessed central radiator outlet and the smaller air inlet at the
  // base of the windscreen. Each blade has a rolled leading edge.
  for(const [x,len,w] of [[1.813,.179,.331],[1.489,.067,.161]]) {
    const vent=(u,t,d=0)=>deck(x+len*t,w*u*(1-.063*t),d+.004);
    aperture(k,vent,m.paint,m.black,.055,.237);
    const bar=(u,t)=>vent((u*2-1)*.954,-.962+1.183*t,.007+.023*sin(.55*PI*t));
    surface(m.paint,38,12,bar);
    join(k,m.inner,34,u=>bar(u,1),u=>vent((2*u-1)*.91,.39,.006));
    tube(m.paint,line(32,u=>bar(u,1)),.004);
  }
  tube(m.inner,line(40,u=>deck(2.331,.556*(2*u-1),.002)),.0024);
}
