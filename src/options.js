// Settings. The main menu shows only the essentials; everything else lives here, in the
// Advanced overlay (race rules, assists, controls, view, car), and is remembered in this browser.
import { DIFF_DEFAULT, diffPercent } from './sim/physics.js';
import { GRID_SIZE, defaultOpponents } from './sim/grid.js';
import { prefs, esc, hexColor } from './prefs.js';
import { TEAMS } from './teams.js';
import { bindings, ACTIONS } from './bindings.js';

export const CAM_FOV = { 'TV POD': 50, COCKPIT: 68, CHASE: 60, 'FAR CHASE': 60 };

const drawTeam = () => Math.floor(Math.random() * TEAMS.length);
const DEFAULTS = {
  // menu essentials
  mode: 'race', laps: 5, diff: 30, team: drawTeam(), /* a different team each visit, until the player picks one */ grid: 'random', gridPosition: 1, conditions: {},
  // race
  opps: defaultOpponents(false), mixedOpps: defaultOpponents(true), rivalCounts: null,
  pits: 'required', pitLimit: 'on', tyres: 'M', limits: 'on', radio: 'voice', safetycar: 'off', damage: 'on',
  // Pre-schedule preferences, read only until the first edit on a circuit.
  time: '', trackTimes: {}, weather: '',
  // assists
  tc: 'on', abs: 'on', stability: 'on', brakeAssist: 'off', pitAssist: 'on', line: 'on', drs: 'assist', ers: 'assist', gearbox: 'auto', steerSpeed: 100, diffOpen: DIFF_DEFAULT, downforce: 'balanced', vehicle: 'formA', fieldType: 'single',
  // view
  quality: 'auto', mirror: 'on', map: 'full', showGhost: 'off', tower: 'classic', apexLook: 35,
  // car
  livery: 'team', // team | showroom | custom
  color: '#1f4fff', color2: '#ffd400', number: '',
};
const NONE = {};
const saved = () => { const c = prefs.get('cfg', NONE); return c && typeof c === 'object' && !Array.isArray(c) ? c : NONE; };
// Saved settings are untrusted (see prefs.js) and end up in markup, in lookups by name and in the
// simulation: a value is used only if this menu could have written it, otherwise the default is.
let CHOICES = null; // the allowed values of every either/or setting, from ROWS
function clean(k, v) {
  const d = DEFAULTS[k];
  if (v == null) return d;
  if (k === 'apexLook') return Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : d;
  if (k === 'opps' || k === 'mixedOpps') {
    const n = typeof v === 'string' && v.trim() ? +v : v;
    return Number.isFinite(n) ? Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(n))) : d;
  }
  if (k === 'color' || k === 'color2') return hexColor(v, d);
  if (k === 'number') return /^\d{1,2}$/.test(String(v)) ? String(v) : d;
  CHOICES ??= Object.fromEntries(ROWS.filter((r) => r[3] === 'seg').map((r) => [r[1], r[4].map((o) => o[0])]));
  if (CHOICES[k]) return CHOICES[k].includes(v) ? v : d;
  if (typeof d === 'number') { const n = typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? +v : NaN; return Number.isFinite(n) ? n : d; }
  if (typeof d === 'string') return typeof v === 'string' && /^[\w.-]{0,32}$/.test(v) ? v : d;
  return typeof v === 'object' ? v : d; // (trackTimes, rivalCounts: looked up by name, never written into markup here)
}
export const cfg = {
  get(k) {
    const c = saved();
    if (k === 'diffOpen') {
      // A new key distinguishes a saved 1% from level 1 in an older checkout.
      return diffPercent(c.diffOpen ?? ((c.rotation ?? 3) - 1) * 25);
    }
    return clean(k, c[k]);
  },
  set(k, v) { prefs.set('cfg', { ...saved(), [k]: v }); },
  reset(keys) { const c = { ...saved() }; for (const k of keys) delete c[k]; prefs.set('cfg', c); },
};

