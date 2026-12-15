import { CLASSES, VEHICLES, vehicleId } from '../src/sim/vehicles.js';
import { CARS, hasLiveries } from '../src/render/designs/catalog.js';
import { validLivery, readLivery } from '../src/render/designs/studies/catalog.js';

// Follow the race picker order. Only the GT3 class needs a make to distinguish its cars.
export const lineup=Object.fromEntries(Object.entries(VEHICLES).map(([id,vehicle])=>{
  const {family,tab}=CARS[id];
  const className=CLASSES[vehicle.classId];
  return [id,{
    name:vehicle.name, className, family,
    tab:family==='gt' ? (id==='mercedes'?'Mercedes':tab) : className,
  }];
}));

export function parseSelection(query, savedLivery) {
  const id=vehicleId(query.get('car'),'falke');
  const finish=Number(query.get('livery'))-1;
  const livery=validLivery(id,hasLiveries(id) && finish>=0?finish:savedLivery??readLivery(id));
  return {id,livery};
}
