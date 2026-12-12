import * as T from 'three';
import { groove, timing } from '../../sim/barcelona/layout.js';
import { columns, stride, table, curbAt, pitLane } from '../../sim/barcelona/surface.js';

export function random(seed) {
  return () => ((seed = Math.imul(1664525,seed)+1013904223>>>0) / 4294967296);
}

// A tile of independent aggregate, streak and pebble samples. All other
// variation is evaluated in metres so the long straights don't stretch a UV.
export function aggregate() {
  const r=random(9581), bytes=new Uint8Array(512*512*4);
  for(let i=0;i<bytes.length;i+=4) {
    bytes[i]=255*r(); bytes[i+1]=255*r(); bytes[i+2]=255*r(); bytes[i+3]=255;
  }
  const tex=new T.DataTexture(bytes,512,512);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter; tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true; tex.anisotropy=8; tex.needsUpdate=true;
  return tex;
}

const kinds=['road','line','kerb','paved','grass','gravel','red','blue','green'];
const pit=timing.pit;
const shader = /* glsl */`
  float s = strip.x, d = strip.y, delta = strip.z, faceCode = strip.w;
  vec2 uvM = vec2(s,d);
  vec3 chip = texture2D(stone, uvM*.113).rgb-.5;
  float dust = texture2D(stone,uvM*vec2(.0012,.006)).g-.5;
  float seam = 1.-smoothstep(.005,.015+fwidth(d),abs(mod(d+.73,3.21)-1.605));
  float wear = chip.r*.44+chip.g*.16+dust*.09;
  vec3 ink = vec3(.80,.785,.735);
  vec3 red = vec3(.77,.014,.036);
  float broad = exp(-.34*delta*delta);
  float wander = .22*sin(s*.068807)+.15*sin(s*.143016);
  float tyre = abs(delta+wander)-.81;
  float tread = exp(-6.*tyre*tyre);
  float skid = texture2D(stone,vec2(s*.00032,d*.037)).b-.5;
  float shade = broad*(.13+.11*dust)+tread*(.225+.28*skid);
  shade += .052*exp(-.128*delta*delta)*texture2D(stone,uvM*vec2(.003,.12)).r;
  float fine = texture2D(stone,uvM*vec2(.002,.064)).g-.5;
  vec3 paint = vec3(.16,.158,.157);
  if(faceCode<.5) {
    // Coarse resurfacing panels, joint lines, rubber, fine longitudinal scuffs
    // and loose rubber away from the two wheel paths.
    float old = smoothstep(923.,928.,s)-smoothstep(1650.,1655.,s);
    float relaid = smoothstep(2553.,2554.,s)-smoothstep(2930.,2931.,s);
    paint *= 1.+.085*old-.098*relaid-.24*seam+fine*.09;
    float marbles = smoothstep(.39,.46,texture2D(stone,uvM*vec2(.027,.068)).b-.5);
    paint *= 1.-.76*marbles*smoothstep(2.4,5.1,abs(delta))*smoothstep(2.,5.,abs(d));
    float braking = 0.;
    for (int i=0; i<5; i++) {
      float apex = i==0?4655.:i==1?873.:i==2?1290.:i==3?1721.:2674.;
      float dist = apex-s;
      float trace = abs(d-(i<2?-3.7:3.9)+.007*dist+.32*sin(s*.024+apex));
      braking += (1.-smoothstep(.04,.19,abs(trace-.81)))*smoothstep(1.,30.,dist)*(1.-smoothstep(30.,112.,dist));
    }
    paint *= 1.-braking*(.27+.35*fine);
    if(s>3730. && s<4100.) {
      float pos = 3960.9-s;
      float lane = (mod(floor((pos+2.)/8.),2.)<.5?2.7:-2.7);
      float grid = mod(pos+2.,8.)-2.;
      float gap = abs(d-lane);
      if(pos>-.25 && pos<158. && ((abs(grid)<.075 && gap<1.24) ||
        (grid>0. && grid<2.3 && abs(gap-1.17)<.065))) paint=ink;
      if(pos>-.25 && pos<158. && abs(grid-.6)<.067 && gap<.67) paint=vec3(.95,.6,.02);
      if(abs(s-3844.)<.16 || abs(s-3970.)<.13) paint=ink;
    }
  } else if(faceCode<1.5) {
    paint=ink;
    if(d>0. && s>=${pit.entry}. && s<${pit.split}. && mod(s,3.)>1.8)
      paint=vec3(.16,.158,.157);
  } else if(faceCode<2.5) {
    paint=mod(floor(s/1.65),2.)<.5 ? red : ink;
    if(stripExtra>.5 && stripExtra<1.5) {
      paint=mod(floor(s/1.65),2.)<.5?vec3(.04,.17,.43):ink;
    }
    if(stripExtra>1.5) paint=red;
    float rib = fract(s);
    paint*=.91+fine*.21;
    if(stripExtra>1.5) paint*=.925+.105*rib;
    float scuff=texture2D(stone,uvM*vec2(.015,.142)).r;
    paint=mix(paint,vec3(.151,.14,.13),smoothstep(.61,.88,scuff)*broad*.68);
  } else if(faceCode<3.5) {
    paint=vec3(.206,.202,.19);
    if(d<0. && s<215.) paint=vec3(.012,.38,.52);
    if(d>0. && s>3200. && s<${pit.entry}.) {
      paint=vec3(.016,.34,.184);
      if(d<33. && s<3390.) paint = mix(vec3(.435,.044,.076),ink,step(.78,fract((s+d*.53)*.035)));
    }
    if(d>0. && s>=${pit.entry}. && s<${pit.exit}.) {
      // delta is measured from the pit path on this side of the circuit.
      float halfLane=${pit.halfWidth};
      float inner=delta+halfLane, outer=delta-halfLane;
      float gateIn=s-${pit.limit}., gateOut=s-${pit.release}.;
      paint=vec3(.172,.173,.169);
      shade*=.53;
      if(inner<0.) {
        // Dark painted island at the turnoff, yellow taper beyond the wall.
        paint=vec3(.045,.046,.05);
        if(s>=${pit.tail}.) paint=vec3(.84,.59,.053);
      }
      if(outer>0.) {
        paint=vec3(.232,.228,.213);
        if(s<3670.+outer*7.) paint=vec3(.016,.34,.184);
        if(gateIn>0. && gateOut<0. && outer<2.05) paint=red*.75;
        if(gateIn>0. && gateOut<0. && abs(outer-2.05)<.075) paint=ink;
      }
      // Thermoplastic borders, two directional arrows and transverse timing stripes.
      if(abs(outer)<.09 || abs(inner)<.09) paint=ink;
      if(s>3448. && s<3472.) {
        float arrow=mod(s-3448.,12.)-6.;
        float lat=abs(delta);
        if((arrow<.3 && arrow>-2.6 && lat<.21) ||
           (arrow>=.3 && arrow<2.6 && lat<(2.6-arrow)*.37)) paint=ink;
      }
      float lineDist=min(abs(gateIn),abs(gateOut));
      if(d>${pit.wall} && lineDist<.42) paint=lineDist<.23?ink:vec3(.035);
    }
  } else if(faceCode<4.5) {
    paint=vec3(.092,.19,.049);
    wear += .53*chip.g+.19*dust+fine*.12;
  } else if(faceCode<5.5) {
    vec3 pebbles=texture2D(stone,uvM*.049).rgb-.5;
    paint=vec3(.565,.433,.298);
    wear+=.91*pebbles.g+.34*pebbles.b+.17*dust+.035*sin(s*4.+4.*dust);
  } else if(faceCode<6.5) paint=red;
  else if(faceCode<7.5) paint=vec3(.017,.044,.19);
  else paint=vec3(.009,.335,.137);
  diffuseColor.rgb=paint * max(.15,1.+wear) * (1.-shade);
`;