// Back to a team by chance: another one now, and a fresh draw on every visit.
export function shuffleTeam() {
  const now = cfg.get('team');
  do DEFAULTS.team = drawTeam(); while (DEFAULTS.team === now);
  cfg.reset(['team']);
}

export const view = {
  fov(cam) { const v = prefs.get('fov', NONE)[cam]; return typeof v === 'number' && v >= 35 && v <= 110 ? v : CAM_FOV[cam] ?? 60; },
  setFov(cam, deg) { const f = { ...prefs.get('fov', NONE) }; f[cam] = Math.max(35, Math.min(110, Math.round(deg))); prefs.set('fov', f); return f[cam]; },
  get map() { return cfg.get('map'); },
  set map(v) { cfg.set('map', v); },
  get ers() { return cfg.get('ers'); },
};

const ONOFF = [['on', 'ON'], ['off', 'OFF']];
// [tab, key, label, type, options/range, note]
const ROWS = [
  ['race', 'opps', 'Single-class opponents', 'range', [0, GRID_SIZE - 1, 1], 'Rivals in the same class as your car.'],
  ['race', 'mixedOpps', 'Multi-class opponents', 'range', [0, GRID_SIZE - 1, 1], 'For an automatic mix. Choose Auto under Race setup, Fine tuning, to use this total.'],
  ['race', 'pits', 'Grand Prix pit stop', 'seg', [['required', 'ONE STOP'], ['off', 'NONE']], 'One stop requires a tyre change during the race. Time Trial always allows optional stops.'],
  ['race', 'tyres', 'Starting tyres', 'seg', [['S', 'SOFT'], ['M', 'MEDIUM'], ['H', 'HARD']], 'Soft is fastest and wears soonest; hard is slowest and lasts longest.'],
  ['race', 'pitLimit', 'Pit speed limit', 'seg', [['on', '60 KM/H'], ['off', 'UNLIMITED']], 'The limiter holds the car to 60 km/h in the pit lane. There is no penalty for arriving fast. Applies from the next session.'],
  ['race', 'damage', 'Damage', 'seg', [['on', 'FORGIVING'], ['full', 'REALISTIC'], ['off', 'OFF']], 'Forgiving: only a real nose-first hit costs grip until you pit, and contact never ends your race. Realistic: small hits count and a big one puts you out. Off online.'],
  ['race', 'limits', 'Track limits', 'seg', [['on', 'ENFORCED'], ['off', 'OFF']], 'Enforced: laps with all four wheels off the track are flagged and repeat offences cost time.'],
  ['race', 'radio', 'Race engineer', 'seg', [['voice', 'VOICE'], ['off', 'TEXT ONLY']], 'Your engineer on the team radio: gaps, pit calls, tyres. Text only keeps the on-screen callout without the voice.'],
  ['assists', 'line', 'Racing line', 'seg', ONOFF, 'Arrows on the road: green = flat out, yellow = lift, red = brake.'],
  ['assists', 'pitAssist', 'Pit assist', 'seg', ONOFF, 'Drives the pit lane for you. With assist off, tap toward your box when prompted on keyboard, brake on the red cue and launch on green.'],
  ['assists', 'brakeAssist', 'Brake assist', 'seg', ONOFF, 'Slows the car for corners if you miss the braking point.'],
  ['assists', 'stability', 'Stability assist', 'seg', ONOFF, 'Catches slides before they become spins.'],
  ['assists', 'tc', 'Traction control', 'seg', ONOFF],
  ['assists', 'abs', 'Anti-lock brakes', 'seg', ONOFF],
  ['assists', 'drs', 'DRS', 'seg', [['assist', 'ASSIST (OPENS ITSELF)'], ['manual', 'MANUAL']]],
  ['assists', 'ers', 'ERS battery', 'seg', [['assist', 'ASSIST (AUTOMATIC)'], ['manual', 'MANUAL']], 'The overtake button gives full boost in both modes. The pit limiter disables boost.'],
  ['assists', 'gearbox', 'Gearbox', 'seg', [['auto', 'AUTOMATIC'], ['manual', 'MANUAL']]],
  ['assists', 'diffOpen', 'Differential openness', 'range', [0, 100, 1, '%'], '0% keeps the rear stable on entry. 100% allows the most rotation.'],
  ['assists', 'steerSpeed', 'Steering speed', 'range', [60, 160, 5, '%']],
  ['view', 'quality', 'Graphics', 'seg', [['auto', 'AUTO'], ['low', 'LOW'], ['med', 'MEDIUM'], ['high', 'ULTRA']], 'Auto starts on Ultra (Low on a weaker graphics chip) and lowers itself only if the frame rate stays low.'],
  ['view', 'apexLook', 'Look to apex', 'range', [0, 100, 1, '%'], 'Turn the camera towards the inside of each corner. Set to 0% to switch off. Holding a look key takes priority.'],
  ['view', 'mirror', 'Rear-view mirror strip', 'seg', ONOFF],
  ['view', 'showGhost', 'Time Trial ghost car', 'seg', ONOFF, 'Show your best valid lap this session or the record ghost you selected on the leaderboard.'],
  ['view', 'tower', 'Timing tower', 'seg', [['classic', 'CLASSIC'], ['live', 'LIVE INTERVALS']], 'Classic lists every car with its gap to the leader. Live intervals shows the top three and the cars around you with the gap to the car ahead; press the timing tower key to swap to cars near you on track.'],
  ['view', 'map', 'Track map', 'seg', [['full', 'WHOLE CIRCUIT'], ['follow', 'FOLLOW (HEADING UP)'], ['off', 'OFF']]],
];
const TABS = [['assists', 'DRIVING AIDS'], ['race', 'RACE RULES'], ['view', 'GRAPHICS & VIEW'], ['controls', 'CONTROLS'], ['car', 'DRIVER & CAR']];
// one click sets every driving aid; the rows underneath still change one at a time
// (Pit assist is the default for pitting everywhere, online rooms included: Pro leaves it as it is,
// and it only goes off when the player switches its own row off.)
export const AIDS = {
  relaxed: { line: 'on', pitAssist: 'on', brakeAssist: 'on', stability: 'on', tc: 'on', abs: 'on', drs: 'assist', ers: 'assist', gearbox: 'auto' },
  standard: { line: 'on', pitAssist: 'on', brakeAssist: 'off', stability: 'on', tc: 'on', abs: 'on', drs: 'assist', ers: 'assist', gearbox: 'auto' },
  pro: { line: 'off', brakeAssist: 'off', stability: 'off', tc: 'off', abs: 'off', drs: 'manual', ers: 'manual', gearbox: 'manual' },
};
const aidsPreset = () => Object.keys(AIDS).find((id) => Object.entries(AIDS[id]).every(([k, v]) => cfg.get(k) === v)) || '';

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
    else if (act === 'aids') { for (const [k, v] of Object.entries(AIDS[t.dataset.v])) cfg.set(k, v); this.render(); this.onChange(); }
    else if (act === 'seg') { const v = t.dataset.v; cfg.set(t.dataset.key, /^\d+$/.test(v) ? +v : v); this.render(); this.onChange(); }
  }

  input(ev) {
    const t = ev.target;
    if (t.dataset.pref) prefs.set(t.dataset.pref, t.value.trim());
    else if (t.dataset.fov) { const v = view.setFov(t.dataset.fov, +t.value); t.parentElement.querySelector('b').textContent = v + '°'; }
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
        : `<div class="orange"><input type="range" aria-label="${label}" min="${o[0]}" max="${o[1]}" step="${o[2]}" value="${esc(cur)}" data-key="${key}" data-unit="${o[3] || ''}"><b>${esc(cur)}${o[3] || ''}</b></div>`;
      return `<div class="oset"><div class="olab">${label}${note ? `<small>${note}</small>` : ''}</div>${ctl}</div>`;
    };
    let body = '';
    if (this.tab === 'controls') {
      const cap = this.capture;
      const keyBtn = (id, slot) => {
        const code = bindings.keys(id)[slot];
        const wait = cap && cap.id === id && cap.slot === slot;
        return `<button class="kb${wait ? ' wait' : ''}${code ? '' : ' empty'}" data-act="bind" data-id="${id}" data-slot="${slot}">${wait ? 'press a key…' : code ? esc(bindings.label(code)) : '+'}</button>`;
      };
      body = `<p class="onote">Click a key to change it, then press the new key. Backspace clears. Each control can have two keys.</p>
        <div class="okeys">${ACTIONS.map(([id, label]) => `<div class="orow"><span>${label}</span>${keyBtn(id, 0)}${keyBtn(id, 1)}</div>`).join('')}</div>
        <button class="olink" data-act="resetkeys">Reset controls to default</button>`;
    } else if (this.tab === 'car') {
      const name = esc(String(prefs.get('driverName', '')).slice(0, 24));
      body = `<div class="oset"><div class="olab">Driver name<small>Shown in races and on global leaderboards when sharing laps.</small></div><input type="text" class="otext" maxlength="24" value="${name}" data-pref="driverName" placeholder="Your name" autocomplete="off" spellcheck="false"></div>
        ${row(['car', 'livery', 'Paint', 'seg', [['team', 'TEAM'], ['showroom', 'SHOWROOM'], ['custom', 'MY COLOURS']], 'Team: the design of the team you drive for. Showroom: the finish you picked there, where the car has one. My colours: your team\'s design in the two colours below.'])}
        <div class="oset"><div class="olab">Main colour</div><input type="color" value="${esc(cfg.get('color'))}" data-key="color"></div>
        <div class="oset"><div class="olab">Accent colour</div><input type="color" value="${esc(cfg.get('color2'))}" data-key="color2"></div>
        <div class="oset"><div class="olab">Race number<small>Leave empty to use the team's number.</small></div><input type="text" inputmode="numeric" maxlength="2" value="${esc(cfg.get('number'))}" data-key="number" placeholder="–" class="onum"></div>
        <div class="oswatch"></div>`;
    } else {
      body = ROWS.filter((r) => r[0] === this.tab).map(row).join('');
      if (this.tab === 'assists') {
        const cur = aidsPreset();
        body = `<div class="oset opreset"><div class="olab">Preset<small>Relaxed brakes for you. Standard is how the game starts. Pro switches every driving aid off, with a manual gearbox; pit assist stays as you have set it.</small></div>
          <div class="seg">${[['relaxed', 'RELAXED'], ['standard', 'STANDARD'], ['pro', 'PRO']].map(([v, l]) => `<button data-act="aids" data-v="${v}" class="${cur === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>` + body;
      }
      if (this.tab === 'view') {
        if (this.inspect) body = `<div class="oset"><div class="olab">Free camera<small>Explore the circuit while the session stays paused.</small></div>
          <button class="inspectBtn" data-act="inspect">Open Bird’s Eye</button></div>` + body;
        const fovRow = (cam, label) => `<div class="oset"><div class="olab">${label} field of view</div><div class="orange"><input type="range" min="35" max="110" step="1" value="${view.fov(cam)}" data-fov="${cam}"><b>${view.fov(cam)}°</b></div></div>`;
        body += fovRow('COCKPIT', 'Cockpit') + fovRow('TV POD', 'TV pod') + fovRow('CHASE', 'Chase') + fovRow('FAR CHASE', 'High chase')
          + `<button class="olink" data-act="resetfov">Reset field of view</button><p class="onote">While driving, <kbd>${esc(bindings.text('fovDown'))}</kbd> and <kbd>${esc(bindings.text('fovUp'))}</kbd> change the current camera's field of view.</p>`;
      }
    }
    this.el.innerHTML = `
      <div class="obox">
        <div class="ohead"><h2>SETTINGS</h2><button data-act="close">DONE ✓</button></div>
        <div class="otabs">${TABS.map(([id, l]) => `<button data-act="tab" data-tab="${id}" class="${id === this.tab ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="obody">${body}</div>
      </div>`;
    this.swatch();
  }
}
