import { buildDesign } from '../src/render/designs/index.js';
import { CARS, defaultDesign } from '../src/render/designs/catalog.js';
import { studyLivery } from '../src/render/designs/studies/catalog.js';
import { buildClassicCar } from '../src/render/carmodel.js';
import { hybrid } from './previous-hybrid.js';
import { CURRENT, lineup, versions } from './catalog.js';

let originalHybrid;

export function showModel(id,version,{clay,onboard,livery}={}) {
  if(!Object.hasOwn(lineup,id) || !Number.isInteger(version) || !versions[version] || (version!==CURRENT && !lineup[id].date))
    throw new RangeError('Unknown showroom model');
  if(version===CURRENT && defaultDesign[id]!=null) {
    return buildDesign(id,defaultDesign[id],{clay,onboard,livery,compound:id==='formA'?'#ffda25':undefined});
  }
  const {number,predecessor}=lineup[id];
  // Keep archived paint schemes independent of current race colours.
  const [,primary,,accent]=CARS[id].options[studyLivery(id,defaultDesign[id])];
  const [color,color2]=id==='marlow'?['#272f3b','#ccff29']
    : id==='formB'?['#692adf','#fe86c7']
    : id==='proto2'?['#fd5613','#fec929']:[primary,accent];
  const team={name:'Apex GP',pace:0,liveryKey:'showroom/'+id,
    color:clay?'#aaa9a7':color,color2:clay?'#aaa9a7':color2};
  if(predecessor) originalHybrid ??= {...hybrid('hybrid'),id:'hybrid',params:{a:1.68,b:1.46}};
  const mesh=buildClassicCar(team,number,'#f53039',id,0,{archive:true,shell:predecessor?originalHybrid:null,clay});
  // The studio supplies its own contact shadows. The classic builder
  // already installs a driver, mirrors and a working wheel display.
  const data=mesh.userData;
  data.blob.visible=false;
  data.driver.visible=false;
  mesh.name=lineup[id].previousName;
  return mesh;
}
