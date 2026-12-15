import { cos, mix, PI, sides, signedPow, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { blend, join, line } from '../studies/skin.js';

function mirrors(k,{mirror:[x,y,z]},deck) {
  const {m,surface,loft,tube}=k;
  for(const s of sides) {
    const root=deck(s,1.168,.732);
    const stay=(t,u)=>{
      const p=blend(root,[x+.036,y-.022,s*(z-.047)],t);
      p[0]+=.024*sin(t*PI)+(.026+.014*(1-t))*cos(2*PI*u);
      p[2]+=s*(.015*sin(2*PI*u)-.012*sin(PI*t));
      return p;
    };
    surface(m.carbon,18,14,stay);
    const cap=loft(m.carbon,[
      [x+.004,y-.046,y+.045,.105,z,.32],[x+.028,y-.051,y+.047,.11,z,.41],
      [x+.081,y-.037,y+.043,.102,z-.005,.56],[x+.115,y-.004,y+.022,.071,z-.023,.89],
    ],s,22,28);
    surface(m.accent,22,17,(u,v)=>{
      const [a,b,c]=cap(x+.006+.108*u,(v-.5)*(3.98+.71*u));
      return [a,b+.002,c+.002*s*(2*v-1)];
    });
    tube(m.inner,line(36,t=>cap(x+.004,t*PI*2)),.0035,true);
    if(!k.low) {
      const base=(u,v,d)=>deck(s,1.168+.052*u,.732+.029*v,d+.003);
      aperture(k,base,m.mesh,m.carbon,.1,.68);
    }
  }
}

// Rounded windscreen running into the door lights. Use the same meridians
// to cut the glass, the frame, the padded sill and the dash underneath.
function screen(t,v,d=0) {
  const a=1.36*t;
  const y=.565+.393*sin(v*1.254)-.046*t*t*(.33+.67*v)+d;
  const width=.408-.087*v**2;
  return [1.036-.279*v**1.5+(.441-.25*v)*cos(a)+d,y,(width+d)*sin(a)];
}
function side(s,u,v,d=0) {
  const a=screen(s,v);
  const p=blend([-.348+.326*v,.504+.382*sin(1.34*v),s*(.461-.183*v*v)],a,u);
  p[1]+=.017*sin(PI*u)*v;
  p[2]+=s*(.033*sin(PI*u)+d);
  return p;
}
function roof(x,t,d=0) {
  const a=side(1,x,1);
  const rise=mix(.107,.046,x);
  return [a[0]+(.191*(cos(1.36*t)-cos(1.36)))*x,
    a[1]+rise*(1-t*t)+.027*sin(PI*x)*(1-t*t)+d,mix(t*a[2],.321*sin(1.36*t),x)];
}
function airbox(k) {
  const {m,loft,surface,rod}=k;
  const inlet=loft(m.paint,[[-.745,.711,.814,.053,0,.79],[-.411,.814,.939,.094,0,.71],[-.098,.909,1.035,.125,0,.451],
    [.377,.952,1.045,.122,0,.33],[.732,.954,1.045,.119,0,.36]],1,55,33);
  const port=(u,v,d)=>[.731+d,.999+.044*v,.118*u];
  aperture(k,port,m.carbon,m.black,.098,.384);
  surface(m.accent,39,9,(u,v)=>inlet(mix(-.205,.731,u),(v-.5)*2.693).map((a,i)=>a+(i===1?.002:0)));
  if(!k.distant) {
    rod(m.carbon,[.366,1.042,0],[.366,1.066,0],.033,.024,18);
    loft(m.inner,[[.288,1.066,1.083,.044],[.337,1.056,1.096,.049],[.419,1.057,1.089,.035]],1,15,14);
    rod(m.lens,[.414,1.074,0],[.424,1.074,0],.013);
  }
}

export function cockpit(k,spec,deck) {
  const {m,surface,tube,rod,label,box}=k;
  // The glass faces outward only so the driver has a clear view.
  surface(m.glass,64,32,(u,v)=>screen(2*u-1,v),true);
  surface(m.paint,44,12,(u,v)=>screen(2*u-1,.817+.183*v,.003));
  surface(m.paint,44,34,(u,v)=>roof(u,2*v-1));
  tube(m.inner,line(40,t=>screen(2*t-1,1)),.008);
  const sill=(u,v)=>{
    const [x,y,z]=screen(u,0);
    return [x+.022*v,y-.139*v,z*(1+.095*v)];
  };
  surface(m.paint,52,4,(u,v)=>sill(2*u-1,v));
  tube(m.inner,line(44,t=>screen(2*t-1,0)),.009);
  surface(m.trim,44,12,(u,v)=>screen(2*u-1,.811+.177*v,.005));
  if(!k.clay) label('ORECA',(u,v)=>screen((.5-u)*1.12,.836+.143*v,.009),
    spec.livery===0 || spec.livery===3 ? '#162136' : '#fff',5.8,.9);
  for(const s of sides) {
    const rear=v=>.342+.093*v+.054*(2*v-1)**6, front=v=>.98-.074*(2*v-1)**6;
    const at=(u,v,d)=>side(s,mix(rear(v),front(v),u),v,d);
    surface(m.glass,38,22,(u,v)=>at(u,.13+.68*v),s<0);
    surface(m.paint,44,8,(u,v)=>side(s,u,.13*v));
    surface(m.paint,44,10,(u,v)=>side(s,u,.81+.19*v));
    surface(m.paint,26,28,(u,v)=>side(s,u*rear(.13+.68*v),.13+.68*v));
    surface(m.paint,9,28,(u,v)=>side(s,mix(front(.13+.68*v),1,u),.13+.68*v));
    for(const f of [0,1]) {
      tube(m.inner,line(21,t=>at(f,.13+.68*t)),.009);
      tube(m.inner,line(25,t=>at(t,.13+.68*f)),.008);
    }
    join(k,m.paint,54,u=>side(s,u,0),u=>deck(s,side(s,u,0)[0],.46),6);
    tube(m.paint,line(28,v=>screen(s,v)),.014);
    tube(m.paint,line(36,u=>side(s,u,1)),.008);
    surface(m.inner,8,24,(u,v)=>blend(screen(s*(1-.048*u),v,-.011),side(s,.962+.038*u,v,-.013),1-u));
    tube(m.inner,line(36,v=>screen(s*.976,v,-.014)),.018);
    if(k.distant) continue;
    // Door seam and fuel filler. Keep the brace behind the driver's eyes.
    tube(m.inner,line(23,v=>side(s,.273-.033*v,v,.003)),.002);
    tube(m.mesh,line(28,u=>side(s,.274+.726*u,.039,.003)),.002);
    const vent=(u,v)=>at(.249+.208*u,.452+.131*v,.004);
    tube(m.mesh,line(36,u=>vent(signedPow(cos(2*PI*u),.44),signedPow(sin(2*PI*u),.44))),.003,true);
    rod(m.black,vent(.964,-.76),vent(.964,.03),.006);
    const fuel=(u,v,d)=>side(s,.142+.058*u,.404+.158*v,d+.003);
    aperture(k,fuel,m.chrome,m.black,.155,.98);
    rod(m.metal,fuel(0,0,.009),fuel(0,0,.018),.037,.031,25);
    tube(m.accent,line(32,t=>fuel(1.1*sin(PI*2*t),1.1*cos(PI*2*t),.006)),.005,true);
    surface(m.carbon,35,10,(u,v)=>{
      const [x,y,z]=side(s,u,.141);
      return [x,y-.359*v,z-s*(.027+.065*v)];
    });
    tube(m.rubber,line(27,t=>side(s,t,.132,-.024)),.018);
    if(!k.clay) {
      for(let i=0;i<2;i++) {
        const flag=(u,v)=>side(s,.22+.076*i+.085*v+.049*u,v,.005);
        surface(i?m.accent:m.trim,5,26,flag);
      }
    }
  }
  airbox(k);
  mirrors(k,spec,deck);
  if(k.distant) return;
  surface(m.inner,28,26,(u,v)=>roof(u,v*2-1,-.012));
  surface(m.inner,40,7,(u,v)=>screen(2*u-1,.861+.139*v,-.007));
  // Single central wiper with an offset crank and parallel link.
  const blade=t=>screen(.044+.046*t,.055+.776*t,.008);
  tube(m.rubber,line(22,blade),.006);
  for(const t of [-.071,-.026]) {
    tube(m.inner,[screen(t,0,.006),screen(.026+t,.078,.014),screen(.049+t,.311,.025),blade(.56)],.004);
    rod(m.mesh,screen(t,0,.004),screen(t,0,.018),.014);
  }
  const [x,y,z]=spec.eye;
  box(m.inner,[.379,.243,0],[1.39,.068,.835]);
  box(m.inner,[.014,.54,0],[.094,.59,.614]);
  k.oval(m.black,[x-.161,y-.152,z],[.11,.295,.185],.18);
  const dash=(t,v)=>{
    const [a,b,c]=screen(t,.025);
    return [mix(x+.456,a-.006,v),mix(.594+.032*Math.exp(-(((c-z)/.165)**4)),b-.006,v)
      +.01*sin(PI*v),c*(.92+.08*v)];
  };
  surface(m.carbon,52,12,(u,v)=>dash(2*u-1,v));
  tube(m.rubber,line(42,t=>dash(2*t-1,1)),.012);
  surface(m.rubber,48,6,(u,v)=>{
    const [a,b,c]=dash(2*u-1,0);
    return [a+.019*v,b-.292*v,c];
  });
  rod(m.carbon,[x+.418,y-.209,z],[x+.558,y-.221,z],.031,.049);
  if(!k.low) {
    // Backlit switch panel and rotary selectors beside the live wheel display.
    box(m.carbon,[x+.453,.482,.175],[.047,.199,.277]);
    for(let i=0;i<5;i++) for(const j of [0,1]) {
      const pos=(t)=>[x+t,.49-.061*j,.077+.049*i];
      rod(m.inner,pos(.422),pos(.429),.019,.022,16);
      rod([m.accent,m.metal,m.gold,m.mesh,m.trim][(i+j)%5],pos(.404),pos(.424),.011,.014,16);
      rod(m.chrome,pos(.403),pos(.404),.004);
    }
    label('ORECA',(u,v)=>[x+.426,.527+.041*v,.074+.204*u],'white',5);
    // Switch legends are on the actual fascia, recessed under its lip.
    k.graphic((g,w,h)=>{
      g.fillStyle='#dbe2ea';
      g.font='bold 48px Arial';g.textAlign='center';
      for(const [i,text] of ['IGN','FUEL','RAIN','FAN','MAP'].entries()) g.fillText(text,(i+.5)*w/5,h*.76);
    },(u,v)=>[x+.422,.453+.017*v,.053+.245*u],13,6,2);
    for(let i=0;i<6;i++) surface(m.inner,14,2,(u,v)=>dash(.158+.364*u,.331+.064*i+.026*v).map((p,j)=>p+(j===1?.002:0)));
  }
}
