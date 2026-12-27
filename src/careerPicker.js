// Career: the championship ladder dialog and the block it adds to the results screen.
import { CHAMPIONSHIPS, POINTS, championship, cleanCareer, newSeason, unlocked, standings, scoreRound } from './sim/career.js';
import { circuitPhoto } from './circuitPhotos.js';
import { TRACKS } from './sim/tracks.js';
import { VEHICLES, CLASSES } from './sim/vehicles.js';
import { LABEL } from './sim/conditions.js';
import { showCar } from './carCard.js';
import { prefs, esc } from './prefs.js';

const load = () => cleanCareer(prefs.get('career'));
const save = (career) => prefs.set('career', career);
const trackName = (id) => TRACKS.find((t) => t.id === id)?.name ?? id;
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
export const careerSeason = (id) => load()[id];

function table(rows, limit) {
  // The top of the table, and the player's row if it is further down.
  const me = rows.find((r) => r.isPlayer);
  const shown = rows.slice(0, limit);
  if (!shown.includes(me)) shown.splice(limit - 1, 1, me);
  return '<table class="careerTable">' + shown.map((r) =>
    `<tr${r.isPlayer ? ' class="me"' : ''}><td>${r.pos}</td><td><span class="c" style="background:${esc(r.color)}"></span>${esc(r.name)}</td><td>${esc(r.team)}</td><td>${r.pts}</td></tr>`).join('') + '</table>';
}

