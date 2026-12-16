// Race car assembly: builds the approved design mesh for a vehicle and mounts
// the driver, helmet, steering wheel, cockpit instruments, articulated arms and
// contact shadow blob.
import * as THREE from 'three';
import { ferrariCockpit } from './designs/296/cockpit.js';
import { sf21Cockpit } from './designs/sf21/cockpit.js';
import { orecaDriver } from './designs/oreca/driver.js';
import { amgCockpit } from './designs/amg/cockpit.js';
import { f2Cockpit, column as f2Column } from './designs/f2/cockpit.js';
import { evoCockpit } from './designs/mclaren/cockpit.js';
import { cadillacCockpit } from './designs/cadillac/cockpit.js';
import { vantageCockpit } from './designs/vantage/cockpit.js';
import { porscheCockpit } from './designs/porsche/cockpit.js';
import { buildDesign, distantDesign } from './designs/index.js';
import { fitRival } from './rivals.js';
import { defaultDesign } from './designs/catalog.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FRONT_X = 1.98, REAR_X = -1.62;

let runningGear;
function wheelGeometry() {
  if (runningGear) return runningGear;
  runningGear = {
    wheelBody: new THREE.BoxGeometry(0.03, 0.115, 0.25),
    grip: new THREE.CapsuleGeometry(0.02, 0.09, 4, 8),
    glove: new THREE.SphereGeometry(0.038, 10, 8),
    display: new THREE.PlaneGeometry(0.105, 0.055),
    wheelPlate: wheelPlate(),
    wheelButton: new THREE.CylinderGeometry(0.0085, 0.0095, 0.008, 12).rotateZ(Math.PI / 2),
    wheelKnob: new THREE.CylinderGeometry(0.0115, 0.013, 0.016, 14).rotateZ(Math.PI / 2),
    wheelPaddle: new THREE.BoxGeometry(0.006, 0.05, 0.085),
    thumb: new THREE.CapsuleGeometry(0.013, 0.035, 3, 8),
    helmet: new THREE.SphereGeometry(0.135, 28, 20),
    blob: new THREE.PlaneGeometry(6.6, 2.9),
  };
  return runningGear;
}

function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function lum(hex) { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }
function mkTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const hexOf = (c) => '#' + c.getHexString();
const mixHex = (a, b, t) => hexOf(new THREE.Color(a).lerp(new THREE.Color(b), t));
const liveryOf = (team) => team.livery || { style: 'plain', finish: 'gloss', base: team.color, deep: mixHex(team.color, '#000000', 0.6), accent: team.color2, partner: team.name.split(' ')[0].toUpperCase() };

