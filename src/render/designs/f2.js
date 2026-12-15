// Dallara F2 2024, race trim. Launch dimensions in metres including the
// camera. The render axle differs from the handling model by just 5 mm.
// Reference photographs and measurements are listed in showroom/README.md.
import { PI, abs, sin, cos, signedPow, sections, clamp, mix, sides } from './surfaces.js';
import { f2Cockpit } from './f2/cockpit.js';
import { runningGear } from './formula-revision.js';
import { floor, noseWing, rearWing } from './f2-aero.js';

export const F2 = { length:5.284, width:1.9, height:1.097, wheelbase:3.135 };

// Draw the series mark once per panel in the panel's own coordinates.
function badge(k,point) {
  if(k.clay) return;
  k.graphic((g,w,h)=>{
    g.scale(w/300,h/160);
    const stroke=(ink,path)=>{
      g.fillStyle=ink; g.beginPath();
      for(const [x,y] of path) g.lineTo(x,y);
      g.closePath(); g.fill();
    };
    g.transform(1,0,-.45,1,52,0);
    stroke('#f6fbff',[[0,10],[123,10],[123,35],[33,35],[33,46],[118,46],[111,68],[33,68],[33,99],[0,99]]);
    stroke('#18b5ff',[[133,10],[243,10],[254,18],[254,55],[242,67],[161,67],[161,76],[254,76],[254,99],[128,99],[128,57],[140,46],[221,46],[221,35],[133,35]]);
    g.fillStyle='#fff'; g.font='900 18px Arial'; g.fillText('FIA FORMULA 2',3,121);
    g.font='bold 14px Arial';g.fillText('C H A M P I O N S H I P',3,139);
  },point,2);
}

// Interlocking globe and toothed rim, fitted to the curvature of the nose.
function federation(k,point) {
  k.graphic((g,w,h)=>{
    g.scale(w/174,h/110);
    g.strokeStyle=g.fillStyle='#fff';
    const ellipse=(x,rx,ry,weight)=>{
      g.lineWidth=weight;
      g.beginPath(); g.ellipse(x,55,rx,ry,0,0,2*PI); g.stroke();
    };
    ellipse(53,47,47,4);
    for(const r of [15,31,43]) ellipse(53,r,46,1.6);
    for(const r of [16,32]) ellipse(53,46,r,1.6);
    g.save(); g.translate(115,55);
    for(let i=0;i<24;i++) {
      g.fillRect(-3,-53,6,7); g.rotate(PI/12);
    }
    g.restore();
    ellipse(115,45,45,6);
    g.font='italic 1000 57px Arial';
    g.lineWidth=5; g.strokeStyle='#132857';
    g.strokeText('FIA',69,75,88); g.fillText('FIA',69,75,88);
  },point,1.58);
}

