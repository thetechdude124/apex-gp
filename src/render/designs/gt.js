import { mix, PI, sin, cos, abs, sections, sides, clamp } from './surfaces.js';
import { mirrors } from './aero.js';
import { cabin, scoop } from './cabin.js';
import { noseDetails, sideDetails } from './gt-revision.js';
import { falkeShell } from './gt-falke.js';
import { tailDetails } from './gt-tail.js';

// Station data is [longitudinal position, hood/deck center, shoulder, half beam].
// The center line stays close to the shoulder through both axles. The roof
// terminates in the deck itself rather than at the bottom of a recessed trough.
const profiles = {
  marlow:{
    glass:[.933,.314,-.309,-1.218,.716,1.18,.752,.521],
    stations:[
      [-2.232,.66,.669,.881],[-2.106,.714,.739,.96],[-1.77,.753,.787,.987],
      [-1.176,.776,.785,1.004],[-.622,.731,.739,.944],[.277,.71,.675,.871],
      [.911,.719,.726,.949],[1.532,.678,.777,.996],[1.907,.552,.708,.992],
      [2.136,.476,.629,.984],[2.307,.416,.481,.966],[2.391,.385,.41,.953],
      [2.457,.334,.346,.883]],
    wing:1.158, rear:.554, corner:.295,
  },
  volante:{
    glass:[.859,.228,-.386,-1.149,.733,1.169,.762,.542],
    stations:[
      [-2.232,.733,.741,.901],[-2.14,.763,.793,.963],[-1.774,.77,.802,.99],
      [-1.231,.778,.809,1.012],[-.694,.74,.752,.938],[.246,.733,.705,.887],
      [.856,.741,.735,.948],[1.481,.695,.789,1.001],[1.849,.604,.702,.996],
      [2.153,.54,.618,.99],[2.318,.493,.537,.97],[2.422,.45,.441,.94],
      [2.477,.382,.388,.898]],
    wing:1.164, rear:.563, corner:.296,
  },
  ashford:{
    glass:[.713,.019,-.533,-1.405,.779,1.212,.773,.55],
    stations:[
      [-2.286,.716,.678,.86],[-2.163,.79,.756,.958],[-1.869,.795,.82,1.001],
      [-1.32,.793,.816,1.016],[-.721,.777,.778,.948],[.073,.788,.758,.924],
      [.744,.79,.776,.947],[1.397,.735,.795,1.012],[1.712,.682,.76,1.003],
      [1.963,.627,.704,.992],[2.098,.591,.623,.98],[2.208,.569,.553,.955],
      [2.283,.516,.476,.905]],
    wing:1.222, rear:.597, corner:.291,
  },
};

