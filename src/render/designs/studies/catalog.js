// The third body is now the race car for these GTs. Paint, wheel finish
// and vinyl layout can change independently of the body and aero.
const study=(tab,name,number,options)=>({ tab,name,number,family:'gt',preferred:2,options });
export const STUDIES={
  falke:study('Porsche','Porsche 911 RSR',92,[
    ['Gold and charcoal','#ffb814','#151921','#333840'],
    ['Pearl and turquoise','#e2e5e4','#152a45','#13b9ab'],
    ['Midnight blue and tangerine','#112946','#090f1e','#ff7831'],
    ['Ice blue and vermilion','#9fc4e1','#0d2038','#ff5218'],
  ]),
  marlow:study('McLaren','McLaren 720S GT3 EVO',59,[
    ['Glacier and electric blue','#f4f7fb','#151c25','#008cff'],
    ['Papaya and carbon','#ff7800','#13151c','#ff8300'],
    ['Anthracite and papaya','#292e39','#0c1018','#ff7300'],
    ['Azure and sunset','#20b8dd','#102339','#ff4b1b'],
  ]),
  ashford:study('Ashford','Ashford Vanguard GT',95,[
    ['Green and bronze','#0a564c','#141c21','#dfc28b'],
    ['Slate and gold','#60777a','#141c21','#f6dc9e'],
    ['Deep green and bronze','#022b29','#141c21','#cb9f61'],
    ['Racing green and bronze','#003e36','#141c21','#fec566'],
  ]),
};
// The prototype runs a single homologated body in all four finishes.
export const oreca={
  tab:'ORECA', name:'ORECA 07 Gibson', number:37, family:'prototype', source:2, preferred:1,
  options:[
    ['Sapphire and red','#142955','#edf2fa','#ed2135'],
    ['Sun yellow and green','#ffce09','#102025','#00b878'],
    ['Glacier and blue','#e6edf4','#062450','#0081e9'],
    ['Carbon and gold','#202328','#f2efe8','#cf9c3e'],
  ],
};
// The 296 uses its own body, with the same finish picker as the RSR.
export const ferrari = {
  tab:'Ferrari', name:'Ferrari 296 GT3', family:'gt', number:51, preferred:1, source:3,
  options:[
    ['Giallo Modena','#ffbe00','#15161c','#f5f6fa'],
    ['Rosso Corsa','#df1017','#13151b','#f4f5f6'],
    ['Blu Tour de France','#103a82','#10131a','#ffc21b'],
    ['Bianco Italia','#eeeeea','#138551','#e61626'],
  ],
};
// The AMG debuted with a single body. Its four finishes are independent
// of the archived design studies and the selected Porsche paint.
export const mercedes={...study('AMG','Mercedes-AMG GT3 Evo',47,[
  ['Iridium silver and aqua','#bdc4ce','#121a23','#00d8c1'],
  ['Magma orange and graphite','#ff8117','#1f2836','#303942'],
  ['Obsidian black and gold','#171920','#ba904b','#ffdf8c'],
  ['Polar white and red','#f8f7f3','#b61225','#111623'],
]),preferred:1};
export const finishes = {falke:STUDIES.falke, marlow:STUDIES.marlow, volante:ferrari, proto2:oreca, mercedes};
export const liveries=STUDIES.falke.options.map(([name])=>name);
export const baseLivery=1;
export const finishIndex=i=>Number.isInteger(i) && i>=0 && i<liveries.length ? i : baseLivery;
// Keep the named import available to cached showroom modules.
export { finishIndex as falkeLivery };
export function studyLivery(id,index,choice) {
  return index===finishes[id]?.preferred ? finishIndex(choice) : index;
}

const key='apex-falke-livery-v1';
try { const old=localStorage.getItem('apex-porsche-livery-v1'); if(old!=null && localStorage.getItem(key)==null) localStorage.setItem(key,old); localStorage.removeItem('apex-porsche-livery-v1'); } catch { /* no storage */ }
const storageKey=id=>Object.hasOwn(finishes,id) ? `apex-${id}-livery-v1` : key;
export function readLivery(id='falke') {
  try {
    const saved=localStorage.getItem(storageKey(id));
    if(saved!==null) return finishIndex(JSON.parse(saved));
    if(id!=='falke') return baseLivery;
    // Carry over only an explicit finish on the winning body. Previous
    // trial selections can never override a game model.
    const old=JSON.parse(localStorage.getItem('apex-showroom-picks-v6'));
    return old?.falke===STUDIES.falke.preferred ? finishIndex(old.falkeLivery) : baseLivery;
  } catch { return baseLivery; }
}
export function saveLivery(choice,id='falke') {
  try {
    localStorage.setItem(storageKey(id),JSON.stringify(finishIndex(choice)));
    return true;
  } catch { return false; }
}
