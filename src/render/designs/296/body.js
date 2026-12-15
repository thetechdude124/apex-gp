// Original 296 GT3 (2023). +X is forward. Stations scaled from Ferrari's
// side elevation using the 2.660 m wheelbase and 680/710 mm tyre diameters.
import { abs, clamp, cos, mix, PI, sections, sides, sin } from '../surfaces.js';
import { cabin, aperture } from '../cabin.js';
import { ease, join, line } from '../studies/skin.js';
import { nosework } from './front.js';
import { tailwork } from './rear.js';
import { dashboard } from './cockpit.js';
import { graphics } from './paint.js';

const nose=2.469, tail=-1.892;
const roof=[1.14,.4,-.321,-.922,.729,1.115,.738,.517];
// Centre, shoulder crown, roll into the flank, half-width. The front and
// rear stations curl round the corners in plan as well as in elevation.
const section=sections([
  [tail,.804,.8,.706,.948],[-1.792,.791,.824,.709,.984],
  [-1.562,.789,.858,.744,1.008],[-1.234,.793,.878,.788,1.023],
  [-.966,.799,.864,.764,1.014],[-.707,.812,.834,.713,.979],
  [-.519,.786,.775,.653,.926],[-.343,.755,.729,.628,.905],
  [.137,.701,.703,.604,.881],[.673,.697,.697,.616,.895],
  [.942,.724,.704,.638,.943],[1.071,.733,.704,.644,.971],
  [1.222,.722,.712,.661,1.011],[1.455,.684,.742,.716,1.024],
  [1.641,.633,.723,.684,1.021],[1.833,.596,.676,.614,1.013],
  [2.034,.548,.598,.56,1.001],[2.196,.489,.538,.51,.985],
  [2.369,.433,.472,.45,.967],[nose,.389,.436,.399,.944],
]);
const width=x=>section(x)[3];
function deck(x,z,d=0) {
  const [center,crest,edge,w]=section(x), t=clamp(abs(z)/w);
  const curve= .381*t**2.65*ease((x-1.63)/.839);
  const back= .127*t**3*ease((-x-1.455)/.437);
  const y=mix(center,crest,ease((t-.309)/.497)) -
    (crest-edge)*(1-Math.sqrt(Math.max(0,1-clamp((t-.794)/.206)**2)));
  // The shoulder peaks outside a shallow longitudinal headlight valley.
  const trough=.009*Math.exp(-(((t-.527)/.139)**2))*ease((x-1)/.84);
  return [x-curve+back,y+d-trough,z];
}
const edge=x=>section(x)[2];
function flank(x,y,s,d=0) {
  const [a,h,z]=deck(x,width(x));
  const t=clamp((h-y)/(h-.115));
  const door=ease((x+.866)/.467)*ease((1.189-x)/.414);
  const scallop=door*(.032*sin(t*PI)**2+.012*t);
  const crease=.008*door*Math.exp(-(((y-.492-.039*x)/.045)**2));
  return [a,y,s*(z+.008*sin(PI*t)-.021*t**3-scallop+crease+d)];
}