function tub(k) {
  const {m,loft,tube,rod,oval,label}=k;
  const opening=(x,y,z)=>y-.295*clamp((.87-x)/.102)*clamp((x+.006)/.124)*
    clamp((.258-abs(z))/.05)*clamp((y-.365)/.177);
  const mono=loft(m.paint,[
    [-1.839,.183,.398,.119,0,.61],[-1.38,.101,.469,.185,0,.64],
    [-.84,.086,.542,.242,0,.53],[-.24,.067,.649,.315,0,.47],
    [.337,.07,.669,.316,0,.44],[.85,.138,.688,.298,0,.487],
    [1.12,.204,.686,.256,0,.55],[1.49,.262,.658,.202,0,.59],
    [1.797,.274,.603,.169,0,.54],[2.119,.244,.529,.154,0,.58],
    [2.557,.181,.395,.139,0,.61],[2.916,.119,.264,.12,0,.64],
    [3.06,.102,.212,.115,0,.72],[3.128,.112,.19,.092,0,.79],
    [3.152,.127,.165,.058,0,.84],
  ],1,196,72,opening);
  for(const x of [1.248,1.759,2.258]) {
    tube(m.inner,Array.from({length:23},(_,i)=>mono(x,(i-11)*.235)),.0017);
  }
  for(const s of sides) {
    tube(m.trim,Array.from({length:37},(_,j)=>mono(1.25+j*.051,s*(.773+.006*j))),.0033);
    if(!k.low) for(const x of [1.219,1.788,2.283]) {
      const [px,y,z]=mono(x,s*.84);
      rod(m.metal,[px,y-.004,z-s*.005],[px,y+.002,z+s*.002],.007,.007,8);
      rod(m.black,[px,y,z],[px,y+.003,z+s*.003],.003,.003,6);
    }
    if(!k.clay) label('dallara',(u,v)=>mono(1.236+s*(u-.5)*.321,s*(1.644-.255*v)),k.contrast,4.4);
  }
  if(!k.clay) {
    const sticker=(x,dx,w)=>(u,v)=>mono(x+dx*(.5-v),(.5-u)*w);
    badge(k,sticker(1.89,.158,1.14));
    if(!k.racing) federation(k,sticker(2.347,.159,1.44));
    label('aramco',sticker(2.611,.084,1.5),'white',3,.77,'#008c63');
    label('advanced fuel',sticker(2.687,.046,1.298),'white',4.5,.78);
    label('PIRELLI',sticker(2.788,.073,1.196),'#d20b21',3.1,.88,'#ffda14');
    label('dallara',sticker(2.921,.069,1.13),'#ffce16',3.4,1);
  }
  for(const [x,h] of [[1.28,.155],[1.44,.096],[1.536,.043]]) {
    const p=mono(x,0);
    oval(m.inner,p,[.019,.009,.013]);
    rod(m.carbon,p,[x-.018,p[1]+h,0],.005,.002);
  }
  return mono;
}

function cockpit(k,spec) {
  const {m,loft,tube,rod,oval}=k;
  loft(m.inner,[[.006,.358,.692,.162],[.083,.394,.789,.19],
    [.168,.392,.754,.194],[.235,.394,.595,.163]],1,21,27);
  loft(m.inner,[[.778,.344,.557,.183],[.827,.358,.637,.219],[.889,.401,.655,.175]],1,15,28);
  // The player's lowered column and release are part of the wheel rig.
  if (k.low) rod(m.carbon,[.714,.634,0],[.838,.559,0],.032,.051);
  // One continuous hoop keeps the carbon cap seamless in the pod view.
  const arc=[[.914,.903,.098],[.82,.913,.192],[.679,.902,.238],
    [.407,.843,.252],[.156,.776,.255],[-.011,.72,.242]];
  const rail=[...arc.map(([x,y,z])=>[x,y,-z]).reverse(),[.942,.899,0],...arc];
  tube(m.trim,rail,.022,false,84);
  tube(m.carbon,rail.map(([x,y,z])=>[x-.008,y+.016,z]),.009,false,60);
  for(const s of sides) {
    // Recess the inner skins for the gloved knuckles. Retain the outer
    // silhouette where the tub tapers into the nose.
    loft(m.paint,[[-.46,.408,.675,.062,.189],[-.143,.435,.728,.105,.216],
      [.072,.438,.727,.102,.22],[.203,.468,.697,.064,.253],[.505,.475,.685,.05,.267],
      [.714,.525,.664,.039,.256],[.824,.493,.684,.052,.139],[.943,.512,.681,.045,.096]],s,52,25);
    loft(m.inner,[[.041,.41,.723,.054,.175],[.248,.381,.683,.034,.207],
      [.574,.412,.667,.029,.247],[.71,.448,.665,.029,.243],[.823,.46,.679,.047,.158]],s,34,18);
    tube(m.rubber,[[.052,.696,.145*s],[.273,.669,.182*s],[.576,.648,.231*s],[.706,.65,.228*s],[.801,.653,.134*s]],.016);
    oval(m.trim,[.027,.729,.241*s],[.104,.029,.045],.23);
    // Widen the casings with the glass and pull them 10 mm inboard
    // to keep the outer lips visible even under lateral head movement.
    tube(m.carbon,[[.928,.607,.256*s],[.921,.619,.443*s],[.928,.646,.5*s],[.935,.737,.502*s]],.013);
    loft(m.paint,[[.891,.692,.797,.13,.505,.411],[.937,.69,.8,.135,.505,.456],
      [.99,.7,.791,.12,.505,.591],[1.018,.722,.764,.089,.505,.768]],s,21,24);
    loft(m.trim,[[.88,.694,.796,.126,.505,.421],[.9,.691,.797,.13,.505,.461]],s,6,24);
    if(!k.clay) k.label('aramco',(u,v)=>[.525+s*(u-.5)*.214,.869+(v-.5)*.029+s*(u-.5)*.047,s*.271-.008*(u-.5)],'white',6);
  }
  // Tapered centre leg. The narrow dimension faces the driver's eyes.
  loft(m.trim,[[.9,.669,.68,.021],[.924,.672,.899,.012],[.949,.679,.904,.011],
    [.966,.682,.882,.01],[.975,.678,.694,.018]],1,24,18);
  loft(m.carbon,[[.835,.677,.686,.019],[.862,.671,.694,.049],[.914,.672,.703,.054],
    [.975,.673,.692,.035],[1.006,.674,.681,.018]],1,19,20);
  if(!k.low) for(const s of sides) {
    rod(m.metal,[.866,.685,.033*s],[.864,.694,.033*s],.0045,.0038,10);
    rod(m.black,[.864,.694,.033*s],[.863,.695,.033*s],.002,.002,6);
  }
  spec.curvedMirrors=true;
  spec.mirror=[.877,.745,.505];
  spec.mirrorSize=[.221,.086];
  spec.driverEye=[.312,.813,0];
  if(!k.racing && !k.onboard && !k.low) {
    const [color,,color2]=k.colors;
    k.own.add(f2Cockpit(k.body,null,{color,color2},spec.driverEye,1));
  }
}

