import { carParams, vehicleSlug } from '../src/sim/vehicles.js';
import { finishes, defaultLivery, liveries, validLivery, readLivery, saveLivery } from '../src/render/designs/studies/catalog.js';
import { CURRENT, PREVIOUS, lineup, versions, versionDetail, hasLiveries, previewName, parseSelection } from './catalog.js';
import { controls } from './controls.js';
import { icon } from './icons.js';
import { revision, designName, draftId, paintName, readReview, writeReview, report } from './review.js';

const $ = id => document.getElementById(id);
const el = (tag, text) => Object.assign(document.createElement(tag),{ textContent:text });
const pressed = (btn,state)=>btn.setAttribute('aria-pressed',state);
for(const target of document.querySelectorAll('[data-icon]')) target.outerHTML=icon(target.dataset.icon);

const query=new URLSearchParams(location.search);
const review=readReview();
let {id,index,comparing,livery}=parseSelection(query);
let raceLivery=readLivery(id);
let neutral=false, all=false, editing=null, type='Note';
const preview=(car,i)=>'./previews/'+previewName(car,i,livery)+'.webp?v=33';
const draftKey=()=>draftId(id,index,livery);
const visibleVersions=()=>comparing?[index,1-index]:[index];
let toastTimer;
function toast(text) {
  $('status').textContent=text;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('status').textContent='',3200);
}
function save() {
  const saved=writeReview(review);
  $('storage').textContent=saved?'Saved in this browser':'Temporary session only';
  if(!saved) toast('Storage is unavailable. Export this review before leaving.');
  return saved;
}

let studio, camera, pin=null, pinning=false;
try {
  // Keep the car picker and feedback available if a renderer dependency fails to load.
  const {Studio,views}=await import('./studio.js');
  studio=new Studio($('canvas'));
  camera=controls(studio,(view,spinning)=>{
    for(const btn of $('views').querySelectorAll('button')) pressed(btn,btn.dataset.view===view);
    document.body.classList.toggle('onboard',studio.onboard);
    const parts=$('partView');
    parts.value=studio.focus || '';
    parts.parentElement.classList.toggle('active',!!studio.focus);
    $('detailName').textContent=studio.focus?parts.selectedOptions[0]?.label:'Close-ups';
    $('gesture').textContent=studio.onboard?'Drag to look around':'Drag to orbit';
    $('spin').disabled=studio.onboard;
    const url=new URL(location.href);
    if(view && view!=='angle') url.searchParams.set('view',view); else url.searchParams.delete('view');
    if(url.href!==location.href) history.replaceState(null,'',url);
    pressed($('spin'),spinning);
    $('spin').innerHTML=icon(spinning?'pause':'rotate');
  });
  $('partView').onchange=e=>camera.preset(e.target.value || 'angle');
  camera.preset(Object.hasOwn(views,query.get('view'))?query.get('view'):'angle');
} catch (error) {
  console.warn('Could not start the 3D showroom',error);
  studio=null;
  $('pin').hidden=true;
  $('canvas').hidden=true; $('fallback').hidden=false;
  document.body.classList.add('fallback');
  toast('3D is unavailable. Showing static previews.');
}

function display() {
  const indices=visibleVersions();
  if(studio) {
    studio.load(id,indices,neutral,livery);
    camera.redraw();
  } else {
    $('fallback').replaceChildren(...indices.map(i=>{
      const image=new Image(); image.alt=designName(id,i); image.src=preview(id,i);
      return image;
    }));
  }
}

