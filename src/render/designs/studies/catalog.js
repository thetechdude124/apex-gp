// Study indices belong only to this review round. Race models use the
// approved catalog, even when a new study has the same candidate number.
export const revision=6;
const study=(tab,name,number,options)=>({
  tab,name,number,family:'gt',preferred:0,
  options:options.map(([paint,trim,accent,description],i)=>['Candidate '+(i+1),paint,trim,accent,description]),
});
export const STUDIES={
  porsche:study('Porsche','Porsche 911 RSR',92,[
    ['#eff1f3','#161820','#e82f20','Split rear lamps, high center outlet and a four-vane diffuser with side exhausts.'],
    ['#97a4b8','#131923','#ff572a','Louvered hood ducts, curved running lights and a higher lip over a wider diffuser.'],
    ['#123263','#080e1e','#76dcf4','Broad fenders, twin dive planes, a wider wing and six diffuser vanes.'],
    ['#f2be24','#14161d','#11151b','Longer tail, low wing, slim rear lamps and an extended splitter.'],
  ]),
  aston:study('Aston Martin','Aston Martin Vantage GT3',95,[
    ['#008275','#062927','#daff39','Twin projectors, a recessed grille and a stepped rear light bridge.'],
    ['#a3abb5','#161b22','#baff32','Narrower nose opening, twin light guides and a taller rear lip.'],
    ['#123154','#111926','#ff913a','Wide arches, braced wing supports and six diffuser vanes.'],
    ['#004b41','#14201d','#e6d088','Longer splitter, slim light housings, low rear wing and bronze trim.'],
  ]),
};
export const PICK_KEY='apex-showroom-picks-v3';
export function validStudy(id,i) {
  return Object.hasOwn(STUDIES,id) && Number.isInteger(i) && !!STUDIES[id].options[i];
}
export function selections(data) {
  return Object.fromEntries(Object.entries(data || {}).filter(([id,i])=>validStudy(id,i)));
}
export function readPicks() {
  try { return selections(JSON.parse(localStorage.getItem(PICK_KEY))); }
  catch { return {}; }
}
