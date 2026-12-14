import { line } from './survey.js';
import { length, kerbs, bumps, edges, left, right, timing } from './layout.js';

export function wrap(s) {
  const m=s%length;
  return m<0 ? (m+length)%length : m || 0;
}
export const mix = (a,b,t) => a + (b-a)*t;
export const clamp = x => Math.max(0,Math.min(x,1));
const ease = t => t*t*(3-2*t);
export const fade = (x,a,b) => ease(clamp((x-a)/(b-a)));
const pit = timing.pit;
const grassEnd = pit.tail + 8;

// The entry takes a tighter radius than New Holland, then eases back
// against the pit wall. The same offsets drive the paint, guidance and cars.
export function pitLane(s) {
  const bend = 2.5 * (1 - fade(s,pit.nose,3650));
  const lane = mix(4,pit.lane+bend,fade(s,pit.entry,3530));
  // Roll onto a constant, shallow merge angle, then straighten out with
  // the outer stripe centred on the track edge. No steering step at the wall.
  const u=clamp((s-pit.tail)/(pit.exit-pit.tail)), ramp=.22;
  const progress=u<ramp ? .5*u*u/ramp : u>1-ramp ? 1-ramp-.5*(1-u)**2/ramp : u-.5*ramp;
  return mix(lane,exitEdge-pit.halfWidth,progress/(1-ramp));
}

export const pitDivider = s => pit.wall + pitLane(s) - pit.lane;
// The timing stands sit between the catch fence and a second pit-side
// parapet. Widen towards the grass, keeping the entire fast lane clear.
export const pitTrackFace = s => pitDivider(s)-pit.wallHalf-
  1.65*fade(s,3798,3825)*(1-fade(s,4150,4178));
const TAU = Math.PI*2;
// Material categories follow the Sakhir reference's road/kerb/asphalt/grass/gravel
// split. Preserve finer colour names separately for the rendering pass.
export const SURF = {ROAD:0, KERB:1, ASPHALT:2, GRASS:3, GRAVEL:4};
const grip = {road:SURF.ROAD,line:SURF.ROAD,kerb:SURF.KERB,grass:SURF.GRASS,gravel:SURF.GRAVEL};

// Smooth periodic survey and its analytic tangent. Offsets use the horizontal
// normal, so applying banking doesn't shrink the surveyed width.
export function frame(s) {
  s = wrap(s);
  const count = line.length, u = s * count / length, i = Math.floor(u), t = u-i;
  const p = line[(i+count-1)%count], a = line[i], b = line[(i+1)%count], q = line[(i+2)%count];
  function cubic(k, derivative=false) {
    const v = (b[k]-p[k])/2, w = (q[k]-a[k])/2;
    const c = 3*(b[k]-a[k])-2*v-w, d = v+w-2*(b[k]-a[k]);
    return derivative ? v+t*(2*c+3*d*t) : a[k]+t*(v+t*(c+t*d));
  }
  let dx = cubic(0,true), dz = cubic(1,true);
  const mag = Math.hypot(dx,dz);
  dx /= mag; dz /= mag;
  return {s,x:cubic(0),z:cubic(1),y:cubic(2),bank:cubic(3)*.01,dx,dz};
}

export function table(rows,s,col=1) {
  s = wrap(s);
  let low = 0, high = rows.length;
  while(low < high) {
    const mid = (low+high)>>1;
    if(rows[mid][0]<=s) low=mid+1;
    else high=mid;
  }
  const a = rows[(low+rows.length-1)%rows.length], b = rows[low%rows.length];
  return mix(a[col],b[col],ease(wrap(s-a[0])/wrap(b[0]-a[0])));
}
const exitEdge = table(edges,pit.exit,2)-.075;

export function roadHeight(f,d) {
  const {s,bank} = f;
  const abs = Math.abs(d), extra = Math.max(0,abs-6.5);
  // Runoff grades relax away from the road. Avoid a step at the paint line.
  let h = f.y + bank*(d-Math.sign(d)*(extra-5*(1-Math.exp(-extra/5))))
    - .00048*Math.min(abs,6.5)**2;
  const phase = TAU*s/length;
  h += .0024*Math.sin(phase*571+.35*d)+.0017*Math.sin(phase*1107-.53*d);
  for (const [at,r,wave,amp,lat] of bumps) {
    const delta = s-at;
    if (Math.abs(delta)<r) h += amp * Math.cos(Math.PI*.5*delta/r)**2 *
      Math.sin(TAU*delta/wave) * Math.exp(-.04*(lat-d)**2);
  }
  return h;
}

export function offset(f,d,y=roadHeight(f,d)) {
  return [f.x-f.dz*d,y,f.z+f.dx*d];
}

