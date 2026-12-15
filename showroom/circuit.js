import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { treeGeometry, foliageMaterial, foliageLight } from '../src/render/nature.js';
import { treeAtlas } from '../src/render/scenery_textures.js';
import { canvasMap } from '../src/render/designs/surfaces.js';

export function instruments(mark='KERBSTONE') {
  const map=canvasMap(512,256,(g,w,h)=>{
    g.fillStyle='#080b0d'; g.fillRect(0,0,w,h);
    for(let i=0;i<15;i++) {
      g.fillStyle=i<6?'#6afb70':i<10?'#ff4f36':i<12?'#8a94ff':'#323e4c';
      g.fillRect(11+i*33,11,27,18);
    }
    g.textAlign='center';
    function text(x,y,str,px,ink='#fff'){
      g.font='bold '+px+'px Menlo, monospace'; g.fillStyle=ink; g.fillText(str,x,y);
    }
    text(256,193,'4',161,'#eaff50');
    text(86,88,'KM/H',27,'#8bcaff'); text(86,167,'164',71);
    text(420,88,'DELTA',27,'#8bcaff'); text(420,156,'−0.12',48,'#60f582');
    text(80,226,'L 03',28); text(256,226,mark,22,'#b3c0c8');text(428,226,'01:12.4',27);
  });
  return new T.MeshBasicMaterial({map,toneMapped:false});
}

