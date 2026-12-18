import { VEHICLES, carParams, vehicleId, vehicleSlug } from '../src/sim/vehicles.js';
import { ROUNDS, RANKINGS, REFERENCES, CLOSED, PICK_KEY, readPicks, voiceFor } from '../src/sound/voices.js?v=56';
import { createRig, CAMS } from '../src/sound/rig.js?v=64';
import { createDrive } from './drive.js';

const $ = id => document.getElementById(id);
const cars = {
  formA: [VEHICLES.formA.name, '1.6 L turbo V6 hybrid'],
  formB: [VEHICLES.formB.name, '3.4 L Cadet V6  ·  Single turbo'],
  proto1: [VEHICLES.proto1.name, '5.5 L V8 hybrid  ·  7-speed sequential'],
  proto2: [VEHICLES.proto2.name, 'LMP2  ·  Rillstone Dart  ·  4.2 L V8  ·  Naturally aspirated  ·  6-speed sequential'],
  falke: [VEHICLES.falke.name, 'GT  ·  4.2 L flat-six  ·  Naturally aspirated'],
  marlow: [VEHICLES.marlow.name, 'GT  ·  4.0 L twin-turbo V8  ·  Flat-plane'],
  volante: [VEHICLES.volante.name, 'GT  ·  3.0 L twin-turbo V6'],
  mercedes: [VEHICLES.mercedes.name, 'GT  ·  6,208 cc V8  ·  Naturally aspirated  ·  Cross-plane'],
  ashford: [VEHICLES.ashford.name, 'GT  ·  4.0 L twin-turbo V8  ·  Cross-plane'],
};
const cameras = ['T-cam', 'Cockpit', 'Chase', 'Far chase', 'Trackside'];
const query = new URLSearchParams(location.search);
const requestedCar = vehicleId(query.get('car'));
const artwork = id => '../showroom/previews/' + id + '-current.webp?v=48';
const first = Object.hasOwn(cars, requestedCar) ? requestedCar : 'formA';
// Links shared before round two already contain a numbered option.
const legacyLink = query.has('opt') && !query.has('round');
const requested = Number(query.get('round'));
let round = legacyLink ? 1 : ROUNDS[requested] ? requested : 3;
let gearbox = 'mix';
let selected = 0;
const picks = readPicks();
const reviewKey = 'apex-sound-review';
let review;
try { review = JSON.parse(localStorage.getItem(reviewKey)); } catch { /* optional */ }
if (!review || typeof review !== 'object') review = {};
review.notes ||= {};
review.round2 ||= {};
review.round3 ||= {};
for (const group of [review.notes, review.round2, review.round3]) {
  if (group.hybrid && !group.proto1) group.proto1 = group.hybrid;
}
let carId, voice, rig, drive, params, ctx, volume, analyser;
let cam = CAMS[Number(query.get('cam'))] || CAMS[0];
let mode = [...$('modes').children].find(b => b.dataset.mode === query.get('mode'))?.dataset.mode || 'auto';
let playing = false, muted = false, generation = 0, lastTime = 0, position = -175;
let throttle = 0, brake = 0;
const pedals = { throttle: false, brake: false };
const number = new Intl.NumberFormat('en-US');
const icon = (el, name) => el.querySelector('use').setAttribute('href', '#' + name);

function message(text = '') {
  $('error').textContent = text;
  $('error').hidden = !text;
}
function persist(key, obj) {
  try { localStorage.setItem(key, JSON.stringify(obj)); }
  catch { message('Storage is unavailable. Your changes will only last until you close this page.'); }
}

$('tabs').innerHTML = Object.entries(cars).map(([id, [name]]) =>
  `<button data-car="${id}"><img src="${artwork(id)}" alt="">${name}</button>`).join('');
$('cams').innerHTML = cameras.map((name, i) => `<button data-cam="${i}">${name}</button>`).join('');

