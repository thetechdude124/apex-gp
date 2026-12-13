// Settings. The main menu shows only the essentials; everything else lives here, in the
// Advanced overlay (race rules, assists, controls, view, car), and is remembered in this browser.
import { DIFF_DEFAULT, diffPercent } from './sim/physics.js';
import { prefs } from './prefs.js';
import { bindings, ACTIONS } from './bindings.js';

export const CAM_FOV = { 'TV POD': 50, COCKPIT: 68, CHASE: 60, 'FAR CHASE': 60 };

const DEFAULTS = {
  // menu essentials
  mode: 'race', laps: 5, diff: 30, team: 3, grid: 'quali', gridPosition: 1, weather: 'dry',
  // race
  opps: 19, pits: 'required', pitLimit: 'on', tyres: 'M', time: '', trackTimes: {}, limits: 'on', radio: 'voice', safetycar: 'on', damage: 'on',
  // assists
  tc: 'on', abs: 'on', stability: 'on', brakeAssist: 'off', pitAssist: 'on', line: 'on', drs: 'assist', ers: 'assist', gearbox: 'auto', steerSpeed: 100, diffOpen: DIFF_DEFAULT, downforce: 'balanced', vehicle: 'f1', fieldType: 'single',
  // view
  quality: 'high', mirror: 'on', map: 'full',
  // car
  livery: 'team', color: '#1f4fff', color2: '#ffd400', number: '',
};
export const cfg = {
  get(k) {
    const saved = prefs.get('cfg', {});
    if (k === 'diffOpen') {
      // A new key distinguishes a saved 1% from level 1 in an older checkout.
      return diffPercent(saved.diffOpen ?? ((saved.rotation ?? 3) - 1) * 25);
    }
    return saved[k] ?? DEFAULTS[k];
  },
  set(k, v) { prefs.set('cfg', { ...prefs.get('cfg', {}), [k]: v }); },
  reset(keys) { const c = { ...prefs.get('cfg', {}) }; for (const k of keys) delete c[k]; prefs.set('cfg', c); },
};

// Effective time-of-day for a session: explicit override > per-circuit option (e.g. Bahrain Night/Day) > track default.
// Wet or changeable weather clouds over daytime skies, while preserving night sessions under the lights.
export function resolveSessionTime(trackDef, { time = '', trackTimes = null, weather = 'dry' } = {}) {
  const opts = trackDef?.timeOptions;
  const saved = trackTimes && trackDef ? trackTimes[trackDef.id] : '';
  const validSaved = opts && opts.some((o) => o.value === saved) ? saved : '';
  const base = time || validSaved || trackDef?.time || 'day';
  if (weather && weather !== 'dry' && base !== 'night') return 'overcast';
  return base;
}

export const view = {
  fov(cam) { const v = prefs.get('fov', {})[cam]; return typeof v === 'number' ? v : CAM_FOV[cam] ?? 60; },
  setFov(cam, deg) { const f = { ...prefs.get('fov', {}) }; f[cam] = Math.max(35, Math.min(110, Math.round(deg))); prefs.set('fov', f); return f[cam]; },
  get map() { return cfg.get('map'); },
  set map(v) { cfg.set('map', v); },
  get ers() { return cfg.get('ers'); },
};

