// Engine sound showroom: every car, several candidate voices each, heard from every camera.
// Separate from the game: nothing in src/ loads from this folder.
import { VEHICLES, carParams } from '../src/sim/vehicles.js';
import { Audio as GameAudio } from '../src/audio.js';
import { VOICES, CLOSED } from '../src/sound/voices.js';
import { createRig, CAMS } from '../src/sound/rig.js';
import { createDrive } from './drive.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const LISTEN = {
  f1: ['The whistle of the compressor climbing with boost, and whether it stays up when you lift', 'The electric motor: a clean rising tone under power, a falling one under braking', 'Braking zones on the blown-diffuser options: the engine should keep blaring with your foot off', 'DRS opening at speed: the rush of air drops and deepens', 'Cockpit against T-cam: in the helmet the exhaust is behind you and dull, on the T-cam the airbox roars'],
  f2: ['A lower, gruffer note than the F1 car at the same speed', 'Turbo rush building late in the revs, and the sigh or flutter on the lift', 'Gear whine in the cockpit'],
  hybrid: ['The electric whine arriving with the throttle and again under braking', 'On the big V8: the uneven lope low down', 'Turbo options: flutter when you lift'],
  porsche: ['The gear whine stepping down at every upshift while the engine note drops further: each gear has its own pitch', 'The flat-six pulsing through the whine: it should throb at the engine\'s rate, not be a clean whistle', 'A second, steadier whine from the final drive that follows road speed and never steps', 'The whine going thin and rattly when you lift, then biting again on the throttle', 'Bangs and crackle right after the lift, dying away within a second', 'Cockpit against chase: inside it is mostly gearbox, behind the car it is mostly exhaust'],
  mclaren: ['A smooth, even blare: no lope', 'Turbo rush and the flutter or sigh on the lift', 'Gear whine in the cockpit'],
  ferrari: ['Higher and cleaner than the two V8s', 'How thin and hard the top end gets on the open-pipe option', 'Turbo whistle on the boost option'],
  aston: ['The lope: an uneven, galloping beat low in the revs', 'How much deeper it sits than the McLaren at the same revs', 'Bangs on the overrun'],
};
const CAR_IDS = Object.keys(VOICES);
const store = JSON.parse(localStorage.getItem('apex-sound-review') || '{}');
store.picks ||= {}; store.notes ||= {};
const save = () => localStorage.setItem('apex-sound-review', JSON.stringify(store));

let ctx = null, outBus = null, analyser = null, vol = null;
let carId = CAR_IDS.includes(Q.get('car')) ? Q.get('car') : 'porsche', optIx = Q.has('opt') ? +Q.get('opt') : 1, cam = CAMS[Q.has('cam') ? +Q.get('cam') : 1], mode = Q.get('mode') || 'auto';
let rig = null, legacy = null, drive = null, gen = 0, muted = false;
const keys = { thr: 0, brake: 0 };
const fly = { x: -240 };

const options = (id) => [{ id: 'game', name: 'In the game today', note: 'The sound the game makes now, for comparison. It barely changes with the camera.', legacy: true }, ...VOICES[id]];

function ensureCtx() {
  if (ctx) return;
  ctx = new AudioContext({ latencyHint: 'interactive' });
  outBus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.14;
  vol = ctx.createGain(); vol.gain.value = +$('vol').value;
  analyser = ctx.createAnalyser(); analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0.6;
  const trim = ctx.createGain(); trim.gain.value = 0.5;
  outBus.connect(trim).connect(comp).connect(vol).connect(analyser).connect(ctx.destination);
  window.__sound = { ctx, analyser, get rig() { return rig; }, get drive() { return drive; } };
}