function profiles() { return ROUNDS[round][carId]; }
function previous() { return REFERENCES[round - 1]?.[carId] || []; }
function ranks(car = carId) {
  if (round === 1) return REFERENCES[1][car].map(v => v.id);
  return review['round' + round][car] || [null, null];
}
function rankingSummary() {
  const short = { formA: 'formA', formB: 'formB', proto1: 'proto1', proto2: 'proto2', falke: 'flk', marlow: 'mrw', volante: 'vol', ashford: 'ash', mercedes: 'tol' };
  return Object.keys(cars).map(car => {
    const keys = ranks(car).map(id => ROUNDS[round][car].findIndex(v => v.id === id) + 1 || '–');
    return short[car] + ': ' + (keys[1] && keys[1] !== '–' ? keys.join(', ') : keys[0] || '–');
  }).join('\n');
}

function render() {
  const ix = profiles().indexOf(voice), saved = picks[carId] === voice.id;
  const ref = previous().indexOf(voice);
  for (const btn of $('tabs').children) btn.setAttribute('aria-pressed', btn.dataset.car === carId);
  for (const btn of $('rounds').children) btn.setAttribute('aria-pressed', +btn.dataset.round === round);
  for (const [i, btn] of [...$('list').children].entries()) {
    const option = profiles()[i], picked = option.id === picks[carId];
    btn.setAttribute('aria-pressed', ix === i);
    btn.classList.toggle('saved', picked);
    btn.title = picked ? 'Saved for this car in the game' : '';
    const place = ranks().indexOf(option.id);
    btn.querySelector('[data-place]').textContent = ['1st', '2nd'][place] || '';
  }
  for (const [i, btn] of [...$('references').children].entries()) {
    btn.setAttribute('aria-pressed', ref === i);
    btn.classList.toggle('saved', previous()[i].id === picks[carId]);
  }
  $('rank').hidden = round === 1;
  for (const btn of $('rank').children) {
    btn.disabled = ix < 0;
    btn.setAttribute('aria-pressed', ranks()[btn.dataset.rank] === voice.id);
  }
  $('pick').setAttribute('aria-pressed', saved);
  $('pick').querySelector('span').textContent = saved ? 'Saved in game · Clear' : 'Use in game';
  $('pick').title = saved ? 'Restore the race default for this car' : 'Save for races in this browser on this site';
  icon($('pick'), saved ? 'check' : 'bookmark');
  $('cams').firstElementChild.textContent = CLOSED[carId] ? 'Roof cam' : 'T-cam';
  for (const btn of $('cams').children) btn.setAttribute('aria-pressed', CAMS[btn.dataset.cam] === cam);
  for (const btn of $('modes').children) btn.setAttribute('aria-pressed', btn.dataset.mode === mode);
  $('gearMix').hidden = !['formA', 'falke', 'volante', 'marlow', 'ashford', 'proto1', 'proto2', 'mercedes', 'formB'].includes(carId);
  for (const btn of $('gearMix').children) btn.setAttribute('aria-pressed', btn.dataset.mix === gearbox);
  $('gearHint').hidden = gearbox !== 'only' || !['manual', 'rev'].includes(mode);
  $('gearHint').textContent = mode === 'rev' ? 'Select a driving mode to engage the gears.' : 'Press W or Throttle to get moving.';
  $('dyno').hidden = mode !== 'hold';
  $('pedals').hidden = mode !== 'manual' && mode !== 'rev';
  $('brake').hidden = mode === 'rev';
  $('spec').textContent = (carId === 'proto1' ? voice.name + '  ·  ' : '') + cars[carId][1];
  // Preserve the active numbered profile while auditioning a reference.
  const url = new URL(location.href);
  for (const [key, val] of Object.entries({ car: vehicleSlug(carId), round, opt: selected + 1, cam: CAMS.indexOf(cam), mode })) url.searchParams.set(key, val);
  if (ix < 0) url.searchParams.set('ref', 'AB'[ref]);
  else url.searchParams.delete('ref');
  history.replaceState(null, '', url);
}