const cards=versions.map((name,i)=>{
  const btn=el('button','');
  btn.className='card';
  btn.innerHTML='<img alt="" draggable="false"><span><b>'+name+'</b><small></small></span>';
  btn.onclick=()=>select(id,i);
  $('cards').append(btn);
  return btn;
});
function renderCards() {
  for(const [i,btn] of swatches.entries()) {
    if(!finishes[id]) break;
    const [,paint,trim,accent]=finishes[id].options[i];
    btn.style.setProperty('--paint',paint);
    btn.style.setProperty('--trim',trim);
    btn.style.setProperty('--accent',accent);
    pressed(btn,livery===i);
    btn.classList.toggle('in-game',raceLivery===i);
    btn.title=paintName(i,id)+(i===defaultLivery(id)?' (base)':'')+(raceLivery===i?', in game':'');
    btn.setAttribute('aria-label',btn.title);
  }
  for(const [i,btn] of cards.entries()) {
    btn.hidden=i===PREVIOUS && !lineup[id].date;
    if(btn.hidden) continue;
    const detail=versionDetail(id,i);
    const target=preview(id,i);
    const img=btn.querySelector('img');
    if(img.getAttribute('src')!==target) img.src=target;
    btn.querySelector('small').textContent=detail;
    btn.title=designName(id,i)+' ('+(i+1)+')';
    pressed(btn,i===index);
  }
  const installed=livery===raceLivery;
  $('pick').disabled=installed;
  $('pick').innerHTML=icon(installed?'check':'flag')+(installed?'In game':'Use livery');
  $('pick').title=installed?'Selected for races':'Use this livery in races. Custom colors take priority.';
  const count=review.notes.filter(n=>n.car===id && n.index===index).length;
  $('count').textContent=count; $('count').hidden=!count;
}

function comparison() {
  document.body.classList.toggle('comparing',comparing);
  $('compare').hidden=!lineup[id].date;
  pressed($('compare'),comparing);
  $('compare').querySelector('span').textContent=comparing?'Exit compare':'Compare';
  $('pairs').hidden=!comparing;
  if(comparing) $('pairs').replaceChildren(...visibleVersions().map(i=>{
    const detail=id==='falke' ? (i===CURRENT?'911 RSR':'911 GT3 R') : versionDetail(id,i);
    return el('span',versions[i]+' · '+detail);
  }));
}

const swatches=liveries.map((_,i)=>{
  const btn=el('button','');
  btn.onclick=()=>{
    if(neutral) {
      neutral=false; pressed($('clay'),false);
      if(i===livery) display();
    }
    select(id,CURRENT,i);
  };
  $('liveries').append(btn);
  return btn;
});

function render() {
  const car=lineup[id];
  const parts=$('partView');
  for (const option of parts.querySelectorAll('[data-formula]')) {
    option.label=car.family==='formula'?option.dataset.formula:option.textContent;
  }
  if(studio?.focus) $('detailName').textContent=parts.selectedOptions[0].label;
  const paint=hasLiveries(id,index);
  const name=index===PREVIOUS && !comparing?car.previousName:car.name;
  $('back').href='../?vehicle='+vehicleSlug(id);
  $('title').textContent=name;
  $('title').parentElement.className='title'+(name.length>20?' long wide':name.length>10?' long':'');
  $('designId').textContent=car.family==='gt'?'GT':car.family==='formula'?'Open wheel':'Prototype';
  $('name').textContent=index===CURRENT?'Current':versionDetail(id,index);
  $('paint').hidden=!paint;
  $('liveryName').textContent=finishes[id]?.options[livery][0] ?? '';
  $('specs').hidden=paint;
  const params=index===PREVIOUS && car.predecessor ? {mass:1030,L:3.14,gears:7} : carParams(id);
  $('mass').textContent=params.mass.toLocaleString('en-US')+' kg';
  $('wheelbase').textContent=params.L.toFixed(2)+' m';
  $('gears').textContent=params.gears.length ?? params.gears;
  $('for').textContent=designName(id,index)+(paint?' · '+paintName(livery,id):'');
  for(const btn of $('cars').children) pressed(btn,btn.dataset.car===id);
  // Keep one canonical URL, including when arriving from a retired review.
  const url=new URL(location.href);
  const view=url.searchParams.get('view');
  url.search='?car='+vehicleSlug(id);
  if(index===PREVIOUS) url.searchParams.set('version','previous');
  if(finishes[id] && (paint || comparing)) url.searchParams.set('livery',livery+1);
  if(comparing) url.searchParams.set('compare','1');
  if(view) url.searchParams.set('view',view);
  history.replaceState(null,'',url);
  document.title=name+' · '+(comparing?'Comparison':versions[index])+' — Apex GP Showroom';
  comparison(); renderCards(); renderNotes(); display();
}
function select(car,i,choice) {
  if(!lineup[car].date && i!==CURRENT) return;
  if(!lineup[car].date) comparing=false;
  if(id!==car) raceLivery=readLivery(car);
  choice??=id===car?livery:raceLivery;
  if(pinning) placePin(false);
  if(id===car && i===index && choice===livery) return;
  id=car; index=i; livery=choice;
  loadDraft();
  render();
  $('cars').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'});
}
for(const [car,data] of Object.entries(lineup)) {
  const btn=el('button',data.tab);
  btn.dataset.car=car;
  btn.title=data.name;
  btn.onclick=()=>{ if(id!==car) select(car,CURRENT); };
  $('cars').append(btn);
}
$('pick').onclick=()=>{
  if(!saveLivery(livery,id)) return toast('Could not save this livery. Browser storage is unavailable.');
  raceLivery=livery;
  renderCards();
  toast('Livery saved for races. Custom colors take priority.');
};
$('compare').onclick=()=>{ if(lineup[id].date) { comparing=!comparing; render(); } };
$('views').onclick=e=>{ if(e.target.dataset.view) camera.preset(e.target.dataset.view); };
$('in').onclick=()=>camera.zoom(1.2);
$('out').onclick=()=>camera.zoom(1/1.2);
$('reset').onclick=()=>camera.reset();
$('spin').onclick=()=>camera.toggle();
$('clay').onclick=()=>{
  neutral=!neutral;
  pressed($('clay'),neutral); display();
  toast(neutral?'Neutral paint · Compare the bodywork':'Livery restored');
};
function expand() {
  const on=document.body.classList.toggle('expanded');
  pressed($('expand'),on);
  $('expand').innerHTML=icon(on?'shrink':'expand');
  $('expand').title=on?'Exit expanded viewer':'Expand viewer';
  $('expand').setAttribute('aria-label',$('expand').title);
}
$('expand').onclick=expand;

