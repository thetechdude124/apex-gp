import { conditionsFor, TIMES_OF_DAY, WEATHER, LABEL, GAP, period } from './sim/conditions.js';
import { cfg } from './options.js';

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

export function createConditionPicker(onShow = () => {}) {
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
      $(id).value = setup[id];
    }
    schedule.hidden = cfg.get('mode') === 'trial';
    if (!schedule.hidden) render(setup, laps());
    onShow();
  }
  $('laps').addEventListener('input', () => show());
  return { read, show };
}
