import { PI, mix, sin, cos, abs, sides } from './surfaces.js';

// Smooth inverted foil. Each span station sets leading edge, chord, rise and thickness.
export function foil(k, mat, half, section, steps=50) {
  const point = (t, u, up=1) => {
    const [x,y,chord,rise,thick] = section(t);
    const d = (.22*sqrtProfile(u) + .78*u*(1-u))*thick;
    return [x-u*chord, y + rise*(.44*u+.56*u*u) + d*(up*1.6-1), t*half];
  };
  const sqrtProfile = u => Math.sqrt(u)*(1-u);
  for (const s of sides) k.surface(mat,steps,16,(v,u)=>point(v*2-1,u,s));
  return point;
}

export function rearWing(k,spec, tail, height, span, base, mount) {
  const {m,plate,rod,label,tube} = k;
  const {index:i, open, family} = spec;
  const high = i===2, low = i===1;
  const chord = (open ? .33 : .305) * [1,.81,1.12,.97][i] * (spec.chordScale ?? 1);
  const rise = open ? (low ? .09 : high ? .186 : .154) : (high ? .105 : low ? .048 : .077);
  const junior = spec.id==='formB';
  const spoon = (junior ? .151 : open ? .092 : .045)*[1,.31,1.19,.72][i];
  const sweep=t=>junior ? .126*t**4 : .03*t*t;
  const dip=t=>spoon*((junior?t**4 : t**2)-1);
  const wing = foil(k,open && !low ? m.paint : m.carbon,span,t=>[
    tail+chord+sweep(t), height-rise+dip(t),chord,rise,.048]);
  const flapAt = [tail-.04,height+.06,0];
  if (open || high) {
    const blade = (t,u) => [tail+.147-.187*u+sweep(t),
      height-rise*.49+.022+u*(rise*.49+.038)+dip(t)*.42,t*span];
    const flap = open ? m.trim.clone() : m.carbon;
    k.surface(flap, 48, 8,(u,v)=>blade(2*u-1,v));
    if(open) { spec.flap=flap; spec.flapAt=flapAt; }
  }
  for(const s of sides) {
    const z=s*span;
    const ext=open ? .14 : .04;
    const make = pts=>pts.map(([x,y])=>[tail+x+(junior ? .088 : 0),height+y]);
    const end = open ?
      [[-.047,.054],[chord+.028,.045],[chord+.054,-.037],[chord+.025,-.296],
        [.167,-.482],[.025,-.47],[-.046,-.325],[-.02,-.174]] :
      [[-.047,high ? .081 : .021],[chord+.042,-.003],[chord+.033,-.112],
        [chord*.43,high?-.214:-.148],[-.039,high?-.19:-.126]];
    plate(i===3?m.paint:m.carbon,make(end),z,.013,.006);
    tube(m.accent,make(end.slice(0,3)).map(([x,y])=>[x,y,z+s*.009]),.005);
    if (!k.low) {
      for(const [x,y] of [[.054,-.068],[chord-.039,-.071]]) rod(m.metal,[tail+x,height+y,z],[tail+x,height+y,z+s*.015],.006);
      if(family!=='gt') label('KERB',(u,v)=>[tail+(junior ? .238 : .149)+(u-.5)*s*.271,height-.079-ext*.36+(v-.5)*.088,z+s*.014],'#fff',3.2);
    }
    if (!open || i===3) {
      const zn=mount*s, dx=base[0]-tail;
      const support= i===3 ?
        [[dx+.07,base[1]-height],[dx-.03,base[1]-height],[.07,-.07],[.19,-.061]] :
        [[dx+.071,base[1]-height],[dx-.095,base[1]-height],[.063,.018],[.142,.029],
          [chord*.82,-.043],[chord*.82,-.107],[.132,-.011],[.112,-.012]];
      plate(m.carbon,make(support),zn,.021,.004);
    }
  }
  if(open && i!==3) plate(m.carbon,[[base[0]+.151,base[1]],[base[0]-.022,base[1]],
    [tail+.013,height-.14],[tail+.052,height-.095],[tail+chord,height-rise-.034]],0,.036,.007);
  if (family==='prototype') label('KERB   RACING',(u,v)=>wing(.69-1.38*u,.065+.75*v),'#fff',7,.86);
  if(open) {
    foil(k,m.carbon,span-.025,t=>[tail+.37,.335+t*t*.14,.21,.073,.038],30);
    rod(m.metal,[tail+.17,height-.195,0],[tail+.087,height-.029,0],.014,.011);
    k.oval(m.carbon,[tail+.13,height-.089,0],[.102,.038,.029],-.9);
  }
  return wing;
}

export function diffuser(k, tail, half, height, n) {
  const {m,plate,surface} = k;
  surface(m.carbon,10,2,(u,v)=>[tail+.7*u,.049+height*(1-u)**2,(2*v-1)*half]);
  for(let j=0;j<=n;j++) {
    const z=half*(j*2/n-1);
    plate(m.carbon,[[tail,.051],[tail+.53,.039],[tail+.54,.072],[tail+.08,height+.046],[tail-.014,height+.059]],z,.009,.002);
  }
}

export function mirrors(k,spec,from,at) {
  const {m,rod,loft}=k;
  const [x,y,z] = at;
  spec.mirror = [x-.065,y,z];
  for(const s of sides) {
    rod(m.carbon,[from[0],from[1],s*from[2]],[x+.018,y-.021,s*z],.018,.013);
    loft(m.trim,[[x-.062,y-.046,y+.045,.096,z,.45],[x-.021,y-.051,y+.049,.105,z,.53],
      [x+.056,y-.041,y+.038,.093,z,.71],[x+.092,y-.007,y+.01,.056,z,.8]],s,18,24);
    loft(m.accent,[[x-.055,y+.031,y+.041,.092,z,.53],[x,y+.031,y+.05,.098,z,.64],
      [x+.076,y+.002,y+.025,.071,z,.7]],s,10,16);
  }
}

export function exhaust(k,x,y,z,r) {
  for (const [radius, dx, mat] of [[r,0,k.m.metal],[r*.87,-.002,k.m.black]]) {
    k.rod(mat,[x+dx,y,z],[x+.15,y+.009,z],radius,radius*.93,32);
  }
}