function helmetTexture(team) {
  const W = 512, H = 256, [c, g] = cnv(W, H);
  const base = team.helmet || team.color2;
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  g.fillStyle = team.color; g.fillRect(0, 0, W, 38);                     // crown
  g.fillStyle = lum(base) > 0.5 ? '#111' : '#fff'; g.fillRect(0, 38, W, 7);
  g.fillStyle = team.color;                                             // side flashes
  for (const u of [0.12, 0.88]) { g.beginPath(); g.moveTo(u * W - 60, 150); g.lineTo(u * W + 60, 96); g.lineTo(u * W + 60, 122); g.lineTo(u * W - 60, 176); g.fill(); }
  g.fillStyle = '#08090b'; g.beginPath(); g.roundRect(W * 0.31, 92, W * 0.38, 52, 22); g.fill(); // visor (front = u 0.5)
  const vg = g.createLinearGradient(0, 92, 0, 144);
  vg.addColorStop(0, 'rgba(120,170,255,0.45)'); vg.addColorStop(0.6, 'rgba(255,120,60,0.18)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg; g.beginPath(); g.roundRect(W * 0.31, 92, W * 0.38, 52, 22); g.fill();
  g.fillStyle = '#16171a'; g.fillRect(0, 200, W, 56);                   // chin / base
  const on = lum(team.color) > 0.5 ? '#111' : '#fff';
  for (let k = 0; k < 12; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.2)'; g.beginPath(); g.moveTo((k + 0.18) * (W / 12), 0); g.lineTo((k + 0.82) * (W / 12), 0); g.lineTo((k + 0.5) * (W / 12), 36); g.fill(); }
  g.fillStyle = on; g.fillRect(0, 52, W, 2);
  g.fillStyle = '#0c0d0f'; for (const u of [0.02, 0.98]) g.fillRect(u * W - 34, 60, 68, 9);
  g.fillStyle = 'rgba(0,0,0,0.55)'; for (const u of [0.4, 0.46, 0.54, 0.6]) { g.beginPath(); g.roundRect(u * W - 7, 62, 14, 5, 2); g.fill(); }
  g.fillStyle = team.color; g.fillRect(W * 0.33, 92, W * 0.34, 9);
  g.fillStyle = on; g.font = '900 9px "Helvetica Neue", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(team.name.split(' ')[0].toUpperCase(), W * 0.5, 97);
  g.fillStyle = lum(base) > 0.5 ? '#111' : '#fff'; g.font = 'italic 900 15px "Helvetica Neue", Arial';
  for (const u of [0.22, 0.78]) g.fillText(liveryOf(team).partner, u * W, 160, 90);
  return mkTex(c);
}

function screenTexture() {
  const [c, g] = cnv(128, 64);
  g.fillStyle = '#05070a'; g.fillRect(0, 0, 128, 64);
  const cols = ['#00e676', '#00e676', '#00e676', '#ff1744', '#ff1744', '#7c4dff', '#7c4dff'];
  cols.forEach((cl, i) => { g.fillStyle = cl; g.fillRect(8 + i * 16, 4, 12, 5); });
  g.fillStyle = '#ffe600'; g.font = '900 34px Arial'; g.textAlign = 'center'; g.fillText('6', 64, 46);
  g.fillStyle = '#7fd4ff'; g.font = '700 11px Arial'; g.fillText('+0.21', 26, 40); g.fillText('ERS 82', 102, 40);
  g.fillStyle = '#ffffff'; g.fillText('L12', 26, 56); g.fillText('P4', 102, 56);
  return mkTex(c);
}

function blobTexture() {
  const [c, g] = cnv(256, 128);
  const img = g.createImageData(256, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const dx = Math.max(0, Math.abs(x - 128) / 128 - 0.62) / 0.38, dy = Math.max(0, Math.abs(y - 64) / 64 - 0.42) / 0.58;
    const d = Math.min(1, Math.hypot(dx, dy));
    const a = Math.pow(1 - d, 1.8) * 0.72;
    const k = (y * 256 + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 0; img.data[k + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  SHARED = {
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x1b1c20, roughness: 0.4, metalness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.18, envMapIntensity: 1.2 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.8 }),
    wheelBody: new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.5, metalness: 0.4 }),
    wheelPlate: new THREE.MeshPhysicalMaterial({ color: 0x23252b, roughness: 0.42, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.3, emissive: 0x0b0c0f }),
    wheelGrip: new THREE.MeshStandardMaterial({ color: 0x34363c, roughness: 0.95, emissive: 0x08080a }),
    wheelKnob: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.35, metalness: 0.8, emissive: 0x101114 }),
    wheelButtons: [0xe53935, 0xffd21a, 0x21c45a, 0x2f7bff, 0xf2f2f2, 0xff7a1a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, emissive: c, emissiveIntensity: 0.35 })),
    screen: new THREE.MeshBasicMaterial({ map: screenTexture() }),
    blob: new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -3 }),
  };
  return SHARED;
}

