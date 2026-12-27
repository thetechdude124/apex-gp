import { fmtTime } from './hud.js';
import { SETUPS, VEHICLES } from './sim/vehicles.js';

const $ = id => document.getElementById(id);

export class TrialGarage {
  constructor(onReturn, leaders) {
    this.leaders = leaders;
    $('sessionTab').onclick = () => this.switchBoard(false);
    $('globalTab').onclick = () => this.switchBoard(true);
    this.dialog = $('trialGarage');
    this.tabs = [...this.dialog.querySelectorAll('[role=tab]')];
    for (const tab of this.tabs) {
      tab.onclick = () => this.select(tab);
      tab.onkeydown = event => {
        const key = event.key;
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
        event.preventDefault();
        const step = key === 'ArrowLeft' ? -1 : 1;
        const index = (this.tabs.indexOf(tab) + step + this.tabs.length) % this.tabs.length;
        const next = key === 'Home' ? this.tabs[0] : key === 'End' ? this.tabs.at(-1) : this.tabs[index];
        this.select(next);
        next.focus();
      };
    }
    $('trialWings').innerHTML = Object.entries(SETUPS).map(([value, preset]) =>
      `<label><input type="radio" name="trialDownforce" value="${value}"><b>${preset.name}</b><span>${preset.detail}</span></label>`
    ).join('');
    // Keep the car on its marks until the driver explicitly releases it.
    this.dialog.oncancel = event => { event.preventDefault(); $('trialReturn').focus(); };
    $('trialReturn').onclick = () => {
      const choice = $('trialWings').querySelector('input:checked');
      if (choice && onReturn(choice.value)) {
        leaders.leaveGarage();
        this.race = null;
        this.dialog.close();
      }
    };
  }

  get isOpen() { return this.dialog.open; }

  select(active) {
    for (const tab of this.tabs) {
      const selected = tab === active;
      tab.classList.toggle('on', selected);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      $(tab.getAttribute('aria-controls')).hidden = !selected;
    }
  }

  switchBoard(global) {
    for (const [tab, active] of [[$('sessionTab'), !global], [$('globalTab'), global]]) {
      tab.classList.toggle('on', active);
      tab.setAttribute('aria-pressed', String(active));
    }
    $('sessionBoard').hidden = global;
    $('pitBoard').hidden = !global;
    if (global) this.leaders.openGarage(this.race, this.activeGhost());
    else this.leaders.leaveGarage();
  }

  open(race, activeGhost) {
    this.race = race;
    this.activeGhost = activeGhost;
    $('globalTab').hidden = !!race.practiceKmh;
    this.switchBoard(false);
    const p = race.player;
    $('trialVenue').textContent = `${race.T.name} · ${VEHICLES[p.vehicle].name}`;
    $('trialBest').textContent = fmtTime(p.bestLap);
    for (const radio of $('trialWings').querySelectorAll('input')) radio.checked = radio.value === p.body.p.downforce;
    const laps = race.trialLaps.slice().sort((a, b) => a.time - b.time);
    const table = $('sessionBoard').querySelector('table');
    $('trialEmpty').hidden = laps.length > 0;
    table.hidden = !laps.length;
    table.tBodies[0].innerHTML = laps.map(({ lap, time, downforce }, i) => {
      // Compare the displayed millisecond times so the gaps add up.
      const gap = Math.round(time * 1000) - Math.round(laps[0].time * 1000);
      return `<tr><td>${i + 1}</td><td>${lap}</td><td>${SETUPS[downforce].name}</td><td>${fmtTime(time)}</td><td>${i ? fmtTime(gap / 1000, true) : '—'}</td></tr>`;
    }).join('');
    $('sessionBoard').scrollTop = 0;
    this.select(this.tabs[0]);
    this.dialog.showModal();
  }
}
