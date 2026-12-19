import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARS, validPick } from './catalog.js';
import { carParams } from '../../sim/vehicles.js';
import { VisibleGroup } from '../rivals.js';
import { workshop, sides } from './surfaces.js';
import { rearview } from './rearview.js';
import { fixedWheels, wheels } from './wheels.js';
import { dallara, F2 } from './f2.js';
import { sf21 } from './sf21/body.js';
import { cadillac } from './cadillac/body.js';
import { oreca } from './oreca/body.js';
import { fade } from './cadillac/graphics.js';
import { buildAMG } from './amg/body.js';
import { ferrari296 } from './296/body.js';
import { STUDIES, studyLivery } from './studies/catalog.js';
import { buildEvo } from './studies/mclaren.js';
import { buildStudy } from './studies/body.js';
import { silhouette } from './silhouette.js';
import { applyLivery, liveryFrame } from './teamlivery.js';

export const hasRivalShells = id => Object.hasOwn(CARS,id);

// Race rivals use the same unlettered geometry. Keep one unposed rig per
// design and give each entrant its own moving parts, colours and lights.
const rigs = new Map();
const MAX_RIGS = 16;
const MAX_SHELLS = 16;
function copyRig({body, data, accent, frame}, team, number) {
  const materials = new Map();
  for (const mat of [data.paint, accent, data.rearLight.material, data.wheels[0].disc.material]) {
    materials.set(mat,mat.clone());
  }
  if (data.rainLight) materials.set(data.rainLight.material,data.rainLight.material.clone());
  const numberBoards = data.numberBoards?.map(mat => {
    if (!materials.has(mat)) materials.set(mat, mat.clone());
    return materials.get(mat);
  });
  const paint = materials.get(data.paint);
  paint.color.set(team.color);
  materials.get(accent).color.set(team.color2 || '#fff');
  const finish = shellMaterial(paint,materials.get(accent));
  applyLivery(paint, team, number, frame);
  applyLivery(finish, team, number, frame, {shell:true});

  const copies = new Map();
  function copy(node) {
    const part = node.clone(false);
    copies.set(node, part);
    if (materials.has(node.material)) part.material = materials.get(node.material);
    for (const child of node.children) part.add(copy(child));
    return part;
  }
  const car = copy(body);
  car.userData = {
    ...data, paint, shellMaterial:finish, numberBoards, rearLight:copies.get(data.rearLight), rainLight:copies.get(data.rainLight),
    flapPivot:copies.get(data.flapPivot) ?? null,
    mirrors:data.mirrors.map(({mesh,side})=>({mesh:copies.get(mesh),side})),
    wheels:data.wheels.map(w=>({...w,steer:copies.get(w.steer),spin:copies.get(w.spin),disc:copies.get(w.disc)})),
    dispose() {
      for (const mat of materials.values()) mat.dispose();
      finish.map.dispose();
      finish.dispose();
    },
  };
  return car;
}

