import { PI, clamp, cos, sin, mix, sides } from './surfaces.js';
import { foil } from './aero.js';
import { aperture } from './cabin.js';
import { intake } from './gt-duct.js';
import { falkeTail } from './gt-falke.js';
import { lampCase } from './optics.js';

const path=(fn,n=46)=>Array.from({length:n+1},(_,i)=>fn(i/n));

// Model the outer sleeve, rolled rim, heat shield and dark inner bore.
// A slight upward tilt keeps the mouth visible above the diffuser.
function outlet(k,back,z,y,r) {
  const {m,rod,surface,tube}=k;
  const [x]=back(z,y,.092);
  const pipe=(t,dx,f)=>[x+dx,y+r*f*cos(t*PI*2)-.091*dx,z+r*f*sin(t*PI*2)];
  const layer=(mat,x0,x1,f0,f1)=>surface(mat,40,3,(u,t)=>pipe(u,mix(x0,x1,t),mix(f0,f1,t)));
  layer(m.inner,.12,.018,1.29,1.209);
  layer(m.mesh,.018,.016,1.209,1.003);
  layer(m.metal,.054,-.019,1.02,1);
  layer(m.chrome,-.019,-.022,1,.924);
  layer(m.inner,-.022,.027,.924,.893);
  rod(m.black,[x+.026,y-.002,z],[x+.076,y-.006,z],r*.921,r,40);
  if(!k.low) tube(m.metal,path(u=>pipe(u,.015,1.182)),.002);
}

function bumper(k,{id},{back,tail,hood,flank}) {
  const {m,surface,tube,rod}=k;
  const mc=id==='marlow', ashford=id==='ashford';
  if(ashford) {
    // Wide, cut-away rear panel. Exhausts exit ahead of the rear wheels.
    const vent=(u,t,d=0)=>back(u*(.777+.062*t),.375+.108*t+.039*u**4,d);
    intake(k,vent,.374,m.carbon,6.71,.067);
    for(const s of sides) {
      const channel=(u,t,d=0)=>vent(s*(.704+.211*u+.025*t),.782*t,.013+d);
      aperture(k,channel,m.mesh,m.black,.132,.418);
      for(let j=0;j<3;j++) {
        surface(m.carbon,18,4,(u,t)=>channel(1.534*u-.767,j*.488-.501+.11*t,.013+.026*t));
      }
      tube(m.carbon,path(u=>vent(s*(.112+.396*u),.077,.018)),.006);
    }
  } else if(mc) {
    const vent=(u,t,d=0)=>back((.827+.018*t)*u,.445+.165*t+.018*u**2,d);
    intake(k,vent,.355,m.carbon,4.986,.066);
    for(const s of sides) {
      const bezel=(u,t,d=0)=>back(s*(.213+.115*u),.502+.097*t,.029+d);
      aperture(k,bezel,m.mesh,m.inner,.098,.954);
      outlet(k,back,s*.213,.504,.073);
      for(let j=0;j<3;j++) {
        const fin=(u,t)=>back(s*(.371+.403*u),.332+.033*j+.021*t+.065*u**3,.027+.037*t);
        surface(m.carbon,32,3,fin);
        tube(m.mesh,path(u=>fin(u,1)),.003);
      }
    }
  } else {
    // A broad recessed screen carries both outlets. The bolted center
    // plate drops into the space between them and holds the rain light.
    const panel=(u,t,d=0)=>back((.848+.021*t)*u,.505+.105*t+.029*u**4,d);
    const rail=intake(k,panel,.373,m.inner,8,.052);
    tube(m.trim,path(u=>rail(.452+.595*u,.987,.034),78),.006);
    const strip=(u,t,d=0)=>back(.849*u,.66+.05*t-.008*u*u,.008+d);
    aperture(k,strip,m.carbon,m.lens,.062,.236);
    for(const s of sides) {
      const lower=(u,t,d=0)=>back(s*(.591+.216*u+.038*t),.309+.063*t+.021*u,d);
      intake(k,lower,.414,m.carbon,3.37,.071);
      surface(m.mesh,21,4,(u,t)=>lower(1.733*u-.867,.061+.092*t,.023+.018*t));
      const bezel=(u,t,d=0)=>back(s*(.263+.076*u),.518+.069*t,.029+d);
      aperture(k,bezel,m.mesh,m.black,.071,.919);
      outlet(k,back,s*.263,.518,.045);
      for(const z of [.145,.423,.704]) {
        const [x,y]=back(s*z,.619,.009);
        rod(m.metal,[x,y,s*z],[x-.012,y,s*z],.005,.005,8);
      }
    }
    const center=(u,t,d=0)=>back((.178+.038*t)*u,.544+.073*t,.044+d);
    aperture(k,center,m.carbon,m.inner,.062,.461);
    const shield=(u,t,d=0)=>back((.249+.066*t)*u,.314+.061*t,.023+d);
    aperture(k,shield,m.carbon,m.mesh,.169,.399);
    for(const s of sides) rod(m.metal,shield(.754*s,0,.005),shield(.754*s,0,.018),.007,.007,8);
  }
  for(const s of sides) {
    // Quarter-panel evacuation slots and deck grilles follow their own
    // panels, including on the wide and extended-tail variants.
    if(ashford) {
      const slot=(u,t,d=0)=>flank(tail+.254+.112*u+.027*t,.336+.071*t-.022*u,s,.007+d);
      aperture(k,slot,m.trim,m.inner,.124,.412);
      for(let j=0;j<3;j++) surface(m.mesh,14,3,(u,t)=>slot(1.592*u-.796,.436*j-.499+.102*t,.009+.01*t));
    }
    if(!ashford) {
      const vent=(u,t,d=0)=>hood(tail+.531+.227*t,s*(.233+u*.177),.006+d);
      aperture(k,vent,m.carbon,m.black,.099,.374);
      const count=7;
      for(let j=0;j<count;j++) surface(m.mesh,18,4,(u,t)=>
        vent(1.713*(u-.5),-.805+(j+.511*t)*1.677/count,.011+.016*t));
    }
    if(!k.low) {
      // Deck pins, fasteners and a flush shut line against the shoulder.
      tube(m.inner,path(u=>hood(tail+.061+.724*u,s*(.644-.097*u),.002)),.0026);
      const latch=(u,t,d=0)=>hood(tail+.237+.032*u,s*(.558+.018*t),.003+d);
      aperture(k,latch,m.metal,m.inner,.166,.847);
      rod(m.metal,latch(-.524,0,.011),latch(.332,0,.011),.003);
    }
  }
  const h=mc?.375:ashford?.423:.534;
  const light=(u,t,d=0)=>back(.066*u,h+.026*t,d+(mc||ashford?.044:.072));
  aperture(k,light,m.mesh,m.inner,.104,.312);
  if(!k.low) for(let i=0;i<8;i++) for(const j of sides) {
    surface(m.red,2,2,(u,v)=>light(-.802+.207*i+.155*u,.301*j+.398*(v-.5),.008));
  } else surface(m.red,4,2,(u,t)=>light(1.622*u-.811,1.016*t-.508,.008));
  const mount=back(ashford?.421:mc?.059:-.365,mc?.454:ashford?.329:.455,.026);
  const [x,y,z]=mount;
  rod(m.metal,mount,[x-.043,y,z],.008);
  tube(m.red,path(t=>[x-.046,y+.025*cos(2*PI*t),z+.026*sin(2*PI*t)],22),.005);
}

