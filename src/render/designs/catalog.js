import { STUDIES } from './studies/catalog.js';

// The original surface and its approved iteration use zero-based indices.
// Older iterations remain available to the procedural geometry tests.
function series(tab,name,family,number,source,preferred,colors) {
  const [paint,trim,accent,alternate,dark]=colors;
  const options=[paint,paint,alternate,dark].map(base=>[tab,base,trim,accent]);
  return {tab,name,family,number,source,preferred,options};
}

export const CARS = {
  formA: series('FA','Formula A','formula',16,0,2,
    ['#e41926','#14151b','#ffebeb','#ba1020','#fd3942']),
  formB: series('FB','Formula B','formula',8,3,1,
    ['#692adf','#25113b','#fe86c7','#4b28ad','#8350f7']),
  proto1: series('P1','Prototype Hybrid','prototype',7,3,2,
    ['#47485b','#121217','#f75921','#323642','#6d7084']),
  proto2: series('P2','Prototype V8','prototype',37,2,1,
    ['#fd5613','#20242d','#fec929','#e7490b','#ff7528']),
  falke: STUDIES.falke,
  marlow: series('Marlow','Marlow M72 GT','gt',59,3,2,
    ['#414651','#121418','#ccff29','#272f3b','#616874']),
  volante: series('Volante','Volante V6 GT','gt',51,3,1,
    ['#901334','#19161d','#ece6dd','#b6152d','#711631']),
  ashford: STUDIES.ashford,
};

export const defaultDesign = Object.fromEntries(Object.entries(CARS).map(([id,car])=>[id,car.preferred]));

export function validPick(id, index) {
  return Object.hasOwn(CARS, id) && Number.isInteger(index) && !!CARS[id].options[index];
}