// A stationary section of circuit, shared by both cameras and both halves
// of a comparison. Coordinates use the same +X forward convention as the car.
export function circuit() {
  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0xc8d8e4,.0043);
  const sky=new T.Mesh(new T.SphereGeometry(422,64,32),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
      float cell(vec2 p) {return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
      float noise(vec2 p) {
        vec2 f=fract(p);f=f*f*(3.-2.*f); vec2 a=floor(p);
        return mix(mix(cell(a),cell(a+vec2(1,0)),f.x),mix(cell(a+vec2(0,1)),cell(a+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(dir);
        vec3 c=mix(vec3(.76,.852,.966),vec3(.077,.255,.505),pow(clamp(d.y*1.82,0.,1.),.58));
        vec2 q=d.xz*1.4/max(.051,d.y);
        float clouds=.56*noise(q)+.27*noise(q*2.62)+.12*noise(q*7.36)+.05*noise(q*21.3);
        c=mix(c,vec3(1.,.995,.951),.89*smoothstep(.50,.784,clouds)*smoothstep(.01,.196,d.y));
        c+=.31*pow(max(dot(d,normalize(vec3(.75,.53,-.63))),0.),12.);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder=-10;
  scene.add(sky);
  let seed=2181;
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const batches=new Map();
  const add=(color,g)=>{
    if(!batches.has(color)) batches.set(color,[]);
    batches.get(color).push(g.index?g.toNonIndexed():g);
  };
  function box(color,x,y,z,l,h,w,yaw=0) {
    add(color,new T.BoxGeometry(l,h,w).rotateY(yaw).translate(x,y,z));
  }
  const curve=x=>Math.max(x-63,0)**2*.0038;
  const terrain=(x,z)=>.9*Math.sin(x*.046)*Math.min(1,Math.max(x-36,0)/25)+.014*Math.max(0,x-48);
  function strip(color,start,end,z0,z1,y=0,steps=84) {
    const g=new T.PlaneGeometry(1,1,steps,1);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=start+(end-start)*(i%(steps+1))/steps, z=i>steps?z0:z1;
      p.setXYZ(i,x,y+terrain(x,z),z+curve(x));
    }
    g.computeVertexNormals();
    if(typeof color==='number') add(color,g);
    else scene.add(new T.Mesh(g,color));
  }
  box(0x4f732f,60,-.78,0,480,1.22,476);
  const tex=canvasMap(1536,768,(g,w,h)=>{
    const data=g.createImageData(w,h);
    for(let i=0;i<w*h;i++) {
      const t=(i/w|0)/h-.5, grain=(rng()-.5)*42;
      const rubber=Math.exp(-(((Math.abs(t)-.089)/.06)**2));
      const gray=78+grain-13*rubber+3*Math.sin(381*t)+1.2*Math.sin(t*1731);
      data.data.set([gray,gray+1,gray+3,255],4*i);
    }
    g.putImageData(data,0,0);
  });
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(11,1);
  strip(new T.MeshLambertMaterial({map:tex,side:T.DoubleSide}),-60,188,-6.71,6.71);
  for(const s of [-1,1]) {
    strip(0xeae9df,-59,179,s*6.317,s*6.453,.009);
    strip(0x649338,-61,190,s*6.64,s*45,-.022);
    strip(0x38766c,-56,179,s*6.46,s*7.58,.004);
    for(let j=-26;j<86;j++) strip(j%2?0xeb443c:0xf6f5ed,j*2,j*2+2,s*6.52,s*7.12,.024,2);
    for(let j=-10;j<36;j++) {
      const x=j*4;
      const z=s*11.42+curve(x),y=terrain(x,z),yaw=-Math.atan((curve(x+4)-curve(x))/4);
      box(0x9da2a5,x,y+.47,z,4.53,1.02,.27,yaw);
      box(0x4f5960,x,y+.22,z-s*.142,4.53,.14,.03,yaw);
      box(0xa0aab2,x,y+.958,z-s*.026,4.51,.072,.334,yaw);
      box(0x34383d,x,y+2.08,z,.097,2.57,.088);
      for(let k=0;k<7;k++)box(0x5a6266,x,y+1.133+.337*k,z,4.52,.014,.016,yaw);
      if(s===-1 && j<18) {
        box(0x515461,x,2,-17.1,4.12,4,5.51);
        box(0x20262b,x,1.33,-14.29,3.65,2.61,.14);
        box(0x911a21,x,3.73,-14,4,.397,.591);
        box(0x223747,x,5,-16.46,4,2.03,4.31);
        box(0xaab0b1,x,6.16,-16,4,.336,6.82);
        box(0xb9c5cd,x,4.86,-14.244,.103,2.29,.17);
      }
    }
  }
  for(let j=0;j<8;j++) {
    const x=5+j*8,s=j%2?1:-1;
    box(0xe9e7de,x,.008,2.71*s,.113,.01,2.36);
    for(const d of [-1,1]) box(0xe9e7de,x-.42,.008,2.71*s+d*1.152,.84,.01,.088);
  }
  for(const species of ['oak','spruce']){
    const {map,w,h}=treeAtlas(species);
    const mat=foliageMaterial(map,{alphaTest:.39,sway:0});
    const forest=new T.InstancedMesh(treeGeometry(w,h,species),mat,270);
    forest.onBeforeRender=renderer=>foliageLight.update(renderer);
    const m=new T.Matrix4();
    for(let i=0;i<forest.count;i++){
      const s=i%2===0?-1:1;
      const x=-58+241*rng(),z=s*(16+39*rng())+curve(x),scale=(6+10*rng())/h;
      m.makeRotationY(rng()*Math.PI).scale(new T.Vector3(scale,scale,scale));
      m.setPosition(x,terrain(x,z)-.36,z);
      forest.setMatrixAt(i,m);
    }
    scene.add(forest);
  }
  box(0x506842,190,1.24,0,10,4.1,206);
  for(let i=-10;i<=10;i++) add(0x667c8b,new T.IcosahedronGeometry(1,1)
    .scale(82,28+43*rng(),65).translate(223,-4,i*36));
  // A bridge, start lights and their real perspective provide a fixed visual reference.
  const x=29;
  box(0x242831,x,6.65,0,1.17,1.97,24.9);
  for(const s of [-1,1]) box(0x3c4247,x,3,s*11.8,.67,6,.6);
  const banner=canvasMap(2048,166,(g,w,h)=>{
    g.fillStyle='#181d24';g.fillRect(0,0,w,h);
    g.font='italic 1000 129px Helvetica Neue, Arial';
    g.textAlign='center';
    for(const offset of [-646,0,646]){
      g.fillStyle='white';g.fillText('KERB',w/2+offset-98,128);
      g.fillStyle='#c7ff49';g.fillText('GP',w/2+offset+174,128);
    }
  });
  scene.add(new T.Mesh(new T.PlaneGeometry(24.9,1.977).rotateY(-Math.PI/2).translate(x-.592,6.65,0),
    new T.MeshBasicMaterial({map:banner,toneMapped:false})));
  for(let i=-2;i<=2;i++){
    box(0x171921,x,5.2,i*.509,.677,1.13,.482);
    for(const y of [4.951,5.425]) add(0x522129,new T.CylinderGeometry(.149,.149,.08,18).rotateZ(Math.PI/2).translate(x-.362,y,i*.509));
  }
  for(const [color,geos] of batches) scene.add(new T.Mesh(mergeGeometries(geos),
    new T.MeshLambertMaterial({color,side:T.DoubleSide})));
  const sun=new T.DirectionalLight(0xfff2d6,2.36);
  sun.position.set(-7,8,4);
  scene.add(sun,new T.HemisphereLight(0xe1edff,0x777774,1.28));
  foliageLight.bind(scene);
  return scene;
}
