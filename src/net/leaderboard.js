import { VEHICLES } from '../sim/vehicles.js';

const host = 'https://kerbstone-gp-times.dascombe-2713.chatgpt.site';
const local = typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).get('boards') === 'local';
const base = local ? 'http://127.0.0.1:8792' : host;
let key;

// The secret is never part of a public row, URL, ghost or multiplayer profile.
function driverKey() {
  if (key) return key;
  const id = local ? 'kerbstone.driver.test' : 'kerbstone.driver.v1';
  try { key = localStorage.getItem(id); } catch { /* private browsing */ }
  if (!/^[0-9a-f]{64}$/.test(key)) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(id, key); } catch { /* tab only */ }
  }
  return key;
}

export async function requestBoard(board, action, data = {}) {
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${base}/v1/${board}/${action}`, {
      method: 'POST', credentials: 'omit', redirect: 'error', signal: controller.signal,
      body: JSON.stringify(action === 'ghost' ? {} : { ...data, key: driverKey() }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'offline');
    return result;
  } finally { clearTimeout(timeout); }
}

export const boardFor = race => [race.T.id, VEHICLES[race.player.vehicle].classId, race.weather].join('/');
export function unrankedReason(race) {
  if (race.trackLimits !== 'on') return 'Turn on track limits to rank globally.';
  if (!['dry', 'wet'].includes(race.weatherPlan)) return 'Choose fixed dry or wet weather to rank globally.';
  return '';
}

export function ghostFrames(record) {
  // (the record comes from the server: a trace that is not rows of numbers is no ghost (null: the
  // player's own best lap is shown instead), not a crash on every frame)
  const rows = (Array.isArray(record?.trace) ? record.trace : []).filter((r) => Array.isArray(r) && r.length >= 5 && r.slice(0, 5).every(Number.isFinite));
  return rows.length < 2 ? null : rows.map(([t, x, y, yaw, h]) => [t / 1000, x / 100, y / 100, yaw / 1000, h / 100]);
}

// Kept outside Race so a flashback cannot restore a previous start ticket.
export class OnlineTrial {
  constructor(race, name, notify, request = requestBoard) {
    this.race = race;
    this.board = boardFor(race);
    this.name = name;
    this.notify = notify;
    this.request = request;
    this.reason = unrankedReason(race);
  }

  cancel() {
    this.lap = null;
    this.skipStart = this.race.player.lapStart;
  }

  update() {
    const { race } = this, p = race.player, start = p.lapStart;
    if (!race.isTimeTrial || this.reason || p.autopilot || p.pit || start == null) return this.cancel();
    if (this.skipStart === start) return;
    const time = race.time - start;
    if (this.lap?.start !== start) {
      const last = this.lap;
      this.lap = null;
      if (last && last.recoveries === race.recoveries && p.lastLapValid && p.lastLap != null &&
          Math.abs(last.start + p.lastLap - start) < .001) {
        this.finish(last, Math.round(p.lastLap * 1000), p.lastSectors.map(s => Math.round(s * 1000)));
      }
      // Never start a partial lap after a rewind, reset or invalidation.
      if (time > .06 || !p.lapValid) return this.cancel();
      const ticket = this.request(this.board, 'start').then(r => r.ticket, () => null);
      this.lap = { ticket, start, recoveries: race.recoveries, downforce: p.body.p.downforce, trace: [] };
    }
    if (!p.lapValid || time > 600 || this.lap.recoveries !== race.recoveries) return this.cancel();
    const { trace } = this.lap, t = Math.round(time * 1000);
    if (trace.length && t - trace.at(-1)[0] < 100) return;
    const b = p.body, yaw = Math.atan2(Math.sin(b.psi), Math.cos(b.psi));
    trace.push([t, Math.round(b.X * 100), Math.round(b.Y * 100), Math.round(yaw * 1000), Math.round(p.h * 100), Math.round(p.s * 100)]);
  }

  async finish(lap, ms, sectors) {
    const ticket = await lap.ticket;
    if (!ticket) return this.notify('SESSION ONLY · NO ONLINE START');
    try {
      const { improved, me } = await this.request(this.board, 'lap', {
        ticket, name: this.name, vehicle: this.race.player.vehicle, downforce: lap.downforce, ms, sectors, trace: lap.trace,
      });
      if (improved) this.notify(me.rank === 1 ? 'WORLD RECORD · #1' : 'PERSONAL BEST · GLOBAL #' + me.rank);
    } catch (err) {
      const declined = ['start', 'lap', 'duplicate'].includes(err.message);
      this.notify(declined ? 'SESSION ONLY · LAP NOT VERIFIED' : 'SESSION ONLY · LEADERBOARD OFFLINE');
    }
  }
}
