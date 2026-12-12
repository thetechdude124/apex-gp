import { STUDIES as CARS } from '../src/render/designs/studies/catalog.js';
import { controls } from './controls.js';
import { icon } from './icons.js';
import { revision, designName, readReview, writeReview, report } from './review.js';

const $ = id => document.getElementById(id);
const el = (tag, text) => Object.assign(document.createElement(tag),{ textContent:text });
const pressed = (btn,state)=>btn.setAttribute('aria-pressed',state);
for(const target of document.querySelectorAll('[data-icon]')) target.outerHTML=icon(target.dataset.icon);

const query=new URLSearchParams(location.search);
const review=readReview();
let id=Object.hasOwn(CARS,query.get('car')) ? query.get('car') : 'porsche';
const option=n=>[1,2,3,4].includes(Number(n))?Number(n)-1:null;
const initial=car=>review.picks[car] ?? review.favorites[car] ?? CARS[car].preferred;
const archived=(query.has('round') && Number(query.get('round'))!==revision)
  || (query.has('car') && query.get('car')!==id);
let index=archived ? initial(id) : option(query.get('design')) ?? initial(id);
let other=archived ? null : option(query.get('compare')), neutral=false, all=false, editing=null, type='Note';
if(other===index) other=null;
const preview=(car,i)=>'./previews/'+car+'-'+(i+1)+'.webp?round='+revision;
const draftKey=()=>id+'-'+index;
const active=()=>CARS[id].options[index];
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
    $('gesture').textContent=studio.onboard?'Drag to look around':'Drag to orbit';
    $('spin').disabled=studio.onboard;
    const url=new URL(location.href);
    if(view && view!=='angle') url.searchParams.set('view',view); else url.searchParams.delete('view');
    if(url.href!==location.href) history.replaceState(null,'',url);
    pressed($('spin'),spinning);
    $('spin').innerHTML=icon(spinning?'pause':'rotate');
  });
  camera.preset(Object.hasOwn(views,query.get('view'))?query.get('view'):'angle');
} catch (error) {
  console.warn('Could not start the 3D showroom',error);
  studio=null;
  $('pin').hidden=true;
  $('canvas').hidden=true; $('fallback').hidden=false;
  document.body.classList.add('fallback');
  toast('3D is unavailable. Showing static renders of each design.');
}

function display() {
  const indices=other==null ? [index] : [index,other];
  if(studio) {
    studio.load(id,indices,neutral);
    camera.redraw();
  } else {
    $('fallback').replaceChildren(...indices.map(i=>{
      const image=new Image(); image.alt=designName(id,i); image.src=preview(id,i);
      return image;
    }));
  }
}

function renderCards() {
  const count=i=>review.notes.filter(n=>n.car===id && i===n.index).length;
  $('cards').replaceChildren(...CARS[id].options.map(([name],i)=>{
    const card=el('div','');
    card.className='card'+(index===i?' current':'')+(other===i?' other':'');
    const choose=el('button',''); choose.className='choose';
    const n=count(i), picked=review.picks[id]===i;
    choose.setAttribute('aria-label',name+(picked?', used in game':''));
    pressed(choose,index===i);
    choose.innerHTML=`<span class="card-title">${name}
      ${picked?icon('flag'):''}${n?`<span class="total">${icon('message')} ${n}</span>`:''}</span>
      <img alt="" draggable="false" src="${preview(id,i)}">`;
    choose.onclick=()=>select(id,i);
    const star=el('button','');
    star.className='star'; star.innerHTML=icon('star');
    const favorite=review.favorites[id]===i;
    star.title=(favorite?'Remove favorite':'Mark as favorite')+' · '+name;
    pressed(star,favorite);
    star.setAttribute('aria-label',star.title);
    star.onclick=()=>{
      if(favorite) delete review.favorites[id]; else review.favorites[id]=i;
      if(save()) toast(favorite?'Favorite cleared':name+' is your favorite for '+CARS[id].name);
      renderCards();
      $('cards').children[i].querySelector('.star').focus({preventScroll:true});
    };
    card.append(choose,star);
    return card;
  }));
  const picked=review.picks[id]===index;
  pressed($('pick'),picked);
  $('pick').title=picked?'Restore the approved Round 5 model':'Try this design in this browser. Clear it to return to Round 5.';
  $('pick').innerHTML=icon(picked?'check':'flag')+'<span>'+(picked?'In game · Clear':'Use in game')+'</span>';
  $('count').textContent=count(index); $('count').hidden=!count(index);
}

function comparison() {
  document.body.classList.toggle('comparing',other!=null);
  pressed($('compare'),other!=null);
  $('compare').querySelector('span').textContent=other!=null?'Exit compare':'Compare';
  $('pairs').hidden=other==null;
  if(other==null) return;
  $('pairs').replaceChildren(...[index,other].map((current,j)=>{
    const selectBox=document.createElement('select');
    selectBox.setAttribute('aria-label',j?'Comparison design':'Design for feedback');
    CARS[id].options.forEach(([name],i)=>selectBox.add(new Option(name,i,false,i===current)));
    selectBox.onchange=()=>{
      const i=Number(selectBox.value);
      if(!j || i===index) select(id,j?other:i);
      else { other=i; render(); }
    };
    return selectBox;
  }));
}