// One continuous lens, with a deeper outer section and a tapered return
// onto the quarter panel. The side portion ends at the panel itself.
function lightBar(k,{back,flank,tail,rear}) {
  const {m,surface,tube}=k;
  const width=.836;
  for(const s of sides) {
    const lamp=(u,t,d=0)=>{
      const f=clamp(u), corner=clamp((u-1)/.26);
      const drop=.117*f*f-.067*f**9;
      const center=rear+.04-drop-.003*f**5;
      const depth=.024+.029*f**5;
      const y=center+depth*t*(1-corner**2)+corner*.064;
      const a=back(s*width*f,y,d);
      if(u<=1) return a;
      const pt=flank(tail+.342*corner,y,s,.003+d*(1-.44*corner));
      const join=clamp(corner*4);
      return [mix(a[0],pt[0],join)-.027*sin(PI*join),y,mix(a[2],pt[2],join)];
    };
    const band=(mat,t0,t1,d0,d1)=>surface(mat,104,5,(u,t)=>
      lamp(1.26*u,mix(t0,t1,t),mix(d0,d1,t)));
    band(m.inner,-1.083,1.083,.009,.009);
    band(m.garnet,-.912,.914,.016,.018);
    for(const dir of sides) band(m.inner,dir*.915,dir*1.082,.02,-.008);
    const strip=(t,d,mat,r)=>tube(mat,path(u=>lamp(1.243*u,t,d),107),r);
    strip(.362,.029,m.garnet,.013);
    strip(.378,.039,m.red,.008);
    strip(.658,.031,m.red,.0032);
    strip(-.063,.027,m.lens,.003);
    strip(-.373,.028,m.red,.003);
    const lo=.691;
    const cell=(u,t)=>lamp(mix(lo,1.193,u),-.311-.372*u+.522*t*u**.43,.035);
    tube(m.red,path(u=>cell(u,0)),.0035);
    if(!k.low) for(let j=0;j<25;j++) {
      surface(m.red,3,2,(u,t)=>cell((j+.704*u+.168*t)/25,t));
    }
  }
}

