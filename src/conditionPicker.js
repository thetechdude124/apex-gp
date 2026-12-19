import { conditionsFor, TIMES_OF_DAY, WEATHER, LABEL, GAP, period } from './sim/conditions.js';
import { cfg } from './options.js';

const sun = '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>';
const cloud = '<path d="M6 18h12a4 4 0 0 0 .2-8 6 6 0 0 0-11.6 1A3.5 3.5 0 0 0 6 18Z"/>';
const horizon = '<path d="M2 17h20M6 21h12M7 14a5 5 0 0 1 10 0M3 8l2 2M21 8l-2 2"/>';
const icons = {
  sunrise: horizon + '<path d="M12 6V1m-3 3 3-3 3 3"/>',
  sunset: horizon + '<path d="M12 1v5m-3-3 3 3 3-3"/>',
  night: '<path d="M21 14a9.2 9.2 0 0 1-11-11A9.2 9.2 0 1 0 21 14Z"/>',
  partly: '<path d="M5 12a4 4 0 1 1 6-5M2 4l1 1M7 1v2M1 9h1"/>' + '<g transform="translate(2 4) scale(.91)">' + cloud + '</g>',
  cloudy: cloud, rainy: '<g transform="translate(0 -3)">' + cloud + '</g><path d="M8 18l-1 3M13 18l-1 3M18 18l-1 3"/>',
  random: '<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 3-2h3m-3-3 3 3-3 3"/>',
};

export function conditionOptions(list, except) {
  return [...list, 'random'].filter(k => k === 'random' || k !== except)
    .map(k => `<option value="${k}">${LABEL[k]}</option>`).join('');
}

// Both the solo menu and the host's room edit the same bounded list of
// forecast changes. The other drivers see the host's schedule read-only.
export function createSchedule(el, save) {
  let signature;
  return (setup, laps, editable = true) => {
    const key = JSON.stringify([setup, laps, editable]);
    if (signature === key) return;
    signature = key;
    el.innerHTML = '<header><h4>Race conditions</h4></header><p>' + (laps <= GAP
      ? 'Choose at least 4 laps to add a change. The first 3 laps stay fixed.'
      : 'Time moves forward one step. Weather can change in any direction. Leave 3 laps between changes on each schedule. Starts may be early or late.') + '</p>';
    if (laps > GAP) {
      const row = document.createElement('label');
      row.className = 'duration';
      row.innerHTML = 'Transition length<select><option value="time">1–2 minutes</option><option value="laps">2–3 laps</option></select>';
      const select = row.querySelector('select');
      select.value = setup.byLap ? 'laps' : 'time';
      select.disabled = !editable;
      select.onchange = () => {
        save({ byLap: select.value === 'laps' });
        el.querySelector('.duration select').focus({ preventScroll: true });
      };
      el.append(row);
    }
    if (editable && setup.timeSteps.length + setup.weatherSteps.length > 1) {
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.textContent = 'Clear changes';
      clear.onclick = () => save({ timeSteps: [], weatherSteps: [] });
      el.querySelector('header').append(clear);
    }
    for (const axis of ['time', 'weather']) {
      const time = axis === 'time', label = time ? 'Time of day' : 'Weather';
      const field = axis + 'Steps', steps = setup[field], start = setup[axis];
      const section = document.createElement('section');
      section.innerHTML = `<header><b>${label}</b><span>${LABEL[start]}</span><button type="button" aria-label="Add ${label.toLowerCase()} change">+ Change</button></header>`;
      el.append(section);
      const next = (steps.at(-1)?.lap ?? 1) + GAP;
      const add = section.querySelector('button');
      add.disabled = !editable || next > laps;
      const update = (rows, focus) => {
        save({ [field]: rows });
        el.querySelectorAll('section')[time ? 0 : 1]?.querySelectorAll('select')[focus]?.focus({ preventScroll: true });
      };
      add.onclick = () => {
        const weather = (steps.at(-1)?.weather ?? start) === 'rainy' ? 'sunny' : 'rainy';
        update([...steps, time ? { lap: next } : { lap: next, weather }], steps.length * (time ? 1 : 2));
      };
      steps.forEach((step, i) => {
        const min = (steps[i - 1]?.lap ?? 1) + GAP, max = steps[i + 1] ? steps[i + 1].lap - GAP : laps;
        const row = document.createElement('div');
        row.className = 'change';
        const name = label + ' change ' + (i + 1);
        const target = start === 'random' ? 'Next period' : LABEL[period(TIMES_OF_DAY.indexOf(start) + i + 1)];
        row.innerHTML = `<select aria-label="${name} lap"></select>→` + (time
          ? `<span>${target}</span>`
          : `<select aria-label="${name} forecast">${conditionOptions(WEATHER, steps[i - 1]?.weather ?? start)}</select>`)
          + `<button type="button" aria-label="Remove ${name}">×</button>`;
        section.append(row);
        const [lap, weather] = row.querySelectorAll('select');
        for (let n = min; n <= max; n++) lap.add(new Option('Lap ' + n, n));
        lap.value = step.lap;
        const replace = (patch, focus) => update(steps.map((s, j) => i === j ? { ...s, ...patch } : s), focus);
        lap.onchange = () => replace({ lap: +lap.value }, i * (time ? 1 : 2));
        if (weather) {
          weather.value = step.weather;
          weather.onchange = () => replace({ weather: weather.value }, i * 2 + 1);
        }
        row.querySelector('button').onclick = () => update(steps.filter((_, j) => i !== j), 0);
        if (!editable) for (const control of row.querySelectorAll('button,select')) control.disabled = true;
      });
    }
  };
}

export function createConditionPicker() {
  const $ = id => document.getElementById(id);
  const schedule = $('schedule');
  let track;
  const laps = () => Math.max(1, Math.min(50, Math.round(+$('laps').value) || 5));
  function read(def = track, count = laps()) {
    const saved = cfg.get('conditions')[def.id];
    if (saved) return conditionsFor(def, { ...saved, laps: count });
    const old = cfg.get('weather');
    const weather = old === 'changing' ? 'random' : old === 'dry' ? '' : old;
    return conditionsFor(def, { time: cfg.get('time'), trackTimes: cfg.get('trackTimes'), weather, laps: count });
  }
  function save(patch) {
    const values = conditionsFor(track, { ...read(), ...patch, laps: laps() });
    cfg.set('conditions', { ...cfg.get('conditions'), [track.id]: values });
    show(track);
  }
  const render = createSchedule(schedule, save);
  $('time').innerHTML = conditionOptions(TIMES_OF_DAY);
  $('weather').innerHTML = conditionOptions(WEATHER);
  for (const id of ['time', 'weather']) $(id).oninput = () => save({ [id]: $(id).value });
  function show(def = track) {
    if (!def) return;
    track = def;
    const setup = read();
    for (const id of ['time', 'weather']) {
      const value = setup[id], select = $(id), svg = select.parentElement.querySelector('svg');
      select.value = value;
      svg.innerHTML = icons[value] ?? sun;
      svg.style.color = ['night', 'cloudy', 'rainy', 'random'].includes(value) ? '#9cc9ff' : '#ffca73';
    }
    schedule.hidden = cfg.get('mode') === 'trial';
    if (!schedule.hidden) render(setup, laps());
    const n = schedule.hidden ? 0 : setup.timeSteps.length + setup.weatherSteps.length;
    $('setupSum').textContent = schedule.hidden ? 'team, downforce' : n ? n + ' change' + (n === 1 ? '' : 's') : 'conditions, grid, rivals';
  }
  $('laps').addEventListener('input', () => show());
  return { read, show };
}
