// AMR Vantage GT3, 2024. Distances are in metres in the axle frame.
// The bonnet badge, steering wheel and the rear plinth use the same artwork.
import { mix, sin, cos, PI, sides } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { join, line, ease } from './skin.js';

export function wings(g,w,h) {
  g.save();
  g.scale(w/600,h/132);
  for(const s of sides) {
    g.save(); g.translate(300,0); g.scale(s,1);
    g.beginPath(); g.moveTo(-1,14); g.lineTo(286,4);
    g.quadraticCurveTo(306,5,288,28);
    for(const [x,y] of [[266,48],[251,49],[224,69],[207,68],[181,86],[162,84],
      [134,102],[112,99],[84,116],[65,112],[26,126],[-1,126]]) g.lineTo(x,y);
    g.closePath();
    g.lineWidth=6; g.strokeStyle='#22313a'; g.stroke();
    g.fillStyle='#f4f7f8'; g.fill(); g.clip();
    g.lineWidth=1.7; g.strokeStyle='#879093';
    for(let j=0;j<17;j++) {
      g.beginPath(); g.moveTo(4*j,38); g.lineTo(j*22,130-j*7.2); g.stroke();
    }
    g.restore();
  }
  g.fillStyle='#004639'; g.fillRect(172,21,256,37);
  g.fillStyle='#fff'; g.font='bold 26px Arial';g.textAlign='center';g.textBaseline='middle';
  g.fillText('ASTON MARTIN',300,41,244);
  g.restore();
}

export function astonMark(k,point,racing=false) {
  if(k.clay) return;
  k.graphic((g,w,h)=>{
    g.fillStyle='#f8fafc'; g.textBaseline='middle';g.textAlign='center';
    const text=racing?'ASTON MARTIN RACING':'ASTON MARTIN';
    g.font=(racing?'bold ':'500 ')+h*.9+'px Arial, sans-serif';
    for(let i=0;i<text.length;i++) g.fillText(text[i],w*(i+.5)/text.length,h*.546,w/text.length*.96);
  },point,racing?14:10,52,6);
}

// The race mirrors grow out of the door on a folded carbon pedestal.
export function vantageMirrors(k,spec,{deck}) {
  const {m,surface,loft,tube}=k;
  const x=.502,y=.943,z=1.03;
  spec.mirror=[x-.06,y,z]; spec.curvedMirrors=true;
  for(const s of sides) {
    const stay=(t,u)=>{
      const a=2*PI*u, turn=ease((t-.42)/.58), r=.011*cos(a);
      return [x+.046*(1-t)+(.045+.018*t)*sin(a),
        .716+.044*t+.137*turn**1.7+r*(1-turn),
        s*(.863+.166*(1-(1-t)**2)+turn*r)];
    };
    surface(m.carbon,30,16,stay);
    tube(m.mesh,line(28,t=>stay(t,.75)),.0025);
    const shoe=(u,v,d)=>deck(.548+.077*u,s*(.883+.025*v),d+.003);
    aperture(k,shoe,m.paint,m.carbon,.12,.47);
    join(k,m.carbon,20,u=>stay(0,u),u=>shoe(.71*sin(PI*2*u),.74*cos(PI*2*u),.005));
    const shell=loft(m.carbon,[
      [x-.056,y-.05,y+.05,.112,z,.47],[x-.023,y-.056,y+.058,.116,z,.55],
      [x+.04,y-.051,y+.054,.107,z-.004,.59],[x+.084,y-.026,y+.032,.071,z-.012,.71],
      [x+.096,y-.007,y+.008,.028,z-.02,.81],
    ],s,26,32);
    surface(m.accent,25,16,(u,t)=>{
      const a=(t-.5)*(3.11+.91*u);
      const [a0,b,c]=shell(x-.055+.15*u,a);
      return [a0,b+.003*cos(a),c+s*.003*sin(a)];
    });
    tube(m.inner,line(38,u=>shell(x-.056,PI*2*u)),.004);
    if(!k.low && !k.clay) k.graphic((g,w,h)=>{
      g.fillStyle='#163264';g.fillRect(0,0,w,h);
      for(const color of ['white','#d31c32']) {
        g.strokeStyle=color;g.lineWidth=h*(color==='white'?.29:.124);
        g.beginPath();g.moveTo(0,0);g.lineTo(w,h);g.moveTo(0,h);g.lineTo(w,0);g.stroke();
        g.lineWidth*=1.49;g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);
        g.moveTo(w/2,0);g.lineTo(w/2,h);g.stroke();
      }
    },(u,t)=>stay(.833+.094*t,.02+.08*s*(u-.5)),1.7,9,5);
  }
}

