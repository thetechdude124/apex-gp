// Low-poly people for the pit crews, marshals, garages and the podium. A figure is built from
// joint positions (hips, knees, shoulders, elbows...) so it has real proportions: tapered torso,
// two-part legs and arms, boots, hands, neck and a head with either a helmet or a cap.
// Each pose is four merged geometries, built facing local +z: { suit, lid, dark, skin }.
//   suit: overalls   lid: helmet shell or cap   dark: boots, gloves, visor, belt   skin: face, neck, bare hands
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3();
const cache = {};

// tapered limb from a to b
function bone(a, b, r0, r1 = r0, seg = 6) {
  A.set(...a); B.set(...b);
  const len = A.distanceTo(B);
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  const cap0 = new THREE.SphereGeometry(r0, seg, 4), cap1 = new THREE.SphereGeometry(r1, seg, 4);
  cap0.translate(0, -len / 2, 0); cap1.translate(0, len / 2, 0);
  const m = mergeGeometries([g, cap0, cap1]);
  Q.setFromUnitVectors(UP, B.clone().sub(A).normalize());
  m.applyMatrix4(M.compose(A.add(B).multiplyScalar(0.5), Q, ONE));
  return m;
}
function at(geo, p, scale = null, rx = 0) {
  geo.applyMatrix4(M.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(rx, 0, 0)), scale ? S.set(...scale) : ONE));
  return geo;
}

const POSES = {
  // arms relaxed at the sides
  idle: { hip: [0, 0.93, 0], sh: [0, 1.44, 0], head: [0, 1.66, 0.01], knee: [[-0.1, 0.5, 0.02], [0.1, 0.5, 0.02]], foot: [[-0.11, 0.07, 0], [0.11, 0.07, 0]], elbow: [[-0.27, 1.16, -0.02], [0.27, 1.16, -0.02]], hand: [[-0.26, 0.9, 0.05], [0.26, 0.9, 0.05]] },
  // ready, hands in front (a mechanic waiting with a wheel)
  stand: { hip: [0, 0.93, 0], sh: [0, 1.44, 0.01], head: [0, 1.66, 0.03], knee: [[-0.1, 0.5, 0.03], [0.1, 0.5, 0.03]], foot: [[-0.12, 0.07, 0], [0.12, 0.07, 0]], elbow: [[-0.28, 1.18, 0.06], [0.28, 1.18, 0.06]], hand: [[-0.2, 1.0, 0.3], [0.2, 1.0, 0.3]] },
  cheer: { hip: [0, 0.93, 0], sh: [0, 1.45, 0], head: [0, 1.67, 0], knee: [[-0.1, 0.5, 0.02], [0.1, 0.5, 0.02]], foot: [[-0.13, 0.07, 0], [0.13, 0.07, 0]], elbow: [[-0.36, 1.62, 0.02], [0.36, 1.62, 0.02]], hand: [[-0.42, 1.9, 0.03], [0.42, 1.9, 0.03]] },
  wave: { hip: [0, 0.93, 0], sh: [0, 1.44, 0], head: [0, 1.66, 0.01], knee: [[-0.1, 0.5, 0.02], [0.1, 0.5, 0.02]], foot: [[-0.11, 0.07, 0], [0.11, 0.07, 0]], elbow: [[-0.27, 1.16, -0.02], [0.37, 1.6, 0.02]], hand: [[-0.26, 0.9, 0.05], [0.44, 1.88, 0.04]] },
  // one arm out sideways with a flag (marshals)
  flag: { hip: [0, 0.93, 0], sh: [0, 1.44, 0], head: [0, 1.66, 0.01], knee: [[-0.1, 0.5, 0.02], [0.1, 0.5, 0.02]], foot: [[-0.12, 0.07, 0], [0.12, 0.07, 0]], elbow: [[-0.27, 1.16, -0.02], [0.4, 1.4, 0.14]], hand: [[-0.26, 0.9, 0.05], [0.5, 1.5, 0.36]] },
  // hands on hips
  hips: { hip: [0, 0.93, 0], sh: [0, 1.44, 0], head: [0, 1.66, 0.01], knee: [[-0.11, 0.5, 0.02], [0.11, 0.5, 0.02]], foot: [[-0.14, 0.07, 0], [0.14, 0.07, 0]], elbow: [[-0.38, 1.18, -0.06], [0.38, 1.18, -0.06]], hand: [[-0.2, 1.0, 0.04], [0.2, 1.0, 0.04]] },
  // down on one knee, leaning in with both arms out to the wheel
  kneel: { hip: [0, 0.52, -0.04], sh: [0, 0.96, 0.24], head: [0, 1.12, 0.36], knee: [[-0.12, 0.44, 0.36], [0.12, 0.09, 0.14]], foot: [[-0.12, 0.07, 0.3], [0.12, 0.07, -0.36]], elbow: [[-0.24, 0.8, 0.44], [0.24, 0.8, 0.44]], hand: [[-0.2, 0.67, 0.67], [0.2, 0.67, 0.67]] },
  // seated (pit wall stools, cameras)
  sit: { hip: [0, 0.56, 0], sh: [0, 1.05, 0.03], head: [0, 1.27, 0.06], knee: [[-0.11, 0.56, 0.4], [0.11, 0.56, 0.4]], foot: [[-0.11, 0.1, 0.42], [0.11, 0.1, 0.42]], elbow: [[-0.26, 0.8, 0.1], [0.26, 0.8, 0.1]], hand: [[-0.18, 0.76, 0.36], [0.18, 0.76, 0.36]] },
};