function showRound(next, option, reference) {
  round = next;
  const list = profiles();
  const saved = list.indexOf(voiceFor(carId, picks));
  selected = list[option] ? option : Math.max(0, saved);
  $('list').innerHTML = list.map((v, i) => `
    <button class="profile" data-opt="${i}">
      <span class="key">${i + 1}</span><span><strong>${v.name}<span data-place></span></strong><small>${v.note}</small></span>
      <svg aria-hidden="true"><use href="#bookmark"/></svg>
    </button>`).join('');
  $('references').hidden = round === 1;
  $('references').innerHTML = previous().map((v, i) => `
    <button data-ref="${i}" title="Press ${'AB'[i]} again to return to the current Round ${round} sound">
      <kbd>${'AB'[i]}</kbd><span><small>${i ? '2nd' : '1st'} · Round ${round - 1} #${RANKINGS[round - 1][carId][i]}</small>${v.name}</span>
    </button>`).join('');
  voice = previous()[reference] || list[selected];
  render();
  if (playing) connectVoice();
}

function changeCar(id, option, reference) {
  carId = id;
  gearbox = 'mix';
  params = carParams(id);
  drive = createDrive(params, { hybrid: params.ersP > 0, drs: params.drsCd > 0, seamless: id === 'formA' });
  drive.onShift = dir => rig?.shift(dir);
  $('speed').min = params.rpmIdle;
  $('speed').max = params.rpmMax;
  $('speed').value = params.rpmMax * .8;
  $('title').textContent = VEHICLES[id].name;
  $('car').src = artwork(id);
  reset();
  showRound(round, option, reference);
}

function select(index) {
  const next = profiles()[index];
  if (!next || next === voice) return;
  selected = index;
  voice = next;
  render();
  if (playing) connectVoice();
}

function compare(index) {
  const original = previous()[index];
  if (!original) return;
  if (voice === original) return select(selected);
  voice = original;
  render();
  if (playing) connectVoice();
}

function setCam(name) {
  cam = name;
  position = -175;
  rig?.camera(cam, gearbox);
  render();
}
function setMode(next) {
  if (mode === next) return;
  mode = next;
  reset();
  render();
}
function reset() {
  releasePedals();
  throttle = brake = 0;
  position = -175;
  drive.reset();
  drive.neutral(mode === 'rev');
  display(state(0));
}

function updateVolume() {
  const value = muted ? 0 : +$('vol').value;
  if (volume) volume.gain.setTargetAtTime(value / 100, ctx.currentTime, .012);
  $('volumeLabel').textContent = value + '%';
  $('mute').setAttribute('aria-label', value ? 'Mute' : 'Unmute');
  $('mute').title = (value ? 'Mute' : 'Unmute') + ' (M)';
  icon($('mute'), value ? 'volume' : 'muted');
}
function initAudio() {
  ctx = new AudioContext({ latencyHint: 'interactive' });
  volume = ctx.createGain();
  volume.gain.value = 0;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -5;
  limit.ratio.value = 16;
  limit.attack.value = .002;
  limit.release.value = .09;
  limit.knee.value = 4;
  analyser = ctx.createAnalyser();
  analyser.fftSize = 4096;
  analyser.minDecibels = -78;
  analyser.maxDecibels = -18;
  analyser.smoothingTimeConstant = .72;
  volume.connect(limit).connect(analyser).connect(ctx.destination);
  updateVolume();
  window.__sound = { ctx, analyser, get rig() { return rig; }, get drive() { return drive; } };
}

function playback(on) {
  playing = on;
  $('start').querySelector('span').textContent = on ? 'Pause' : ctx ? 'Resume' : 'Start engine';
  icon($('start'), on ? 'pause' : 'play');
  $('status').classList.toggle('live', on);
  $('status').textContent = on ? 'Live' : 'Paused';
  if (!on) {
    generation++;
    rig?.dispose();
    rig = null;
    releasePedals();
    drawScope();
  }
}
function failure(err) {
  playback(false);
  $('start').querySelector('span').textContent = 'Retry';
  message('Engine audio could not start. Open the page over HTTPS or localhost in a browser with AudioWorklet support.');
  console.error(err);
}