const handGeo = {};
function handGeometry(side) {
  if (handGeo[side]) return handGeo[side];
  const gz = side * 0.135, parts = [], deg = Math.PI / 180;
  [[0.031, 0.0105, 1], [0.009, 0.011, 1], [-0.013, 0.0105, 0.97], [-0.033, 0.009, 0.9]].forEach(([y, tube, k]) => {
    const R = 0.0235 + tube * 0.95, arc = 205 * deg * k;
    const start = side > 0 ? -95 * deg : 95 * deg - arc;
    const g = new THREE.TorusGeometry(R, tube, 10, 22, arc).rotateZ(start).rotateX(-Math.PI / 2).translate(0, y, gz);
    parts.push(g);
    const end = side > 0 ? start + arc : start;
    parts.push(new THREE.SphereGeometry(tube * 0.98, 10, 8).translate(R * Math.cos(end), y, gz - R * Math.sin(end)));
  });
  parts.push(new THREE.SphereGeometry(1, 22, 16).scale(0.043, 0.047, 0.017).rotateY(side * 0.55).translate(-0.016, -0.001, gz + side * 0.03));
  parts.push(new THREE.CapsuleGeometry(0.0125, 0.062, 5, 12).translate(0.004, -0.001, gz + side * 0.031));
  parts.push(new THREE.CylinderGeometry(0.026, 0.029, 0.05, 18).rotateZ(Math.PI / 2).rotateY(side * 0.45).translate(-0.05, -0.008, gz + side * 0.042));
  const thumbBase = new THREE.CapsuleGeometry(0.0105, 0.024, 5, 12).rotateX(Math.PI / 2).rotateY(side * 0.35).translate(-0.03, 0.03, gz + side * 0.005);
  const thumbTip = new THREE.CapsuleGeometry(0.009, 0.02, 5, 12).rotateX(Math.PI / 2).rotateY(side * -0.25).translate(-0.03, 0.031, gz - side * 0.024);
  parts.push(thumbBase, thumbTip);
  for (const g of parts) { g.deleteAttribute('uv'); }
  return (handGeo[side] = mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g)));
}
const WRIST = (side) => [-0.072, -0.009, side * 0.186];

const ARM = new THREE.CylinderGeometry(0.043, 0.05, 1, 10).translate(0, 0.5, 0), ARM_UP = new THREE.Vector3(0, 1, 0);
const FOREARM = new THREE.CylinderGeometry(0.034, 0.047, 1, 12).translate(0, 0.5, 0);

function wheelPlate() {
  const sh = new THREE.Shape(), P = [[0.088, 0.064], [0.128, 0.058], [0.15, 0.03], [0.152, -0.04], [0.136, -0.07], [0.108, -0.066], [0.094, -0.04], [0.06, -0.064]];
  sh.moveTo(-P[0][0], P[0][1]);
  for (const [x, y] of P) sh.lineTo(x, y);
  for (const [x, y] of P.slice().reverse()) sh.lineTo(-x, y);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 4 });
  return g.translate(0, 0, -0.011).rotateY(Math.PI / 2);
}

let SLEEVE = null;
function sleeveTexture() {
  if (SLEEVE) return SLEEVE;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const sh = g.createLinearGradient(0, 0, 64, 0);
  sh.addColorStop(0, '#9a9a9a'); sh.addColorStop(0.3, '#ffffff'); sh.addColorStop(0.55, '#ffffff'); sh.addColorStop(1, '#8c8c8c');
  g.fillStyle = sh; g.fillRect(0, 0, 64, 128);
  g.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 6; y < 100; y += 13) g.fillRect(0, y, 64, 1.5);
  g.fillRect(31, 0, 1.5, 128);
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 14, 64, 5);
  g.fillStyle = '#0c0c0e'; g.fillRect(0, 0, 64, 10);
  SLEEVE = new THREE.CanvasTexture(c); SLEEVE.colorSpace = THREE.SRGBColorSpace;
  return SLEEVE;
}