// pose: 'stand' | 'idle' | 'kneel' | 'cheer' | 'wave' | 'flag' | 'hips' | 'sit'. helmet: crash helmet (true) or a cap and a face
export function makeFigure(pose = 'stand', helmet = true) {
  const key = pose + (helmet ? ':h' : ':c');
  if (cache[key]) return cache[key];
  const P = POSES[pose] || POSES.stand;
  const suit = [], lid = [], dark = [], skin = [];
  const hw = 0.1, shw = 0.215;
  for (let s = 0; s < 2; s++) {
    const sx = s ? 1 : -1, hipJ = [P.hip[0] + sx * hw, P.hip[1] - 0.03, P.hip[2]], shJ = [P.sh[0] + sx * shw, P.sh[1] - 0.02, P.sh[2]];
    suit.push(bone(hipJ, P.knee[s], 0.098, 0.072), bone(P.knee[s], [P.foot[s][0], P.foot[s][1] + 0.05, P.foot[s][2]], 0.07, 0.055));
    // boot, pointing where the shin leads
    dark.push(at(new THREE.BoxGeometry(0.115, 0.1, 0.28), [P.foot[s][0], Math.max(0.05, P.foot[s][1] - 0.02), P.foot[s][2] + (pose === 'kneel' && s ? -0.04 : 0.055)]));
    suit.push(bone(shJ, P.elbow[s], 0.068, 0.056), bone(P.elbow[s], P.hand[s], 0.054, 0.044));
    (helmet ? dark : skin).push(at(new THREE.SphereGeometry(0.054, 6, 5), P.hand[s], [1, 1.15, 0.8]));
  }
  // torso: hips to shoulders, wider at the chest, flattened front to back
  A.set(...P.hip); B.set(...P.sh);
  const spine = B.clone().sub(A), tl = spine.length();
  const torso = new THREE.CylinderGeometry(0.215, 0.165, tl, 10, 2);
  torso.scale(1, 1, 0.64);
  Q.setFromUnitVectors(UP, spine.clone().normalize());
  torso.applyMatrix4(M.compose(A.clone().add(B).multiplyScalar(0.5), Q, ONE));
  suit.push(torso);
  suit.push(at(new THREE.SphereGeometry(0.172, 8, 5), [P.hip[0], P.hip[1] - 0.01, P.hip[2]], [1, 0.72, 0.7]));                 // seat
  suit.push(bone([P.sh[0] - shw, P.sh[1] - 0.02, P.sh[2]], [P.sh[0] + shw, P.sh[1] - 0.02, P.sh[2]], 0.068));                      // shoulders
  dark.push(at(new THREE.CylinderGeometry(0.176, 0.176, 0.045, 10), [P.hip[0], P.hip[1] + 0.06, P.hip[2]], [1, 1, 0.66]));          // belt
  const neck = [P.sh[0] + (P.head[0] - P.sh[0]) * 0.35, P.sh[1] + (P.head[1] - P.sh[1]) * 0.35, P.sh[2] + (P.head[2] - P.sh[2]) * 0.35];
  (helmet ? suit : skin).push(bone([P.sh[0], P.sh[1], P.sh[2]], neck, 0.055, 0.05));
  if (helmet) {
    lid.push(at(new THREE.SphereGeometry(0.135, 12, 9), P.head, [0.95, 1, 1.06]));
    dark.push(at(new THREE.BoxGeometry(0.19, 0.065, 0.1), [P.head[0], P.head[1] + 0.01, P.head[2] + 0.085]));
  } else {
    skin.push(at(new THREE.SphereGeometry(0.103, 10, 8), P.head, [0.9, 1.12, 1]));
    lid.push(at(new THREE.SphereGeometry(0.108, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5), [P.head[0], P.head[1] + 0.035, P.head[2] - 0.005], [0.93, 1, 1.03]));
    lid.push(at(new THREE.BoxGeometry(0.15, 0.016, 0.1), [P.head[0], P.head[1] + 0.045, P.head[2] + 0.13]));
    dark.push(at(new THREE.BoxGeometry(0.15, 0.03, 0.02), [P.head[0], P.head[1] + 0.012, P.head[2] + 0.098])); // sunglasses
  }
  const mergeSmooth = (list) => mergeGeometries(list);
  return (cache[key] = { suit: mergeSmooth(suit), lid: mergeSmooth(lid), dark: mergeSmooth(dark), skin: mergeSmooth(skin.length ? skin : [new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([], 2)).setIndex([])]) });
}

// place a posed figure: returns the geometries moved to (x, y, z) and turned by yaw
export function placeFigure(pose, x, y, z, yaw, helmet = true) {
  const f = makeFigure(pose, helmet);
  M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(0, yaw, 0)), ONE);
  return { suit: f.suit.clone().applyMatrix4(M), lid: f.lid.clone().applyMatrix4(M), dark: f.dark.clone().applyMatrix4(M), skin: f.skin.clone().applyMatrix4(M) };
}

const SKINS = ['#e3b594', '#d2a07c', '#b98660', '#8f6341', '#f0cbb0'];
// Adds a static person to a Batch (see batch.js): one material, colours per part.
// o: { suit, lid, skin (hex), helmet (bool), scale }
export function addPerson(batch, mat, pose, x, y, z, yaw, o = {}) {
  const f = makeFigure(pose, !!o.helmet), s = o.scale || 1;
  const lm = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(s, s, s));
  const c = (hex) => { const k = new THREE.Color(hex); return [k.r, k.g, k.b]; };
  batch.geo(mat, f.suit, lm, c(o.suit ?? '#c9541c'));
  batch.geo(mat, f.lid, lm, c(o.lid ?? '#22252b'));
  batch.geo(mat, f.dark, lm, c('#15171a'));
  if (f.skin.attributes.position.count) batch.geo(mat, f.skin, lm, c(o.skin ?? SKINS[Math.abs(Math.round(x * 7 + z * 13)) % SKINS.length]));
}