async function connectVoice() {
  const token = ++generation;
  try {
    const initial = state(0);
    const next = await createRig(ctx, { voice, car: { ...params, closed: !!CLOSED[carId] }, out: volume, initial });
    if (token !== generation) { next.dispose(); return; }
    next.node.onprocessorerror = () => { if (rig === next) failure(new Error('Engine processor stopped')); };
    next.camera(cam, gearbox);
    next.set(initial);
    // Leave the previous engine connected until its replacement can fade in.
    rig?.dispose();
    rig = next;
    lastTime = performance.now();
  } catch (err) { if (token === generation) failure(err); }
}
$('start').onclick = async () => {
  if (playing) { playback(false); return; }
  message();
  $('start').disabled = true;
  try {
    if (!ctx) initAudio();
    await ctx.resume();
    playback(true);
    await connectVoice();
  } catch (err) { failure(err); }
  finally { $('start').disabled = false; }
};

$('restart').onclick = reset;
$('vol').oninput = () => { muted = false; updateVolume(); };
$('mute').onclick = () => {
  if (+$('vol').value === 0) { $('vol').value = 55; muted = false; }
  else muted = !muted;
  updateVolume();
};
$('tabs').onclick = e => {
  const btn = e.target.closest('button');
  if (!btn || carId === btn.dataset.car) return;
  changeCar(btn.dataset.car);
  btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
};
$('gearMix').onclick = e => {
  if (!e.target.dataset.mix) return;
  gearbox = e.target.dataset.mix;
  rig?.camera(cam, gearbox);
  render();
};
$('rounds').onclick = e => {
  const next = +e.target.dataset.round;
  if (next && next !== round) showRound(next);
};
$('references').onclick = e => {
  const btn = e.target.closest('button');
  if (btn) compare(+btn.dataset.ref);
};
$('rank').onclick = e => {
  if (!e.target.hasAttribute('data-rank') || !profiles().includes(voice)) return;
  const i = +e.target.dataset.rank;
  const pair = ranks();
  // Moving a sound to the other place swaps it with the previous occupant.
  if (pair[1 - i] === voice.id) pair[1 - i] = pair[i];
  pair[i] = pair[i] === voice.id ? null : voice.id;
  review['round' + round][carId] = pair;
  persist(reviewKey, review);
  render();
};
$('list').onclick = e => { const btn = e.target.closest('button'); if (btn) select(+btn.dataset.opt); };
$('cams').onclick = e => { if (e.target.dataset.cam) setCam(CAMS[e.target.dataset.cam]); };
$('modes').onclick = e => { if (e.target.dataset.mode) setMode(e.target.dataset.mode); };
$('speed').oninput = $('load').oninput = () => display(state(0));

