import { carParams, vehicleSlug } from '../src/sim/vehicles.js';
import { finishes, defaultLivery, liveries, validLivery, readLivery, saveLivery } from '../src/render/designs/studies/catalog.js';
import { cfg } from '../src/options.js';
import { hasLiveries, previewUrl } from '../src/render/designs/catalog.js';
import { lineup, parseSelection } from './catalog.js';
import { controls } from './controls.js';
import { icon } from './icons.js';
import { revision, draftId, paintName, readReview, writeReview, report } from './review.js';

const $ = id => document.getElementById(id);
const el = (tag, text) => Object.assign(document.createElement(tag),{ textContent:text });
const pressed = (btn,state)=>btn.setAttribute('aria-pressed',state);
for(const target of document.querySelectorAll('[data-icon]')) target.outerHTML=icon(target.dataset.icon);

const query=new URLSearchParams(location.search);
const review=readReview();
let {id,livery}=parseSelection(query);
let raceLivery=readLivery(id);
let neutral=false, all=false, editing=null, type='Note';
const draftKey=()=>draftId(id,livery);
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
  if(studio) {
    studio.load(id,neutral,livery);
    camera.redraw();
  } else {
    $('fallback').alt=lineup[id].name;
    $('fallback').src=previewUrl(id,livery);
  }
}

function renderOptions() {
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
  const installed=livery===raceLivery && cfg.get('livery')==='showroom';
  $('pick').disabled=installed;
  $('pick').innerHTML=icon(installed?'check':'flag')+(installed?'In game':'Use livery');
  $('pick').title=installed?'Selected for races':'Race in this livery instead of your team\'s colors.';
  const count=review.notes.filter(n=>n.car===id).length;
  $('count').textContent=count; $('count').hidden=!count;
}