// `me` is { name, team, color } for the player's row; `drive(championship, season)` starts the next round.
export function createCareerPicker(dialog, me, drive) {
  const list = dialog.querySelector('#careerList'), detail = dialog.querySelector('#careerDetail');
  const go = dialog.querySelector('#driveCareer'), again = dialog.querySelector('#careerAgain');
  let selected = CHAMPIONSHIPS[0];

  function select(c) {
    selected = c;
    const career = load(), s = career[c.id], open = unlocked(career, c.id), car = VEHICLES[c.vehicle];
    const over = s && s.round >= c.rounds.length, live = s && s.round > 0 && !over;
    for (const b of list.children) b.setAttribute('aria-pressed', b.dataset.id === c.id);
    const next = c.rounds[live ? s.round : 0];
    const rounds = c.rounds.map(([track, time, weather], i) => {
      const place = live || over ? s.places[i] : null;
      const mark = place == null ? '' : place ? `P${place} · ${POINTS[place - 1] ?? 0} pts` : 'No finish';
      return `<li${live && i === s.round ? ' class="next"' : ''}><span>${i + 1}</span><b>${esc(trackName(track))}</b><small>${LABEL[time]} · ${LABEL[weather]}</small><em>${mark}</em></li>`;
    }).join('');
    const before = CHAMPIONSHIPS[CHAMPIONSHIPS.indexOf(c) - 1];
    detail.innerHTML = `
      <div class="momentVenue" style="background-image:linear-gradient(transparent, #090b11), url('${circuitPhoto(next[0])}')">
        <span class="step">${c.rounds.length} rounds · ${c.laps} laps each · ${c.level} rivals</span>
        <h3>${c.name}</h3>
      </div>
      <div class="momentCar"><img alt="">
        <div><span class="step">${CLASSES[car.classId]}</span><b>${car.name}</b></div>
      </div>
      <div class="careerBody">
        <p>${open ? c.blurb : `Locked. Finish in the top three of the ${before.name} to open it.`}</p>
        ${s?.final ? `<p class="best">Best result: <b>${s.final === 1 ? 'Champion' : ordinal(s.final)}</b></p>` : ''}
        <ol class="careerRounds">${rounds}</ol>
        ${live || over ? '<span class="step">Standings</span>' + table(standings(s, me(s.team)), 5) : ''}
      </div>`;
    showCar(detail.querySelector('.momentCar img'), c.vehicle, live || over ? s.team : me().teamIndex);
    go.disabled = !open;
    go.textContent = !open ? 'LOCKED' : over ? 'NEW SEASON ▸' : live ? `ROUND ${s.round + 1} · ${trackName(next[0]).toUpperCase()} ▸` : 'START SEASON ▸';
    again.hidden = !live;
  }

  function render() {
    const career = load();
    const won = CHAMPIONSHIPS.filter((c) => career[c.id]?.final === 1).length;
    dialog.querySelector('#careerCount').textContent = `${won} / ${CHAMPIONSHIPS.length} titles`;
    list.replaceChildren(...CHAMPIONSHIPS.map((c, i) => {
      const s = career[c.id], open = unlocked(career, c.id);
      const b = document.createElement('button');
      b.dataset.id = c.id;
      const state = !open ? 'Locked' : s?.round > 0 && s.round < c.rounds.length ? `Round ${s.round + 1} of ${c.rounds.length}`
        : s?.final ? (s.final === 1 ? 'Champion' : ordinal(s.final)) : c.level;
      b.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span><b>${c.name}</b><small class="${!open ? 'locked' : s?.final === 1 ? 'done' : c.level.toLowerCase()}">${state}</small>`;
      b.onclick = () => select(c);
      return b;
    }));
    select(selected);
  }

  dialog.querySelector('#closeCareer').onclick = () => dialog.close();
  again.onclick = () => {
    // Give up the season in progress; the best result so far is kept.
    const career = load(), s = career[selected.id];
    career[selected.id] = newSeason(s.team, s.final);
    save(career);
    render();
  };
  go.onclick = () => {
    const career = load(), c = selected;
    if (!unlocked(career, c.id)) return;
    let s = career[c.id];
    if (!s || s.round >= c.rounds.length || s.round === 0) { s = newSeason(me().teamIndex, s?.final ?? null); career[c.id] = s; save(career); }
    dialog.close();
    drive(c, s);
  };

  return (id) => {
    const career = load();
    // Open on the season in progress, or the furthest championship that is open.
    selected = championship(id) ?? CHAMPIONSHIPS.find((c) => career[c.id]?.round > 0 && career[c.id].round < c.rounds.length)
      ?? CHAMPIONSHIPS.filter((c) => unlocked(career, c.id)).at(-1);
    render();
    if (!dialog.open) dialog.showModal();
    go.focus();
  };
}

// Score the round that has just finished and put the outcome above the results buttons.
// Returns what happened so the caller can label its buttons; a round is scored once.
export function showCareerResult(el, race, settings, me) {
  const c = championship(settings.career.id), career = load();
  let out = settings.career.result;
  if (!out) {
    const season = career[c.id] ?? newSeason(settings.team);
    if (season.round !== settings.career.round) return null; // (already scored elsewhere, or the season was reset)
    out = scoreRound(c, season, race.order.map((e) => ({ short: e.short, isPlayer: e.isPlayer, dnf: e.dnf, dsq: e.dsq })));
    career[c.id] = out.season;
    save(career);
    settings.career.result = out;
  }
  const rows = standings(out.season, me), mine = rows.find((r) => r.isPlayer);
  const nextC = CHAMPIONSHIPS[CHAMPIONSHIPS.indexOf(c) + 1];
  const title = !out.done ? `ROUND ${settings.career.round + 1} OF ${c.rounds.length} · ${out.place ? '+' + out.gained + ' PTS' : 'NO POINTS'}`
    : out.finalPlace === 1 ? 'CHAMPION' : `SEASON OVER · ${ordinal(out.finalPlace).toUpperCase()}`;
  const note = !out.done ? `You are ${ordinal(mine.pos)} in the standings with ${mine.pts} points. Next: ${esc(trackName(c.rounds[out.season.round][0]))}.`
    : out.finalPlace <= 3 ? (nextC ? `A top-three finish opens the ${nextC.name}.` : 'You have won everything there is to win.')
    : `Finish in the top three to open ${nextC ? 'the ' + nextC.name : 'the next step'}. The season can be run again.`;
  const block = document.createElement('div');
  block.className = 'careerResult';
  block.innerHTML = `<span class="step">Career · ${c.name}</span><h3 class="${out.done && out.finalPlace === 1 ? 'champ' : ''}">${title}</h3><p>${note}</p>${table(rows, 4)}`;
  el.querySelector('.careerResult')?.remove();
  el.insertBefore(block, el.firstChild); // (above the classification, which fills the screen on its own)
  return out;
}