export function buildDesign(id, index, { low=false, onboard=false, team, number, compound='#f53039', clay=false, livery, fine=1 }={}) {
  if (!validPick(id,index)) throw new RangeError('Unknown car design');
  const study=Object.hasOwn(STUDIES,id) || id==='mercedes', car=CARS[id], {family}=car, open=family==='formula';
  const finish=studyLivery(id,index,livery);
  const modelKey='race/'+id+'/'+index+'/'+finish;
  // Here low selects the rival rig on every graphics preset.
  const share = low && team && !clay && !onboard;
  if (share && rigs.has(modelKey)) {
    const hit = rigs.get(modelKey);
    rigs.delete(modelKey); rigs.set(modelKey, hit);
    return copyRig(hit, team, number);
  }
  // Keep the simulation's balance and contact points independent of
  // visual wheelbases (2660 mm on the Ferrari and 2705 mm on the Aston).
  const {a:front,b}=id==='volante' ? {a:1.455,b:1.205}
    : id==='ashford' ? {a:1.3875,b:1.3175} : carParams(id);
  const a=id==='formB' ? F2.wheelbase-b : front;
  const isSF21=id==='formA';
  const radius=isSF21 ? .335 : open ? .36 : family==='prototype' ? .347 : .341;
  const track=isSF21 ? .996 : open ? (id==='formB' ? F2.width/2-.006 : .984) : family==='prototype' ? .947 : .976;
  const spec={ id, sf21:isSF21, study, index:study ? index : car.source, variant:index, family, tab:car.tab, open, a, b, track, radius };
  spec.livery=finish;
  const colors=car.options[spec.livery].slice(1,4);
  if (team) {
    colors[0]=team.color;
    colors[2]=team.color2 || '#fff';
  }
  const k=workshop(colors,low,number ?? car.numbers?.[finish] ?? car.number,team?.livery?.partner || 'KERB',0,low ? 1 : fine,id==='proto1'?448:768);
  k.racing=!!team;
  k.teamPaint=!!team?.livery;
  k.clay=clay;
  k.onboard=onboard;
  const {body,m}=k;
  if(clay) for(const material of [m.paint,m.accent,m.trim]) {
    material.color.set(0xaaa9a7); material.metalness=.05; material.roughness=.61; material.clearcoat=.09;
  }
  for(const material of [m.trim,m.accent]) {
    material.polygonOffset=true; material.polygonOffsetFactor=-1; material.polygonOffsetUnits=-1;
  }
  const build = isSF21 ? sf21 : id==='proto1' ? cadillac : id==='proto2' ? oreca : id==='mercedes' ? buildAMG : id==='volante' ? ferrari296 : id==='marlow' ? buildEvo : study ? buildStudy : dallara;
  const profile = build(k,spec);

  const meshes=k.flush();
  // Rosso Corsa fades into burgundy over the engine cover and tail.
  if(isSF21 && !clay && !low && !team?.livery) {
    const g=meshes.get(m.paint).geometry, pos=g.attributes.position;
    const colors=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++) {
      const t=T.MathUtils.smoothstep(-pos.getX(i)-.22*pos.getY(i),.28,1.53);
      colors.set([1-.77*t,1-.71*t,1-.31*t],3*i);
    }
    m.paint.vertexColors=true;
    g.setAttribute('color',new T.BufferAttribute(colors,3));
  }
  if(id==='proto1' && !clay) {
    const g=meshes.get(m.paint).geometry;
    fade(colored(g,new T.Color(0xffffff)));
    m.paint.vertexColors=true;
  }
  let flapPivot=null;
  if(spec.flap) {
    flapPivot=new T.Group(); flapPivot.position.set(...spec.flapAt);
    for(const material of [spec.flap,...(spec.flapMarks || [])]) {
      const flap=meshes.get(material);
      flap.position.copy(flapPivot.position).negate();
      flapPivot.add(flap);
    }
    body.add(flapPivot);
  }
  const mirrors=sides.map(side=>{
    const [x,y,z]=spec.mirror;
    const [width,height]=spec.mirrorSize ?? [.193,.079];
    const g=spec.curvedMirrors ? new T.PlaneGeometry(width,height,16,8) : new T.PlaneGeometry(.165,.064);
    if(spec.curvedMirrors) {
      // Round the corners and bow the glass towards the driver. Scaling
      // the finished surface preserves the full camera image.
      const pos=g.attributes.position;
      for(let j=0;j<pos.count;j++) {
        const u=2*pos.getX(j)/width, v=2*pos.getY(j)/height;
        pos.setXYZ(j,pos.getX(j)*(1-.075*v**6),pos.getY(j)*(1-.16*u**6),.005*(1-u*u));
      }
      if(spec.mirrorScale) g.scale(spec.mirrorScale,spec.mirrorScale,1);
      g.computeVertexNormals();
    }
    k.own.add(g);
    const mesh=new T.Mesh(g,m.chrome); mesh.position.set(x,y,z*side);
    mesh.rotation.y=-Math.PI/2; body.add(mesh);
    return {mesh,side,aspect:spec.mirrorSize ? width/height : undefined};
  });
  if(family==='gt' && !low) mirrors.push(rearview(body,spec.eye,m.inner,m.chrome,g=>k.own.add(g),spec.mirrorMount));
  body.name=car.name;
  body.userData={vehicle:id,design:index,livery:spec.livery,modelKey,mirrors,flapPivot,wiper:spec.wiper,numberBoards:spec.numberBoards,
    headlamp:open ? null : m.light,tyreRadius:id==='proto1'?spec.radius:radius,paint:m.paint,rearLight:meshes.get(m.red),rainLight:meshes.get(m.rain),lampAt:spec.lampAt,driverEye:spec.driverEye,eye:spec.eye,pod:spec.pod,roofHeight:spec.roofHeight,
    ...wheels(k,spec,compound),dispose:k.dispose};
  // Every team car wears its team's livery; the player's chosen finish keeps its own graphics.
  const frame = liveryFrame(body, m.paint, spec.a, spec.b, isSF21 ? 'sf21' : spec.p2 ? 'oreca' : id==='formB' ? 'f2' : family);
  if (isSF21) frame.make='CINDERLARK';
  if (id==='mercedes') frame.make='Ironthrush';
  if (id==='volante') frame.make='Emberfin';
  if (id==='proto1') frame.make='VESPERWEALD';
  if (spec.p2) frame.make='Rillstone';
  const teamPaint = team && !clay && !((study || id==='volante' || spec.p2 || id==='proto1') && livery != null);
  if (!low) {
    if (teamPaint) applyLivery(m.paint, team, number ?? car.number, frame);
    // Fixed in chassis space. Exclude articulated parts (flap, wheels, driver)
    // from the wing cameras' one-time triangle cull.
    body.userData.fixedPanels = [...meshes.values()].filter(mesh => mesh.parent === body);
    return body;
  }
  const data = body.userData;
  if (!shells.has(modelKey)) {
    if (shells.size >= MAX_SHELLS) {
      const oldest = shells.keys().next().value;
      const s = shells.get(oldest);
      for (const lvl of [s?.mid, s?.far, s?.tiny]) { lvl?.body?.dispose(); lvl?.red?.dispose(); }
      shells.delete(oldest);
    }
    // The silhouette specifies its own small grids, already at final density.
    const tiny = workshop(colors,true,k.number,k.partner,1);
    silhouette(tiny,spec,profile,data.wheels);
    shells.set(modelKey, {
      mid: sampleShell(build, spec, k, data.wheels, false),
      far: sampleShell(build, spec, k, data.wheels, true),
      tiny: packShell(tiny,id),
    });
  } else {
    const hit = shells.get(modelKey);
    shells.delete(modelKey); shells.set(modelKey, hit);
  }
  if (share) {
    if (rigs.size >= MAX_RIGS) {
      const oldest = rigs.keys().next().value;
      rigs.get(oldest)?.data?.dispose?.();
      rigs.delete(oldest);
    }
    const rig = {body, data, accent:m.accent, frame};
    body.userData = {}; // Keep references to the rig's nodes out of Three's JSON clone.
    rigs.set(modelKey,rig);
    return copyRig(rig,team,number);
  }
  data.shellMaterial = shellMaterial(m.paint,m.accent);
  k.own.add(data.shellMaterial);
  if (teamPaint) {
    applyLivery(m.paint, team, number ?? car.number, frame);
    applyLivery(data.shellMaterial, team, number ?? car.number, frame, {shell:true});
  }
  return body;
}

