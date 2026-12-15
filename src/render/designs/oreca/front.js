import { abs, clamp, cos, mix, PI, sections, sides, signedPow, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { blend, ease, join, line } from '../studies/skin.js';

// A drooped, rounded V in plan and elevation. Station heights are the
// centreline of the removable nose. The lower skin sits over the splitter.
const spine=sections([
  [1.105,.576,.46],[1.402,.571,.389],[1.605,.536,.338],[1.916,.439,.294],
  [2.193,.315,.214],[2.394,.224,.139],[2.483,.182,.102],[2.531,.164,.074],[2.555,.151,.044],
]);
function nose(x,t,d=0) {
  const [h,w]=spine(x);
  const roll=mix(.066,.019,ease((x-2.16)/.395));
  return [x,h-roll*(.23*t*t+.77*t**8)+d,w*t];
}

function splitter(k) {
  const {m,surface,tube}=k;
  // Broad relief between the shoes, with a rolled entry and narrow cut edge.
  const blade=(z,t,d=0)=>{
    const q=abs(z), drop=ease((q-.465)/.156);
    return [2.6-.032*q**4-.622*t,.10-.058*drop+.018*sin(PI*q/.65)*(1-drop)+.033*t**2+.012*sin(t*PI)+d,z];
  };
  for(const d of [0,.021]) surface(m.carbon,104,14,(u,v)=>blade((2*u-1)*.947,v,d));
  surface(m.carbon,104,6,(u,v)=>{
    const p=blade((2*u-1)*.947,0,.021*v);
    p[0]-=.006*(1-sin(PI*v)); return p;
  });
  for(const s of sides) {
    join(k,m.carbon,16,u=>blade(s*.947,u),u=>blade(s*.947,u,.021));
    if(!k.low) {
      tube(m.mesh,line(37,u=>blade(s*u*.934,0,.015)),.0018);
      for(const t of [.105,.704]) k.rod(m.metal,blade(s*.91,t,.019),blade(s*.91,t,.025),.008);
    }
  }
  return blade;
}

// The fender sweeps forward over the diagonal brake inlet. Make the lens
// from the actual face stations, with a step for the outer column of LEDs.
function lights(k,face) {
  const {m,surface,tube,rod}=k;
  const plane=(u,v,d=0)=>{
    const q=.464+.152*v;
    const edge=.737+.012*v+.015*ease((v+.18)/.55);
    const width=.127+.012*v+.022*ease((v+.18)/.55);
    return face(edge+width*u,q,d+.003);
  };
  const ring=(t,r,d)=>{
    const a=2*PI*t;
    return plane(r*signedPow(cos(a),.51),r*signedPow(sin(a),.47),d);
  };
  const fill=(mat,r,d)=>surface(mat,56,8,(u,v)=>ring(u,v*r,d));
  fill(m.metal,1.014,.002);
  if(k.distant) {
    surface(m.light,12,4,(u,v)=>plane(.49+.27*u,.08+.603*v,.011));
    return;
  }
  for(const [mat,r0,r1,x0,x1] of [[m.inner,1.032,.98,.004,.018],[m.chrome,.969,.9,.019,.013],
    [m.metal,.901,.815,.013,.005]]) {
    surface(mat,68,4,(u,v)=>ring(u,mix(r0,r1,v),mix(x0,x1,v)));
  }
  // Faceted bowls, individual projectors and a raised common polycarbonate.
  if(!k.low) {
    for(let i=0;i<3;i++) for(let j=0;j<2;j++) {
      const cx=-.455+i*.384, cy=-.339+j*.675;
      const at=(a,r,d)=>plane(cx+.19*r*signedPow(cos(2*PI*a),.58),
        cy+.271*r*signedPow(sin(2*PI*a),.52),d);
      surface(m.chrome,24,4,(a,v)=>at(a,.28+.72*v,.005+.021*v*v));
      surface(m.lens,20,4,(a,v)=>at(a,v*.545,.013+.009*cos(v*PI/2)));
      rod(m.chrome,plane(cx,cy,.016),plane(cx,cy,.022),.009,.007,12);
      rod(m.light,plane(cx,cy,.022),plane(cx,cy,.025),.005,.005,10);
    }
    for(const v of [-.905,.902]) for(const u of [-.56,.56])
      rod(m.mesh,plane(u,v,.016),plane(u,v,.021),.004,.003,7);
    tube(m.chrome,line(20,u=>plane(-.51+.997*u,-.732,.018)),.005);
  }
  for(let j=0;j<3;j++) {
    const v=.025+.212*j, u=.609+.046*j;
    rod(m.chrome,plane(u,v,.012),plane(u,v,.029),.02,.019,16);
    rod(m.light,plane(u,v,.028),plane(u,v,.031),.017,.017,16);
  }
  tube(m.light,line(24,t=>ring(.418+.507*t,.855,.023)),.006);
  surface(m.cover,64,16,(u,v)=>ring(u,v,.021+.028*(1-v*v)));
  tube(m.inner,line(56,t=>ring(t,1.019,.012)),.004,true);
}

function fairing(k,s,deck,wall,blade) {
  const {m,surface,tube,rod}=k;
  const xmax=2.05;
  const face=(z,y,d=0)=>[2.306-.356*(y-.276)-.059*((z-.744)/.218)**2+d,
    y,s*(z-.029*ease((y-.415)/.242)*ease((z-.897)/.05))];
  const top=t=>deck(s,xmax,mix(.46,.9475,t));
  const brow=t=>{
    const [,y,z]=top(t);
    return face(abs(z),y-.026-.014*t**6);
  };
  const cap=(u,v)=>{
    const p=blend(top(v),brow(v),u);
    p[1]+=.012*sin(PI*u);return p;
  };
  surface(m.paint,20,48,cap);
  join(k,m.paint,20,u=>cap(u,0),u=>[cap(u,0)[0],.109,s*.46]);
  const foot=t=>face(abs(top(t)[2]),.083);
  join(k,m.paint,48,foot,brow,23);
  const flank=(y,t,d=0)=>{
    const p=blend(wall(s,xmax,y),face(.9475,y),t);
    p[2]+=s*d;return p;
  };
  surface(m.paint,16,19,(u,v)=>{
    const y=mix(.085,mix(top(1)[1],brow(1)[1],u)+.012*sin(PI*u),v);
    return flank(y,u);
  });
  lights(k,face);
  // Deep black brake duct under the light.
  const feed=(u,v,d)=>face(.684-.038*v+(.046+.012*v)*u,.223+.073*v,.004+d);
  aperture(k,feed,m.inner,m.black,.089,.45);
  if(!k.low) for(let j=-3;j<=3;j++) rod(m.mesh,feed(-.691,.22*j,.007),feed(.691,.22*j,.007),.0019);

  // Two twisted dive planes curve around the front corner. The upper blade
  // curls outward along its back edge. A tie rod takes the free tips.
  function plane(j,u,v,d=0) {
    const y=.154+.128*j+(.079+.033*j)*u*u+.006*sin(PI*u);
    const x=mix(2.402,1.998,u);
    const t=clamp((x-2.164)/.238);
    const z=mix(.941,.736,t**2);
    return [x-.066*v*(1-u),y+v*v*(.018+.046*j)*u+d,s*mix(z,.947,v)];
  }
  for(const j of [0,1]) {
    for(const d of [0,-.009]) surface(m.carbon,33,7,(u,v)=>plane(j,u,v,d));
    for(const v of [0,1]) join(k,m.carbon,32,u=>plane(j,u,v),u=>plane(j,u,v,-.009));
    join(k,m.carbon,7,v=>plane(j,0,v),v=>plane(j,0,v,-.009));
    tube(m.mesh,line(24,u=>plane(j,u,1)),.0018);
  }
  rod(m.metal,[2.356,.064,s*.887],[2.356,.285,s*.887],.003);
  if(!k.clay) k.label('ENDURO',(u,v)=>flank(.111+.042*v,.445+s*(u-.5)*.871,.004),k.contrast,4);
  // Rising side tunnels converge below the nose and blend into the fenders.
  function ramp(x,t,d=0) {
    const u=clamp((x-1.105)/1.446),w=mix(.46,.69,ease((x-2.044)/.344));
    const z=t*w, y0=deck(s,Math.min(x,xmax),.46)[1];
    const lead=blade(z,0,.021)[1]+.009;
    const y=mix(y0,lead,ease((x-2.05)/.501))+.036*sin(PI*t)*sin(PI*u)
      -.058*ease((x-1.39)/.7)*ease((2.586-x)/.32)*(1-t)
      +.053*ease((x-2.04)/.27)*ease((2.551-x)/.304)*sin(PI*t);
    return [x,y+d,s*z];
  }
  surface(m.paint,68,26,(u,v)=>ramp(mix(1.105,2.551,u),v));
  join(k,m.carbon,26,v=>ramp(2.551,v),v=>blade(s*v*.69,.08,.012),4);
  surface(m.carbon,12,26,(u,v)=>ramp(mix(2.433+.052*sin(PI*v),2.555,u),v,.003));
  surface(m.carbon,64,8,(u,v)=>{
    const p=ramp(mix(1.105,2.551,u),1);
    p[1]=mix(.083,p[1],v);return p;
  });
  if(!k.clay) {
    k.label('Rillstone',(u,v)=>ramp(2.41-.089*v,(.384+(.5-u)*s*.304)/.674,.009),k.contrast,4.1);
    k.label('Rillstone',(u,v)=>ramp(2.301-.05*v,(.369+(.5-u)*s*.197)/.631,.008),k.contrast,4);
  }
}

export function frontBody(k,spec,deck,wall,board) {
  const {m,surface,rod}=k, blade=splitter(k);
  surface(m.paint,84,39,(u,v)=>nose(mix(1.105,2.555,u),2*v-1));
  const lip=(x,s,v)=>{
    const p=nose(x,s);
    p[2]*=1-.204*v; p[1]-=Math.min(.164,p[1]-.097)*v;
    return p;
  };
  for(const s of sides) {
    surface(m.paint,65,7,(u,v)=>lip(mix(1.105,2.555,u),s,v));
    fairing(k,s,deck,wall,blade);
    if(!k.clay) {
      const stripe=(u,v,d=.004)=>nose(mix(1.199,2.554,u),s*v,d);
      surface(m.trim,80,6,(u,v)=>stripe(u,.78+.216*v));
      surface(m.accent,80,3,(u,v)=>stripe(u,.709+.058*v));
      if(spec.livery===1) surface(m.accent,35,4,(u,v)=>nose(mix(1.11,1.794,u),s*(.078+.543*u+.075*v),.006));
    }
  }
  join(k,m.paint,22,t=>nose(2.555,t*2-1),t=>[2.549,.105,.038*(t*2-1)],4);
  board(k,(u,v)=>nose(1.865-.338*v,(.5-u)*.994,.008));
  if(!k.clay) k.label('Rillstone',(u,v)=>nose(2.266-.091*v,(.5-u)*1.27,.006),k.contrast,4.2);
  if(!k.low) for(const z of [-.201,.115]) {
    const p=nose(1.537,z/.36,.001);
    rod(m.inner,p,[p[0],p[1]+.024,z],.012,.004);
    rod(m.black,[p[0],p[1]+.02,z],[p[0]-.032,p[1]+(z>0?.186:.128),z],.0021,.0014);
  }
}
