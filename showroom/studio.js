import * as T from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { showModel } from './models.js';
import { hasLiveries } from './catalog.js';
import { circuit, instruments } from './circuit.js';
import { sf21Fov } from '../src/render/designs/sf21/cockpit.js';
import { aimWing } from '../src/render/mirror.js';
import { seatPitch, seatFov } from '../src/render/designs/oreca/view.js';
import { fitShowroomDriver } from '../src/render/carmodel.js';
import { CARS } from '../src/render/designs/catalog.js';
import { validLivery } from '../src/render/designs/studies/catalog.js';

const radians=Math.PI/180;
// Close-ups orbit a point on the car. Store the minimum field width and
// height in metres to keep the detail framed in portrait and comparison.
const details={
  lights:   {target:[-2.063,.676,-.677], size:[1.17,.563]},
  diffuser: {target:[-2.194,.361,0], size:[2.51,1.124]},
  wing:     {target:[-2.041,1.019,-.622], size:[1.526,.937]},
  skirt:    {target:[.091,.299,-.977], size:[2.752,1.081]},
  splitter: {target:[2.193,.348,0], size:[2.458,1.098]},
  headlamp: {target:[2.057,.551,-.681], size:[1.195,.642]},
  lampSide: {target:[1.72,.437,-.858], size:[2.034,1.187]},
  tailSide: {target:[-1.453,.733,-.862], size:[3.27,1.921]},
};
// Frame the actual wheel stations and wing mounts on open-wheel cars.
// These occupy the lighting and splitter slots in the close-up menu.
function detailFor(mesh,key) {
  const {vehicle,wheels,lampAt,flapPivot}=mesh.userData;
  if(vehicle==='formA' || vehicle==='formB') {
    const front=wheels[0].steer.position.x*mesh.scale.x;
    const rear=flapPivot.position.x*mesh.scale.x;
    const targets={
      lights:[rear+.18,.348,0], diffuser:[rear+.19,.27,0], wing:[rear+.16,.89,-.32],
      skirt:[0,.35,-.81], splitter:[lampAt[0]*mesh.scale.x-.077,.205,0],
      headlamp:[front-.092,.38,-.424], lampSide:[front,.416,-.893], tailSide:[rear+.81,.557,-.769],
    };
    return {target:targets[key],size:key==='headlamp'?[1.66,.955]:details[key].size};
  }
  const {target,size}=details[key];
  if(vehicle==='marlow') {
    const shift=target[0]>1 ? .211 : target[0]<-1 ? .175 : 0;
    return {target:[target[0]+shift,target[1],target[2]],size};
  }
  if(vehicle==='ashford' && target[0]>1) return {target:[target[0]-.039,target[1],target[2]],size};
  if(CARS[vehicle].family==='prototype') {
    const [x,y,z]=target;
    const offset=Math.abs(x)>1.9 ? Math.sign(x)*.27 : 0;
    return {target:[x+offset,y-(key==='lights'?.185:.086),z],size};
  }
  return details[key];
}
export const views={
  lampSide:[-90,1], tailSide:[-90,1],
  lights:[-147,7], diffuser:[-165,3], wing:[-119,14], skirt:[-106,5], splitter:[-19,6], headlamp:[-35,19],
  angle:[-49,12], front:[0,7], side:[-90,7], rear:[-180,3], quarter:[-141,10], top:[-90,89.99], bottom:[-90,-89.99], cockpit:[0,-10.5], pod:[0,-12] };

// Long softboxes and black flags reflected in the clear coat.
function softboxes(renderer) {
  const scene=new T.Scene(), plane=new T.PlaneGeometry();
  scene.background=new T.Color(.08,.091,.123);
  function box(x,y,z,w,h,power,temp=[1,1,1]) {
    const color=new T.Color(...temp).multiplyScalar(power);
    const mesh=new T.Mesh(plane,new T.MeshBasicMaterial({color,side:T.DoubleSide}));
    mesh.position.set(x,y,z); mesh.lookAt(0,0,0); mesh.scale.set(w,h,1);
    scene.add(mesh);
  }
  box(0,6,0,13,2.4,1.64);
  box(1,5,5,12,.75,3.6);
  box(-2,3,-6,13,.66,5,[.88,.95,1]);
  box(-1,3.9,-6,13,.16,6);
  box(0,.63,-6,15,.9,2);
  box(0,2,6,13,.42,9);
  box(-7,3,1,12,.84,5.1,[.84,.92,1]);
  box(-7,1.85,1,11,.21,4.8);
  box(-6,-.9,-2,6,.76,2.7,[.88,.92,1]);
  box(5,-.7,1,8,.67,2.5);
  box(0,-.94,-7,13,.61,3.2,[.88,.91,1]);
  box(6,4,1,7,3,5);
  box(6,1,-3,1,4,3.5);
  box(0,-5,0,60,60,.115);
  const pmrem=new T.PMREMGenerator(renderer);
  const map=pmrem.fromScene(scene,.018,.1,50);
  pmrem.dispose(); plane.dispose(); scene.children.forEach(o=>o.material.dispose());
  return map;
}

