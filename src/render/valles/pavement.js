import * as T from 'three';
import { groove, timing } from '../../sim/valles/layout.js';
import { gridStep } from '../../sim/grid.js';
import { columns, stride, table, curbAt, pitLane } from '../../sim/valles/surface.js';
import { canvas } from './kit.js';
import { turfGLSL } from './textures.js';

function stencil(speed) {
  return canvas(512,1024,(c,w,h)=>{
    c.textAlign='center';
    c.font='900 405px Arial, sans-serif';c.fillStyle='#f0f0ec';
    c.fillText('PIT',w/2,403,476);
    if(!speed)return; // The unlimited session has no speed roundel.
    c.beginPath();c.arc(w/2,768,232,0,2*Math.PI);c.fill();
    c.strokeStyle='#cb1824';c.lineWidth=38;c.stroke();
    c.font='900 266px Arial, sans-serif';c.fillStyle='#13191c';
    c.fillText(speed,w/2,859,364);
  });
}

const helpers=turfGLSL+/* glsl */`
  float mark(float distanceM, float halfWidth) {
    float edge=max(.002,fwidth(distanceM)*.55);
    return 1.-smoothstep(halfWidth-edge,halfWidth+edge,abs(distanceM));
  }
`;
const kinds=['road','line','kerb','paved','grass','gravel','red','blue','green'];
const pit=timing.pit;
const shader = /* glsl */`
  float s = strip.x, d = strip.y, delta = strip.z, faceCode = strip.w;
  vec2 uvM = vec2(s,d);
  vec4 chip = texture2D(stone, uvM*.141)-.5;
  float dust = texture2D(stone,uvM*vec2(.0012,.006)).g-.5;
  float seam = mark(mod(d+.73,3.21)-1.605,.012);
  float wear = chip.r*.12+chip.g*.07+dust*.09;
  wear += .075*(texture2D(stone,uvM*.0125).g-.5);
  vec3 ink = vec3(.80,.785,.735);
  vec3 red = vec3(.77,.014,.036);
  float broad = exp(-.34*delta*delta);
  float wander = .22*sin(s*.068807)+.15*sin(s*.143016);
  float tyre = abs(delta+wander)-.81;
  float tread = exp(-6.*tyre*tyre);
  float skid = texture2D(stone,vec2(s*.00032,d*.037)).r-.5;
  float shade = broad*(.2+.13*dust)+tread*(.26+.3*skid);
  shade += .052*exp(-.128*delta*delta)*texture2D(stone,uvM*vec2(.003,.12)).r;
  float fine = texture2D(stone,uvM*vec2(.002,.064)).g-.5;
  vec3 paint = vec3(.094,.092,.09);
  // Stones in bitumen, read at their true size and again much coarser, with broad tonal drift: no two stretches alike.
  float stones = texture2D(aspMap,uvM/7.).g/.085;
  float coarse = texture2D(aspMap,uvM*.0414+.37).g/.085;
  float blotch = texture2D(macroMap,uvM*vec2(.0031,.011)).r*.6+texture2D(macroMap,uvM*.043+.2).r*.4;
  float tarmac = 0.;
  if(faceCode<.5) {
    tarmac = 1.;
    paint *= mix(1.,stones,.3)*(.86+.14*coarse)*(.88+.24*blotch);
    // Coarse resurfacing panels, joint lines, rubber, fine longitudinal scuffs
    // and loose rubber away from the two wheel paths.
    float old = smoothstep(923.,928.,s)-smoothstep(1650.,1655.,s);
    float relaid = smoothstep(2553.,2554.,s)-smoothstep(2930.,2931.,s);
    paint *= 1.+.085*old-.098*relaid-.18*seam+fine*.066;
    float reseal=texture2D(stone,uvM*vec2(.00044,.002)).g-.5;
    paint*=1.+.092*reseal+.029*step(.2,reseal);
    float marbles = smoothstep(.39,.46,texture2D(stone,uvM*vec2(.027,.068)).r-.5);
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
      float lane = (mod(floor((pos+1.)/uGridStep),2.)<.5?2.7:-2.7);
      float grid = mod(pos+1.,uGridStep)-1.;
      float gap = abs(d-lane);
      if(pos>-.25 && pos<uGridEnd && ((abs(grid)<.075 && gap<1.24) ||
        (grid>0. && grid<2.3 && abs(gap-1.17)<.065))) paint=ink;
      if(pos>-.25 && pos<uGridEnd && abs(grid-.6)<.067 && gap<.67) paint=vec3(.95,.6,.02);
      if(abs(s-3844.)<.16 || abs(s-3970.)<.13) paint=ink;
    }
  } else if(faceCode<1.5) {
    paint=ink;
    if(d>0. && ((s>=${pit.entry}. && s<${pit.split}. && mod(s,3.)>1.8) ||
        (s>=${pit.merge}. && s<${pit.exit}. && mod(s-${pit.merge}.,5.)>2.45)))
      paint=vec3(.135,.136,.135);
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
    tarmac = .8;
    paint=vec3(.17,.166,.158)*(1.+.16*dust)*mix(1.,stones,.28)*(.88+.12*coarse)*(.9+.2*blotch);
    if(d<0. && s<215.) paint=vec3(.012,.38,.52);
    if(d>0. && s>3200. && s<${pit.entry}.) {
      paint=vec3(.014,.265,.146);
      if(d<33. && s<3390.) paint = mix(vec3(.435,.044,.076),ink,step(.78,fract((s+d*.53)*.035)));
    }
    if(d>0. && s>=${pit.entry}. && s<${pit.exit}.) {
      // The same offset drives the tyres, assist, merge path and paint.
      float halfLane=${pit.halfWidth};
      float inner=delta+halfLane, outer=delta-halfLane;
      float gateIn=s-${pit.limit}., gateOut=s-${pit.release}.;
      float outBlend=smoothstep(${pit.tail}.,${pit.exit}.,s);
      vec3 amber=vec3(.87,.52,.035);
      vec3 asphalt=vec3(.128,.133,.135);
      vec3 apron=vec3(.195,.193,.185);
      float rough=texture2D(stone,uvM*vec2(.0011,.0092)).g-.5;
      paint=asphalt*(1.+rough*.14);
      shade*=.65*(1.-outBlend);
      if(inner<0.) {
        paint=vec3(.052,.059,.065);
        // Point the hatching towards the straight. Carry the amber edge from
        // the crash cushion, finishing it before the two white lines meet.
        if(s>=${pit.tail}.) {
          float hatch=abs(mod(s-1.55*d,4.6)-2.3);
          float fill=mark(hatch,.29)*smoothstep(.04,.42,-inner);
          paint=mix(vec3(.078,.082,.083),ink,fill*.78);
          paint=mix(paint,amber,mark(inner+.32,.116));
        } else if(s>${pit.split}. && s<${pit.nose}.) {
          float stripe=abs(mod(s+1.4*d,5.3)-2.65);
          paint=mix(paint,ink,mark(stripe,.21)*smoothstep(.12,.58,-inner)*.77);
        }
      }
      if(outer>0.) {
        shade=0.;
        paint=apron;
        if(s<3670.+outer*7.) {
          paint=vec3(.014,.265,.146);
          float rim=mark(outer-.48,.044);
          paint=mix(paint,ink,.68*rim);
        } else if(gateIn>0. && gateOut<0.) {
          // Service road, narrow crossable buffer, drain, garage apron.
          float bay=mod(s-${pit.firstBox}.+${pit.boxSpacing/2},${pit.boxSpacing}.)-${pit.boxSpacing/2};
          float pad=abs(d-${pit.boxD}.);
          paint=asphalt*(1.04+rough*.21);
          if(outer<1.) {
            paint=vec3(.075,.091,.098);
            float dash=abs(mod(s-.87*outer,2.4)-1.2);
            paint=mix(paint,ink,.55*mark(dash,.095));
          }
          if(d>22.15) {
            float joint=mark(mod(s,3.8)-1.9,.017);
            paint=vec3(.38,.364,.31)*(1.-.39*joint+rough*.18);
            if(d<22.43)paint=vec3(.053+.085*step(.5,fract(s*10.)));
          }
          paint=mix(paint,ink,mark(outer-1.,.065));
          if(s>${pit.firstBox-12}. && s<${pit.firstBox+(pit.boxes-1)*pit.boxSpacing+12}.) {
            float arc=abs(d-${pit.boxD}.+.011*bay*bay)-.82;
            shade=.31*exp(-5.*arc*arc)*exp(-.016*bay*bay);
            float line=mark(pad-1.66,.065)*step(abs(bay),3.74);
            line=max(line,mark(abs(bay)-3.74,.065)*step(pad,1.73));
            paint=mix(paint,ink,line);
            float stops=mark(abs(bay)-1.76,.077)*step(.61,pad)*step(pad,1.62);
            stops=max(stops,mark(bay-2.94,.082)*step(pad,.48));
            paint=mix(paint,amber,stops);
          }
        } else if(gateOut>0.) {
          paint=mix(apron,vec3(.08,.135,.124),(1.-smoothstep(.35,.44,outer))*(1.-outBlend));
        } else {
          float dash=abs(mod(s-.8*outer,3.7)-1.85);
          paint=mix(apron,ink,.65*mark(dash,.14));
        }
      }
      // High-contrast road lettering, advance arrows and the two timing bars.
      if(abs(delta)<1.65) {
        float textS=s<3650. ? s-3478. : s-${pit.limit-21}.;
        if(abs(textS)<3.8) {
          vec2 uvText=vec2(.5+delta/3.3,(s<3650.?.75:.25)+textS/15.2);
          vec4 stencil=texture2D(pitStencil,uvText);
          paint=mix(paint,stencil.rgb,stencil.a);
        }
        if((s>3448. && s<3472.) || (s>3725. && s<3737.) || (s>4217. && s<4229.)) {
          float arrow=mod(s-(s<3500.?3448.:s<4000.?3725.:4217.),12.)-6.;
          float lat=abs(delta);
          if((arrow<.3 && arrow>-2.6 && lat<.21) ||
             (arrow>=.3 && arrow<2.6 && lat<(2.6-arrow)*.37)) paint=ink;
        }
      }
      if(s>=${pit.tail}. && outer<0. && inner>0.)
        paint=mix(paint,vec3(.135,.136,.135),outBlend);
      float border=max(mark(outer,.092),mark(inner,.092));
      paint=mix(paint,ink,border);
      float lineDist=min(abs(gateIn),abs(gateOut));
      if(d>${pit.wall} && lineDist<.48) paint=lineDist<.245?ink:vec3(.028);
    }
  } else if(faceCode<4.5) {
    paint=vec3(.082,.15,.04)*turf(worldXZ);
    shade=0.; wear=0.;
  } else if(faceCode<5.5) {
    float gravel=texture2D(stone,worldXZ*.215).b-.51;
    paint=vec3(.5,.37,.24)*(1.+.22*(texture2D(stone,worldXZ*.011).g-.5));
    wear+=.9*gravel+.16*dust+.07*sin(s*4.+4.*dust);
  } else if(faceCode<6.5) paint=red;
  else if(faceCode<7.5) paint=vec3(.017,.044,.19);
  else paint=vec3(.009,.335,.137);
  diffuseColor.rgb=paint * max(.15,1.+wear) * (1.-shade);
`;

