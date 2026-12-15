import { finishes, validLivery, readLivery } from '../src/render/designs/studies/catalog.js';
import { CURRENT, PREVIOUS, lineup, versions, versionDetail, hasLiveries } from './catalog.js';

export const revision=11;
const key='apex-showroom-review-v8';
export const designName=(id,i)=>lineup[id].name+' · '+versions[i]+(i===PREVIOUS?' · '+versionDetail(id,i):'');
export const paintName=(i,id='falke')=>'Livery '+(i+1)+' · '+finishes[id].options[validLivery(id,i)][0];
export const draftId=(id,i,choice)=>id+'-'+i+(hasLiveries(id,i)?'-'+validLivery(id,choice):'');

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
// Old pins refer to different surfaces. Keep them in the export without
// projecting them onto the new bodies or changing the archived review.
function previousReview() {
  let previousRound;
  for(const [version,revision] of [[1,1],[2,5],[3,6],[4,7],[5,8],[6,9],[7,10]]) {
    const review=read('apex-showroom-review-v'+version);
    const picks=read('apex-showroom-picks-v'+version);
    if(review || picks) previousRound={...review,picks,revision,previousRound};
  }
  return previousRound;
}
export function readReview() {
  // A changed body invalidates only its own surface coordinates. Preserve
  // the original notes and pins in the prior round of the JSON export.
  const current=read(key);
  const stored=current ?? read('apex-showroom-review-v7');
  const notes=Array.isArray(stored?.notes) ? stored.notes.filter(n =>
    n && Object.hasOwn(lineup,n.car) && (n.index===CURRENT || n.index===PREVIOUS)
      && typeof n.text==='string' && typeof n.part==='string') : [];
  const drafts={...stored?.drafts};
  // Preserve the single current-model draft from before each finish picker.
  for(const id of ['volante','proto2','marlow','ashford']) {
    const old=id+'-'+CURRENT, target=draftId(id,CURRENT,validLivery(id));
    if(drafts[old] && !drafts[target]) {
      drafts[target]={...drafts[old],livery:validLivery(id)};
      delete drafts[old];
    }
  }
  if(!current && stored) {
    delete drafts[draftId('formB',CURRENT)];
    return {notes:notes.filter(n=>n.car!=='formB' || n.index!==CURRENT),drafts};
  }
  return {notes,drafts};
}
export function writeReview({notes,drafts}) {
  try {
    localStorage.setItem(key,JSON.stringify({notes,drafts}));
    return true;
  } catch { return false; }
}

export function report({notes,drafts}) {
  const cars=[], lines=['APEX GP  /  Showroom review'];
  for(const [id,car] of Object.entries(lineup)) {
    const designs=versions.slice(0,car.date?2:1).map((name,index)=>{
      const comments=notes.filter(n=>n.car===id && n.index===index);
      const paint=hasLiveries(id,index);
      const draft=drafts[draftId(id,index)];
      const paintDrafts=paint?finishes[id].options.map((_,i)=>drafts[draftId(id,index,i)]).filter(d=>d?.text?.trim()):undefined;
      return { index, name, inGame:index===CURRENT, model:index===CURRENT?car.name:car.previousName,
        date:index===PREVIOUS?car.date:undefined, livery:paint?readLivery(id):undefined,
        comments, draft:!paint && draft?.text?.trim()?draft:undefined, paintDrafts };
    });
    cars.push({id,name:car.name,designs});
    const results=designs.filter(d=>d.inGame || d.comments.length || d.draft || d.paintDrafts?.length);
    lines.push('',car.name);
    for(const d of results) {
      const paint=hasLiveries(id,d.index);
      lines.push(d.name+' · '+versionDetail(id,d.index)+(paint?' · '+paintName(d.livery,id):''));
      for(const note of d.comments) {
        const view=note.camera ? ' ('+(note.camera.view || 'custom view')+')' : '';
        const pin=note.pin ? ' [pin '+note.pin.join(', ')+']' : '';
        const finish=paint?' · '+paintName(validLivery(id,note.livery),id):'';
        lines.push('  '+note.type+' · '+note.part+finish+view+pin+' — '+note.text);
      }
      if(d.draft) lines.push('  Draft · '+d.draft.part+' — '+d.draft.text);
      for(const draft of d.paintDrafts || []) lines.push('  Draft · '+draft.part+' · '+paintName(validLivery(id,draft.livery),id)+' — '+draft.text);
    }
  }
  return { summary:lines.join('\n'), json:{ revision, created:new Date().toISOString(), cars, previousRound:previousReview() } };
}