function floor() {
  // Soft pools of occlusion under the floor pan and at each contact patch.
  const geo=new T.PlaneGeometry(1400,1400).rotateX(-Math.PI/2);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{
      axles:{value:new T.Vector2()},track:{value:0},
      reflection:{value:null},rect:{value:new T.Vector4()},
    },
    vertexShader:`varying vec2 pos;
      void main(){pos=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 pos;
    uniform vec2 axles;
    uniform vec4 rect;
    uniform float track;
    uniform sampler2D reflection;
    float spot(vec2 v){return exp(-dot(v,v));}
    void main(){
      vec2 uv=(gl_FragCoord.xy-rect.xy)/rect.zw;
      vec2 d=abs(pos-vec2(.14,0.));
      vec2 w=vec2(min(abs(pos.x-axles.x),abs(pos.x+axles.y)),abs(abs(pos.y)-track));
      float ao=.46*spot(d/vec2(2.65,1.3))+.72*spot(pow(d/(vec2(2.32,1.02)),vec2(2.)));
      ao+=.66*spot(w/vec2(.43,.31))+1.17*spot(w/vec2(.176,.214));
      vec4 bounce=texture2D(reflection,uv,2.7);
      float f=clamp(length(pos)/6.,0.,1.);
      float ring=1.-smoothstep(0.,.018,abs(length(pos-vec2(.18,0.))-3.5));
      float shade=min(1.,ao);
      vec3 color=mix(vec3(.005,.007,.01),vec3(.255),ring*.15);
      float alpha=shade*.97+ring*.28;
      float weight=(1.-shade)*(.073-.046*f);
      float opacity=alpha+weight*bounce.a;
      gl_FragColor=vec4((color*alpha+weight*bounce.rgb)/max(opacity,.0001),opacity);
      #include <colorspace_fragment>
    }`,
  });
  const mesh=new T.Mesh(geo,mat); mesh.position.y=-.001; mesh.renderOrder=-2;
  return mesh;
}

