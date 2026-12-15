import { abs, cos, mix, PI, sections, sides, sin } from '../surfaces.js';
import { foil } from '../aero.js';
import { aperture } from '../cabin.js';
import { blend, ease, join, line } from '../studies/skin.js';

// Fastback, fillet at the base of the fin and shallow central scallop where
// the body ends. Blend across to the rear fenders at the same deck station.
const back=sections([
  [-2.122,.342,.099],[-1.996,.392,.142],[-1.74,.494,.187],
  [-1.387,.649,.254],[-.807,.844,.42],[-.478,.912,.455],[-.16,.968,.46],
]);
function tail(k,s,deck) {
  const {m,surface,tube}=k;
  const panel=(u,v,d=0)=>{
    // Match the door and roof parametrically, including the corner itself.
    const t=Math.min(1,(1-v)/.42), r=Math.min(1,v/.58);
    const end=-.348+.326*t;
    const x=mix(-2.122,end,u), [h,w]=back(x);
    const z=.46*v;
    const shoulder=deck(s,x,.46)[1];
    const y=mix(h,shoulder,ease(z/w))+.014*sin(PI*v);
    const dest=[x,.504+.382*sin(1.34*t)+.107*(1-r*r),s*r*(.461-.183*t*t)];
    const p=blend([x,y,s*z],dest,ease((u-.57)/.43));
    p[1]+=d;return p;
  };
  for(const [b,t] of [[0,.58],[.58,1]]) surface(m.paint,72,24,(u,v)=>panel(u,mix(b,t,v)));

  // A return lip in shadow around the engine bay.
  const edge=t=>t<.5 ? panel(0,2*t) : deck(s,-2.122,mix(.46,.937,2*t-1));
  join(k,m.carbon,72,edge,t=>{
    const [x,y,z]=edge(t);return [x-.012,y-.018,z];
  });
  tube(m.mesh,line(53,edge),.003);
  if(!k.clay) {
    surface(m.accent,48,4,(u,v)=>panel(.71*u,.142+.273*(1-u)+.14*v,.004));
    surface(m.trim,48,3,(u,v)=>panel(.71*u,.12+.273*(1-u)+.019*v,.004));
  }
}

function stabilizer(k) {
  const {m,plate,surface,tube,rod}=k;
  plate(m.paint,[[.251,1.023],[-.046,1.04],[-1.605,1.04],[-1.641,1.026],[-1.657,.984],
    [-1.648,.488],[-1.395,.431],[-.328,.629],[.144,.86]],0,.022,.004);
  // One central swan neck. Its underside arches over the leading edge
  // and picks up the top of the wing without interrupting the suction face.
  plate(m.inner,[[-1.61,.412],[-1.615,1.031],[-1.692,1.024],[-1.742,1.003],
    [-1.78,.966],[-1.808,.926],[-1.835,.905],[-1.91,.895],[-1.927,.866],
    [-1.808,.84],[-1.772,.852],[-1.755,.898],[-1.728,.935],[-1.697,.94],
    [-1.679,.907],[-1.694,.681],[-1.771,.44]],0,.036,.006);
  const main=foil(k,m.carbon,.917,t=>[-1.804-.013*t*t,.849+.009*t*t,.28,.061,.048],66);
  const flap=foil(k,m.carbon,.917,t=>[-2.021-.014*t*t,.912+.011*t*t,.107,.051,.023],55);
  surface(m.carbon,48,3,(u,v)=>{
    const p=flap(2*u-1,1);p[1]+=.013*v;return p;
  });
  for(const s of sides) {
    for(const t of [.48,.87]) {
      const a=main(s*t,.743),b=flap(s*t,.35);
      plate(m.carbon,[[a[0]+.035,a[1]],[a[0],a[1]+.031],[b[0]-.014,b[1]+.011],
        [b[0]-.021,b[1]-.007],[a[0]-.025,a[1]-.009]],s*t*.917,.007,.001);
    }
    plate(m.carbon,[[-2.14,.579],[-2.14,1.011],[-2.12,1.021],[-1.871,1.021],[-1.845,.997],
      [-1.845,.766],[-2.024,.582]],s*.917,.009,.002);
    if(!k.clay) {
      surface(m.accent,16,12,(u,v)=>[mix(-2.137,-2.023+.176*v,u),.586+.188*v,s*.924]);
      k.label('Rillstone',(u,v)=>[-1.998+(u-.5)*s*.264,.891+.064*v,s*.925],'#fff',4);
      // Thin keyline and the lettered face of the vertical stabilizer.
      surface(m.accent,26,4,(u,v)=>[-1.602+1.558*u,.998+.034*v,s*.016]);
      k.label('Rillstone',(u,v)=>[-.954+(u-.5)*s*1.052,.793+.193*v,s*.018],k.contrast,5.62,.97);
      k.label('DART',(u,v)=>[-1.271+(u-.5)*s*.347,.72+.061*v,s*.019],k.contrast,5.3);
    }
    if(!k.low) {
      for(const [x,y] of [[-2.09,.938],[-2.069,.909],[-1.924,.875],[-1.887,.863]]) {
        rod(m.metal,[x,y,s*.926],[x,y,s*.931],.005,.005,8);
      }
      tube(m.mesh,line(25,u=>main(s*u,0)),.002);
    }
  }
  if(!k.clay) k.label('Rillstone',(u,v)=>{
    const p=main((u-.5)*.862,.746-.562*v);p[1]+=.003;return p;
  },'#f1f3f5',5.6,.97);
  if(!k.clay) for(const s of sides) {
    // Visible from behind on the adjustable plane, clear of the slot gap.
    surface(m.accent,23,3,(u,v)=>{
      const p=flap(s*(.513+.487*u),.95-.079*v);
      p[1]+=.002; return p;
    });
    k.label('Rillstone',(u,v)=>{
      const p=flap(s*.504+(u-.5)*.402,.926-.777*v);
      p[1]+=.002;return p;
    },'#e9eff2',4.4);
  }
  return main;
}

