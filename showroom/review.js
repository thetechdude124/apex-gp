import { finishes, validLivery, readLivery } from '../src/render/designs/studies/catalog.js';
import { hasLiveries } from '../src/render/designs/catalog.js';
import { lineup } from './catalog.js';

export const revision=12;
const key='apex-showroom-review-v9';
export const paintName=(i,id='falke')=>'Livery '+(i+1)+' · '+finishes[id].options[validLivery(id,i)][0];
export const draftId=(id,choice)=>hasLiveries(id)?id+'-'+validLivery(id,choice):id;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
// Old pins refer to different surfaces. Keep them in the export without
// projecting them onto the new bodies or changing the archived review.
function previousReview() {
  let previousRound;
  for(const [version,revision] of [[1,1],[2,5],[3,6],[4,7],[5,8],[6,9],[7,10],[8,11]]) {
    const review=read('apex-showroom-review-v'+version);
    const picks=read('apex-showroom-picks-v'+version);
    if(review || picks) previousRound={...review,picks,revision,previousRound};
  }
  return previousRound;
}
export function readReview() {
  const current=read(key);
  const v8=current ? null : read('apex-showroom-review-v8');
  const stored=current ?? v8 ?? read('apex-showroom-review-v7');
  const notes=Array.isArray(stored?.notes) ? stored.notes.filter(n =>
    n && Object.hasOwn(lineup,n.car) && typeof n.text==='string' && typeof n.part==='string') : [];
  if(current) return {notes,drafts:{...current.drafts}};

  // Before v9, index 0 was the race model. The F2 body changed between v7 and v8.
  const keep=id=>v8 || id!=='formB';
  const drafts={};
  for(const id of Object.keys(lineup)) {
    if(!keep(id)) continue;
    const old=id+'-0', draft=stored?.drafts?.[old];
    if(draft) drafts[draftId(id)]=hasLiveries(id)?{...draft,livery:validLivery(id)}:draft;
    for(const i of finishes[id]?.options.keys() ?? []) {
      const paintDraft=stored?.drafts?.[old+'-'+i];
      if(paintDraft) drafts[draftId(id,i)]=paintDraft;
    }
  }
  return {notes:notes.filter(n=>n.index===0 && keep(n.car)).map(({index,...note})=>note),drafts};
}
export function writeReview({notes,drafts}) {
  try {
    localStorage.setItem(key,JSON.stringify({notes,drafts}));
    return true;
  } catch { return false; }
}

export function report({notes,drafts}) {
  const cars=[], lines=['KERBSTONE GP  /  Showroom review'];
  for(const [id,car] of Object.entries(lineup)) {
    const comments=notes.filter(n=>n.car===id);
    const paint=hasLiveries(id);
    const livery=paint?readLivery(id):undefined;
    const draft=paint?undefined:drafts[draftId(id)];
    const paintDrafts=finishes[id]?.options.map((_,i)=>drafts[draftId(id,i)]).filter(d=>d?.text?.trim());
    cars.push({id,name:car.name,livery,comments,draft:draft?.text?.trim()?draft:undefined,paintDrafts});
    lines.push('',car.className+' · '+car.name);
    if(paint) lines.push('In game · '+paintName(livery,id));
    for(const note of comments) {
      const view=note.camera ? ' ('+(note.camera.view || 'custom view')+')' : '';
      const pin=note.pin ? ' [pin '+note.pin.join(', ')+']' : '';
      const finish=paint?' · '+paintName(validLivery(id,note.livery),id):'';
      lines.push('  '+note.type+' · '+note.part+finish+view+pin+' — '+note.text);
    }
    if(draft?.text?.trim()) lines.push('  Draft · '+draft.part+' — '+draft.text);
    for(const item of paintDrafts || []) lines.push('  Draft · '+item.part+' · '+paintName(item.livery,id)+' — '+item.text);
  }
  return { summary:lines.join('\n'), json:{ revision, created:new Date().toISOString(), cars, previousRound:previousReview() } };
}
