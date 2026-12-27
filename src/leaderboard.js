import { fmtTime } from './hud.js';
import { prefs } from './prefs.js';
import { circuitLabel, circuitPhoto } from './circuitPhotos.js';
import { TRACKS } from './sim/tracks.js';
import { CLASSES, VEHICLES, SETUPS } from './sim/vehicles.js';
import { boardFor, requestBoard, unrankedReason } from './net/leaderboard.js';

const $ = id => document.getElementById(id);
const time = ms => fmtTime(ms / 1000);
const filters = ['leaderTrack', 'leaderClass', 'leaderWeather'];

// Use a stable alias for an unnamed driver, independent of the private key.
export function publicDriver() {
  const name = String(prefs.get('driverName', '')).replace(/[<>&\p{C}]/gu, '').trim().slice(0, 24);
  if (name) return name;
  let alias = prefs.get('trialAlias');
  if (!alias) {
    alias = 'Driver ' + Math.floor(10000 + Math.random() * 90000);
    prefs.set('trialAlias', alias);
  }
  return alias;
}

export function syncSharing() {
  for (const span of document.querySelectorAll('.publicDriver')) span.textContent = publicDriver();
  $('postLaps').checked = $('postGlobal').checked = prefs.get('postLaps', true);
}

export class Leaderboard {
  constructor(drive, changeGhost, onSharing) {
    this.drive = drive;
    this.changeGhost = changeGhost;
    this.onSharing = onSharing;
    this.dialog = $('leaders');
    this.revision = 0;
    for (const t of TRACKS) $('leaderTrack').add(new Option(circuitLabel(t), t.id));
    for (const [id, label] of Object.entries(CLASSES)) $('leaderClass').add(new Option(label, id));
    for (const id of filters) $(id).onchange = () => this.load();
    for (const id of ['postLaps', 'postGlobal']) $(id).onchange = () => {
      const enabled = $(id).checked;
      prefs.set('postLaps', enabled);
      syncSharing();
      this.onSharing?.(enabled);
    };
    syncSharing();
    $('closeLeaders').onclick = () => this.dialog.close();
    this.dialog.onclose = () => this.revision++;
    $('leaderRefresh').onclick = () => this.load();
    $('driveBoard').onclick = () => this.start(null);
    $('raceGhost').onclick = () => this.download(true);
    $('saveGhost').onclick = () => this.download(false);
    $('ownGhost').onclick = () => {
      this.revision++;
      this.active = null;
      this.changeGhost(null);
      this.showGhostOptions();
    };
  }

  open(settings) {
    this.race = null;
    this.active = null;
    $('leaderTrack').value = settings.track;
    $('leaderClass').value = VEHICLES[settings.vehicle].classId;
    $('leaderWeather').value = ['rainy', 'wet'].includes(settings.weather) ? 'wet' : 'dry';
    $('menuBoard').append($('globalPanel'));
    syncSharing();
    this.dialog.showModal();
    this.load();
  }

  openGarage(race, active) {
    this.race = race;
    this.active = active;
    $('pitBoard').append($('globalPanel'));
    this.load();
  }

  leaveGarage() {
    this.revision++;
    this.race = null;
    this.active = null;
  }

  start(record) {
    this.revision++;
    this.dialog.close();
    this.drive(...this.board.split('/'), record);
  }

  async load() {
    // Ignore late replies after switching filters, closing, or leaving the pit.
    const revision = ++this.revision;
    this.board = this.race ? boardFor(this.race) : filters.map(id => $(id).value).join('/');
    this.leader = null;
    if (!this.race) $('leaderStatus').style.setProperty('--circuit', `url("${circuitPhoto($('leaderTrack').value)}")`);
    $('myRank').textContent = '';
    $('leaderStatus').textContent = 'Loading times…';
    $('leaderStatus').hidden = false;
    $('leaderScroll').scrollTop = 0;
    $('leaderTable').hidden = true;
    this.showGhostOptions();
    try {
      const { rows, me } = await requestBoard(this.board, 'read');
      if (revision !== this.revision) return;
      const table = $('leaderTable'), body = table.tBodies[0];
      body.replaceChildren();
      for (const [i, entry] of rows.entries()) {
        const row = body.insertRow();
        const gap = i ? fmtTime((entry.ms - rows[0].ms) / 1000, true) : '—';
        for (const text of [i + 1, entry.name, VEHICLES[entry.vehicle].name, SETUPS[entry.downforce].name, time(entry.ms), gap]) {
          row.insertCell().textContent = text;
        }
        row.cells[1].title = entry.name + ' · ' + VEHICLES[entry.vehicle].name;
        if (me?.rank === i + 1) row.className = 'mine';
      }
      $('myRank').textContent = me ? `Your rank #${me.rank} · Best ${time(me.ms)}` : 'No global time yet';
      table.hidden = !rows.length;
      $('leaderStatus').hidden = !!rows.length;
      $('leaderStatus').textContent = this.race ? 'No times yet. Set the first valid lap.' :
        `Set the first time at ${$('leaderTrack').selectedOptions[0].textContent}.`;
      this.leader = rows[0];
      this.showGhostOptions();
    } catch {
      if (revision === this.revision) $('leaderStatus').textContent = 'Leaderboard offline. You can still drive and compare session times.';
    }
  }

  showGhostOptions() {
    const pit = !!this.race;
    $('raceGhost').hidden = !this.leader || this.active?.ms === this.leader.ms;
    $('saveGhost').hidden = !this.leader;
    $('ownGhost').hidden = !this.active;
    $('raceGhost').disabled = $('saveGhost').disabled = false;
    $('raceGhost').textContent = pit ? 'Use record ghost' : 'Race record ghost';
    const note = this.active ? `Racing ${this.active.name} · ${time(this.active.ms)}` :
      this.leader ? `Record ghost · ${VEHICLES[this.leader.vehicle].name} · ${SETUPS[this.leader.downforce].name} downforce` : '';
    const info = pit ? [CLASSES[this.race.player.classId], this.race.weather === 'wet' ? 'Wet' : 'Dry',
      unrankedReason(this.race) || (!prefs.get('postLaps', true) ? 'Sharing off' : '')].filter(Boolean).join(' · ') : '';
    $('ghostNote').textContent = [info, note].filter(Boolean).join(' — ');
  }

  async download(drive) {
    const revision = ++this.revision;
    $('raceGhost').disabled = $('saveGhost').disabled = true;
    $('ghostNote').textContent = 'Downloading record…';
    try {
      const record = await requestBoard(this.board, 'ghost');
      if (revision !== this.revision) return;
      if (record.board !== this.board || !record.trace?.length) throw Error('Missing ghost');
      if (drive && !this.race) return this.start(record);
      if (drive) {
        this.active = record;
        this.changeGhost(record);
      } else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(record)], { type: 'application/json' }));
        link.download = 'kerbstone-' + record.board.replaceAll('/', '-') + '-' + record.ms + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
      this.showGhostOptions();
    } catch {
      if (revision !== this.revision) return;
      this.showGhostOptions();
      $('ghostNote').textContent = 'Ghost unavailable. Refresh the board and try again.';
    }
  }
}
