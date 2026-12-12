import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARS, validPick } from './catalog.js';
import { carParams } from '../../sim/vehicles.js';
import { workshop, sides } from './surfaces.js';
import { rearview } from './rearview.js';
import { wheels } from './wheels.js';
import { formula } from './formula.js';
import { prototype } from './prototype.js';
import { grandTourer } from './gt.js';
import { STUDIES, validStudy } from './studies/catalog.js';
import { buildStudy } from './studies/body.js';

export function buildDesign(id, index, { study=false, low=false, onboard=false, team, number, compound='#f53039', clay=false }={}) {
  if (!(study ? validStudy(id,index) : validPick(id,index))) throw new RangeError('Unknown showroom design');
  const car=study ? STUDIES[id] : CARS[id], {family}=car, open=family==='formula';
  const {a,b}=carParams(id);
  const radius=open ? .36 : id==='lmp2' ? .333 : family==='prototype' ? .347 : .341;
  const track=open ? (id==='f2' ? .917 : .984) : id==='lmp2' ? .94 : family==='prototype' ? .947 : .976;
  const spec={ id, study, index:study ? index : car.source, variant:index, family, tab:car.tab, open, a, b, track, radius };
  const colors=car.options[index].slice(1,4);
  if (team) {
    colors[0]=team.color;
    colors[2]=team.color2 || '#fff';
  }
  const k=workshop(colors,low,number ?? car.number,team?.livery?.partner || 'APEX');
  k.racing=!!team;
  k.onboard=onboard;
  const {body,m}=k;
  if(clay) for(const material of [m.paint,m.accent,m.trim]) {
    material.color.set(0xaaa9a7); material.metalness=.05; material.roughness=.61; material.clearcoat=.09;
  }
  for(const material of [m.trim,m.accent]) {
    material.polygonOffset=true; material.polygonOffsetFactor=-1; material.polygonOffsetUnits=-1;
  }
  if(study) buildStudy(k,spec);
  else if(open) formula(k,spec);
  else if(family==='prototype') prototype(k,spec);
  else grandTourer(k,spec);

  const meshes=k.flush();
  let flapPivot=null;
  if(spec.flap) {
    const flap=meshes.get(spec.flap);
    flapPivot=new T.Group(); flapPivot.position.set(...spec.flapAt);
    flap.position.copy(flapPivot.position).negate();
    flapPivot.add(flap); body.add(flapPivot);
  }
  const mirrors=sides.map(side=>{
    const [x,y,z]=spec.mirror;
    const g=new T.PlaneGeometry(.165,.064); k.own.add(g);
    const mesh=new T.Mesh(g,m.chrome); mesh.position.set(x,y,z*side);
    mesh.rotation.y=-Math.PI/2; body.add(mesh);
    return {mesh,side};
  });
  if(family==='gt' && !low) mirrors.push(rearview(body,spec.eye,m.inner,m.chrome,g=>k.own.add(g),spec.mirrorMount));
  body.name=car.name+' / '+car.options[index][0];
  body.userData={vehicle:id,design:index,modelKey:(study?'study/':'race/')+id+'/'+index,mirrors,flapPivot,
    paint:m.paint,rearLight:meshes.get(m.red),lampAt:spec.lampAt,driverEye:spec.driverEye,eye:spec.eye,pod:spec.pod,roofHeight:spec.roofHeight,
    ...wheels(k,spec,compound),dispose:k.dispose};
  if (low) bakeDistant(body, k, spec, meshes);
  return body;
}

// Distant rivals share a static shell and four simple tyres. Only the main
// paint changes with team. No transparent parts or moving assemblies at this LOD.
const shells = new Map();
const detailMat = new T.MeshStandardMaterial({ vertexColors:true, side:T.DoubleSide, roughness:.6 });
function bakeDistant(body,k,spec,meshes) {
  const key = body.userData.modelKey;
  if (shells.has(key)) return;
  const parts=[];
  const add = (g,color) => {
    const colors = new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3) color.toArray(colors,i);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    parts.push(g);
  };
  for(const [mat,mesh] of meshes) {
    if(mat===k.m.paint || mat===k.m.metal || mat===k.m.chrome || mat===k.m.mesh) continue;
    add(mesh.geometry.clone(),mat===k.m.accent ? new T.Color(0x888888) : mat.color);
  }
  for (const w of body.userData.wheels) {
    const {x,y,z} = w.steer.position;
    add(new T.CylinderGeometry(y,y,w.front ? .3 : spec.open ? .39 : .32,16).rotateX(Math.PI/2).translate(x,y,z),k.m.rubber.color);
  }
  shells.set(key,{ paint:meshes.get(k.m.paint).geometry.clone(), details:mergeGeometries(parts) });
}
export function distantDesign(data) {
  const shell=shells.get(data.modelKey);
  const far=new T.Group();
  far.add(new T.Mesh(shell.paint,data.paint),new T.Mesh(shell.details,detailMat));
  for(const mesh of far.children) mesh.castShadow=mesh.receiveShadow=true;
  return far;
}