function render() {
  const car=CARS[id];
  $('back').href='../?vehicle='+id;
  $('title').textContent=car.name;
  $('title').parentElement.className='title'+(car.name.length>20?' long wide':car.name.length>10?' long':'');
  $('designId').textContent='Round '+revision;
  $('name').textContent=active()[0];
  $('feature').textContent=active()[4];
  $('for').textContent=designName(id,index);
  for(const btn of $('cars').children) pressed(btn,btn.dataset.car===id);
  const url=new URL(location.href);
  url.searchParams.set('round',revision); url.searchParams.set('car',id); url.searchParams.set('design',index+1);
  if(other!=null) url.searchParams.set('compare',other+1); else url.searchParams.delete('compare');
  history.replaceState(null,'',url);
  document.title=designName(id,index)+' — Apex GP Showroom';
  comparison(); renderCards(); renderNotes(); display();
}
function select(car,i) {
  if(pinning) placePin(false);
  if(id===car && i===index) return;
  const usingKeyboard=$('cards').contains(document.activeElement);
  if(other===i) other=index!==i ? index : (i+1)%4;
  id=car; index=i;
  loadDraft();
  render();
  const tab=$('cars').querySelector('[aria-pressed=true]');
  if(tab.offsetLeft<$('cars').scrollLeft || tab.getBoundingClientRect().right>innerWidth-8)
    tab.scrollIntoView({block:'nearest',inline:'center'});
  if(usingKeyboard) $('cards').children[i].firstElementChild.focus({preventScroll:true});
}
for(const [car,data] of Object.entries(CARS)) {
  const btn=el('button',data.tab);
  btn.dataset.car=car;
  btn.title=data.name;
  btn.onclick=()=>{ if(id!==car) select(car,initial(car)); };
  $('cars').append(btn);
}
$('pick').onclick=()=>{
  const remove=review.picks[id]===index;
  if(remove) delete review.picks[id]; else review.picks[id]=index;
  if(save()) toast(remove?'Approved Round 5 model restored':active()[0]+' selected for '+CARS[id].tab+'. Races use team colors.');
  renderCards();
};
$('compare').onclick=()=>{
  const favorite=review.favorites[id];
  other=other!=null ? null : favorite!=null && favorite!==index ? favorite : (index===0?1:0);
  render();
};
$('views').onclick=e=>{ if(e.target.dataset.view) camera.preset(e.target.dataset.view); };
$('in').onclick=()=>camera.zoom(1.2);
$('out').onclick=()=>camera.zoom(1/1.2);
$('reset').onclick=()=>camera.reset();
$('spin').onclick=()=>camera.toggle();
$('clay').onclick=()=>{
  neutral=!neutral;
  pressed($('clay'),neutral); display();
  toast(neutral?'Neutral paint · Compare the bodywork':'Design colors restored');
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
  $('pinInstruction').querySelector('span').textContent='Select a point on '+active()[0];
  if(start) {
    camera.spin(false);
    if(innerWidth<=1090) panel(false);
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
    $('pinInstruction').querySelector('span').textContent='Choose a spot on the '+active()[0]+' body or wheels.';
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
  return {type,part:$('part').value,text:$('comment').value,pin};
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
  pressed($('all'),all); $('all').textContent=all?'This design':'View all';
  $('notes').replaceChildren();
  if(!list.length) $('notes').append(el('p',all?'No comments yet.':'No comments on this design yet.'));
  $('notes').querySelector('p')?.classList.add('empty');
  for(const n of list) {
    const row=el('article',''); row.dataset.type=n.type;
    if(all) row.append(el('small',designName(n.car,n.index)+' · '),el('br',''));
    row.append(el('b',n.type+'  ·  '+n.part),el('p',n.text));
    const visit=el('button',''), edit=el('button','Edit'), remove=el('button','Delete');
    visit.innerHTML=icon(n.pin?'pin':'camera')+(n.pin?'View pin':'View'); remove.className='remove';
    visit.onclick=()=>{
      select(n.car,n.index); camera?.restore(n.camera);
      if(innerWidth<=1090) panel(false);
      studio?.mark(n.pin,$('point'));
    };
    edit.onclick=()=>{
      select(n.car,n.index); camera?.restore(n.camera); loadDraft(n);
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
  a.download='apex-gp-showroom-round-'+revision+'.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented || $('share').open || e.metaKey || e.ctrlKey || e.altKey) return;
  if(e.key==='Escape') {
    if(pinning) placePin(false);
    else if(!$('panel').hidden) panel(false);
    else if(document.body.classList.contains('expanded')) expand();
    else if(other!=null) $('compare').click();
  } else if(!['TEXTAREA','SELECT','INPUT'].includes(e.target.tagName) && /^[1-4]$/.test(e.key)) {
    select(id,Number(e.key)-1);
  }
});
loadDraft(); render();
$('cars').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'center'});