function lightPods(k,{id,variant:v},{back}) {
  const {m,tube,surface}=k;
  for(const s of sides) {
    if(id==='marlow') {
      // The upper blade rolls around the outside of the exhaust mesh.
      const lamp=(u,t,d=0)=>back(s*(.339+.497*u),
        .532+.073*u**3-.023*u+t*(.029+.039*u*u),.052+d);
      surface(m.lens,60,9,(u,t)=>lamp(u,2*t-1));
      for(const dir of sides) surface(m.inner,60,3,(u,t)=>lamp(u,dir*(1+.144*t),.009-.067*t));
      const shape=(h,d)=>{
        const a=path(u=>lamp(.929*u,h,d));
        return a.concat([[.976,.511],[.993,.217],[.979,-.199],[.917,-.468],[.748,-.478]]
          .map(([u,t])=>lamp(u,t,d)));
      };
      tube(m.garnet,shape(.657,.008),.014);
      tube(m.red,shape(.657,.019),.0075);
      tube(m.red,path(u=>lamp(u*.887,.314,.018)),.0032);
      if(!k.low) for(let j=0;j<18;j++) {
        surface(m.red,3,2,(u,t)=>lamp(.289+.034*j+.02*(u+t),-.537+.484*t,.021));
      }
    } else {
      const lamp=(u,t,d=0)=>back(s*(.658+.163*u+.011*t),.657-.006*u+.043*t,d+.037);
      const ring=lampCase(k,lamp,.452);
      surface(m.inner,64,4,(u,t)=>ring(u,1.045+.047*t,.004-.043*t));
      for(const side of sides) {
        const cell=(u,t,d=0)=>lamp(.433*side+.421*u+.023*t,-.166+.457*t,.016+d);
        aperture(k,cell,m.garnet,m.lens,.154,.422);
        if(!k.low) for(let j=0;j<10;j++) surface(m.garnet,3,2,(u,t)=>
          cell(-.774+.157*j+.082*u+.092*t,-.487+.857*t,.009));
        tube(m.red,path(t=>cell((t-.5)*1.618,-.567+.079*(t-.5)**2,.015)),.0026);
      }
      const guide=u=>lamp(1.718*u-.859,.299+.027*sin(PI*u),.031);
      tube(m.garnet,path(guide),.013);
      tube(m.red,path(u=>lamp(1.711*u-.856,.308+.028*sin(PI*u),.04)),.0067);
      if(v===2) tube(m.red,path(u=>lamp(1.493*u-.747,.59,.032)),.0026);
    }
  }
}

function undertray(k,{id,variant:v},{tail,back}) {
  const {m,tube,surface}=k;
  const ashford=id==='ashford', mc=id==='marlow';
  const span=ashford?.87:.848;
  const fins=ashford?[.19,.419,.739,.964]:mc?[.152,.557,.911]:[.123,.492,.803,.988];
  for(const s of sides) {
    const ramp=(u,f)=>{
      const height=(ashford?.167:mc?.143:.137)+.053*f**4;
      return [tail-(mc?.063:.075)-(v===2?.04:0)+.79*u+.176*f**4,
        .044+height*(1-u)**2,s*span*f];
    };
    surface(m.carbon,29,31,ramp);
    // Close the void from the exit up to the bumper. The rising edge
    // follows each car's duct layout and flows into both wheel outlets.
    const lip=(f,t)=>{
      const a=ramp(0,f), b=back(s*f*span,.221+(ashford?.079:.055)*f**4,.016);
      return a.map((x,i)=>mix(x,b[i],t)+(i===1?.009*sin(t*PI):0));
    };
    surface(m.inner,49,5,lip);
    tube(m.carbon,path(u=>lip(u,0)),.012);
    tube(m.accent,path(u=>lip(u,.952)),.005);
    for(const f of fins) {
      // Follow the curved underside along both sides of each strake.
      const fin=(u,t,d=0)=>{
        const [x,y,z]=ramp(.875*u,f+d/span);
        return [x,mix(y+.001,.04+.029*(1-u)**14,t),z];
      };
      for(const side of sides) surface(m.carbon,28,2,(u,t)=>fin(u,t,side*.006));
      for(const end of [0,1]) surface(m.carbon,2,2,(u,t)=>fin(end,t,.012*u-.006));
      surface(m.carbon,28,2,(u,t)=>fin(u,1,.012*t-.006));
      if(!k.low) {
        tube(m.mesh,[fin(0,0),fin(0,1),...path(t=>fin(.2*t,1),8)],.003);
        const [x,y,z]=fin(0,.22);
        k.rod(m.metal,[x,y,z],[x-.004,y,z],.005,.005,8);
      }
    }
    // Cutaway behind the wheel, framed with a diagonal brace.
    surface(m.carbon,21,4,(u,t)=>{
      const [x,y,z]=ramp(u,1);
      return [x,mix(y,.052,t),z-.017*t*s];
    });
    k.rod(m.mesh,lip(.928,.15),back(s*.832,.396,.011),.009);
  }
}