function standardShell({id,a,b,variant:v}) {
  const data=profiles[id], wide=v===2, long=v===3;
  const ashford=id==='ashford', mc=id==='marlow';
  const glass=data.glass.slice();
  if(!v) { glass[2]+=.055; glass[6]-=.019; glass[5]+=.009; }
  if(wide) { glass[5]+=.016; glass[6]+=.014; glass[7]+=.018; }
  if(long) { glass[2]-=.081; glass[3]-=.048; glass[0]+=.037; glass[5]-=.007; }
  const rows=data.stations.map(([x,y,c,w])=>{
    const over=clamp((x-a-.35)/.5), rear=clamp((-x-b-.31)/.55);
    const shoulder=clamp((w-.925)/.071);
    const lift=(wide ? .025:long?-.012:0)*over;
    return [x+over*(long ? .026:wide?-.038:!v?-.052:0)-rear*(long ? .046:wide?-.03:!v?-.054:0),
      y+lift+rear*(wide ? .015:long ? .022:0), c+lift+shoulder*(wide ? .021:0),
      w+shoulder*(wide ? .024:long?-.009:0)+
        (mc?.071:ashford?.043:.057)*Math.exp(-((x/1.013)**4))];
  });
  const nose=rows.at(-1)[0], tail=rows[0][0], profile=sections(rows);
  // Keep the longitudinal stations ordered through the corners. Rounding
  // the center and sweeping the outside independently used to fold the
  // last hood section back onto itself and pinch the headlight sockets.
  const smooth=t=>t*t*(3-2*t);
  const plan=(x,z)=>{
    const front=clamp((x-a-.273)/(nose-a-.273));
    const rear=clamp((-x-b-.296)/(-tail-b-.296));
    const sweep=(mc?.297:ashford?.212:.236)*z*z+.064*z**8;
    const corner=data.corner*(.71*z*z+.39*z**8);
    return x-smooth(front)*sweep+smooth(rear)*corner;
  };
  const top=(x,t,d=0)=>{
    const [y,c,w]=profile(x);
    // Both ends and the hood take the same lateral coordinate, including
    // the last few millimeters of radius where the normal turns vertical.
    const f=abs(t), q=Math.sqrt(clamp((1-f)/.219));
    const z=w*t;
    const u=clamp(f/.823), axle=Math.min(abs(x-a),abs(x+b));
    const arch=Math.exp(-((axle/.392)**2));
    const bevel=(.116-.071*arch)*(1-q)**2;
    const lift=clamp((x-glass[0])/(nose-glass[0]));
    const taper=sin(lift*PI)**2;
    const bulge=(ashford ? .012:.025)+(wide ? .019:long?-.006:0);
    const crown=bulge*(1-u*u)**2*taper;
    // The hood shut lines sit in a shallow crease beneath the shoulders.
    const gauss=(a,b)=>Math.exp(-((a/b)**2));
    const fender=(ashford?.012:.027)*gauss(x-a,.57)*gauss(f-.828,.133);
    const crease=gauss(f-(ashford?.544:mc?.512:.468)-.114*(1-lift),.06);
    const channel=(ashford?.009:mc?.021:.014)*crease*taper;
    const haunch=.019*gauss(x+b,.561)*gauss(f-.77,.182);
    const s=y+fender+haunch+(c-y)*u**3*(10-15*u+6*u*u)+crown-bevel-channel;
    const cockpit=clamp((glass[0]+.128*(1-t*t)-x)/.124)*clamp((x-glass[2]+.187)/.121)*
      clamp((glass[6]+.008-abs(z))/.058);
    return [plan(x,z),s+d-.411*cockpit,z];
  };
  const hood=(x,z,d=0)=>top(x,z/profile(x)[2],d);
  const flank=(x,y,s,d=0)=>{
    const [px,h,w]=top(x,1);
    const t=clamp((y-.089)/(h-.089));
    const arch=clamp((Math.min(abs(x-a),abs(x+b))-.373)/.38);
    const waist=(mc ? .046:id==='volante'?.033:.022)*arch*sin(t*PI)**2;
    const rear=clamp((-x-b-.397)/(-tail-b-.397));
    const tuck=rear**2*(1-t)**1.68;
    const scallop=rear*.028*sin(PI*t)**2;
    return [px+(ashford ? .117:.083)*tuck,y,s*(w-waist-.021*(1-t)**3-.044*tuck-scallop+d)];
  };
  const face=(front,z,y,d=0)=>{
    const x=front?nose:tail, w=profile(x)[2];
    const cap=top(x,z/w)[1];
    const t=clamp((y-.089)/(cap-.089));
    const f=abs(z)/w;
    const mid=Math.exp(-(((t-.487)/.199)**2));
    const waist=front ? (ashford?.036:mc?.05:.031) : (mc?.104:.081);
    const recess=waist*mid*(1-.547*f**5);
    const chin=front ? (ashford?.034:mc?.05:.045) : .057;
    const curve=chin*sin(PI*t)-.024*(1-t)**3-recess;
    const tuck=front?0:(1-t)**1.68;
    return [plan(x,z)+(front?1:-1)*(curve+d)+(ashford ? .117:.083)*tuck,
      y,z*(1-(.021*(1-t)**3+.044*tuck)/w)];
  };
  return {nose,tail,top,hood,flank,face,glass,wing:data.wing,rear:data.rear,
    lower:()=>.089};
}

