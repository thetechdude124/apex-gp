// The source index is the zero-based option from the first review.
// Preferred candidates are one-based in the review. Stored picks and
// per-design feedback keep their zero-based indices across refinements.
function series(tab, name, family, number, source, preferred, colors, changes) {
  const [paint, trim, accent, alternate, dark] = colors;
  const options = [
    [paint, trim, accent], [paint, trim, accent],
    [alternate, trim, accent], [dark, trim, accent],
  ].map((palette,i) => ['Candidate ' + (i+1), ...palette, changes[i]]);
  return { tab, name, family, number, source, preferred:preferred-1, options };
}

export const CARS = {
  f1: series('F1','Formula 1','formula',16,0,3,
    ['#e41926','#14151b','#ffebeb','#ba1020','#fd3942'], [
      'Open cockpit, reinforced wishbones and a swept floor with raised turning vanes.',
      'Filleted endplates, flat rear wing and full-length floor.',
      'Taller endplates, flared floor edge and wider diffuser.',
      'Swept endplates, slender floor rail and shallow rear flap.',
    ]),
  f2: series('F2','Formula 2','formula',8,3,2,
    ['#692adf','#25113b','#fe86c7','#4b28ad','#8350f7'], [
      'Short nose, narrow sidepods and a compact rear wing.',
      'Candidate 4’s swept front wing with Candidate 2’s lower rear wing and slimmer engine cover.',
      'Twin wing mounts and full-height endplates.',
      'Swept front wing, compact endplates and a shallow rear flap.',
    ]),
  lmp1: series('LMP1','LMP1','prototype',7,3,3,
    ['#47485b','#121217','#f75921','#323642','#6d7084'], [
      'Split nose, LED arrays and twin wing mounts.',
      'Sloping front fenders and a broader, longer rear wing.',
      'Slim nose, twelve-cell lamps, shorter dorsal fin and grooved rear deck.',
      'Long tapered fenders, recessed lamps and extended wingtips.',
    ]),
  lmp2: series('LMP2','LMP2','prototype',37,2,2,
    ['#fd5613','#20242d','#fec929','#e7490b','#ff7528'], [
      'Lower front arches and four projectors with vertical marker lights.',
      'Four projectors under a shared lens and a curved running light.',
      'Vertical twin projectors, segmented position lights and a black bezel.',
      'Three compact optics under a swept lens with a hooked light guide.',
    ]),
  porsche: series('Porsche','Porsche 911 GT3 R','gt',92,1,4,
    ['#769cd9','#102947','#fc6618','#5085c4','#97b5db'], [
      'Raised fenders, four-point lamps and a vented rear deck.',
      'Extended splitter, four-point lamps, smaller rear glass and a larger, raked wing.',
      'Smooth front arches, a tapered rear, a thin light bar and twin central exhausts.',
      'Long rear taper, swept lamps and a raised deck lip.',
    ]),
  mclaren: series('McLaren','McLaren 720S GT3','gt',59,3,3,
    ['#414651','#121418','#ccff29','#272f3b','#616874'], [
      'Compact overhangs, angular intakes and a narrow cabin.',
      'Raised center hood, teardrop headlamps and slim rear light arcs.',
      'Broader nose, lower side intakes and split rear light blades.',
      'Swept light blades, twin high exhausts and adjustable rear wing mounts.',
    ]),
  ferrari: series('Ferrari','Ferrari 296 GT3','gt',51,3,2,
    ['#901334','#19161d','#ece6dd','#b6152d','#711631'], [
      'Short tail, horizontal headlight clusters and a center scoop.',
      'Filled hood, rounded tail, horizontal lamps and a high center exhaust.',
      'Wider shoulders, twin hood outlets and twin rear light bars.',
      'Swept headlamps, high center exhausts and a sculpted rear light panel.',
    ]),
  aston: series('Aston Martin','Aston Martin Vantage GT3','gt',95,0,4,
    ['#008574','#082a30','#dfff23','#00564e','#1b9a86'], [
      'Rounded hood, stepped splitter and a curved rear light bar.',
      'Shorter hood, straighter grille, corner ducts and a sculpted rear light bar.',
      'High central hood bulge, large grille and twin rear light guides.',
      'Sloping nose, slim grille, integrated deck lip and tapered tail.',
    ]),
};

// Keep the approved Round 5 mesh indices separate from subsequent showroom studies.
export const defaultDesign = Object.fromEntries(Object.entries(CARS).map(([id,car])=>[id,car.preferred]));

export const PICK_KEY = 'apex-showroom-picks-v2';
export function validPick(id, index) {
  return Object.hasOwn(CARS, id) && Number.isInteger(index) && !!CARS[id].options[index];
}
export function carryForward(old) {
  return Object.fromEntries(Object.entries(old || {})
    .filter(([id,i])=>validPick(id,i) && CARS[id].source===i).map(([id])=>[id,0]));
}
export function readPicks() {
  try {
    const current=localStorage.getItem(PICK_KEY);
    if(current==null) return carryForward(JSON.parse(localStorage.getItem('apex-showroom-picks-v1')));
    return Object.fromEntries(Object.entries(JSON.parse(current) || {}).filter(([id,i])=>validPick(id,i)));
  } catch { return {}; }
}
