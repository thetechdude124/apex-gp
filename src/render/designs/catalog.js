import { STUDIES, ferrari, oreca, mercedes, cadillac, finishes, defaultLivery, validLivery } from './studies/catalog.js';

// The original surface and its approved iteration use zero-based indices.
// Older iterations remain available to the procedural geometry tests.
function series(tab,name,family,number,source,preferred,colors) {
  const [paint,trim,accent,alternate,dark]=colors;
  const options=[paint,paint,alternate,dark].map(base=>[tab,base,trim,accent]);
  return {tab,name,family,number,source,preferred,options};
}

export const SCUDERIA = { color:'#e4202a', color2:'#fffaf2', helmet:'#f12234', livery:null, number:16 };

export const CARS = {
  formA: series('Grand Formula','Cinderlark Redshift','formula',SCUDERIA.number,0,2,
    ['#e41926','#14151b',SCUDERIA.color2,SCUDERIA.color,'#fd3942']),
  formB: series('Formula Junior','Kitewake Cadet','formula',8,3,1,
    ['#163474','#0a1022','#22baff','#b60d23','#f1d329']),
  proto1: cadillac,
  proto2: oreca,
  falke: STUDIES.falke,
  marlow: STUDIES.marlow,
  volante: ferrari,
  ashford: STUDIES.ashford,
  mercedes,
};

export const defaultDesign = Object.fromEntries(Object.entries(CARS).map(([id,car])=>[id,car.preferred]));

// The race picker, showroom thumbnails and WebGL fallback share the same studio renders.
export const hasLiveries = id => Object.hasOwn(finishes,id);
export function previewName(id,choice) {
  const finish=validLivery(id,choice);
  if(hasLiveries(id) && finish!==defaultLivery(id)) return 'liveries/'+id+'-'+(finish+1);
  return id+'-current';
}
export function previewUrl(id,choice) {
  return new URL('../../../showroom/previews/'+previewName(id,choice)+'.webp?v=48',import.meta.url).href;
}

export function validPick(id, index) {
  return Object.hasOwn(CARS, id) && Number.isInteger(index) && !!CARS[id].options[index];
}