function showPin(value) {
  pin=value || null;
  studio?.mark($('panel').hidden ? null : pin,$('point'));
  $('pin').innerHTML=icon('pin')+(pin?'Remove pin':'Pin on car');
}
function placePin(start) {
  pinning=start;
  document.body.classList.toggle('pinning',start);
  $('pinInstruction').hidden=!start;
  $('pinInstruction').querySelector('span').textContent='Select a point on the '+versions[index].toLowerCase()+' model.';
  if(start) {
    camera.spin(false);
    if(innerWidth<=1140) panel(false);
  } else panel(true);
}
$('pin').onclick=()=>{
  if(pin) { showPin(null); storeDraft(); }
  else placePin(true);
};
$('stopPin').onclick=()=>placePin(false);
$('canvas').addEventListener('click',e=>{
  if(!pinning) return;
  const position=studio.pointAt(e.clientX,e.clientY);
  if(!position) {
    $('pinInstruction').querySelector('span').textContent='Choose a spot on the '+versions[index].toLowerCase()+' model.';
    return;
  }
  placePin(false); showPin(position); storeDraft();
  $('comment').focus();
});

function panel(open) {
  document.body.classList.toggle('review',open);
  $('panel').hidden=!open; $('feedback').setAttribute('aria-expanded',open);
  if(open) {
    camera?.spin(false); renderNotes(); $('panel').scrollTop=0;
    studio?.mark(pin,$('point'));
  } else {
    studio?.mark(null,$('point'));
    $('feedback').focus({preventScroll:true});
  }
}
$('feedback').onclick=()=>panel($('panel').hidden);
$('close').onclick=()=>panel(false);
function chooseType(value) {
  type=value;
  for(const btn of document.querySelectorAll('.reactions button')) pressed(btn,btn.dataset.type===type);
}
for(const btn of document.querySelectorAll('.reactions button')) {
  btn.onclick=()=>{ chooseType(btn.dataset.type); storeDraft(); };
}
function formValue() {
  const data={type,part:$('part').value,text:$('comment').value,pin};
  if(hasLiveries(id,index)) data.livery=livery;
  return data;
}
function storeDraft() {
  $('submit').disabled=!$('comment').value.trim();
  if(editing) return;
  review.drafts[draftKey()]=formValue();
  save();
}
function loadDraft(note) {
  editing=note || null;
  const draft=note || review.drafts[draftKey()];
  showPin(draft?.pin);
  chooseType(draft?.type || 'Note');
  $('part').value=draft?.part || 'Overall shape';
  $('comment').value=draft?.text || '';
  $('submit').textContent=editing?'Save changes':'Add comment';
  $('submit').disabled=!$('comment').value.trim();
  $('cancel').hidden=!editing;
}
$('cancel').onclick=()=>loadDraft();
$('comment').oninput=storeDraft;
$('part').onchange=storeDraft;
$('form').onsubmit=e=>{
  e.preventDefault();
  const data=formValue(); data.text=data.text.trim();
  if(!data.text) return;
  if(editing) {
    if(pin!==editing.pin) editing.camera=camera?.capture();
    Object.assign(editing,data);
  }
  else {
    review.notes.unshift({...data,car:id,index,revision,created:new Date().toISOString(),camera:camera?.capture()});
    delete review.drafts[draftKey()];
  }
  save(); loadDraft(); renderCards(); renderNotes();
};
$('all').onclick=()=>{ all=!all; renderNotes(); };
function renderNotes() {
  const list=review.notes.filter(n=>all || (n.car===id && n.index===index));
  $('noteTitle').textContent=(all?'All comments':'Comments')+' ('+list.length+')';
  pressed($('all'),all); $('all').textContent=all?'This version':'View all';
  $('notes').replaceChildren();
  if(!list.length) $('notes').append(el('p',all?'No comments yet.':'No comments on this version yet.'));
  $('notes').querySelector('p')?.classList.add('empty');
  for(const n of list) {
    const row=el('article',''); row.dataset.type=n.type;
    if(all) row.append(el('small',designName(n.car,n.index)+' · '),el('br',''));
    const paint=hasLiveries(n.car,n.index)?validLivery(n.car,n.livery):null;
    if(paint!=null) row.append(el('small',paintName(paint,n.car)),el('br',''));
    row.append(el('b',n.type+'  ·  '+n.part),el('p',n.text));
    const visit=el('button',''), edit=el('button','Edit'), remove=el('button','Delete');
    visit.innerHTML=icon(n.pin?'pin':'camera')+(n.pin?'View pin':'View'); remove.className='remove';
    visit.onclick=()=>{
      select(n.car,n.index,paint??livery); camera?.restore(n.camera);
      if(innerWidth<=1140) panel(false);
      studio?.mark(n.pin,$('point'));
    };
    edit.onclick=()=>{
      select(n.car,n.index,paint??livery); camera?.restore(n.camera); loadDraft(n);
      $('panel').scrollTop=0; $('comment').focus();
    };
    remove.onclick=()=>{
      if(remove.textContent==='Delete') {
        remove.textContent='Confirm delete';
        setTimeout(()=>remove.textContent='Delete',3500);
        return;
      }
      if(editing===n) loadDraft();
      review.notes.splice(review.notes.indexOf(n),1); save(); renderNotes(); renderCards();
    };
    const actions=el('div',''); actions.append(visit,edit,remove);
    row.append(actions); $('notes').append(row);
  }
}
function share() {
  $('summary').textContent=report(review).summary;
  $('copy').innerHTML=icon('copy')+'Copy summary';
  $('share').showModal();
}
$('export').onclick=share; $('save').onclick=share;
$('dismiss').onclick=()=>$('share').close();
$('copy').onclick=async()=>{
  try {
    await navigator.clipboard.writeText($('summary').textContent);
    $('copy').innerHTML=icon('check')+'Copied';
  } catch {
    const range=document.createRange(); range.selectNodeContents($('summary'));
    const selection=getSelection(); selection.removeAllRanges(); selection.addRange(range);
    $('copy').textContent='Press Ctrl or ⌘ + C';
  }
};
$('download').onclick=()=>{
  const blob=new Blob([JSON.stringify(report(review).json,null,2)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='apex-gp-showroom.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented || $('share').open || e.metaKey || e.ctrlKey || e.altKey) return;
  if(e.key==='Escape') {
    if(pinning) placePin(false);
    else if(!$('panel').hidden) panel(false);
    else if(document.body.classList.contains('expanded')) expand();
    else if(comparing) $('compare').click();
  } else if(!['TEXTAREA','SELECT','INPUT'].includes(e.target.tagName) && /^[12]$/.test(e.key)) {
    select(id,Number(e.key)-1);
  }
});
loadDraft(); render();
$('cars').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'center'});