async function select(id, ix) {
  carId = id; optIx = Math.max(0, Math.min(options(id).length - 1, ix));
  const opt = options(id)[optIx], my = ++gen;
  const p = carParams(id);
  // the same car keeps rolling when only the option changes, so two voices can be compared mid-corner
  if (!drive || drive.car !== id) { drive = createDrive(p, { hybrid: id === 'f1' || id === 'hybrid', drs: p.drsCd > 0, seamless: id === 'f1' }); drive.car = id; drive.p = p; drive.neutral(mode === 'rev'); }
  drive.onShift = (dir) => { rig?.shift(dir); if (legacy) { if (dir > 0) legacy.upshift(0.2); else legacy.downshift(0.3); } };
  render();
  if (!ctx) return;
  rig?.dispose(); rig = null;
  if (legacy) { legacy.silence(); legacy.ctx.suspend(); }
  if (opt.legacy) {
    if (!legacy) { legacy = new GameAudio(); legacy.init(); }
    legacy.ctx.resume(); legacy.setMaster(muted ? 0 : +$('vol').value);
    return;
  }
  const r = await createRig(ctx, { voice: opt, car: { rpmMax: p.rpmMax, rpmIdle: p.rpmIdle, gears: p.gears, closed: !!CLOSED[id] }, out: outBus });
  if (my !== gen) { r.dispose(); return; }
  r.camera(cam); rig = r;
}

function render() {
  const opts = options(carId), opt = opts[optIx];
  $('tabs').innerHTML = CAR_IDS.map((id) => `<button data-car="${id}" aria-selected="${id === carId}">${VEHICLES[id].name}<span class="dot ${store.picks[id] ? 'on' : ''}"></span></button>`).join('');
  $('list').innerHTML = `<p id="brief">${opts.length - 1} candidate voices for the ${VEHICLES[carId].name}, plus what the game plays today. Switching option keeps the car where it is, so you can compare mid-lap. Every voice is built from the engine's firing order and pipework: nothing is a recording.</p>`
    + opts.map((o, i) => `<button class="card ${store.picks[carId] === o.id ? 'picked' : ''}" data-opt="${i}" aria-selected="${i === optIx}"><div class="k">${o.legacy ? 'Reference' : 'Option ' + i} · key ${i + 1}</div><div class="t">${o.name}</div><div class="m">${o.note}</div><span class="star">PICKED</span></button>`).join('');
  $('title').textContent = VEHICLES[carId].name; $('sub').textContent = opt.name;
  $('optName').textContent = opt.name; $('optNote').textContent = opt.note;
  $('pick').textContent = store.picks[carId] === opt.id ? 'Picked · click to clear' : 'Pick this one';
  $('pick').hidden = !!opt.legacy;
  $('notes').value = store.notes[carId]?.[opt.id] || '';
  $('listen').innerHTML = LISTEN[carId].map((t) => `<li>${t}</li>`).join('');
  $('cams').innerHTML = CAMS.map((c) => `<button class="btn" data-cam="${c}" aria-pressed="${c === cam}">${c === 'TV POD' ? (CLOSED[carId] ? 'ROOF CAM' : 'T-CAM') : c}</button>`).join('');
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === mode);
}

// ---------------------------------------------------------------- events
$('tabs').onclick = (e) => { const b = e.target.closest('[data-car]'); if (b) select(b.dataset.car, 1); };
$('list').onclick = (e) => { const b = e.target.closest('[data-opt]'); if (b) select(carId, +b.dataset.opt); };
$('cams').onclick = (e) => { const b = e.target.closest('[data-cam]'); if (b) setCam(b.dataset.cam); };
function setCam(c) { cam = c; fly.x = -240; rig?.camera(cam); render(); }
function setMode(m) { mode = m; drive.neutral(m === 'rev'); render(); }
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => setMode(b.dataset.mode);
$('restart').onclick = () => { drive.reset(); if (mode === 'rev') setMode('auto'); };
$('vol').oninput = () => { if (vol) vol.gain.value = muted ? 0 : +$('vol').value; legacy?.setMaster(muted ? 0 : +$('vol').value); };
$('pick').onclick = () => { const o = options(carId)[optIx]; if (store.picks[carId] === o.id) delete store.picks[carId]; else store.picks[carId] = o.id; save(); render(); };
$('notes').oninput = () => { const o = options(carId)[optIx]; (store.notes[carId] ||= {})[o.id] = $('notes').value; save(); };
$('who').value = store.name || ''; $('who').oninput = () => { store.name = $('who').value; save(); };
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify({ reviewer: store.name || '', date: new Date().toISOString(), picks: store.picks, notes: store.notes }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `sound-review-${(store.name || 'me').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`; a.click();
};
$('start').onclick = async () => { ensureCtx(); await ctx.resume(); $('start').hidden = true; select(carId, optIx); };
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k >= '1' && k <= '9') { const i = +k - 1; if (i < options(carId).length) select(carId, i); }
  else if (k === 'c') setCam(CAMS[(CAMS.indexOf(cam) + 1) % CAMS.length]);
  else if (k === 'w' || k === 'arrowup') { keys.thr = 1; if (mode === 'auto') setMode('manual'); e.preventDefault(); }
  else if (k === 's' || k === 'arrowdown') { keys.brake = 1; if (mode === 'auto') setMode('manual'); e.preventDefault(); }
  else if (k === 'm') { muted = !muted; $('vol').oninput(); }
});
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); if (k === 'w' || k === 'arrowup') keys.thr = 0; if (k === 's' || k === 'arrowdown') keys.brake = 0; });

