import { MOMENTS, objective } from './sim/moments.js';
import { circuitPhoto } from './circuitPhotos.js';
import { TRACKS } from './sim/tracks.js';
import { VEHICLES, CLASSES } from './sim/vehicles.js';
import { showCar } from './carCard.js';
import { cfg } from './options.js';
import { prefs } from './prefs.js';

const weather = { dry: 'Dry', wet: 'Rain', raining: 'Rain arriving', drying: 'Drying track' };
const time = { day: 'Day', sunset: 'Golden hour', night: 'Night', overcast: 'Overcast' };
const completed = m => prefs.get('moment-' + m.id) === true;

export function createMomentPicker(dialog, drive) {
  const list = dialog.querySelector('#momentList'), detail = dialog.querySelector('#momentDetail');
  let selected = MOMENTS.find(m => !completed(m)) ?? MOMENTS[0];

  function select(m) {
    selected = m;
    const car = VEHICLES[m.vehicle], track = TRACKS.find(t => t.id === m.track);
    for (const b of list.children) b.setAttribute('aria-pressed', b.dataset.id === m.id);
    detail.innerHTML = `
      <div class="momentVenue" style="background-image:linear-gradient(transparent, #090b11), url('${circuitPhoto(m.track)}')">
        <span class="step">${track.name} · ${time[m.time]} · ${weather[m.weather]}</span>
        <h3>${m.name}</h3>
      </div>
      <div class="momentCar"><img alt="">
        <div><span class="step">${CLASSES[car.classId]}</span><b>${car.name}</b></div>
      </div>
      <div class="momentTask">
        <span class="step">P${m.start} of ${m.cars} · ${m.left} lap${m.left === 1 ? '' : 's'} left</span>
        <strong>${objective(m)}</strong>
        <p>${m.brief}</p>
      </div>`;
    showCar(detail.querySelector('.momentCar img'), m.vehicle, cfg.get('team'));
  }

  dialog.querySelector('#closeMoments').onclick = () => dialog.close();
  dialog.querySelector('#driveMoment').onclick = () => { dialog.close(); drive(selected); };

  return () => {
    dialog.querySelector('#momentCount').textContent = `${MOMENTS.filter(completed).length} / ${MOMENTS.length} complete`;
    list.replaceChildren(...MOMENTS.map((m, i) => {
      const b = document.createElement('button');
      b.dataset.id = m.id;
      b.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span><b>${m.name}</b>
        ${completed(m) ? '<span class="done" aria-label="Complete">✓</span>' : ''}
        <small class="${m.difficulty.toLowerCase()}">${m.difficulty}</small>`;
      b.onclick = () => select(m);
      return b;
    }));
    select(selected);
    dialog.showModal();
    list.querySelector('[aria-pressed=true]').focus();
  };
}

export function showMomentResult(el, race, result) {
  const m = race.opts.moment, p = race.player;
  if (result.success) prefs.set('moment-' + m.id, true);
  const adjusted = p.penalty && p.finCross != null ? ` · Includes +${p.penalty}s` : '';
  el.innerHTML = `<div class="momentResult">
    <span class="step">Race Moments · ${m.name}</span>
    <h2 class="${result.success ? 'up' : 'down'}">${result.success ? 'MOMENT COMPLETE' : 'OBJECTIVE MISSED'}</h2>
    <div>Started P${m.start} &nbsp; → &nbsp; <strong>${result.finish}</strong>${adjusted}</div>
    <p>${objective(m)} · ${race.T.name}</p>
    <div class="btns"><button class="go" id="resRestart">RETRY MOMENT</button><button id="resMoments">RACE MOMENTS</button><button id="resMenu">MAIN MENU</button></div>
  </div>`;
  el.style.display = 'block';
}