function lamp(k,s) {
  const {m,surface,rod,box}=k;
  const at=(u,v,d=0)=>[-2.129-d+.012*u**4,.169+.1*v,s*(.737+.196*u)];
  aperture(k,at,m.carbon,m.inner,.061,.305);
  const light=(u,v,d)=>at(.36+.345*u,.068+.244*v,.008+d*.33);
  aperture(k,light,m.mesh,m.garnet,.137,.66);
  const fog=(u,v,d)=>at(-.424+.324*u,.014+.536*v,.008+d*.33);
  aperture(k,fog,m.mesh,m.black,.09,.516);
  if(k.low) {
    box(m.red,[-2.1425,.174,.808*s],[.005,.021,.119]);
    box(m.red,[-2.1425,.172,.652*s],[.005,.045,.069]);
    return;
  }
  surface(m.red,12,3,(u,v)=>[-2.1425,.172+.008*v,s*(.749+.117*u)]);
  for(let i=-4;i<=4;i++){
    const z=s*(.808+i*.013);
    rod(m.red,[-2.142,.176,z],[-2.145,.176,z],.0072,.0069,8);
  }
  for(let i=-2;i<=2;i++) for(let j=-1;j<=1;j++) {
    const z=(.654+.018*i)*s,y=.171+.021*j;
    rod(m.chrome,[-2.141,y,z],[-2.143,y,z],.008,.007,8);
    rod(m.red,[-2.143,y,z],[-2.145,y,z],.0056,.0054,8);
  }
  surface(m.cover,15,5,(u,v)=>light(u*1.74-.87,1.33*v-.665,.016));
  for(const u of [-.798,.798]) for(const v of [-.68,.68])
    rod(m.metal,at(u,v,.011),at(u,v,.015),.005,.005,8);
}

function diffuser(k) {
  const {m,surface,plate,tube,rod,box}=k;
  const floor=(u,t,d=0)=>{
    const z=(.558-.076*t)*u;
    const lip=.254-.016*u*u+.014*sin(PI*abs(u))**2;
    return [mix(-2.132,-.927,t),mix(lip,.044,1-(1-t)**1.43)+d,z];
  };
  for(const d of [0,.016]) surface(m.carbon,48,33,(u,v)=>floor(2*u-1,v,d));
  join(k,m.mesh,48,u=>floor(2*u-1,0),u=>floor(2*u-1,0,.016));
  plate(m.carbon,[[-2.081,.063],[-2.081,.254],[-1.469,.112],[-1.205,.047],[-1.82,.046]],0,.078);
  for(const s of sides) {
    const cheek=(t,v)=>blend(floor(s,t),[-2.132+1.205*t,.069-.015*t,s*(.556-.074*t)],v);
    surface(m.carbon,34,6,cheek);
    for(const f of [.653,.991]) {
      const blade=(u,v,d=0)=>{
        const p=floor(f*s,u);
        p[1]=mix(p[1]+.003,.067+.054*(1-f)*cos(u*PI),v);
        p[2]+=s*(d+.016*v*(1-u));
        p[0]+=.051*v*v*(1-u);
        return p;
      };
      surface(m.carbon,27,7,(u,v)=>blade(u,v));
      if(!k.distant) {
        surface(m.carbon,27,7,(u,v)=>blade(u,v,-.009));
        join(k,m.mesh,12,v=>blade(0,v),v=>blade(0,v,-.009));
        tube(m.mesh,line(23,u=>blade(u,1)),.004);
      }
    }
    // Exit louvres behind the tyre. A separate lower box carries the
    // lights. Keep the open radiator exit above the diffuser in deep shade.
    box(m.black,[-1.869,.379,s*.786],[.087,.406,.3]);
    box(m.inner,[-1.777,.331,s*.281],[.124,.193,.566]);
    box(m.carbon,[-2.002,.17,s*.737],[.252,.19,.393]);
    for(const j of [0,1,2,3]) {
      const louvre=(u,v)=>[-2.126+.224*v,.247+.087*j+.039*v+.008*u*u,s*(.651+.286*u)];
      surface(m.carbon,12,9,louvre);
      tube(m.mesh,line(9,u=>louvre(u,0)),.004,false,10);
    }
    for(const z of [.651,.932]) plate(m.carbon,[[-2.124,.256],[-2.124,.589],[-1.87,.586],[-1.83,.212]],s*z,.008);
    box(m.mesh,[-2.045,.308,s*.359],[.142,.009,.5]);
    box(m.carbon,[-2.049,.312,s*.224],[.143,.097,.013]);
    rod(m.metal,[-2.104,.285,s*.45],[-1.888,.399,s*.58],.005);
    lamp(k,s);
  }
  box(m.carbon,[-1.973,.299,0],[.299,.097,.154]);
  aperture(k,(u,v,d)=>[-2.124-d,.299+.033*v,.063*u],m.mesh,m.black,.17,.77);
  if(!k.low) {
    rod(m.chrome,[-2.13,.299,0],[-2.138,.299,0],.014);
    rod(m.lens,[-2.138,.299,0],[-2.142,.299,0],.009);
  }
}

export function rearBody(k,spec,deck) {
  for(const s of sides) tail(k,s,deck);
  spec.wing=stabilizer(k);
  diffuser(k);
}