function roadMaterial(stone,speed,gridSize=20) {
  const count = Math.max(20, gridSize ?? 0), step = gridStep(count);
  const lettering=stencil(speed);
  const mat = new T.MeshStandardMaterial({roughness:.88});
  mat.addEventListener('dispose',()=>lettering.dispose());
  mat.onBeforeCompile = program => {
    program.uniforms.pitStencil = {value:lettering};
    program.uniforms.stone = {value:stone};
    program.uniforms.uGridStep = {value:step};
    program.uniforms.uGridEnd = {value:(count-1)*step+2.4};
    const {asp,turfMap,macro}=stone.userData;
    Object.assign(program.uniforms,{aspMap:{value:asp.map},aspNormal:{value:asp.normal},aspRough:{value:asp.rough},turfMap:{value:turfMap},macroMap:{value:macro}});
    const vars = 'varying vec2 worldXZ; varying vec4 strip; varying float stripExtra;\n';
    program.vertexShader = vars+'attribute vec3 road; attribute vec2 band;\n'+program.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n worldXZ=position.xz; strip=vec4(road,band.x); stripExtra=band.y;');
    program.fragmentShader=vars+'uniform sampler2D stone, pitStencil, aspMap, aspNormal, aspRough;\nuniform float uGridStep, uGridEnd;\n'+helpers+program.fragmentShader
      .replace('#include <color_fragment>',shader)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        // open aggregate is rough; rubber, sealed joints and paint are smoother and catch the sun
        if(tarmac>0.) roughnessFactor=clamp(texture2D(aspRough,uvM/7.).g*mix(1.,.8,clamp(tread+.5*broad,0.,1.)*step(faceCode,.5))*(.9+.2*blotch),.5,1.);
        else if(faceCode<2.5||faceCode>5.5) roughnessFactor=.6;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(tarmac>0.) {
          // the stones stand proud of the bitumen (the surface has no texture coordinates: build the frame from the lap coordinates)
          vec3 stoneN=texture2D(aspNormal,uvM/7.).xyz*2.-1.; stoneN.xy*=.22*tarmac*(1.-.7*tread*step(faceCode,.5));
          vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 st0=dFdx(uvM), st1=dFdy(uvM);
          vec3 q1p=cross(q1,normal), q0p=cross(normal,q0);
          vec3 tT=q1p*st0.x+q0p*st1.x, tB=q1p*st0.y+q0p*st1.y;
          float det=max(dot(tT,tT),dot(tB,tB));
          if(det>0.) normal=normalize(mat3(tT*inversesqrt(det),tB*inversesqrt(det),normal)*stoneN);
        }`);
  };
  return mat;
}

// Split at material boundaries (hard kerb edges, paint) and every ~200 m for
// frustum culling. Positions come directly from the wheel-contact triangles.
export function addPavement(group,track,stone,speed,gridSize=20) {
  const mat=roadMaterial(stone,speed,gridSize);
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
    mesh.name='Valles pavement '+stations[start]+'–'+stations[end];
    mesh.receiveShadow=true;
    group.add(mesh);
    start=end;
  }
  return mat;
}