export class Studio {
  constructor(canvas) {
    const renderer=this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=.88;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.setClearColor(0,0);
    renderer.autoClear=false;
    this.scene=new T.Scene();
    this.env=softboxes(renderer);
    this.scene.environment=this.env.texture;
    this.scene.environmentIntensity=.58;
    this.camera=new T.PerspectiveCamera(23,1,.05,120);
    this.driverCamera=new T.PerspectiveCamera(63,1,.091,490);
    // Shade tight recesses (wheel wells, ducts, cockpit) without baking the
    // current camera or paint into a design. Float targets are optional on mobile.
    if (renderer.extensions.has('EXT_color_buffer_float')) {
      this.ao=new GTAOPass(this.scene,this.camera,4,4,undefined,
        {radius:.4,thickness:.28,scale:1.85,samples:20,distanceFallOff:1,screenSpaceRadius:false},
        {radius:5,samples:12});
      this.ao.normalMaterial.side=T.DoubleSide;
      this.ao.output=GTAOPass.OUTPUT.Off;
      this.ao.blendMaterial.uniforms.intensity.value=.67;
      this.ao.blendMaterial.uniforms.tDiffuse.value=this.ao.pdRenderTarget.texture;
    }
    this.ground=floor();
    this.mirror=new T.WebGLRenderTarget(512,256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
    this.ground.material.uniforms.reflection.value=this.mirror.texture;
    this.scene.add(this.ground,new T.HemisphereLight(0xedf4ff,0x9ba6c0,.35));
    for(const [x,y,z,color,intensity] of [[3,6,-4,0xfffaf3,1.94],[-2,4,5,0xdbeaff,2.2],[2,1,3,0xffffff,.46],[-5,1,-3,0xfff4e9,.72]]) {
      const light=new T.DirectionalLight(color,intensity);
      light.position.set(x,y,z); this.scene.add(light);
      if(y>3) {
        light.castShadow=true;
        Object.assign(light.shadow.camera,{left:-3.6,right:3.6,bottom:-3.6,top:3.6,near:.3,far:15});
        light.shadow.mapSize.set(1024,1024);
        light.shadow.bias=-.00025;
        light.shadow.normalBias=.006;
        light.shadow.radius=2.75;
      }
    }
    // Soft inspection light under the floor when the ground plane is hidden.
    this.underside=new T.DirectionalLight(0xe8efff,0);
    this.underside.position.set(2,-4,-3);
    this.scene.add(this.underside);
    this.models=[];
    this.preset('angle');
  }
  preset(key) {
    this.view=key; [this.yaw,this.lift]=views[key];
    this.focus=Object.hasOwn(details,key)?key:null;
    this.zoom=1; this.pan=[0,0];
  }
  get onboard() { return this.view==='cockpit' || this.view==='pod'; }
  // The Vantage, EVO, prototypes and single-seaters show their own bodywork in the mirrors. Cache the two views while
  // the parked car is unchanged, using the same glass origins as the game.
  wingViews(car) {
    const {mirrors,cockpit}=car.userData;
    const wings=mirrors.filter(m=>m.side);
    for(const m of mirrors) if(!m.side) m.mesh.material=this.reflections[1];
    const r=this.renderer;
    this.wingTargets ??= wings.map(()=>{
      const target=new T.WebGLRenderTarget(392,160);
      target.texture.repeat.x=-1; target.texture.offset.x=1;
      return {target,material:new T.MeshBasicMaterial({map:target.texture,toneMapped:false})};
    });
    const glass=mirrors.map(m=>m.mesh);
    if (cockpit.rightMonitor) glass.push(cockpit.rightMonitor);
    for (const m of glass) m.visible=false;
    const includeBody=cockpit.sf21 || cockpit.f2 || cockpit.oreca || cockpit.cadillac || cockpit.vantage || cockpit.evo;
    const camera=new T.PerspectiveCamera(car.userData.vehicle==='volante' || cockpit.evo ? 26 : 25,wings[0].aspect ?? 392/160,.065,490);
    this.ground.visible=false;
    wings.forEach(({mesh,side},i)=>{
      const {target,material}=this.wingTargets[i];
      aimWing(camera,mesh,side);
      r.setRenderTarget(target); r.clear(); r.render(this.track,camera);
      if(includeBody) r.render(this.scene,camera);
      mesh.material=material;
      if (side>0 && cockpit.rightMonitor) cockpit.rightMonitor.material=material;
    });
    r.setRenderTarget(null);
    for (const m of glass) m.visible=true;
    this.wingCar=car;
  }
  driverView(mesh,id,w,h) {
    const data=mesh.userData, cam=this.driverCamera;
    const pod=this.view==='pod';
    if(!this.track) {
      this.track=circuit();
      this.display=instruments();
      // The car is stationary. Render the center and wing mirror views once.
      this.reflections=[-1,0,1].map(s=>{
        const r=this.renderer, cam=new T.PerspectiveCamera(s ? 27:21,s ? 2.58:4,.08,490);
        cam.position.set(s ? .99:-2.8,s ? .78:.98,.787*s); cam.lookAt(-22,.068,s*6);
        const target=new T.WebGLRenderTarget(s ? 384:592,148);
        r.setRenderTarget(target); r.clear(); r.render(this.track,cam); r.setRenderTarget(null);
        target.texture.repeat.x=-1;target.texture.offset.x=1;
        return new T.MeshBasicMaterial({map:target.texture,toneMapped:false});
      });
    }
    const display=id==='ashford' && data.design!=null
      ? (this.amrDisplay??=instruments('VANTAGE GT3')) : this.display;
    if(!data.driver) {
      const [,color,,color2]=CARS[id].options[data.livery];
      data.driver=fitShowroomDriver(mesh,{color,color2,name:'Apex GP'},display);
    } else if(data.screen && !data.cockpit) data.screen.material=display;
    data.driver.visible=pod;
    const gt296=id==='volante' && data.cockpit;
    const oreca=data.cockpit?.oreca;
    if(data.cockpit?.sf21 || data.cockpit?.f2 || data.cockpit?.cadillac || data.cockpit?.vantage || data.cockpit?.evo || gt296 || oreca || id==='mercedes') {
      if(this.wingCar!==mesh) this.wingViews(mesh);
    } else {
      for (const {mesh,side} of data.mirrors) mesh.material=this.reflections[side+1];
      if (data.cockpit?.rightMonitor) data.cockpit.rightMonitor.material=this.reflections[2];
    }
    const position=pod ? data.pod ?? [-.38,(data.roofHeight ?? .94)+.23,0] : data.eye ?? data.driverEye ?? [.34,.80,0];
    const basePitch=oreca ? seatPitch : data.cockpit?.pitch ?? views.cockpit[1];
    const yaw=this.yaw*radians, pitch=(this.lift+(pod ? 0 : basePitch-views.cockpit[1]))*radians;
    cam.position.set(...position);
    if(!pod && data.cockpit?.sf21) cam.position.y+=.007;
    cam.aspect=w/h;
    cam.near=pod ? (data.pod ? .123 : .5) : .086;
    cam.fov=pod ? 58 : data.cockpit?.f2 ? 68 + data.cockpit.fovOffset(cam.aspect) : oreca ? seatFov(68,cam.aspect) : data.cockpit?.fov ? data.cockpit.fov(cam.aspect) : data.cockpit?.sf21 ? sf21Fov(68,cam.aspect) : id==='mercedes' ? 68 : 66;
    cam.zoom=this.zoom;
    cam.lookAt(cam.position.clone().add(new T.Vector3(Math.cos(yaw),Math.tan(pitch),Math.sin(yaw))));
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    return cam;
  }
  load(id,versions,clay=false,choice) {
    const next=versions.map(i=>{
      const livery=hasLiveries(id,i)?validLivery(id,choice):undefined;
      return this.models.find(c=>c.id===id && c.i===i && c.clay===clay && c.livery===livery) ||
        {id,i,clay,livery,mesh:showModel(id,i,{clay,livery,onboard:this.onboard}),onboard:this.onboard};
    });
    for(const c of this.models) if(!next.includes(c)) c.mesh.userData.dispose();
    if (!next.some(c=>c.mesh===this.wingCar)) this.wingCar=null;
    this.models=next;
  }
  size(width,height,ratio=Math.min(Math.max(1.45,devicePixelRatio),2)) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width,height,false);
    this.width=width; this.height=height;
  }
  // Intersect only the active design. The comparison camera is reframed
  // independently, so save the primary viewport and projection on each draw.
  pointAt(clientX,clientY) {
    if(!this.primary) return null;
    const bounds=this.renderer.domElement.getBoundingClientRect();
    const {camera,w,h,mesh}=this.primary;
    const x=(clientX-bounds.left)/w, y=(clientY-bounds.top)/h;
    if(x>1 || y>1) return null;
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);
    const hit=ray.intersectObject(mesh).find(({object})=>object.visible && object.parent.visible);
    return hit ? hit.point.toArray().map(v=>Number(v.toFixed(4))) : null;
  }
  mark(position,element) {
    this.pin=position && new T.Vector3(...position);
    this.marker=element;
    this.locate();
  }
  locate() {
    if(!this.marker) return;
    const {marker,pin,primary}=this;
    marker.hidden=!pin || !primary;
    if(marker.hidden) return;
    const {camera,w,h}=primary;
    const p=pin.clone().project(camera);
    marker.hidden=Math.abs(p.x)>1 || Math.abs(p.y)>1 || Math.abs(p.z)>1;
    marker.style.left=(1+p.x)*.5*w+'px';
    marker.style.top=(1-p.y)*.5*h+'px';
  }
  frame(mesh,w,h,preview) {
    const cam=this.camera, a=this.yaw*radians, e=this.lift*radians;
    const target=new T.Vector3(.15,.48,0);
    const dir=new T.Vector3(Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e));
    cam.aspect=w/h;
    if(Object.hasOwn(details,this.focus)) {
      const {target:point,size:[width,height]}=detailFor(mesh,this.focus);
      target.set(...point);
      const distance=Math.max(width/cam.aspect,height)/(2*Math.tan(cam.fov*radians/2));
      cam.position.copy(dir).multiplyScalar(distance).add(target);
      cam.lookAt(target);
      cam.zoom=this.zoom;
      cam.setViewOffset(w,h,-w*this.pan[0],-h*this.pan[1],w,h);
      cam.updateMatrixWorld();
      return;
    }
    cam.position.copy(dir).multiplyScalar(10).add(target); cam.lookAt(target);
    cam.updateMatrixWorld();
    // Fit the projected silhouette, including the offset nose and wing at oblique angles.
    const pv=new T.Vector3(), q=cam.quaternion.clone().invert();
    if(!mesh.userData.samples) {
      const points=[];
      mesh.updateMatrixWorld();
      mesh.traverseVisible(obj=>{
        if(!obj.isMesh) return;
        const p=obj.geometry.attributes.position;
        for(let i=0;i<p.count;i+=Math.max(1,Math.floor(p.count/570))) {
          points.push(new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld).sub(target));
        }
      });
      mesh.userData.samples=points;
    }
    const key=[w,h,preview,this.models.length,this.lift,this.yaw].join('/');
    let fit=mesh.userData.fit;
    if(fit?.key!==key) {
      const pts=mesh.userData.samples;
      const extent=d=>{
        let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
        for(const pt of pts) {
          pv.copy(pt).applyQuaternion(q);
          const fx=pv.x/(d-pv.z),fy=pv.y/(d-pv.z);
          l=Math.min(l,fx); r=Math.max(r,fx); b=Math.min(b,fy); t=Math.max(t,fy);
        }
        return {cx:(l+r)/2,cy:(b+t)/2,x:r-l,y:t-b};
      };
      const f=2*Math.tan(cam.fov*radians/2);
      let d=12;
      const split=this.models.length>1, stacked=split && this.width<770;
      const fillX=preview ? .89 : w<600 ? .92 : .814;
      const fillY=preview ? .84 : stacked ? .58 : split?Math.min(.49,Math.max(.39,1-248/h)):w<600 ? .59 : .64;
      for(let i=0;i<5;i++) {
        const {x,y}=extent(d);
        const correction=Math.max(x/(cam.aspect*fillX),y/fillY)/f;
        d=Math.max(4,d*(.24+.76*correction));
      }
      const {cx,cy}=extent(d);
      fit=mesh.userData.fit={key,d,offsetX:cx/(f*cam.aspect),offsetY:-cy/f};
    }
    cam.position.copy(dir).multiplyScalar(fit.d).add(target);
    cam.zoom=this.zoom;
    cam.setViewOffset(w,h,w*(this.zoom*fit.offsetX-this.pan[0]),h*(this.zoom*fit.offsetY-this.pan[1]-(preview || this.models.length>1 ? 0 : .018)),w,h);
    cam.updateMatrixWorld();
  }
  draw(preview=false) {
    if (!this.width || !this.height || !this.models.length) return;
    const {renderer:r,scene,camera,ground,mirror,models}=this;
    const stack=models.length>1 && this.width<770;
    const w=Math.floor(this.width/(stack?1 : models.length)),h=Math.floor(this.height/(stack?models.length:1));
    this.underside.intensity=this.onboard ? 0 : 4*T.MathUtils.clamp(-this.lift/22,0,1);
    r.setScissorTest(false); r.clear();
    for (const [j,model] of models.entries()) {
      const {id,i,clay}=model;
      if (model.onboard!==this.onboard) {
        if(model.mesh===this.wingCar) this.wingCar=null;
        model.mesh.userData.dispose();
        model.onboard=this.onboard;
        model.mesh=showModel(id,i,{clay,livery:model.livery,onboard:this.onboard});
      }
      const mesh=model.mesh;
      const x=stack?0:j*w,y=stack?(models.length-j-1)*h:0;
      scene.add(mesh);
      if(this.onboard) {
        const view=this.driverView(mesh,id,w,h);
        r.setViewport(x,y,w,h); r.setScissor(x,y,w,h); r.setScissorTest(true);
        ground.visible=false;
        r.render(this.track,view);
        r.clearDepth();
        r.render(scene,view);
        if(!j) { this.primary={camera:view.clone(),w,h,mesh}; this.locate(); }
        scene.remove(mesh);
        continue;
      }
      this.frame(mesh,w,h,preview);
      const u=ground.material.uniforms, wheels=mesh.userData.wheels;
      u.axles.value.set(wheels[0].steer.position.x,-wheels[2].steer.position.x).multiplyScalar(mesh.scale.x);
      u.track.value=Math.abs(wheels[0].steer.position.z)*mesh.scale.z;
      u.rect.value.set(x,y,w,h).multiplyScalar(r.getPixelRatio());
      ground.visible=false;
      r.setRenderTarget(mirror); r.clear();
      mesh.scale.y*=-1;
      r.render(scene,camera);
      mesh.scale.y*=-1; ground.visible=this.lift>=0;
      r.setRenderTarget(null);
      r.setViewport(x,y,w,h); r.setScissor(x,y,w,h); r.setScissorTest(true);
      r.render(scene,camera);
      if(this.ao) {
        const ratio=Math.min(r.getPixelRatio(),1400/w);
        this.ao.setSize(Math.floor(w*ratio),Math.floor(h*ratio));
        r.shadowMap.autoUpdate=false;
        this.ao.render(r);
        this.ao.renderPass(r,this.ao.blendMaterial,null);
        r.shadowMap.autoUpdate=true;
      }
      if(j===0 && !preview) {
        this.primary={camera:camera.clone(),w,h,mesh};
        this.locate();
      }
      scene.remove(mesh);
    }
    r.setScissorTest(false);
  }
}