$('pick').onclick = () => {
  if (picks[carId] === voice.id) delete picks[carId];
  else picks[carId] = voice.id;
  persist(PICK_KEY, picks);
  render();
};
$('review').onclick = () => {
  $('noteFor').textContent = VEHICLES[carId].name + ' · ' + voice.name;
  $('notes').value = review.notes[carId]?.[voice.id] || '';
  $('who').value = review.name || '';
  $('summary').textContent = 'Round ' + round + '\n' + rankingSummary();
  $('notebook').showModal();
};
$('notes').oninput = () => {
  (review.notes[carId] ||= {})[voice.id] = $('notes').value;
  persist(reviewKey, review);
};
$('who').oninput = () => { review.name = $('who').value; persist(reviewKey, review); };
$('export').onclick = () => {
  const data = { reviewer: review.name || '', date: new Date().toISOString(), picks, notes: review.notes, round2: review.round2, round3: review.round3, round, rankings: rankingSummary() };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'kerbstone-engine-review.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

function pedal(name, on) {
  if (on && (mode === 'auto' || mode === 'hold')) {
    if (mode === 'auto') { mode = 'manual'; render(); }
    else setMode('manual');
  }
  pedals[name] = on;
  $(name).classList.toggle('active', on);
}
function releasePedals() { pedal('brake', false); pedal('throttle', false); }
for (const key of Object.keys(pedals)) {
  const btn = $(key);
  btn.onpointerdown = e => { btn.setPointerCapture(e.pointerId); pedal(key, true); };
  btn.onlostpointercapture = () => pedal(key, false);
}
const pedalKeys = { w: 'throttle', arrowup: 'throttle', s: 'brake', arrowdown: 'brake' };
addEventListener('blur', releasePedals);
addEventListener('keydown', e => {
  if ($('notebook').open || e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (e.target.tagName === 'INPUT' && key.startsWith('arrow')) return;
  if (Object.hasOwn(pedalKeys, key)) {
    e.preventDefault();
    if (!e.repeat) pedal(pedalKeys[key], true);
  } else if (key === ' ') {
    e.preventDefault();
    if (!e.repeat) $('start').click();
  } else if (!e.repeat) {
    if (/^[1-5]$/.test(key)) select(+key - 1);
    if (key === 'a' || key === 'b') compare(key === 'a' ? 0 : 1);
    if (key === 'c') setCam(CAMS[(CAMS.indexOf(cam) + 1) % CAMS.length]);
    if (key === 'm') $('mute').click();
  }
});
addEventListener('keyup', e => {
  const key = e.key.toLowerCase();
  if (Object.hasOwn(pedalKeys, key)) pedal(pedalKeys[key], false);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) playback(false);
});

function state(dt) {
  throttle += (Number(pedals.throttle) - throttle) * Math.min(1, dt * 14);
  brake += (Number(pedals.brake) - brake) * Math.min(1, dt * 18);
  let s;
  if (mode === 'hold') {
    const rpm = +$('speed').value, load = +$('load').value / 100;
    s = { rpm, throttle: load, gear: 4, speed: params.gears[3] * rpm / params.rpmMax, drive: load || -.6 };
  } else s = mode === 'auto' ? drive.auto(dt) : drive.step(dt, { throttle, brake });
  if (cam === 'TRACKSIDE') {
    position += s.speed * dt;
    if (position > 175) position = -175;
    // A stationary car stays nearby. Only a moving car makes a Doppler pass.
    const x = position * Math.min(1, s.speed / 15);
    s.dist = Math.hypot(x, 11);
    s.pan = x / 45;
    s.pitch = 343 / (343 + s.speed * x / s.dist);
  }
  return s;
}
function display(s) {
  if (gearbox === 'only' && mode === 'manual') $('gearHint').hidden = s.speed > 1;
  $('gear').textContent = s.gear || 'N';
  $('fill').style.width = Math.min(100, s.rpm / params.rpmMax * 100) + '%';
  $('rpm').textContent = number.format(Math.round(s.rpm / 10) * 10);
  $('kph').textContent = Math.round(s.speed * 3.6);
  if (mode === 'hold') {
    $('speed').nextElementSibling.textContent = number.format(s.rpm);
    $('load').nextElementSibling.textContent = $('load').value + '%';
  }
}
const bins = new Uint8Array(2048);
function drawScope() {
  const c = $('scope'), w = c.clientWidth, h = c.clientHeight, dpr = devicePixelRatio || 1;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  if (!playing) return;
  analyser.getByteFrequencyData(bins);
  const gradient = g.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, '#ff713d');
  gradient.addColorStop(1, '#ff713d00');
  g.fillStyle = gradient;
  const bin = x => Math.round(50 * 240 ** (x / w) * analyser.fftSize / ctx.sampleRate);
  for (let x = 0; x < w; x += 6) {
    let peak = 0;
    const end = Math.min(bin(x + 6), bins.length - 1);
    for (let k = bin(x); k <= end; k++) peak = Math.max(peak, bins[k]);
    g.fillRect(x, h, 3, -peak * h / 264);
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!playing || !rig) return;
  const dt = Math.max(0, Math.min(.05, (now - lastTime) / 1000));
  lastTime = now;
  const s = state(dt);
  rig.set(s);
  display(s);
  drawScope();
}
changeCar(first, Number(query.get('opt')) - 1, ['A', 'B'].indexOf(query.get('ref')));
requestAnimationFrame(frame);