function panels(k,{a,b},s) {
  const {m,surface,tube}=k;
  const stations=[tail,-b-.382,-b+.382,a-.366,a+.366,nose];
  const foot=x=>x>1.82 ? .272-.118*ease((x-1.82)/.57) : .088+.127*ease((-x-1.48)/.35);
  for(let i=0;i<5;i++) {
    const arch=i===1 || i===3, r=i===1?.355:.34;
    const x=u=>mix(stations[i],stations[i+1],arch?.5-.5*cos(PI*u):u);
    const base=u=>arch ? r+(i===1?.382:.366)*sin(PI*u) : foot(x(u));
    const n=[29,64,72,64,45][i];
    // Shared edge stations allow genuine open wheel wells with an inset
    // liner, without a cap over the wheels or an intersecting fender mesh.
    surface(m.paint,n,29,(u,v)=>flank(x(u),mix(base(u),edge(x(u)),v),s));
    if(!arch) continue;
    const lip=(u,v)=>{
      const h=base(u);
      return flank(x(u),h+.012*v,s,.002+.0015*sin(PI*v));
    };
    surface(m.carbon,n,3,lip);
    const inside=(u,t)=>{
      const [px,y,z]=lip(u,0);
      return [px,y+.016*t,mix(z,s*.65,t)];
    };
    surface(m.inner,n,6,inside);
    for(const j of [0,1]) {
      const at=(u,t)=>{
        const [px,,z]=inside(j,t);
        return [px,mix(foot(x(j)),r,u),z];
      };
      surface(m.rubber,8,4,at);
      if(!k.distant) tube(m.carbon,line(8,u=>at(u,0)),.006);
    }
  }
  // Sill, with a return around the bottom seam and an upswept rear spat.
  const skirt=(u,v)=>{
    const x=mix(-.823,1.089,u), h=.165+.028*sin(PI*u)-.018*u**4;
    const [a,,z]=flank(x,h,s);
    return [a,mix(h,.064,v)+.008*sin(PI*v),z+s*((.028+.067*sin(PI*u))*v+.012*sin(PI*v))];
  };
  surface(m.carbon,49,11,skirt);
  join(k,m.carbon,48,u=>skirt(u,1),u=>[skirt(u,1)[0],.054,s*.795]);
  surface(m.mesh,45,3,(u,v)=>skirt(u,.847+.075*v));
  for(const t of [0,1]) join(k,m.carbon,14,u=>skirt(t,u),u=>[skirt(t,u)[0],.063,s*.772]);
  // Rear intake. The forward lip curls out of the door and the top of
  // the opening turns onto the shoulder under the buttress.
  function intake(u,v,d=0) {
    const x=-.552-.123*u+.032*v;
    const [a,,z]=deck(x,width(x));
    const t=(v+1)/2;
    return [a,mix(.589+.012*u,.814+.021*u,t)+.007*u*u,
      s*(z-.069*t**2+.024+.002*u+d)];
  }
  aperture(k,intake,m.paint,m.black,.094,.42);
  surface(m.inner,12,18,(u,v)=>intake(.88-.42*u,.815*(2*v-1),.007+.034*u*sin(PI*v)));
  surface(m.paint,14,21,(u,v)=>intake(.97-.129*u,.85*(2*v-1),.003+.025*u*sin(PI*v)));
  // Blend the rim back into the sail panel on all sides.
  const wrap=u=>intake(Math.sign(cos(2*PI*u))*abs(cos(2*PI*u))**.42,
    Math.sign(sin(2*PI*u))*abs(sin(2*PI*u))**.42);
  surface(m.paint,56,12,(u,t)=>{
    const [x,y,z]=wrap(u);
    return [x-.086*t*(.6+.4*cos(2*PI*u)),y-.041*t,z-s*.127*t];
  });
  if(!k.low) {
    for(let j=-3;j<=3;j++) surface(m.mesh,2,15,(u,t)=>intake(.17*j+.021*u,1.62*t-.81,.008));
    tube(m.carbon,line(22,u=>intake(.408,.812*(2*u-1),.039)),.007);
  }
  const cut=(u,v,d=0)=>flank(1.053+.042*u,.399+.176*v,s,.009+d);
  aperture(k,cut,m.trim,m.black,.09,.28);
  surface(m.carbon,9,18,(u,t)=>cut(.96-.57*u,1.76*t-.88,.005+.031*u));
  if(k.distant) return;
  const seam=x=>flank(x,.175+.035*(1-x*x),s,.005);
  tube(m.inner,[flank(-.277,.667,s,.005),flank(-.283,.517,s,.005),
    flank(-.223,.352,s,.005),...line(18,u=>seam(mix(-.116,.872,u))),
    flank(.911,.312,s,.005),flank(.93,.602,s,.005)],.002);
  const handle=(u,v,d=0)=>flank(-.122+.071*u,.582+.018*v+.006*u,s,.005+d);
  aperture(k,handle,m.paint,m.inner,.19,.6);
  tube(m.paint,line(16,u=>handle(1.75*u-.875,.27,.008)),.009);
  // Front arch louvres with an open trailing face and swept end walls.
  for(let j=0;j<4;j++) {
    const x0=1.355+.097*j;
    const louvre=(u,t,d=0)=>deck(x0+.085*u-.042*t,s*(.726+.238*t),
      .004+.036*(1-u)**1.38*(1-(2*t-1)**8)+d);
    surface(m.paint,9,15,louvre);
    join(k,m.black,15,t=>louvre(0,t),t=>louvre(0,t,-.044));
    tube(m.carbon,line(18,t=>louvre(0,t)),.003);
  }
}