function roadMaterial(stone) {
  const mat = new T.MeshStandardMaterial({roughness:.88});
  mat.onBeforeCompile = program => {
    program.uniforms.stone = {value:stone};
    const vars = 'varying vec4 strip; varying float stripExtra;\n';
    program.vertexShader = vars+'attribute vec3 road; attribute vec2 band;\n'+program.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n strip=vec4(road,band.x); stripExtra=band.y;');
    program.fragmentShader=vars+'uniform sampler2D stone;\n'+program.fragmentShader
      .replace('#include <color_fragment>',shader);
  };
  return mat;
}

// Split at material boundaries (hard kerb edges, paint) and every ~200 m for
// frustum culling. Positions come directly from the wheel-contact triangles.
export function addPavement(group,track,stone) {
  const mat=roadMaterial(stone);
  const {stations,xyz,lateral,indices,surfaces}=track;
  const grooveAt=stations.map(s=>table(groove,s));
  const laneAt=stations.map(pitLane);
  const perRow=(columns-1)*4;
  for(let start=0;start<stations.length-1;) {
    let end=start+1;
    while(end<stations.length-1 && stations[end]-stations[start]<194) end++;
    const pos=[],info=[],bands=[],idx=[];
    // A survey vertex borders at most two strips. Keep their normals separate
    // and reuse a corner along the strip until its material or kerb changes.
    const cache=new Int32Array((end-start+1)*stride*2).fill(-1);
    for(let i=start;i<end;i++) {
      const s=stations[i];
      for(const side of [-1,1]) {
        const k=curbAt(s+.1,side);
        for(let j=0;j<columns-1;j++) {
          const faceIndex=i*perRow+(side===1?perRow/2:0)+j*2;
          const kind=kinds.indexOf(surfaces[faceIndex]);
          const label=kind===2 && j>=5 ? k?.[5]==='double'?1:k?.[5]==='rib'?2:0:0;
          for(let p=faceIndex*3;p<faceIndex*3+6;p++) {
            const vertex=indices[p];
            const key=(vertex-start*stride)*2+(j%2);
            const id=cache[key];
            if(id<0 || bands[2*id]!==kind || bands[2*id+1]!==label) {
              cache[key]=pos.length/3;
              pos.push(xyz[vertex*3],xyz[vertex*3+1],xyz[vertex*3+2]);
              const row=Math.floor(vertex/stride), d=lateral[vertex];
              const inPit=side===1 && kind===3 && stations[row]>=pit.entry && stations[row]<=pit.exit;
              info.push(stations[row],d,d-(inPit?laneAt[row]:grooveAt[row]));
              bands.push(kind,label);
            }
            idx.push(cache[key]);
          }
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('road',new T.Float32BufferAttribute(info,3));
    g.setAttribute('band',new T.Uint8BufferAttribute(bands,2));
    g.setIndex(idx);g.computeVertexNormals();
    const mesh=new T.Mesh(g,mat);
    mesh.name='Barcelona pavement '+stations[start]+'–'+stations[end];
    mesh.receiveShadow=true;
    group.add(mesh);
    start=end;
  }
  return mat;
}