// ---------------------------------------------------------------- loop
let last = performance.now(), thrS = 0, brakeS = 0;
const bins = new Uint8Array(4096);
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!drive) return;
  thrS += (keys.thr - thrS) * Math.min(1, dt * 14); brakeS += (keys.brake - brakeS) * Math.min(1, dt * 18);
  const s = mode === 'auto' ? drive.auto(dt) : drive.step(dt, { throttle: thrS, brake: brakeS });
  // trackside: the car comes past again and again at whatever speed it is doing
  if (cam === 'TRACKSIDE') {
    const v = Math.max(28, s.speed); fly.x += v * dt; if (fly.x > 260) fly.x = -260;
    const d = Math.hypot(fly.x, 11);
    s.dist = d; s.pan = fly.x / 45; s.pitch = 343 / (343 + v * fly.x / d);
  }
  if (rig) rig.set(s);
  else if (legacy && legacy.ctx.state === 'running') {
    legacy.setEngine(legacy.player, s.rpm, s.throttle, cam === 'TV POD' || cam === 'COCKPIT' ? 0.85 : 0.7, 0, 1, carId);
    legacy.setTurbo(s.rpm, s.throttle, dt); legacy.setWind(s.speed);
  }
  const p = drive.p;
  $('gear').textContent = s.gear || 'N';
  $('revfill').style.width = `${Math.min(100, (s.rpm / p.rpmMax) * 100)}%`;
  $('rpm').textContent = Math.round(s.rpm * (options(carId)[optIx].rpmScale || 1) / 50) * 50;
  $('kph').textContent = Math.round(s.speed * 3.6);
  $('flags').textContent = [s.drs ? 'DRS OPEN' : '', s.cut ? 'CUT' : '', s.regen > 0.2 ? 'HARVEST' : ''].filter(Boolean).join(' · ');
  $('pT').firstElementChild.style.height = `${s.throttle * 100}%`; $('pB').firstElementChild.style.height = `${s.brake * 100}%`;
  drawScope();
}
function drawScope() {
  const c = $('scope'), w = c.clientWidth, h = c.clientHeight, dpr = devicePixelRatio || 1;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  if (!analyser || !rig) return;
  analyser.getByteFrequencyData(bins);
  const f0 = 40, f1 = 12000, hz = ctx.sampleRate / analyser.fftSize;
  g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 2) {
    const fa = f0 * (f1 / f0) ** (x / w), fb = f0 * (f1 / f0) ** ((x + 2) / w);
    let m = 0; for (let k = Math.floor(fa / hz); k <= Math.ceil(fb / hz) && k < bins.length; k++) if (bins[k] > m) m = bins[k];
    g.lineTo(x, h - (m / 255) * (h - 26));
  }
  g.lineTo(w, h); g.closePath();
  const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, 'rgba(255,90,31,0.9)'); grad.addColorStop(1, 'rgba(255,90,31,0.08)');
  g.fillStyle = grad; g.fill();
  g.fillStyle = '#98a2b0'; g.font = '10px system-ui';
  for (const f of [100, 200, 500, 1000, 2000, 5000, 10000]) { const x = (Math.log(f / f0) / Math.log(f1 / f0)) * w; g.fillRect(x, h - 14, 1, 4); g.fillText(f >= 1000 ? f / 1000 + 'k' : f, x + 3, h - 4); }
}

select(carId, optIx);
requestAnimationFrame(frame);