export function vantageDoor(k,spec,{deck,flank},s) {
  const {m,tube,surface,rod}=k, {a}=spec;
  // The wheelhouse opens behind the tyre. Its carbon return folds
  // inward at the waist, then fans out again above the hot side exit.
  const lip=(t,d=0)=>{
    const hook=ease((t-.835)/.165);
    const x=.812+.071*(1-t)-.145*sin(t*PI*.74)-.105*hook;
    return [x,.266+.478*t+.037*sin(PI*t*.89),s*(.981+.018*t-.017*sin(PI*t)+d)];
  };
  const port=(u,t,d=0)=>{
    const [x,y,z]=lip(t);
    const back=flank(a-.358-.012*t,y,s,.008);
    return [mix(x,back[0],u),y+.039*u*(1-t),mix(z,back[2],u)+s*(d+.016*sin(PI*u))];
  };
  surface(m.carbon,23,45,port);
  join(k,m.inner,43,lip,t=>flank(lip(t)[0]-.055,lip(t)[1],s,-.004),6);
  for(const t of [0,1]) join(k,m.carbon,19,u=>port(u,t),u=>flank(port(u,t)[0],lip(t)[1],s),4);
  surface(m.accent,6,49,(u,t)=>port(.108*u,.012+.988*t,.003));
  tube(m.black,line(42,lip),.003);
  // Continue the rolled top of the return back into the arch crown.
  join(k,m.paint,26,u=>port(u,1),u=>deck(port(u,1)[0],s*.848,.004),6);
  // Rolled aluminium trim with a recessed, angled circular outlet.
  const centre=[.829,.16,.978];
  const socket=(u,t,d=0)=>[centre[0]+.045*u-.105*d,centre[1]+.043*t,
    s*(centre[2]+.24*d+.009*u-.009*t)];
  const shield=(u,t,d=0)=>{
    const [x,y,z]=socket(3.38*u-.269,1.576*t,d);
    return [x,y,z-s*(.052*u*u+.012*t*t)];
  };
  aperture(k,shield,m.mesh,m.metal,.084,.42);
  const pipe=(u,r,d)=>socket(r*cos(PI*2*u),r*sin(PI*2*u),d);
  for(const [mat,r0,r1,d0,d1] of [[m.black,1.14,1.03,.015,.024],[m.metal,1.03,.94,.024,.086],
    [m.chrome,.94,.871,.086,.087],[m.inner,.871,.811,.087,.023],[m.black,.811,0,.023,.023]]) {
    surface(mat,42,4,(u,t)=>pipe(u,mix(r0,r1,t),mix(d0,d1,t)));
  }
  if(!k.low) for(const j of [-1,1]) for(const f of [-1,1]) rod(m.inner,shield(.718*j,f*.59,.006),shield(.718*j,f*.59,.011),.003);
  const flap=(u,t)=>flank(-.776-.089*u-.081*t,.136+.162*t,s,.022+.021*t);
  surface(m.carbon,8,18,flap);
  join(k,m.mesh,18,t=>flap(1,t),t=>flank(-.865-.081*t,.136+.162*t,s,.001));
  const catchPoint=(u,t,d)=>deck(-1.879+.075*t,s*(.634+.048*u),.004+d);
  aperture(k,catchPoint,m.mesh,m.metal,.088,.768);
  rod(m.enamel,catchPoint(0,-.53,.011),catchPoint(0,.32,.011),.003);
}
