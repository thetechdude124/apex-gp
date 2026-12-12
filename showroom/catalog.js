import { VEHICLES } from '../src/sim/vehicles.js';
import { CARS } from '../src/render/designs/catalog.js';
import { baseLivery, porscheLivery } from '../src/render/designs/studies/catalog.js';

export const CURRENT=0, PREVIOUS=1;
export const versions=['Current','Previous'];

// Both LMP classes arrived on Dec 11 and share the Dec 8 predecessor (22e19f4).
export const lineup=Object.fromEntries(Object.entries(VEHICLES).map(([id,vehicle])=>{
  const car=CARS[id];
  const predecessor=car.family==='prototype';
  const previousId=predecessor?'hybrid':id;
  const previousName=id==='porsche'?'Porsche 911 GT3 R':predecessor?'Hybrid prototype':vehicle.name;
  const date='Dec 8, 2026';
  return [id,{
    tab:car.tab, name:vehicle.name, number:car.number,
    family:car.family, previousId, previousName, date, predecessor,
  }];
}));
export const hasLiveries=(id,i)=>id==='porsche' && i===CURRENT;
export function versionDetail(id,i) {
  const car=lineup[id];
  if(i===CURRENT) return 'In game';
  return car.predecessor?'Hybrid predecessor · Dec 8':car.date;
}
export function previewName(id,i,choice) {
  const finish=porscheLivery(choice);
  if(hasLiveries(id,i) && finish!==baseLivery) return 'liveries/porsche-'+(finish+1);
  return id+'-'+versions[i].toLowerCase();
}
export function parseSelection(query, savedLivery) {
  const id=Object.hasOwn(lineup,query.get('car'))?query.get('car'):'porsche';
  // Old design URLs open the installed car. No body index comes from a link.
  const index=query.get('version')==='previous'?PREVIOUS:CURRENT;
  const comparing=!query.has('design') && query.get('compare')==='1';
  const finish=Number(query.get('livery'))-1;
  const livery=porscheLivery(id==='porsche' && finish>=0?finish:savedLivery);
  return {id,index,comparing,livery};
}
