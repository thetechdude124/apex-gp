import { VEHICLES, OLD_IDS } from '../src/sim/vehicles.js';
import { CARS } from '../src/render/designs/catalog.js';
import { finishes, defaultLivery, validLivery, readLivery } from '../src/render/designs/studies/catalog.js';

export const CURRENT=0, PREVIOUS=1;
export const versions=['Current','Previous'];

// Both Prototype classes arrived on Dec 11 and share the Dec 8 predecessor (22e19f4).
export const lineup=Object.fromEntries(Object.entries(VEHICLES).map(([id,vehicle])=>{
  const car=CARS[id];
  const predecessor=car.family==='prototype';
  const previousId=predecessor?'hybrid':id;
  const previousName=id==='formA'?'Formula A':id==='formB'?'Formula B':id==='falke'?'Porsche 911 GT3 R':id==='marlow'?'McLaren 720S GT3':predecessor?'Hybrid prototype':vehicle.name;
  const date=id==='mercedes'?null:'Dec 8, 2026';
  return [id,{
    tab:car.tab, name:vehicle.name, number:car.number,
    family:car.family, previousId, previousName, date, predecessor,
  }];
}));
export const hasLiveries=(id,i)=>Object.hasOwn(finishes,id) && i===CURRENT;
export function versionDetail(id,i) {
  const car=lineup[id];
  if(i===CURRENT) return 'In game';
  return car.predecessor?'Hybrid predecessor · Dec 8':car.date;
}
export function previewName(id,i,choice) {
  const finish=validLivery(id,choice);
  if(hasLiveries(id,i) && finish!==defaultLivery(id)) return 'liveries/'+id+'-'+(finish+1);
  return id+'-'+versions[i].toLowerCase();
}
export function parseSelection(query, savedLivery) {
  const asked=OLD_IDS[query.get('car')] ?? query.get('car'); // (old links still say ?car=<old id>)
  const id=Object.hasOwn(lineup,asked)?asked:'falke';
  // Old design URLs open the installed car. No body index comes from a link.
  const index=lineup[id].date && query.get('version')==='previous'?PREVIOUS:CURRENT;
  const comparing=!!lineup[id].date && !query.has('design') && query.get('compare')==='1';
  const finish=Number(query.get('livery'))-1;
  const livery=validLivery(id,hasLiveries(id,CURRENT) && finish>=0?finish:savedLivery??readLivery(id));
  return {id,index,comparing,livery};
}
