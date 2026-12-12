// The third body is now the race car for both GTs. Paint, wheel finish
// and vinyl layout can change independently of the body and aero.
const study=(tab,name,number,options)=>({ tab,name,number,family:'gt',preferred:2,options });
export const STUDIES={
  porsche:study('Porsche','Porsche 911 RSR',92,[
    ['Gold and charcoal','#ffb814','#151921','#333840'],
    ['Pearl and turquoise','#e2e5e4','#152a45','#13b9ab'],
    ['Midnight blue and tangerine','#112946','#090f1e','#ff7831'],
    ['Ice blue and vermilion','#9fc4e1','#0d2038','#ff5218'],
  ]),
  aston:study('Aston Martin','Aston Martin Vantage GT3',95,[
    ['Green and bronze','#0a564c','#141c21','#dfc28b'],
    ['Slate and gold','#60777a','#141c21','#f6dc9e'],
    ['Deep green and bronze','#022b29','#141c21','#cb9f61'],
    ['Racing green and bronze','#003e36','#141c21','#fec566'],
  ]),
};
export const liveries=STUDIES.porsche.options.map(([name])=>name);
export const baseLivery=1;
export const porscheLivery=i=>Number.isInteger(i) && i>=0 && i<liveries.length ? i : baseLivery;
export function studyLivery(id,index,choice) {
  return id==='porsche' && index===STUDIES.porsche.preferred ? porscheLivery(choice) : index;
}

const key='apex-porsche-livery-v1';
export function readLivery() {
  try {
    const saved=localStorage.getItem(key);
    if(saved!==null) return porscheLivery(JSON.parse(saved));
    // Carry over only an explicit finish on the winning body. Previous
    // trial selections can never override a game model.
    const old=JSON.parse(localStorage.getItem('apex-showroom-picks-v6'));
    return old?.porsche===STUDIES.porsche.preferred ? porscheLivery(old.porscheLivery) : baseLivery;
  } catch { return baseLivery; }
}
export function saveLivery(choice) {
  try {
    localStorage.setItem(key,JSON.stringify(porscheLivery(choice)));
    return true;
  } catch { return false; }
}