// Shared panel tessellation and running gear openings. The 911 supplies its
// own longitudinal sections, plan, shoulder surface and bumper returns.
function bodywork(k,spec) {
  const {surface,m,rod,tube}=k;
  const {id,a,b,variant:v,radius}=spec, wide=v===2;
  const p=id==='falke', ashford=id==='ashford', mc=id==='marlow';
  const shell=p ? falkeShell(spec) : standardShell(spec);
  const {nose,tail,top,flank,face,lower}=shell;
  const arch=radius+.027;
  surface(m.paint,216,104,(u,t)=>top(mix(tail,nose,.5-.5*cos(PI*u)),sin((t-.5)*PI)));
  for (const s of sides) {
    for(const [a0,a1,center] of [[tail,-b-arch],[-b-arch,-b+arch,-b],
      [-b+arch,a-arch],[a-arch,a+arch,a],[a+arch,nose]]) {
      surface(m.paint,57,16,(u,t)=>{
        const x=center?center-arch*cos(PI*u):mix(a0,a1,u);
        const base=center?radius+arch*sin(PI*u):lower(x);
        return flank(x,mix(base,top(x,1)[1],t),s);
      });
      if(!center) continue;
      const edge=(u,r,d)=>{
        const angle=PI*clamp((u-.143)/.714);
        const x=center-r*cos(angle);
        const y=radius+r*sin(angle)-(radius-.089)*clamp((abs(u-.5)-.357)/.143);
        return flank(x,y,s,d);
      };
      surface(m.black,74,3,(u,v)=>edge(u,arch,-v*.381));
      surface(m.paint,74,9,(u,t)=>edge(u,arch+t*(wide && !p ? .049:.03),.002+(wide && !p ? .024:.009)*sin(PI*t)));
      tube(m.inner,Array.from({length:62},(_,i)=>edge(i/61,arch+.002,.003)),.004);
      rod(m.black,[center,radius,.518*s],[center,radius,.602*s],radius+.018,radius+.024,40);
      if(wide && !p) for(let i=0;i<6;i++) {
        const pt=edge(.09+i*.164,arch+.022,.026);
        rod(m.metal,pt,[pt[0],pt[1],pt[2]+s*.003],.006);
      }
    }
  }
  for (const front of [true,false]) {
    const x=front?nose:tail, w=top(x,1)[2];
    // Keep the recessed bumpers behind the grilles at coarse resolutions.
    surface(m.paint,118,k.distant ? 48 : 24,(u,t)=>{
      const z=sin((u-.5)*PI)*w;
      return face(front,z,mix(lower(x),top(x,z/w)[1],t));
    });
    // The 911 bumper already shares the exact edge of each quarter panel.
    if(!p) for (const s of sides) surface(m.paint,8,24,(u,t)=>{
      const y=mix(lower(x),top(x,1)[1],t);
      const a=flank(x,y,s), b=face(front,w*s,y);
      return [mix(a[0],b[0],u),y,mix(a[2],b[2],u)+s*.012*sin(u*PI)*sin(t*PI)];
    });
  }
  // A second, thinner lip sits below the splitter tray. Pull the plan
  // back beside the wheel openings and turn its outer tips upwards.
  const splitter=(t,u,h=0)=>{
    const f=abs(t), z=t*((wide?1.053:1.025)-.023*u);
    const reach=(p?.209:mc?.153:ashford?.139:.176)+[-.021,0,.046,.017][v];
    const bow=(p?.161:ashford?.135:mc?.22:.191)*f*f+.288*f**10;
    const scallop=(mc?.053:p?.022:.043)*sin(PI*f)**2;
    const tip=nose+reach-bow-scallop;
    const sweep=u**2;
    return [mix(tip,a+.38,sweep),.037+.017*f**3+.028*f**17+h,z];
  };
  const thickness=.04;
  // Close the gap between the curved lower edge of the nose and the tray.
  // The outer corners of the splitter already rise through this return.
  surface(m.rubber,96,3,(u,t)=>{
    const [x,y,z]=face(true,(u*2-1)*top(nose,1)[2],lower(nose));
    return [x-.004*t,y-.022*t,z];
  });
  for(const offset of [0,thickness]) {
    surface(m.carbon,106,18,(t,u)=>splitter(2*t-1,u,offset));
    surface(m.carbon,4,18,(t,u)=>splitter(offset===0?-1:1,u,t*thickness));
  }
  surface(m.carbon,106,4,(t,u)=>splitter(2*t-1,0,u*thickness));
  surface(m.carbon,106,3,(t,u)=>splitter(2*t-1,1,u*thickness));
  surface(m.accent,106,2,(t,u)=>{
    const [x,y,z]=splitter(2*t-1,0,.009+.009*u);
    return [x+.002,y,z];
  });
  for(const s of sides) {
    const end=(u,t)=>{
      const [x,y,z]=splitter(s*(.747+.25*u),0,thickness);
      const height=(mc?.096:ashford?.073:.062)*u*u;
      return [x-.132*t*u,y+height*t,s*.008*t+z];
    };
    surface(m.carbon,32,5,end);
    tube(m.mesh,Array.from({length:33},(_,i)=>end(i/32,1)),.005);
    surface(m.carbon,32,5,(u,t)=>{
      const [x,y,z]=end(u,1);
      return [x+.058*t*u,y-t*(mc?.096:ashford?.073:.062)*u*u,z-.028*s*t];
    });
    if(!k.low) for(let j=0;j<7;j++) {
      const point=d=>splitter(s*(.076+.112*j),.165,d);
      rod(m.metal,point(.038),point(.043),.006,.006,8);
    }
  }
  const start=tail+(p?.627:.164);
  k.box(m.carbon,[(start+nose-.164)*.5,.08,0],[nose-start-.164,.054,1.47]);
  return {...shell,splitter};
}

export function grandTourer(k,spec) {
  const shell=bodywork(k,spec);
  const {id}=spec;
  const [x,,,,belt,h]=shell.glass;
  cabin(k,spec,shell.glass,shell.hood);
  if(id==='marlow' || id==='volante') scoop(k,.026,h,.902,id==='volante' ? .104:.102);
  mirrors(k,spec,[x-.144,belt+.022,.724],[x-.059,belt+.139,1.043]);
  noseDetails(k,spec,shell);
  for (const s of sides) sideDetails(k,spec,shell,s);
  tailDetails(k,spec,shell);
  return shell;
}
