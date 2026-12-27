// Mobile recovery cranes at the pit approaches and behind the outside
// barriers at Sainte Dévote and Piscine. Local X is the direction of travel on the street.
import * as THREE from 'three';
import { lin } from '../batch.js';
import { addPerson } from '../figures.js';

const white = lin(0xf8f5ee), zinc = lin(0x888e96), dark = lin(0x252932), glass = lin(0x274250);
const red = lin(0xd32f25), amber = lin(0xffae19), black = lin(0x17181a), pad = lin(0x73757a);

export function recovery(B, metal) {
  const frame = new THREE.Matrix4();
  const box = (x,y,z,w,h,d,color) => B.box(metal,w,h,d,x,y,z,{ color });
  const tube = (a,b,r,color) => B.tube(metal,a,b,r,10,{ color });
  const strut = (a,b,w,color) => B.beam(metal,a,b,w,{ color });
  const stations = [
    [183.6,320.5,2.8,2.19,amber], [115,660,3.42,1.42,red],
    [136,790.6,4.52,.085,red], [209,457,2.57,1.58,amber],
  ];
  for (const [x,y,h,yaw,paint] of stations) {
    B.setFrame(frame.makeRotationY(yaw).setPosition(x,h,-y));
    box(0,-.95,0,25,1.9,7.6,pad);
    box(0,1.28,0,10.4,.51,2.56,dark);
    box(0,1.61,0,10.6,.26,2.66,paint);
    box(4.23,2.4,0,2.02,1.45,2.53,white);
    box(4.33,2.48,0,1.91,.86,2.55,glass);
    box(4.24,3.17,0,2.09,.12,2.67,white);
    box(5.25,1.8,0,.12,.33,1.59,dark);
    for (const s of [-1,1]) {
      box(4.4,3.33,s*.86,.25,.21,.27,amber);
      box(5.26,1.74,s*.98,.1,.21,.33,white);
      for (const u of [-3.6,-2.16,1.77,3.21]) {
        tube([u,.65,.87*s],[u,.65,1.35*s],.65,black);
        tube([u,.65,1.34*s],[u,.65,1.38*s],.39,zinc);
        tube([u,.65,1.36*s],[u,.65,1.42*s],.19,dark);
      }
      for (const u of [-4.7,4.7]) {
        box(u,.85,1.87*s,.39,.41,3.03,paint);
        box(u,.07,3.23*s,.77,.14,.73,black);
        tube([u,.14,3.23*s],[u,1.47,3.23*s],.17,zinc);
        box(u,1.3,3.23*s,.42,.64,.48,red);
        box(u,1.28,3.23*s,.44,.18,.49,white);
      }
    }
    // Ballast, operator cab, lift cylinder and telescoping boom sections.
    box(-1,2.12,0,5.7,.72,2.7,paint);
    box(-3.1,2.95,0,2.71,1.46,2.65,paint);
    for (let j = 0; j < 4; j++) box(-3.1,2.38+j*.36,0,2.74,.055,2.68,dark);
    box(.9,3.18,-.86,1.57,1.67,1.06,white);
    box(.93,3.35,-.86,1.59,1.03,1.09,glass);
    tube([1.74,2.18,.22],[1.36,6.8,.22],.173,dark);
    tube([1.36,6.74,.22],[1.09,9.4,.22],.115,zinc);
    const point = t => [-1+8*t,3.1+24*t,.15];
    for (let j = 0; j < 4; j++) {
      strut(point(j/4),point((j+1)/4), .95-.15*j, j ? zinc : paint);
      strut(point(.24+j/4),point(.25+j/4),1.11-.15*j,dark);
    }
    box(7,27.1,.15,1.04,.82,.82,paint);
    for (const u of [6.93,7.34]) strut([u,27,.15],[u,13.7,.15],.036,dark);
    box(7.13,13.42,.15,.63,.83,.37,amber);
    box(7.13,13.42,.15,.65,.21,.38,black);
    tube([7.13,13,.15],[7.13,12.5,.15],.09,dark);
    tube([7.13,12.5,.15],[7.42,12.78,.15],.08,dark);
    // Marshal point with a sheltered radio desk and a pair of extinguishers.
    box(-9,1.2,0,3.75,2.4,2.46,white);
    box(-9,1.64,0,3.79,.93,2.49,glass);
    box(-9,2.48,0,4.16,.19,2.84,red);
    for (const u of [-8.33,-9.67]) box(u,1.7,0,.1,1,2.54,white);
    for (const u of [-7.15,-7.52]) {
      tube([u,.03,1.6],[u,.87,1.6],.15,red);
      box(u,.91,1.6,.28,.13,.15,black);
    }
    addPerson(B,metal,'hips',-9.44,.01,1.78,.39,{suit:'#ff6817',lid:'#ffffff',helmet:true});
    addPerson(B,metal,'stand',-8.43,.01,1.85,-.48,{suit:'#ff6817',lid:'#ffffff',helmet:true});
  }
  B.setFrame();
}
