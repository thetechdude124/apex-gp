import * as THREE from 'three';
import { Batch } from '../batch.js';
import { floodlightBatch } from '../floodlights.js';
import { timing } from '../../sim/valles/layout.js';
import { wrap } from '../../sim/valles/surface.js';
import { site } from './kit.js';
import { lightPlan, beamMap, resolution, mapSpan } from './lightplan.js';

export function vallesNight(time) {
  return {
    ...time, floodlit:true, stars:time.stars*.48, disc:1.7,
    elev:65, az:144, sun:.74, sunCol:[.84,.91,1], hemi:.34, env:.64, exposure:1,
    zen:[.002,.005,.016], hor:[.035,.043,.072], glow:.14,
    fog:[.016,.021,.041], fogD:time.stars ? .00078 : .00138, shadowR:3.5,
  };
}

function lightSurfaces(root,banks) {
  const map=new THREE.DataTexture(beamMap(banks),resolution,resolution);
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  root.addEventListener('removed',()=>map.dispose());
  const seen=new Set();
  root.traverse(({material:mat})=>{
    if(!mat || seen.has(mat) || !(mat.isMeshLambertMaterial || mat.isMeshStandardMaterial))return;
    seen.add(mat);
    // Preserve grass, aggregate, instance colours and the wet-road shader.
    const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+':valles-floodlights';
    mat.onBeforeCompile=(sh,renderer)=>{
      compile.call(mat,sh,renderer);
      sh.uniforms.floodMap={value:map};
      sh.uniforms.nightLevel=root.userData.nightLevel ?? {value:1};
      sh.vertexShader='varying vec3 floodUV;\n'+sh.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec3 worldMetres=cameraPosition+(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;
        floodUV=vec3(worldMetres.xz/${mapSpan}.+.5,worldMetres.y);`);
      sh.fragmentShader='varying vec3 floodUV; uniform sampler2D floodMap; uniform float nightLevel;\n'+sh.fragmentShader
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          vec3 lamp=texture2D(floodMap,floodUV.xy).rgb;
          float h=floodUV.z-lamp.b*42.5;
          vec3 cool=vec3(.81,.91,1.)*lamp.r*(1.-smoothstep(3.,18.,h));
          vec3 warm=vec3(1.,.91,.74)*lamp.g*(1.-smoothstep(2.,6.,h));
          float up=dot(normal,viewMatrix[1].xyz);
          totalEmissiveRadiance+=nightLevel*2.*diffuseColor.rgb*(cool+warm)*(.37+.63*max(0.,up));`);
    };
  });
}

export function floodlights(root,track) {
  const banks=lightPlan(),batch=new Batch();
  const metal=new THREE.MeshLambertMaterial({vertexColors:true});
  const lamps=floodlightBatch(batch,{steel:metal,paint:metal,conc:metal},true);
  for(const {s,side,d,height,x,y,z} of banks) {
    if(height===0) {
      const i=Math.round(wrap(s-timing.grid)/track.ds)%track.N;
      lamps.mast(track,i,-side,d,x,y-.9,z);
    } else {
      const p=site(s,side*d);
      const m=new THREE.Matrix4().makeRotationY(p.yaw+(side===1?Math.PI:0)+side*.25);
      m.setPosition(x,y,z);
      batch.setFrame(m);
      batch.box(metal,.26,2.4,.26,0,height-.91,0);
      lamps.fixture(m,height,d);
    }
  }
  batch.flush(root,()=>({cast:false,receive:false}));
  lamps.addFlares(root);
  lightSurfaces(root,banks);
}