function mountDriver(group, team, sport, suitMat, rival, own, fine = 1) {
  const G = wheelGeometry(), closed = !!sport;
  const openEye = group.userData.driverEye;
  const sf21 = group.userData.vehicle === 'formA' && !!openEye;
  const driver = new THREE.Group();
  const hTex = helmetTexture(sf21
    ? { ...team, name:'Cinderlark', livery:{ ...team.livery, partner:'KERBSTONE' } }
    : group.userData.vehicle==='proto1' ? {...team,name:'Vesperweald',livery:{...team.livery,partner:'VESPERWEALD'}} : team);
  const hMat = new THREE.MeshPhysicalMaterial({ map: hTex, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05 });
  own.push(hTex, hMat);
  const helmet = new THREE.Mesh(G.helmet, hMat);
  helmet.scale.set(1.12, 1.0, 0.94);
  if (closed) helmet.position.set(sport.eye[0] - 0.045, sport.eye[1] - 0.025, sport.eye[2]); else if (openEye) helmet.position.set(openEye[0] - .024, openEye[1] - .022, 0);
  else helmet.position.set(0.30, 0.805, 0);
  helmet.castShadow = true;
  driver.add(helmet);
  group.add(driver);

  const vantage = sport?.vehicle === 'ashford' && sport.design != null && !rival;
  const ferrari = !rival && sport?.vehicle==='volante' && sport.design != null;
  const sw = new THREE.Group();
  if (closed && sport.design != null) sw.position.set(sport.eye[0] + .404, sport.eye[1] - .209, sport.eye[2]);
  else if (closed) sw.position.set(sport.eye[0] + 0.42, sport.eye[1] - 0.235, sport.eye[2]);
  else if (openEye) sw.position.set(.718, .634, 0);
  else sw.position.set(0.74, 0.665, 0);
  const amg = !rival && sport?.vehicle === 'mercedes';
  const swTilt = new THREE.Group(); swTilt.rotation.z = -0.2; sw.add(swTilt);
  const swSpin = new THREE.Group(); swTilt.add(swSpin);
  let cockpit, scr;
  const evo = !rival && sport?.vehicle === 'marlow' && sport.design != null;
  if (evo) {
    sw.position.set(sport.eye[0] + .381, sport.eye[1] - .254, sport.eye[2]);
    swTilt.rotation.z = -.31;
    cockpit = evoCockpit(group, swSpin, team, sport, fine);
  } else if (!rival && sport?.vehicle === 'proto1' && sport.design != null) {
    sw.position.set(sport.eye[0] + .39, sport.eye[1] - .19, sport.eye[2]);
    swTilt.rotation.z = -.36;
    cockpit = cadillacCockpit(group, swSpin, team, sport, fine);
  } else if (!rival && sport?.vehicle === 'proto2' && sport.design != null) {
    sw.position.set(sport.eye[0]+.416,sport.eye[1]-.214,sport.eye[2]);
    swTilt.rotation.z=-.36;
    cockpit=orecaDriver(group,swSpin,team,sport,fine);
  } else if (vantage || amg || ferrari || (!rival && sport?.vehicle === 'falke')) {
    const [reach, drop, tilt] = vantage ? [.394,.29,-.198] : amg ? [.424,.326,-.19]
      : ferrari ? [.412,.262,-.36] : [.383,.226,-.31];
    sw.position.set(sport.eye[0] + reach, sport.eye[1] - drop, sport.eye[2]);
    swTilt.rotation.z = tilt;
    if (vantage || amg) swSpin.scale.setScalar(vantage ? .91 : .92);
    const build = vantage ? vantageCockpit : amg ? amgCockpit : ferrari ? ferrariCockpit : porscheCockpit;
    cockpit = build(group, swSpin, team, sport, fine);
  } else if (!rival && sf21) {
    sw.position.set(.677, .621, 0);
    swTilt.rotation.z = -.414;
    cockpit = sf21Cockpit(group, swSpin, team);
  } else if (!rival && openEye && group.userData.vehicle === 'formB') {
    sw.position.set(f2Column.x,f2Column.y,0);
    swTilt.rotation.z = f2Column.tilt;
    cockpit = f2Cockpit(group, swSpin, team, openEye, fine);
  } else {
    const S = shared();
    let gloveMat = S.glove;
    if (rival) swSpin.add(new THREE.Mesh(G.wheelBody, S.wheelBody));
    else {
      swSpin.add(new THREE.Mesh(G.wheelPlate, S.wheelPlate));
      [[0.036, 0.1], [0.008, 0.104], [-0.02, 0.1]].forEach(([y, z], k) => {
        for (const s of [-1, 1]) { const b = new THREE.Mesh(G.wheelButton, S.wheelButtons[(k * 2 + (s > 0 ? 1 : 0)) % 6]); b.position.set(-0.017, y, s * z); swSpin.add(b); }
      });
      for (const z of [-0.05, 0, 0.05]) { const k = new THREE.Mesh(G.wheelKnob, S.wheelKnob); k.position.set(-0.02, z ? -0.04 : -0.046, z); swSpin.add(k); }
      for (const s of [-1, 1]) { const pd = new THREE.Mesh(G.wheelPaddle, S.carbon); pd.position.set(0.03, 0.0, s * 0.105); swSpin.add(pd); }
      gloveMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x1d1e22).lerp(new THREE.Color(team.color), 0.14), roughness: 0.78, metalness: 0, emissive: 0x050506 });
      own.push(gloveMat);
    }
    for (const s of [-1, 1]) {
      const grip = new THREE.Mesh(G.grip, rival ? S.wheelBody : S.wheelGrip); grip.position.set(0, -0.005, s * 0.135); if (!rival) grip.scale.set(1.15, 1.1, 1.15); swSpin.add(grip);
      if (rival) { const glove = new THREE.Mesh(G.glove, gloveMat); glove.scale.set(1.5, 1, 0.9); glove.position.set(-0.03, 0.0, s * 0.14); swSpin.add(glove); }
      else swSpin.add(new THREE.Mesh(handGeometry(s), gloveMat));
    }
    scr = new THREE.Mesh(G.display, S.screen);
    scr.rotation.y = -Math.PI / 2; scr.position.set(rival ? -0.019 : -0.0155, rival ? 0.012 : 0.02, 0); if (!rival) scr.scale.set(1.3, 1.3, 1); swSpin.add(scr);
  }
  if (cockpit) {
    own.push(cockpit);
    scr = cockpit.screen;
  }
  group.add(sw);
  if (suitMat) {
    const oreca = cockpit?.oreca;
    if (oreca) {
      suitMat.color.setHex(0x212531);
      suitMat.emissive.setHex(0x0c1017);
    }
    const at = cockpit?.f2 ? [.31, .552, 0, .110] : closed ? [sport.eye[0] - 0.1, sport.eye[1] - 0.31, sport.eye[2], 0.2] : [0.31, openEye ? .609 : .665, 0, 0.15];
    for (const s of [-1, 1]) {
      const sleeve = cockpit?.sleeve;
      let foreMat = sleeve?.material ?? suitMat;
      if (!rival && !sleeve) { foreMat = suitMat.clone(); foreMat.map = sleeveTexture(); foreMat.color.copy(suitMat.color).multiplyScalar(1.25); own.push(foreMat); }
      const upper = new THREE.Mesh(sleeve?.upper ?? ARM, sleeve?.upper ? sleeve.material : suitMat);
      const fore = new THREE.Mesh(rival ? ARM : sleeve?.geometry ?? FOREARM, foreMat);
      const joint = new THREE.Mesh(sleeve?.elbow ?? G.glove, sleeve?.upper ? sleeve.material : suitMat);
      const shoulder = new THREE.Vector3(at[0], at[1], at[2] + s * at[3]), elbow = new THREE.Vector3(), hand = new THREE.Vector3();
      const inv = new THREE.Matrix4(), dir = new THREE.Vector3();
      const place = (mesh) => { mesh.updateMatrix(); mesh.matrixWorld.multiplyMatrices(mesh.parent.matrixWorld, mesh.matrix); };
      const span = (mesh, a, b, thick) => {
        dir.subVectors(b, a);
        const len = dir.length();
        mesh.position.copy(a); mesh.scale.set(thick, len, thick); mesh.quaternion.setFromUnitVectors(ARM_UP, dir.divideScalar(len || 1));
        place(mesh);
      };
      upper.onBeforeRender = () => {
        if (rival) hand.set(-.03, 0, s * .14);
        else if (amg) hand.set(-.072, -.009, s * .163);
        else if (oreca) hand.set(-.079, -.009, s * .164);
        else hand.set(...WRIST(s));
        hand.applyMatrix4(swSpin.matrixWorld).applyMatrix4(inv.copy(upper.parent.matrixWorld).invert());
        elbow.lerpVectors(shoulder, hand, .54);
        if (cockpit?.sf21) {
          elbow.y -= .104;
          elbow.z = s * Math.min(.158, s * elbow.z + .016);
        } else if (cockpit?.cadillac) {
          const reach = Math.max(0, Math.abs(swSpin.rotation.x) - .95);
          elbow.y -= .121 - .055 * Math.min(1, reach/.72) * THREE.MathUtils.smoothstep(hand.y-at[1],.13,.22);
          elbow.z = at[2] + s * (.131 + .094 * Math.max(0, reach-.05));
        } else if (oreca) {
          elbow.y -= .085;
          elbow.z += s * .038;
          if (hand.y > shoulder.y) elbow.y += Math.max(0, .058 - s * (hand.z - at[2])) * .96;
        } else if (evo) {
          elbow.y -= .113;
          elbow.z += s * .027;
        } else if (cockpit?.f2) {
          const lift = THREE.MathUtils.smoothstep(hand.y, .651, .808);
          elbow.x = THREE.MathUtils.lerp(elbow.x, .573, lift);
          elbow.y = THREE.MathUtils.lerp(elbow.y - .10, .720, lift);
          elbow.z = s * THREE.MathUtils.lerp(.152, .088, lift);
        } else {
          elbow.y -= .085;
          elbow.z += s * .075;
        }
        span(upper, shoulder, elbow, cockpit?.f2 ? .93 : oreca ? .91 : 1.15); span(fore, elbow, hand, cockpit?.f2 ? .84 : oreca ? .81 : .9);
        joint.position.copy(elbow); joint.scale.setScalar(cockpit?.f2 ? 1.17 : oreca ? 1.05 : 1.45); place(joint);
      };
      for (const m of [upper, fore, joint]) { m.frustumCulled = false; group.add(m); }
    }
  }

  return { driver, helmet, swSpin, scr, cockpit };
}