function mirrors(k,spec,s) {
  const {loft,surface,m}=k;
  const x=.766,y=.82,z=1.045;
  const foot=deck(.876,.813*s);
  const arm=(u,v)=>[mix(foot[0],x,u)+.026*cos(2*PI*v),
    mix(foot[1],y-.036,u)-.071*sin(PI*u)+.012*sin(2*PI*v),
    mix(foot[2],s*z,1-(1-u)**2)];
  surface(m.carbon,27,14,arm);
  k.oval(m.trim,foot,[.066,.019,.034]);
  const housing=loft(m.carbon,[
    [x-.056,y-.048,y+.049,.106,z,.52],[x-.03,y-.056,y+.056,.117,z,.67],
    [x+.046,y-.047,y+.045,.103,z-.007,.83],[x+.098,y-.017,y+.016,.062,z-.023,.95],
    [x+.104,y-.004,y+.005,.023,z-.026,1],
  ],s,28,32);
  if(spec.livery!==1) surface(m.accent,24,19,(u,t)=>{
    const [a,b,c]=housing(x-.051+.153*u,(t-.5)*2.92);
    return [a,b+.002,c];
  });
  k.tube(m.mesh,line(36,t=>housing(x-.056,2*PI*t)),.004);
  spec.curvedMirrors=true;
  spec.mirror=[x-.059,y,z];
}

export function ferrari296(k,spec) {
  const {m,surface}=k;
  if(!k.clay) { m.paint.roughness=.196; m.paint.metalness=.3; }
  m.carbon.color.set(0x34373f);
  m.carbon.roughness=.38;
  m.glass.opacity=.72;
  m.glass.metalness=.43;
  m.glass.roughness=.139;
  m.enamel=m.rubber.clone(); m.enamel.color.set(0xe2170a);
  k.own.add(m.enamel);
  // Evenly sample the radiused shoulder where it is nearly vertical.
  // Cut the cockpit out of the deck. On the inside, the sill returns
  // below the door trim, clear of hands, instrument panel and steering.
  for(const [x0,x1,n] of [[tail,-.876,56],[1.062,nose,83]]) {
    surface(m.paint,n,98,(u,v)=>{
      const x=mix(x0,x1,u);
      return deck(x,width(x)*sin(PI*(v-.5)));
    });
  }
  for(const s of sides) {
    const side=(u,t)=>{
      const x=mix(-.876,1.062,u);
      return deck(x,s*mix(.728,width(x),sin(PI*.5*t)));
    };
    surface(m.paint,88,24,side);
    join(k,m.inner,64,u=>side(u,0),u=>[mix(-.876,1.062,u),.294,s*.649]);
  }
  k.box(m.inner,[.113,.092,0],[3.57,.087,1.364]);
  for(const s of sides) {
    panels(k,spec,s);
    mirrors(k,spec,s);
  }
  cabin(k,spec,roof,deck);
  dashboard(k,spec);
  const shell={nose,tail,roof,deck,width,flank,wing:1.123,
    top:(x,t)=>deck(x,width(x)*t)};
  nosework(k,spec,shell);
  tailwork(k,shell);
  if(!k.clay) graphics(k,spec,shell);
  return shell;
}