const swatches=liveries.map((_,i)=>{
  const btn=el('button','');
  btn.onclick=()=>{
    if(neutral) {
      neutral=false; pressed($('clay'),false);
      if(i===livery) display();
    }
    select(id,i);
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
  const paint=hasLiveries(id);
  $('back').href='../?vehicle='+vehicleSlug(id);
  $('title').textContent=car.name;
  $('title').parentElement.classList.toggle('wide',car.name.length>20);
  $('carClass').textContent=car.className;
  $('category').textContent=car.family==='gt'?'Grand touring':car.family==='formula'?'Open wheel':'Prototype';
  $('paint').hidden=!paint;
  $('liveryName').textContent=finishes[id]?.options[livery][0] ?? '';
  $('specs').hidden=paint;
  const params=carParams(id);
  $('mass').textContent=params.mass.toLocaleString('en-US')+' kg';
  $('wheelbase').textContent=params.L.toFixed(2)+' m';
  $('gears').textContent=params.gears.length;
  $('for').textContent=car.name+(paint?' · '+paintName(livery,id):'');
  for(const btn of $('cars').children) {
    const carId=btn.dataset.car, active=carId===id;
    pressed(btn,active);
    const src=previewUrl(carId,active?livery:readLivery(carId));
    const img=btn.querySelector('img');
    if(img.src!==src) img.src=src;
  }
  // Retired design and comparison links open the race car at the requested angle.
  const url=new URL(location.href);
  const view=url.searchParams.get('view');
  url.search='?car='+vehicleSlug(id);
  if(paint) url.searchParams.set('livery',livery+1);
  if(view) url.searchParams.set('view',view);
  history.replaceState(null,'',url);
  document.title=car.className+' · '+car.name+' — Kerbstone GP Showroom';
  renderOptions(); renderNotes(); display();
}
function select(car,choice) {
  if(id!==car) raceLivery=readLivery(car);
  choice??=id===car?livery:raceLivery;
  if(pinning) placePin(false);
  if(id===car && choice===livery) return;
  id=car; livery=choice;
  loadDraft();
  render();
  $('cars').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'});
}
for(const [car,data] of Object.entries(lineup)) {
  const btn=el('button',data.tab);
  const img=new Image();
  img.alt=''; img.draggable=false;
  btn.prepend(img);
  btn.dataset.car=car;
  btn.title=data.className+' · '+data.name;
  btn.setAttribute('aria-label',btn.title);
  btn.onclick=()=>select(car);
  $('cars').append(btn);
}
$('pick').onclick=()=>{
  if(!saveLivery(livery,id)) return toast('Could not save this livery. Browser storage is unavailable.');
  cfg.set('livery','showroom');
  raceLivery=livery;
  renderOptions();
  toast('Your car now races in this livery. Pick a team on the menu to go back to team colors.');
};
$('views').onclick=e=>{ if(e.target.dataset.view) camera.preset(e.target.dataset.view); };
$('in').onclick=()=>camera.zoom(1.2);
$('out').onclick=()=>camera.zoom(1/1.2);
$('reset').onclick=()=>camera.reset();
$('spin').onclick=()=>camera.toggle();
$('clay').onclick=()=>{
  neutral=!neutral;
  pressed($('clay'),neutral); display();
  toast(neutral?'Neutral paint':'Livery restored');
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
  $('pinInstruction').querySelector('span').textContent='Select a point on the car.';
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
    $('pinInstruction').querySelector('span').textContent='Choose a spot on the car.';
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
  if(hasLiveries(id)) data.livery=livery;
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
    review.notes.unshift({...data,car:id,revision,created:new Date().toISOString(),camera:camera?.capture()});
    delete review.drafts[draftKey()];
  }
  save(); loadDraft(); renderOptions(); renderNotes();
};
$('all').onclick=()=>{ all=!all; renderNotes(); };
function renderNotes() {
  const list=review.notes.filter(n=>all || n.car===id);
  $('noteTitle').textContent=(all?'All comments':'Comments')+' ('+list.length+')';
  pressed($('all'),all); $('all').textContent=all?'This car':'View all';
  $('notes').replaceChildren();
  if(!list.length) $('notes').append(el('p',all?'No comments yet.':'No comments on this car yet.'));
  $('notes').querySelector('p')?.classList.add('empty');
  for(const n of list) {
    const row=el('article',''); row.dataset.type=n.type;
    if(all) row.append(el('small',lineup[n.car].name),el('br',''));
    const paint=hasLiveries(n.car)?validLivery(n.car,n.livery):null;
    if(paint!=null) row.append(el('small',paintName(paint,n.car)),el('br',''));
    row.append(el('b',n.type+'  ·  '+n.part),el('p',n.text));
    const visit=el('button',''), edit=el('button','Edit'), remove=el('button','Delete');
    visit.innerHTML=icon(n.pin?'pin':'camera')+(n.pin?'View pin':'View'); remove.className='remove';
    visit.onclick=()=>{
      select(n.car,paint); camera?.restore(n.camera);
      if(innerWidth<=1140) panel(false);
      studio?.mark(n.pin,$('point'));
    };
    edit.onclick=()=>{
      select(n.car,paint); camera?.restore(n.camera); loadDraft(n);
      $('panel').scrollTop=0; $('comment').focus();
    };
    remove.onclick=()=>{
      if(remove.textContent==='Delete') {
        remove.textContent='Confirm delete';
        setTimeout(()=>remove.textContent='Delete',3500);
        return;
      }
      if(editing===n) loadDraft();
      review.notes.splice(review.notes.indexOf(n),1); save(); renderNotes(); renderOptions();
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
  a.download='kerbstone-showroom.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented || $('share').open || e.metaKey || e.ctrlKey || e.altKey) return;
  if(e.key==='Escape') {
    if(pinning) placePin(false);
    else if(!$('panel').hidden) panel(false);
    else if(document.body.classList.contains('expanded')) expand();
  }
});
loadDraft(); render();
$('cars').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'center'});
