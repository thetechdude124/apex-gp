import { STUDIES, ferrari, oreca, mercedes } from './studies/catalog.js';

// The original surface and its approved iteration use zero-based indices.
// Older iterations remain available to the procedural geometry tests.
function series(tab,name,family,number,source,preferred,colors) {
  const [paint,trim,accent,alternate,dark]=colors;
  const options=[paint,paint,alternate,dark].map(base=>[tab,base,trim,accent]);
  return {tab,name,family,number,source,preferred,options};
}

export const SCUDERIA = { color:'#e4202a', color2:'#fffaf2', helmet:'#f12234', livery:null, number:16 };

export const CARS = {
  formA: series('F1','Ferrari SF21 (2021)','formula',SCUDERIA.number,0,2,
    ['#e41926','#14151b',SCUDERIA.color2,SCUDERIA.color,'#fd3942']),
  formB: series('F2','Dallara F2 2024','formula',8,3,1,
    ['#163474','#0a1022','#22baff','#b60d23','#f1d329']),
  proto1: series('P1','Prototype Hybrid','prototype',7,3,2,
    ['#47485b','#121217','#f75921','#323642','#6d7084']),
  proto2: oreca,
  falke: STUDIES.falke,
  marlow: STUDIES.marlow,
  volante: ferrari,
  ashford: STUDIES.ashford,
  mercedes,
};

export const defaultDesign = Object.fromEntries(Object.entries(CARS).map(([id,car])=>[id,car.preferred]));

export function validPick(id, index) {
  return Object.hasOwn(CARS, id) && Number.isInteger(index) && !!CARS[id].options[index];
}
