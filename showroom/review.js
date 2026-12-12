import { STUDIES as CARS, validStudy, PICK_KEY, selections, readPicks, revision } from '../src/render/designs/studies/catalog.js';
import { defaultDesign } from '../src/render/designs/catalog.js';

export { revision };
export const label = index => String(index+1).padStart(2,'0');
const key = 'apex-showroom-review-v3';
export const designName = (id,i) => CARS[id].name+' · '+CARS[id].options[i][0];

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
// Old pins refer to different surfaces. Keep them in the export without
// projecting them onto the new bodies or changing the archived review.
function previousReview() {
  const previousRound = [1,2].map(version=>{
    const review=read('apex-showroom-review-v'+version);
    const picks=read('apex-showroom-picks-v'+version);
    return review || picks ? {...review,picks,revision:version===1?1:5} : undefined;
  });
  return previousRound[1] ? {...previousRound[1],previousRound:previousRound[0]} : previousRound[0];
}
export function readReview() {
  const stored=read(key);
  const notes=Array.isArray(stored?.notes) ? stored.notes.filter(n =>
    n && validStudy(n.car,n.index) && typeof n.text === 'string' && typeof n.part === 'string') : [];
  return { favorites:selections(stored?.favorites), notes, drafts:stored?.drafts || {}, picks:readPicks() };
}

export function writeReview(review) {
  const {picks,...feedback}=review;
  try {
    localStorage.setItem(key, JSON.stringify(feedback));
    localStorage.setItem(PICK_KEY, JSON.stringify(picks));
    return true;
  } catch { return false; }
}

export function report({notes, favorites, picks, drafts}) {
  const cars=[], lines=['APEX GP  /  Showroom review  /  Round '+revision];
  for(const [id,car] of Object.entries(CARS)) {
    const designs=car.options.map(([name],index)=>{
      const comments=notes.filter(n=>n.car===id && n.index===index);
      const draft=drafts[id+'-'+index];
      return { index, option:label(index), name, favorite:favorites[id]===index, inGame:picks[id]===index,
        comments, draft:draft?.text?.trim() ? draft : undefined };
    });
    cars.push({id, name:car.name, approved:{ revision:5, index:defaultDesign[id] }, designs});
    const results=designs.filter(d=>d.favorite || d.inGame || d.comments.length || d.draft);
    if(results.length) lines.push('',car.name);
    for(const d of results) {
      lines.push(d.name+(d.favorite?'  ★ Favorite':'')+(d.inGame?'  • In game':''));
      for(const note of d.comments) {
        const view=note.camera ? ' ('+(note.camera.view || 'custom view')+')' : '';
        const pin=note.pin ? ' [pin '+note.pin.join(', ')+']' : '';
        lines.push('  '+note.type+' · '+note.part+view+pin+' — '+note.text);
      }
      if(d.draft) lines.push('  Draft · '+d.draft.part+' — '+d.draft.text);
    }
  }
  if(lines.length===1) lines.push('No favorites, selections or comments yet.');
  return { summary:lines.join('\n'), json:{ revision, created:new Date().toISOString(), cars, previousRound:previousReview() } };
}