export function curbAt(s,side) {
  return kerbs.find(k=>k[0]===side && s>=k[1] && s<=k[2]);
}
function curbHeight(s,k,u) {
  if (!k || u===0 || u===1) return 0;
  const [,a,b,,height,shape] = k;
  const h = height * fade(Math.min(s-a,b-s),0,4);
  const tooth = (s-a)%1; // 0, .25, .5, .75 : uphill face, crest, short drop
  const serration = tooth===.75 ? 1 : .5+tooth*.6;
  if(shape==='double') return h*serration*(u===.5?.26:u===.75?1:.65);
  if(shape==='rib') return h*serration*(u===.75?1:u*1.36);
  if(shape==='roll') return h*Math.sin(u*Math.PI);
  return h*Math.min(1,u*2.1);
}

export function verge(s,side) {
  const rows = side===1 ? right : left;
  const edge = table(edges,s,side===1?2:1);
  const k = curbAt(s,side);
  const ramp = k ? fade(Math.min(s-k[1],k[2]-s),0,3) : 0;
  const wall = table(rows,s);
  const kerbEnd = edge+mix(.04,k?.[3]??.04,ramp);
  let apron = Math.min(wall-.09,kerbEnd+.02+(k?.[7]??0)*ramp);
  // Widen the grass behind New Holland's kerb into the strip between the
  // straight and the pit wall. Keep this a real tyre-contact surface.
  if(side===1 && s>=pit.nose-55 && s<=pit.tail)
    apron = mix(apron,pitDivider(s),fade(s,pit.nose-55,pit.nose));
  if(side===1 && s>pit.tail && s<grassEnd)
    apron = mix(pitDivider(pit.tail),apron,(s-pit.tail)/(grassEnd-pit.tail));
  const paved = Math.min(wall-.05,Math.max(apron+.02,table(rows,s,2)));
  const gravel = Math.min(wall-.02,paved+Math.max(.02,table(rows,s,3)));
  return {edge,k,kerbEnd,apron,paved,gravel,wall};
}

// Column order is fixed across all stations. Every strip, including paint,
// belongs to exactly one cell, even while a kerb is tapering out.
export const bands = ['road','road','line','kerb','kerb','kerb','kerb','apron','paved','gravel','grass'];
export const columns = bands.length+1;
export const stride = columns*2;

function row(f,side,positions,lateral) {
  const {edge,k,kerbEnd,apron,paved,gravel,wall} = verge(f.s,side);
  const distances = [0,edge*.52,edge-.15,edge];
  for(let i=1;i<=4;i++) distances.push(mix(edge,kerbEnd,i/4));
  distances.push(apron,paved,gravel,wall);
  for(let j=0;j<columns;j++) {
    const d = distances[j]*side;
    let h = roadHeight(f,d);
    if(j>3 && j<=7) h += curbHeight(f.s,k,(j-3)*.25);
    if(j>=10 && gravel-paved>.1) h -= .055;
    lateral.push(d);
    positions.push(...offset(f,d,h));
  }
}