export function fitShowroomDriver(group, team, display) {
  const data=group.userData, own=[];
  const suit=new THREE.MeshStandardMaterial({ color:new THREE.Color(team.color).multiplyScalar(.45), roughness:.88 });
  const {driver,scr,swSpin,cockpit}=mountDriver(group,team,data.eye?data:null,suit,false,own);
  if (cockpit) Object.assign(data,{cockpit, steeringWheel:swSpin, screen:scr});
  else {
    showroomGloves(swSpin, team, own);
    scr.material=display;
  }
  driver.visible=false;
  const release=data.dispose;
  data.dispose=()=>{ release(); suit.dispose(); for(const resource of own) resource.dispose(); };
  return driver;
}

function showroomGloves(swSpin, team, own) {
  const G=wheelGeometry();
  const fabric=new THREE.MeshStandardMaterial({color:0x26282e,roughness:.85});
  const seam=new THREE.MeshStandardMaterial({color:team.color2,roughness:.71});
  own.push(fabric,seam);
  for(const o of swSpin.children) {
    if(o.geometry===G.glove || o.geometry===G.thumb) o.material=fabric;
  }
  for(const side of [-1,1]) {
    const curve=new THREE.CatmullRomCurve3([[-.063,-.016,.158],[-.079,-.007,.145],
      [-.079,.008,.133],[-.069,.021,.122]].map(([x,y,z])=>new THREE.Vector3(x,y,z*side)));
    const thread=new THREE.TubeGeometry(curve,16,.002,6);
    swSpin.add(new THREE.Mesh(thread,seam)); own.push(thread);
    for(let j=0;j<3;j++) {
      const knuckle=new THREE.Mesh(G.glove,fabric);
      knuckle.position.set(-.031,.024-j*.022,.155*side);
      knuckle.scale.set(.97,.353,.471);
      swSpin.add(knuckle);
    }
  }
}