// Only geometry is cached per design. Paint and brake lights belong to the driver.
const shells = new Map();
function colored(g,color) {
  const colors = new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3) color.toArray(colors,i);
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  return g;
}

// A three-pixel palette lets each driver keep both team colours in a
// single draw. Fixed finishes use white multiplied by their vertex colours.
function shellMaterial(paint,accent) {
  const pixels = new Uint8Array(12).fill(255);
  for (const [index,mat] of [paint,accent].entries()) {
    const rgb = mat.color.getHex();
    pixels.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255], index*4);
  }
  const map = new T.DataTexture(pixels,3,1);
  map.colorSpace = T.SRGBColorSpace;
  map.needsUpdate = true;
  return new T.MeshStandardMaterial({map, vertexColors:true, side:T.DoubleSide, roughness:.32, metalness:.31});
}

function sampleShell(build, spec, source, wheels, far) {
  const k = workshop(source.colors, true, source.number, source.partner, far ? .065 : .15);
  k.racing = true;
  build(k, {...spec});
  const {m} = k;
  fixedWheels(k, spec, wheels, far);
  if (spec.open) {
    const [x,y] = spec.driverEye;
    k.add(m.accent, new T.SphereGeometry(.14,8,5).translate(x-.024,y-.022,0));
    k.add(m.inner, new T.SphereGeometry(1,8,4).scale(.09,.04,.135).translate(x+.045,y,0));
  }
  return packShell(k,spec.id);
}

function packShell(k,id) {
  const {m} = k, parts = [], white = new T.Color(0xffffff);
  const meshes = k.flush();
  const red = meshes.get(m.red).geometry;
  k.own.delete(red);
  for (const [mat, mesh] of meshes) {
    if (mat === m.red) continue;
    const geo = mesh.geometry;
    const slot = mat === m.paint ? 0 : mat === m.accent ? 1 : 2;
    const uv = geo.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i,(slot+.5)/3,.5);
    parts.push(colored(geo, slot < 2 ? white : mat.color.clone().add(mat.emissive.clone().multiplyScalar(mat.emissiveIntensity))));
    if(id==='proto1' && slot===0) fade(geo);
  }
  const body = mergeGeometries(parts);
  k.dispose();
  return {body,red};
}

export function distantDesign(data, level='far') {
  const shell=shells.get(data.modelKey)[level];
  const group=new VisibleGroup();
  const body = new T.Mesh(shell.body, data.shellMaterial);
  body.castShadow = level === 'mid';
  body.receiveShadow = true;
  group.add(body, new T.Mesh(shell.red, data.rearLight.material));
  return group;
}