function sidepods(k) {
  const {m,surface,rod,label,tube}=k;
  // Width and floor/shoulder heights at each station. Carry the top edge
  // forward above the radiator mouth and scoop out the lower outside wall.
  const shape=sections([
    [-1.4,.141,.241,.117,.353],[-1.118,.145,.336,.117,.399],
    [-.892,.168,.495,.117,.432],[-.589,.179,.702,.093,.451],
    [-.16,.19,.77,.09,.513],[.203,.192,.792,.129,.588],
    [.487,.197,.788,.217,.612],[.658,.208,.766,.283,.609],[.79,.229,.753,.313,.601]
  ]);
  for(const s of sides) {
    const panel=(x,t,d=0)=>{
      const [inside,w,low,high]=shape(x);
      const u=signedPow(sin(t),.417), v=signedPow(cos(t),.423);
      const lip=clamp((x-.45)/.34);
      const scoop=.083*clamp((x+1.2)/.93)*(1-.59*lip**2);
      const z=mix(inside,w,.5+.5*u)-scoop*(1-v)**2*.25*clamp(1+u);
      return [x+lip*lip*(.022*v-.093*u),mix(low,high,.5+.5*v)+d*v+.023*u,
        s*(z+d*u)];
    };
    surface(m.paint,83,64,(u,v)=>panel(mix(-1.4,.79,u),2*PI*v));
    const mouth=(t,depth)=>{
      const [x,y,z]=panel(.79,t);
      const fillet=clamp(depth*9);
      return [x-.247*depth-.015*sin(PI*fillet),mix(y,.456,.09*fillet+.151*depth),
        mix(z,s*.481,.059*fillet+.152*depth)];
    };
    surface(m.carbon,54,19,(u,v)=>mouth(2*PI*u,v));
    surface(m.black,54,4,(u,v)=>mouth(2*PI*u,1).map((p,j)=>mix(p,[.46,.46,s*.47][j],v)));
    if(!k.low) {
      for(let i=-6;i<=6;i++) rod(m.inner,mouth(i*.197,.942),mouth(PI-i*.197,.942),.003);
      tube(m.inner,Array.from({length:39},(_,i)=>mouth(i*PI/19.5,.036)),.005,true);
      for(let i=0;i<9;i++) surface(m.carbon,6,14,(u,v)=>
        panel(.372-.066*i-.05*v+.047*u,-.45+.63*v,.004+.012*sin(PI*u)));
    }
    // Recessed parting line between the detachable radiator cover and tub.
    if(!k.low) {
      const lip=Array.from({length:37},(_,i)=>panel(.74-i*.045,1.046-.102*sin(i*PI/36),.002));
      tube(m.inner,lip,.002);
      tube(m.mesh,Array.from({length:45},(_,i)=>panel(.717-i*.04,2.137-.075*i/44,.004)),.0024);
      for(const i of [4,9,14,19,24,29]) {
        const [x,y,z]=lip[i];
        rod(m.metal,[x,y-.008,z],[x,y+.002,z+s*.003],.004,.004,7);
      }
    }
    // Carbon undercut, with a narrow highlight around the painted shoulder.
    surface(m.carbon,76,19,(u,v)=>panel(mix(-1.389,.752,u),2.049+.122*u+.87*v,.003));
    if(!k.clay) {
      if(!k.racing) {
        badge(k,(u,v)=>panel(-.117+s*(u-.5)*.455,1.846-.61*v,.006));
        federation(k,(u,v)=>panel(-.497+s*(u-.5)*.205,1.734-.334*v,.006));
      }
      label('MECACHROME',(u,v)=>panel(.293+.329*s*(u-.5),1.212-.211*v,.006),k.contrast,6.5);
    }
  }
}

