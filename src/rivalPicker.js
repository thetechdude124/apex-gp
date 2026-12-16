import { CLASSES, VEHICLES } from './sim/vehicles.js';
import { GRID_MODELS, modelCounts } from './sim/grid.js';

// Shared by Grand Prix setup and the host's room settings.
export function createRivalPicker(el, onChange) {
  el.classList.add('rivalPicker');
  el.innerHTML = `<div class="rivalHead">
      <strong aria-live="polite"></strong>
      <button type="button" class="autoMix">Auto</button>
      <button type="button" class="clearMix">Clear</button>
    </div>
    <div class="rivalHint"></div>`;
  const auto = el.querySelector('.autoMix'), clear = el.querySelector('.clearMix');
  auto.onclick = () => onChange(null);
  clear.onclick = () => onChange({});
  let counts;
  const rows = GRID_MODELS.map((id, i) => {
    const { name, classId } = VEHICLES[id];
    const first = VEHICLES[GRID_MODELS[i - 1]]?.classId !== classId;
    const row = document.createElement('div');
    row.className = 'rivalRow' + (first ? ' first' : '');
    row.innerHTML = `<small>${first ? CLASSES[classId] : ''}</small><span>${name}</span>
      <div class="stepper">
        <button type="button" aria-label="Fewer ${name} rivals">−</button>
        <input type="number" min="0" inputmode="numeric" aria-label="${name} rivals" data-vehicle="${id}">
        <button type="button" aria-label="More ${name} rivals">+</button>
      </div>`;
    el.append(row);
    const [less, more] = row.querySelectorAll('button'), input = row.querySelector('input');
    const set = n => onChange({ ...counts, [id]: Math.max(0, Math.min(+input.max, Math.floor(n))) });
    less.onclick = () => set(+input.value - 1);
    more.onclick = () => set(+input.value + 1);
    input.oninput = () => { if (input.value !== '') set(+input.value); };
    input.onchange = () => { if (input.value === '') set(0); };
    return { id, less, more, input };
  });

  return (models, capacity, automatic, readOnly = false) => {
    counts = modelCounts(models);
    const free = capacity - models.length;
    el.querySelector('strong').textContent = `AI rivals · ${models.length} / ${capacity}`;
    el.querySelector('.rivalHint').textContent = free < 0 ? `Remove ${-free} AI rival${free < -1 ? 's' : ''} to fit all drivers.`
      : 'Front to back · Player cars count separately';
    auto.setAttribute('aria-pressed', automatic);
    auto.disabled = clear.disabled = readOnly;
    for (const { id, less, more, input } of rows) {
      const value = counts[id] || 0;
      input.max = value + Math.max(0, free);
      input.value = value;
      input.disabled = readOnly;
      less.disabled = readOnly || !value;
      more.disabled = readOnly || free <= 0;
    }
  };
}