// The render index and wheel contact index refer to the very same Float32 vertices.
// A small XZ grid enables queries off the centreline, including wide escape roads.
const bin = (x,z) => Math.floor(x/8)+Math.floor(z/8)*4096;
export function buildSurface() {
  const positions=[], lateral=[], stations=[], rails=[], index=[], surfaces=[];
  const spatial = new Map();
  function triangle(a,b,c,kind) {
    const id = index.length;
    index.push(a,b,c); surfaces.push(kind);
    const x0=xyz[3*a], x1=xyz[3*b], x2=xyz[3*c];
    const z0=xyz[3*a+2], z1=xyz[3*b+2], z2=xyz[3*c+2];
    const loX=Math.floor(Math.min(x0,x1,x2)/8), hiX=Math.floor(Math.max(x0,x1,x2)/8);
    const loZ=Math.floor(Math.min(z0,z1,z2)/8), hiZ=Math.floor(Math.max(z0,z1,z2)/8);
    for(let i=loX;i<=hiX;i++) for(let j=loZ;j<=hiZ;j++) {
      const key=i+j*4096;
      let ids=spatial.get(key);
      if(!ids) spatial.set(key,ids=[]);
      ids.push(id);
    }
  }
  for(let s=0;s<=length;) {
    const f=frame(s);
    stations.push(s);
    row(f,-1,positions,lateral); row(f,1,positions,lateral);
    const k=curbAt(s+.1,-1) || curbAt(s+.1,1);
    s += k && k[5]!=='flat' ? .25 : 1;
  }
  const xyz=Float32Array.from(positions);
  for(let i=0;i<stations.length-1;i++) {
    const s=(stations[i]+stations[i+1])*.5;
    for(const side of [-1,1]) {
      const base=i*stride+(side===1?columns:0);
      const k=curbAt(s,side);
      for(let j=0;j<bands.length;j++) {
        const a=base+j,b=a+stride;
        let kind=bands[j];
        if(kind==='kerb'&&!k) kind='paved';
        if(kind==='apron') kind=side===1 && s>=pit.nose && s<grassEnd ? 'grass' : k?.[6] ?? 'paved';
        if(kind==='gravel' && Math.abs(lateral[a+1]-lateral[a])<.025) kind='paved';
        if(bands[j]==='grass' && side===1 && s>=3450 && s<pit.release) kind='paved';
        if(side===1) {
          triangle(a,a+1,b,kind); triangle(b,a+1,b+1,kind);
        } else {
          triangle(a,b,a+1,kind); triangle(b,b+1,a+1,kind);
        }
      }
    }
  }
  const indices=Uint32Array.from(index);

  // Segment endpoints also drive the visible guard rails. The inner pit divider
  // runs separately so its two open ends remain driveable.
  function rail(from,to,side,dist,divider=false) {
    function point(s) {
      const d=side*(dist ? dist(s) : verge(s,side).wall);
      return offset(frame(s),d);
    }
    let a=point(from);
    for(let s=from;s<to;s+=2) {
      const b=point(Math.min(to,s+2));
      rails.push({a,b,side,s,divider});
      a=b;
    }
  }
  rail(0,length,-1); rail(0,length,1);
  rail(pit.nose,pit.tail,1,pitDivider,true);

  // Circle against the actual finite segments, including both ends of the
  // pit divider. Supply a tyre or body radius, in metres. The game can use
  // the returned push direction and depth with its own impulse model.
  const walls=new Map();
  function indexWall(segment) {
    const {a,b}=segment;
    const minX=Math.floor(Math.min(a[0],b[0])/8),maxX=Math.floor(Math.max(a[0],b[0])/8);
    const minZ=Math.floor(Math.min(a[2],b[2])/8),maxZ=Math.floor(Math.max(a[2],b[2])/8);
    for(let i=minX;i<=maxX;i++)for(let j=minZ;j<=maxZ;j++) {
      const key=i+j*4096;
      if(!walls.has(key))walls.set(key,[]);
      walls.get(key).push(segment);
    }
  }
  for(const segment of rails) {
    indexWall(segment);
    if(!segment.divider)continue;
    const s=segment.s, end=Math.min(s+2,pit.tail);
    for(const edge of [pitTrackFace, u=>pitDivider(u)+pit.wallHalf]) {
      indexWall({...segment,a:offset(frame(s),edge(s)),b:offset(frame(end),edge(end))});
    }
  }
  function wallContact(x,z,radius) {
    let best=null;
    for(let i=Math.floor((x-radius)/8);i<=Math.floor((x+radius)/8);i++)
      for(let j=Math.floor((z-radius)/8);j<=Math.floor((z+radius)/8);j++) {
        const candidates=walls.get(i+j*4096);
        if(!candidates)continue;
        for(const rail of candidates) {
          const {a,b,side}=rail;
          const dx=b[0]-a[0], dz=b[2]-a[2];
          const k=clamp(((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz));
          const nx=x-a[0]-k*dx,nz=z-a[2]-k*dz;
          const dist=Math.hypot(nx,nz), depth=radius-dist;
          if(depth<=0 || (best && best.depth>=depth))continue;
          const l=Math.hypot(dx,dz);
          const normal=dist>1e-7?[nx/dist,0,nz/dist]:[side*dz/l,0,-side*dx/l];
          best={normal,depth,rail};
        }
      }
    return best;
  }

  function contact(x,z) {
    const cells=spatial.get(bin(x,z));
    if(!cells) return null;
    for(const id of cells) {
      const a=indices[id],b=indices[id+1],c=indices[id+2];
      const x0=xyz[a*3],z0=xyz[a*3+2];
      const ux=xyz[b*3]-x0,uz=xyz[b*3+2]-z0;
      const vx=xyz[c*3]-x0,vz=xyz[c*3+2]-z0;
      const det=ux*vz-uz*vx;
      const u=((x-x0)*vz-(z-z0)*vx)/det;
      if(!(u>=-1e-7 && u<=1.0000001)) continue;
      const v=((z-z0)*ux-(x-x0)*uz)/det;
      if(v< -1e-7 || u+v>1.0000001) continue;
      const w=1-u-v;
      const y0=xyz[a*3+1],uy=xyz[b*3+1]-y0,vy=xyz[c*3+1]-y0;
      const nx=uy*vz-uz*vy, ny=-det, nz=ux*vy-uy*vx;
      const mag=Math.hypot(nx,ny,nz);
      const s=wrap(w*stations[Math.floor(a/stride)]+u*stations[Math.floor(b/stride)]+v*stations[Math.floor(c/stride)]);
      const d=w*lateral[a]+u*lateral[b]+v*lateral[c];
      return {s,d,y:y0+u*uy+v*vy,normal:[nx/mag,ny/mag,nz/mag],
        surface:grip[surfaces[id/3]]??SURF.ASPHALT,kind:surfaces[id/3],face:id/3,
        pit:s>=pit.nose && s<=pit.tail && d>pitDivider(s)};
    }
    return null;
  }
  function at(s,d=0) {
    const f=frame(s);
    const [x,,z]=offset(f,d);
    const hit=contact(x,z);
    return hit && {...f,...hit,x,z};
  }
  return {xyz,indices,lateral,stations,rails,surfaces,contact,wallContact,at};
}