export function buildCar(team, number, compound = '#ffd400', vehicle = 'formA', rival = false, livery, fine = 1) {
  const own = [];
  const group = buildDesign(vehicle, defaultDesign[vehicle], { livery, low: rival, team, number, compound, fine });
  const data = group.userData;
  const suit = new THREE.MeshStandardMaterial({ color: new THREE.Color(team.color).multiplyScalar(.55), roughness: .92 });
  own.push(suit);
  const { driver, helmet, swSpin, scr, cockpit } = mountDriver(group, team, data.eye ? data : null, suit, rival, own, fine);
  const blob = new THREE.Mesh(wheelGeometry().blob, shared().blob);
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(.16,.016,0);
  blob.scale.set(vehicle === 'formA' ? 1 : .84, 1, 1);
  blob.renderOrder = 1;
  if (rival) {
    fitRival(group, distantDesign(data, 'mid'), distantDesign(data, 'far'), distantDesign(data, 'tiny'));
    data.rival.group.add(blob);
  } else group.add(blob);
  const release = data.dispose;
  Object.assign(data, { driver, helmet, steeringWheel: swSpin, cockpit, screen: scr, blob,
    dispose() { release(); for (const resource of own) resource.dispose(); },
  });
  return group;
}

export function setCompound(car, color) {
  car.userData.setCompound?.(color);
}