const ONOFF = [['on', 'ON'], ['off', 'OFF']];
// [tab, key, label, type, options/range, note]
const ROWS = [
  ['race', 'opps', 'Opponents', 'range', [0, 19, 1]],
  ['race', 'pits', 'Grand Prix pit stop', 'seg', [['required', 'ONE STOP'], ['off', 'NONE']], 'One stop requires a tyre change during the race. Time Trial always allows optional stops.'],
  ['race', 'tyres', 'Starting tyres', 'seg', [['S', 'SOFT'], ['M', 'MEDIUM'], ['H', 'HARD']], 'Soft is fastest and wears soonest; hard is slowest and lasts longest.'],
  ['race', 'pitLimit', 'Pit speed limit', 'seg', [['on', '60 KM/H'], ['off', 'UNLIMITED']], 'For new sessions. Enter above 60 km/h and serve three seconds before tyre service. The limiter engages at the entry line and releases at pit exit. The host sets this rule online.'],
  ['race', 'damage', 'Damage', 'seg', [['on', 'FORGIVING'], ['full', 'REALISTIC'], ['off', 'OFF']], 'Forgiving: only a real hit with the nose damages the front of the car (the wing, nose or splitter: a little less grip until you pit for a new one), being hit from behind costs you nothing, and nobody is put out of the race by contact. Realistic: smaller hits count and a very hard one ends your race. Not in online races.'],
  ['race', 'safetycar', 'Safety car', 'seg', [['on', 'ON'], ['off', 'OFF']], 'On: now and then a rival stops beside the track and the safety car comes out. The field follows it in a queue with no overtaking; your car keeps its own gap automatically. Not in online races.'],
  ['race', 'limits', 'Track limits', 'seg', [['on', 'ENFORCED'], ['off', 'OFF']], 'Enforced: laps with all four wheels off the track are flagged and repeat offences cost time.'],
  ['race', 'radio', 'Race engineer', 'seg', [['voice', 'VOICE'], ['off', 'TEXT ONLY']], 'Your engineer on the team radio: gaps, pit calls, tyres. Text only keeps the on-screen callout without the voice.'],
  ['race', 'time', 'Time of day', 'seg', [['', 'TRACK DEFAULT'], ['day', 'CLEAR'], ['sunset', 'GOLDEN HOUR'], ['overcast', 'OVERCAST'], ['night', 'NIGHT']]],
  ['assists', 'line', 'Racing line', 'seg', ONOFF, 'Arrows on the road: green = flat out, yellow = lift, red = brake.'],
  ['assists', 'pitAssist', 'Pit assist', 'seg', ONOFF, 'Brakes on approach, then drives from the entry line to the exit signal. Turn off to steer into your box, brake on the mark and launch on green. A perfect manual stop is quicker.'],
  ['assists', 'brakeAssist', 'Brake assist', 'seg', ONOFF, 'Slows the car for corners if you miss the braking point.'],
  ['assists', 'stability', 'Stability assist', 'seg', ONOFF, 'Catches slides before they become spins.'],
  ['assists', 'tc', 'Traction control', 'seg', ONOFF],
  ['assists', 'abs', 'Anti-lock brakes', 'seg', ONOFF],
  ['assists', 'drs', 'DRS', 'seg', [['assist', 'ASSIST (OPENS ITSELF)'], ['manual', 'MANUAL']]],
  ['assists', 'ers', 'ERS battery', 'seg', [['assist', 'ASSIST (AUTOMATIC)'], ['manual', 'MANUAL']], 'The overtake button gives full boost anywhere, in both modes.'],
  ['assists', 'gearbox', 'Gearbox', 'seg', [['auto', 'AUTOMATIC'], ['manual', 'MANUAL']]],
  ['assists', 'diffOpen', 'Differential openness', 'range', [0, 100, 1, '%'], '0% keeps the rear stable on entry. 100% allows the most rotation.'],
  ['assists', 'steerSpeed', 'Steering speed', 'range', [60, 160, 5, '%']],
  ['view', 'quality', 'Graphics', 'seg', [['low', 'LOW'], ['med', 'MEDIUM'], ['high', 'ULTRA']]],
  ['view', 'mirror', 'Rear-view mirror strip', 'seg', ONOFF],
  ['view', 'map', 'Track map', 'seg', [['full', 'WHOLE CIRCUIT'], ['follow', 'FOLLOW (HEADING UP)'], ['off', 'OFF']]],
];
const TABS = [['race', 'RACE'], ['assists', 'DRIVING AIDS'], ['controls', 'CONTROLS'], ['view', 'VIEW'], ['car', 'MY CAR']];

export class Options {
  constructor(onChange) {
    this.el = document.getElementById('options');
    this.isOpen = false;
    this.tab = 'assists';
    this.capture = null; // { id, slot } while waiting for a key
    this.onChange = onChange || (() => {});
    this.el.addEventListener('click', (ev) => this.click(ev));
    this.el.addEventListener('input', (ev) => this.input(ev));
  }

  open(tab, inspect) { if (tab) this.tab = tab; this.inspect = inspect; this.isOpen = true; this.capture = null; this.el.style.display = 'flex'; this.render(); }
  close() { this.isOpen = false; this.capture = null; this.el.style.display = 'none'; this.onChange(); }

  // called for every keydown while the overlay is open
  key(code) {
    if (!this.isOpen) return false;
    if (this.capture) {
      const { id, slot } = this.capture;
      this.capture = null;
      if (code === 'Backspace' || code === 'Delete') bindings.set(id, slot, null);
      else if (code !== 'Escape') bindings.set(id, slot, code);
      this.render();
      return true;
    }
    if (code === 'Escape') this.close();
    return true;
  }

  click(ev) {
    const t = ev.target.closest('[data-act]');
    if (!t) return;
    const act = t.dataset.act;
    if (act === 'close') this.close();
    else if (act === 'inspect' && this.inspect) { this.close(); this.inspect(); }
    else if (act === 'tab') { this.tab = t.dataset.tab; this.capture = null; this.render(); }
    else if (act === 'bind') { this.capture = { id: t.dataset.id, slot: +t.dataset.slot }; this.render(); }
    else if (act === 'resetkeys') { bindings.reset(); this.render(); }
    else if (act === 'resetfov') { prefs.set('fov', {}); this.render(); }
    else if (act === 'seg') { const v = t.dataset.v; cfg.set(t.dataset.key, /^\d+$/.test(v) ? +v : v); this.render(); this.onChange(); }
  }