function deckLip({m,surface,tube},hood,tail,back,ashford,mc) {
  // A subtle trailing kick on the deck. The ends sink into the shoulders.
  const lip=(u,t)=>{
    const f=2*u-1,z=f*.834;
    const [x,y]=hood(tail+mix(.197,.034,t),z);
    const lift=ashford?.061:mc?.016:.027;
    return [x-.046*t*t*(1-f**6),y+(lift*t*t-.004)*(1-f**4),z];
  };
  surface(m.paint,76,11,lip);
  surface(m.paint,76,6,(u,t)=>{
    const [x,y,z]=lip(u,1);
    const pt=back(z,y-(ashford?.102:.069),-.018);
    return [mix(x,pt[0],t),mix(y,pt[1],t),z];
  });
  tube(m.carbon,path(t=>lip(t,1),79),.004);
}

function spoiler(k,{id,variant:v},{hood,tail,back,wing}) {
  const {m,tube,surface,plate,rod}=k;
  const p=id==='falke', mc=id==='marlow', ashford=id==='ashford';
  const wide=v===2, slim=v===3;
  if(!p) deckLip(k,hood,tail,back,ashford,mc);
  const mount=p?.46:mc?.493:ashford?.467:.442;
  const baseX=tail+(p?.399:.344), baseY=hood(baseX,mount)[1]-.049;
  const x=tail-(p?.316:wide?.176:slim?.143:.151);
  const h=wing+(wide?.049:slim?-.008:!v?-.026:0);
  const span=(p?1.088:ashford?1.021:1.009)+(wide?.021:slim?-.009:0);
  const chord=(p?.483:ashford?.349:mc?.362:.369)*(wide?1.045:!v?.94:1);
  const rise=(p?.145:mc?.078:ashford?.093:.082)+(wide?.012:slim?-.008:0);
  const blade=foil(k,m.carbon,span,t=>[x+chord+.016*t*t,h-rise-.011*(1-t*t),chord,rise,.054]);
  const kick=(u,t)=>{
    const [x,y,z]=blade(u*2-1,.998);
    return [x-.002*t,y+t*(p?.023:.014),z];
  };
  surface(m.carbon,76,3,kick);
  tube(m.mesh,path(u=>kick(u,1),76),.0035);
  for(const s of sides) {
    const z=span*s;
    const shape=[[x-.018,h+.046],[x+chord*.47,h+.035],[x+chord+.045,h-rise+.061],
      [x+chord+.061,h-rise+.024],[x+chord+.046,h-rise-.044],[x+chord*.43,h-rise-.098],
      [x+.046,h-.15],[x-.024,h-.116]];
    plate(m.carbon,shape,z,.016,.005);
    // Run a narrow pinstripe on the outside face, just inside the bevel.
    // Follow the actual edges so the stripe doesn't float over the convex tip.
    for(let j=0;j<2;j++) {
      const rim=([x,y])=>[x,y-.009,z+s*(k.low?.008:.013)];
      rod(m.accent,rim(shape[j]),rim(shape[j+1]),.0045);
    }
    const [a,b]=blade(s*mount/span,0),[u,y]=blade(s*mount/span,.568);
    // Anchor the swan neck at the measured leading edge and pitch of the
    // foil. Falke's feet sit further forward on the engine cover.
    const neck=p || ashford || (!mc && !slim);
    const support=neck?[
      [baseX+.068,baseY],[baseX-.069,baseY],[a+.027,b-.038],
      [a+.023,b+.022],[a+.012,b+.036],[u+.036,y+.022],
      [u+.012,y+.002],[u-.041,y+.002],[u-.033,y+.053],
      [a+.036,b+.093],[a+.102,b+.041],[a+.114,b-.048],
    ]:[
      [baseX+.068,baseY],[baseX-.071,baseY],[u-.063,y-.006],[u+.048,y-.014],
    ];
    plate(m.carbon,support,mount*s,.027,.004);
    const foot=(u,t,d=0)=>hood(baseX+.114*u,s*(mount+.039*t),.001+d);
    aperture(k,foot,m.carbon,m.mesh,.116,.438);
    k.oval(m.carbon,[baseX,baseY+.047,mount*s],[.096,.025,.028]);
    if(!k.low) {
      const bolt=(x,y,z,r)=>{
        const at=d=>[x,y,z+d*s];
        rod(m.mesh,at(-.004),at(.003),r*1.43,r*1.43,16);
        rod(m.chrome,at(.003),at(.006),r,r,6);
        rod(m.inner,at(.006),at(.007),r*.45,r*.45,6);
      };
      for(const t of [.146,.774]) {
        const [x,y]=blade(s,t);
        bolt(x,y,z+.012*s,.0085);
      }
      // Louvered endplates with a rolled lower edge and a thin pressure
      // fence on the inside of the blade.
      for(let j=0;j<3;j++) {
        const louver=(u,t,d=0)=>[x+chord*(.166+.246*u+.037*t),h-.07-.012*j+.006*t-.014*u,s*(span+.015+d)];
        surface(m.black,13,3,louver);
        tube(m.metal,path(u=>louver(u,1,.002),12),.0023);
      }
      for(let j=4;j<7;j++) {
        const rim=([x,y])=>[x,y+.002,z+s*.012];
        rod(m.mesh,rim(shape[j]),rim(shape[j+1]),.004);
      }
      surface(m.trim,6,36,(u,t)=>blade(s*(.945+.038*u),t,1.062));
      surface(m.accent,3,36,(u,t)=>blade(s*(.941+.005*u),t,1.074));
      // Bolted clevis leaves flank the strut. Their taper tracks each
      // support from the deck foot to the elbow or to the foil itself.
      const center=neck?a+.066:u-.006, top=neck?b-.043:y-.012;
      const spine=(f,t,d=0)=>[mix(baseX,center,t)+f*mix(.065,.04,t),
        mix(baseY,top,t),s*(mount+.0175+d)];
      for(const dir of sides) {
        const cheek=([x,y,z])=>[x,y,s*mount+(z-s*mount)*dir];
        surface(m.mesh,8,12,(u,t)=>cheek(spine(1.484*u-.742,.101+.208*t,.001)));
        // Flanged center rib with polished edges and a pair of spaced
        // gussets around the fasteners. Both sides follow the strut rake.
        surface(m.mesh,9,15,(u,t)=>cheek(spine(1.064*u-.532,.301+.644*t,.001+.006*sin(u*PI))));
        for(const edge of [-1,1]) {
          const edgePoint=t=>cheek(spine(edge*.499,t,.002));
          rod(m.metal,edgePoint(.31),edgePoint(.919),.0035,.0025);
        }
        tube(m.metal,path(u=>cheek(spine(-.69,.106+.193*u,.003)),10),.0034);
        for(const q of sides) rod(m.metal,foot(.646*dir,.661*q,.004),foot(.646*dir,.661*q,.016),.006,.006,6);
      }
      for(const t of [.173,.257,.797,.926]) bolt(...spine(0,t,t<.3?.002:.008),.0075);
      const seat=neck?1:-1;
      surface(m.mesh,12,22,(f,t)=>blade((mount+(f-.5)*.063)*s/span,.422+t*.277,seat*1.142));
      if(neck) {
        plate(m.mesh,[[u-.039,y+.003],[u+.024,y-.002],[u+.041,y+.045],[u-.026,y+.055]],s*mount,.039,.002);
        for(const dx of [-.015,.013]) bolt(u+dx,y+.026,s*(mount+.022),.006);
      } else {
        for(let j=0;j<4;j++) {
          const [px,py,pz]=spine((j-1.5)*.32,.861,.007);
          rod(m.metal,[px,py,pz-.006*s],[px,py,pz+.003*s],.004);
          rod(m.inner,[px,py,pz],[px,py,pz+.004*s],.003);
        }
      }
    }
  }
}

export function tailDetails(k,spec,shell) {
  const panel={...shell,back:(z,y,d=0)=>shell.face(false,z,y,.007+d)};
  if(spec.id==='falke') falkeTail(k,spec,panel,outlet);
  else {
    bumper(k,spec,panel);
    if(spec.id==='ashford') lightBar(k,panel);
    else lightPods(k,spec,panel);
    undertray(k,spec,panel);
  }
  spoiler(k,spec,panel);
}