function airbox(k,spec) {
  const {m,loft,rod,plate,surface,tube}=k;
  loft(m.paint,[
    [-1.467,.251,.433,.149,0,.77],[-1.071,.234,.527,.213,0,.81],
    [-.688,.222,.643,.255,0,.59],[-.279,.248,.728,.317,0,.53],
    [-.063,.398,.733,.32,0,.527],[.095,.515,.71,.264,0,.694],
    [.142,.576,.678,.153,0,.709]
  ],1,68,46);
  // Slender dorsal fin with a concave cut-out above the hot outlet.
  const fin=(s,u,v)=>{
    const x=mix(.128-.031*v,-1.012+.123*sin(PI*v)-.008*v,u);
    const y=mix(.599-.106*u,1.011-.213*u**1.23,v);
    const z=.013+(.154-.153*u**.68)*(1-.735*v**4);
    return [x,y,s*z];
  };
  for(const s of sides) {
    surface(m.paint,52,23,(u,v)=>fin(s,u,v));
    if(!k.low) tube(m.mesh,Array.from({length:26},(_,i)=>fin(s,i/25,.981)),.002);
    if(!k.clay) badge(k,(u,v)=>fin(s,.382-s*.222*(u-.5),.545+.364*v).map((p,i)=>i===2?p+s*.009:p));
  }
  surface(m.paint,49,5,(u,v)=>fin(2*v-1,u,1));
  surface(m.trim,22,5,(u,v)=>fin(2*v-1,1,u));
  // Arched roll hoop intake with a deep trumpet rather than a printed hole.
  loft(m.paint,[[-.905,.533,.717,.022],[-.612,.535,.797,.051],
    [-.322,.562,.894,.083],[-.067,.641,.977,.116],
    [.041,.672,1.011,.131],[.139,.695,1.006,.119]],1,56,36);
  const rim=(t,r=1,x=.164)=>{
    const v=signedPow(cos(t),.77);
    return [x-.018*v,.894+.122*r*v,.099*r*(1-.221*v)*signedPow(sin(t),.77)];
  };
  surface(m.paint,44,7,(u,v)=>rim(2*PI*u,.93+.21*v,.193-.073*v));
  surface(m.carbon,44,6,(u,v)=>rim(2*PI*u,.946-.177*v,.194-.004*v));
  surface(m.black,44,9,(u,v)=>rim(2*PI*u,.779*(1-v),.192-.021*v));
  tube(m.mesh,Array.from({length:34},(_,i)=>rim(2*PI*i/34,.814,.193)),.004,true);
  plate(m.carbon,[[.066,.983],[.037,1.061],[.089,1.073],[.135,.995]],0,.037);
  loft(m.trim,[[-.047,1.069,1.08,.107],[.084,1.051,F2.height,.144],[.159,1.061,1.086,.121]],1,18,22);
  for(const s of sides) rod(m.lens,[.152,1.073,.083*s],[.164,1.073,.083*s],.011);
  spec.pod=[.167,1.105,0];
}

export function dallara(k,spec) {
  const mono=tub(k);
  cockpit(k,spec);
  sidepods(k);
  airbox(k,spec);
  noseWing(k);
  floor(k);
  rearWing(k,spec);
  runningGear(k,spec,mono);
  spec.lampAt=[3.152,.141,.041];
}