  input(ev) {
    const t = ev.target;
    if (t.dataset.fov) { const v = view.setFov(t.dataset.fov, +t.value); t.parentElement.querySelector('b').textContent = v + '°'; }
    else if (t.dataset.key) {
      let v = t.type === 'range' ? +t.value : t.value;
      if (t.dataset.key === 'number') v = String(v).replace(/\D/g, '').slice(0, 2);
      cfg.set(t.dataset.key, v);
      const b = t.parentElement.querySelector('b'); if (b && t.type === 'range') b.textContent = v + (t.dataset.unit || '');
      if (t.type === 'color') this.swatch();
    }
    this.onChange();
  }

  swatch() {
    const s = this.el.querySelector('.oswatch');
    if (s) { s.style.background = `linear-gradient(105deg, ${cfg.get('color')} 0 62%, ${cfg.get('color2')} 62% 70%, #15161a 70%)`; s.style.opacity = cfg.get('livery') === 'custom' ? 1 : 0.35; }
  }

  render() {
    const seg = (key, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-act="seg" data-key="${key}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const row = ([, key, label, type, o, note]) => {
      const cur = cfg.get(key);
      const ctl = type === 'seg' ? seg(key, cur, o)
        : `<div class="orange"><input type="range" aria-label="${label}" min="${o[0]}" max="${o[1]}" step="${o[2]}" value="${cur}" data-key="${key}" data-unit="${o[3] || ''}"><b>${cur}${o[3] || ''}</b></div>`;
      return `<div class="oset"><div class="olab">${label}${note ? `<small>${note}</small>` : ''}</div>${ctl}</div>`;
    };
    let body = '';
    if (this.tab === 'controls') {
      const cap = this.capture;
      const keyBtn = (id, slot) => {
        const code = bindings.keys(id)[slot];
        const wait = cap && cap.id === id && cap.slot === slot;
        return `<button class="kb${wait ? ' wait' : ''}${code ? '' : ' empty'}" data-act="bind" data-id="${id}" data-slot="${slot}">${wait ? 'press a key…' : code ? bindings.label(code) : '+'}</button>`;
      };
      body = `<p class="onote">Click a key to change it, then press the new key. Backspace clears. Each control can have two keys.</p>
        <div class="okeys">${ACTIONS.map(([id, label]) => `<div class="orow"><span>${label}</span>${keyBtn(id, 0)}${keyBtn(id, 1)}</div>`).join('')}</div>
        <button class="olink" data-act="resetkeys">Reset controls to default</button>`;
    } else if (this.tab === 'car') {
      body = `${row(['car', 'livery', 'Paint', 'seg', [['team', 'TEAM COLOURS'], ['custom', 'MY COLOURS']], 'My colours repaints your team\'s design in the two colours below.'])}
        <div class="oset"><div class="olab">Main colour</div><input type="color" value="${cfg.get('color')}" data-key="color"></div>
        <div class="oset"><div class="olab">Accent colour</div><input type="color" value="${cfg.get('color2')}" data-key="color2"></div>
        <div class="oset"><div class="olab">Race number<small>Leave empty to use the team's number.</small></div><input type="text" inputmode="numeric" maxlength="2" value="${cfg.get('number')}" data-key="number" placeholder="–" class="onum"></div>
        <div class="oswatch"></div>`;
    } else {
      body = ROWS.filter((r) => r[0] === this.tab).map(row).join('');
      if (this.tab === 'view') {
        if (this.inspect) body = `<div class="oset"><div class="olab">Free camera<small>Explore the circuit while the session stays paused.</small></div>
          <button class="inspectBtn" data-act="inspect">Open Bird’s Eye</button></div>` + body;
        const fovRow = (cam, label) => `<div class="oset"><div class="olab">${label} field of view</div><div class="orange"><input type="range" min="35" max="110" step="1" value="${view.fov(cam)}" data-fov="${cam}"><b>${view.fov(cam)}°</b></div></div>`;
        body += fovRow('COCKPIT', 'Cockpit') + fovRow('TV POD', 'TV pod') + fovRow('CHASE', 'Chase') + fovRow('FAR CHASE', 'Far chase')
          + `<button class="olink" data-act="resetfov">Reset field of view</button><p class="onote">While driving, <kbd>${bindings.text('fovDown')}</kbd> and <kbd>${bindings.text('fovUp')}</kbd> change the current camera's field of view.</p>`;
      }
    }
    this.el.innerHTML = `
      <div class="obox">
        <div class="ohead"><h2>ADVANCED SETTINGS</h2><button data-act="close">DONE ✓</button></div>
        <div class="otabs">${TABS.map(([id, l]) => `<button data-act="tab" data-tab="${id}" class="${id === this.tab ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="obody">${body}</div>
      </div>`;
    this.swatch();
  }
}
