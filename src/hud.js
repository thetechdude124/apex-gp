// DOM HUD: timing tower, lap/sector timing, delta, speed/gear/rev lights, ERS/DRS,
// pedal bars, minimap, toasts, start lights, results.
import { CLASSES, VEHICLES, damagePart } from './sim/vehicles.js';
import { qualifyingGrid } from './sim/grid.js';
import { LABEL, period } from './sim/conditions.js';
import { objective } from './sim/moments.js';
import { bindings } from './bindings.js';
import { esc } from './prefs.js';
import { BOX_CUE, BOX_LENGTH, BOX_WIDTH, TURN_IN, boxBrakeDistance, brakingDistance, overPitLimit } from './sim/pit.js';
import { COMPOUNDS } from './sim/physics.js';
import { lapDelta } from './lapDelta.js';
import { sampleTraffic, trackRows } from './trackRelative.js';

const $ = (id) => document.getElementById(id);
// Keep the narrow timing tower compact beside tyre badges and gaps.
const towerClass = { formA: 'GF', proto1: 'HYP', formB: 'FJ', proto2: 'LMP2', gtc: 'GT3' };

// Keep the first three and a contiguous window around the driver. Qualifying
// has room for twenty times, the live race shows at most eight positions.
function towerRows(order, limit = 20) {
  if (order.length <= limit) return order;
  const count = limit - 3;
  const start = Math.min(order.length - count, Math.max(3, order.findIndex(e => e.isPlayer) - Math.floor(count / 2)));
  return [...order.slice(0, 3), ...order.slice(start, start + count)];
}

function standingsInterval(race, e) {
  // Use the full order even if the preceding row has been cropped out.
  const ahead = race.order[e.pos - 2];
  if (!ahead) return race.state === 'finished' ? 'WINNER' : 'LEADER';
  if (e.finishedAt != null && ahead.finishedAt != null) {
    const laps = ahead.finLaps - e.finLaps;
    return laps > 0 ? `+${laps} LAP` : fmtTime(e.finishedAt - ahead.finishedAt, true);
  }
  // A finisher is still driving a cool-down lap. Count only race distance.
  const distance = ahead.finLaps != null && ahead.finishedAt != null ? (ahead.finLaps + 1) * race.T.length : ahead.dist;
  const laps = Math.floor((distance - e.dist) / race.T.length);
  return laps > 0 ? `+${laps} LAP` : `+${Math.max(0, e.interval).toFixed(1)}`;
}

function raceTower(race, player, relative) {
  sampleTraffic(race);
  const rows = relative ? trackRows(race, player) :
    towerRows(race.order, 8).map(e => ({ e, gap: standingsInterval(race, e) }));
  const key = bindings.keys('tower').find(Boolean);
  const hint = key ? `<kbd>${esc(bindings.label(key))}</kbd>` : '';
  const title = relative ? 'ON TRACK' : 'STANDINGS';
  const legend = relative ? '↑ AHEAD &nbsp; ↓ BEHIND' : 'INTERVAL';
  let html = `<div class="towerHead">${hint}${title}<span>${legend}</span></div>`;
  for (const [i, { e, gap }] of rows.entries()) {
    const skipped = !relative && i > 0 && rows[i - 1].e.pos + 1 < e.pos;
    const flash = e.lastLapAt != null && race.time >= e.lastLapAt && race.time - e.lastLapAt < 3
      && e.lastLap > 0 && Number.isFinite(e.lastLap) && !e.dsq && !e.dnf;
    const reading = e.dsq ? 'DSQ' : e.dnf ? 'OUT' : flash ? `<small>LAP</small> ${fmtTime(e.lastLap)}` : gap;
    const status = e.driveThroughDue && !e.dsq ? '<em class="pen">DT</em>'
      : e.dmg > 0.15 && !e.dnf ? '<em class="pen">DMG</em>'
      : e.pit ? '<em class="pit">PIT</em>'
      : e.body.drsOpen ? '<em class="d">DRS</em>'
      : e.penalty ? `<em class="pen">+${e.penalty}s</em>` : '';
    const tyre = `<span class="ty" style="border-color:${COMPOUNDS[e.body.compound].color}">${e.body.compound}</span>`;
    const cls = race.mixed ? `<small class="category ${e.classId}">${towerClass[e.classId]}</small>` : '';
    html += `<div class="row${e.isPlayer ? ' me' : e.friend ? ' fr' : ''}${skipped ? ' split' : ''}">` +
      `<span class="p">P${e.pos}</span><span class="c" style="background:${esc(e.color)}"></span><span class="n">${esc(e.short)}</span>` +
      `${cls}${status}${tyre}<span class="g${flash ? ' lapTime' : ''}">${reading}</span></div>`;
  }
  return html;
}

// The classic tower: the whole running order, each car's gap to the leader.
const classicClass = { ...towerClass, proto2: 'P2' };
function classicTower(race) {
  const T = race.T, lead = race.order[0];
  let html = '';
  for (const e of race.order) {
    let gap;
    if (e.dsq) gap = 'DSQ';
    else if (e.dnf) gap = 'OUT';
    else if (e.pos === 1) gap = race.state === 'finished' ? 'WINNER' : 'LEADER';
    else if (e.finishedAt != null && lead.finishedAt != null) gap = (lead.finLaps ?? 0) > (e.finLaps ?? 0) ? `+${lead.finLaps - e.finLaps} LAP` : fmtTime(e.finishedAt - lead.finishedAt, true);
    else {
      const lapsDown = Math.floor((lead.dist - e.dist) / T.length);
      const g = e.gap > 0 ? e.gap : (lead.dist - e.dist) / Math.max(15, e.body.speed());
      gap = lapsDown >= 1 ? `+${lapsDown} LAP` : `+${g.toFixed(1)}`;
    }
    const status = e.driveThroughDue && !e.dsq ? '<em class="pen">DT</em>' : e.dmg > 0.15 && !e.dnf ? '<em class="pen">DMG</em>' : e.pit ? '<em class="pit">PIT</em>' : e.body.drsOpen ? '<em class="d">DRS</em>' : e.penalty ? `<em class="pen">+${e.penalty}s</em>` : '';
    const tyre = `<span class="ty" style="border-color:${COMPOUNDS[e.body.compound].color}">${e.body.compound}</span>`;
    html += `<div class="row${e.isPlayer ? ' me' : e.friend ? ' fr' : ''}"><span class="p">${e.pos}</span><span class="c" style="background:${esc(e.color)}"></span><span class="n">${esc(e.short)}</span>${race.mixed ? '<small>' + classicClass[e.classId] + '</small>' : ''}${status}${tyre}<span class="g">${gap}</span></div>`;
  }
  return html;
}

// Keep the speed roundel beside the pit instructions once past the line.
export function pitGateStatus(race, player) {
  const P = race.T.pit, p = player.pit;
  if (player.autopilot || player.finishedAt != null) return null;
  const distance = race.pitEntryDistance(player);
  if (distance != null) {
    const action = race.pitAssist ? 'Assist' : 'Entry line';
    // (arriving fast is not an offence: the limiter takes the car down to the lane speed at the line)
    if (race.pitLimit && !overPitLimit(P, player.body.speed())) return ['approach', 'LIMITER ON', `Entry line in ${Math.ceil(distance)} m`];
    return ['approach', 'PIT ENTRY', `${action} in ${Math.ceil(distance)} m`];
  }
  if (p) {
    const remaining = Math.max(0, Math.ceil(P.lim1 - p.r));
    const status = race.pitLimit ? 'Limiter on' : 'No speed limit';
    if (p.phase === 'stop') {
      const mark = p.assisted ? 'Pit assist' : p.extra < .05 ? 'Perfect stop' : `Off mark +${p.extra.toFixed(1)}s`;
      return ['req', `BOX ${player.box + 1} · ${COMPOUNDS[p.to].name.toUpperCase()}`, mark];
    }
    if (p.serviced && remaining <= 110 && p.assisted) {
      return ['req', `CONTROL IN ${remaining} M`, P.takeoverAtLimit ? 'At the exit signal' : 'At the green exit sign'];
    }
    // (a late dive into the lane is given back at half the lane speed, race.laneSpeed: say why the car is slow)
    const action = p.owed > .2 && p.cap < P.speed ? 'Late entry · limiter holding' : p.driveThrough ? 'Drive-through' : p.serviced ? `Exit in ${remaining} m` : `Box ${player.box + 1} · ${Math.ceil(Math.abs(p.box - p.r))} m`;
    return ['req', p.assisted ? 'PIT ASSIST ON' : status.toUpperCase(), action];
  }
  if (race.time - player.pitOutT < 3) {
    const divided = P.wall[Math.round(P.lim1 / race.T.ds)];
    const merge = P.exitPath?.long ? 'Follow the lane up the hill.'
      : divided ? 'Stay in lane until the wall ends.' : `Merge ${P.side > 0 ? 'right' : 'left'} when clear.`;
    return ['released', race.pitLimit ? 'LIMITER OFF' : 'PIT EXIT', merge];
  }
  return null;
}

// Show the target and live speed as soon as the car takes the entry road.
// The braking distance determines when the cue turns red.
export function pitSignal(race, e) {
  const p = e.pit, P = race.T.pit;
  if (e.autopilot || e.finishedAt != null) return null;
  const assisted = p?.assisted ?? race.pitAssist;
  let entry = 0;
  if (!p) {
    const distance = race.pitEntryDistance(e);
    if (distance == null) return null;
    if (race.pitLimit) {
      const v = e.body.speed(), fast = overPitLimit(P, v);
      const limit = Math.round(P.speed * 3.6), speed = Math.round(v * 3.6);
      const brake = fast && distance < brakingDistance(e, P.speed) + 8;
      // No speeding penalty: above the lane speed the cue only says where the limiter takes over.
      // (assist on or off, it is the limiter that brakes for the line: race.pitApproachInput)
      const action = brake ? (assisted ? 'ASSIST BRAKING' : 'LIMITER BRAKING') : fast ? 'LIMITER WILL BRAKE' : 'LIMITER ON';
      // (a fraction over the limit reads "60+": the limiter has not picked the car up yet)
      return [brake ? 'red' : fast ? 'blue' : 'green', action, `ENTRY LINE IN ${Math.ceil(distance)} M`,
        { limit, speed: fast && speed === limit ? `${speed}+` : speed }];
    }
    if (e.driveThroughDue || race.pitRule === 'off') return null;
    entry = distance;
  }
  if (p?.phase === 'stop') {
    if (p.jump > 0) return ['red', 'EARLY RELEASE', `HOLD · ${p.jump.toFixed(1)} s`];
    const hold = p.assisted ? 'HOLD' : 'HOLD BRAKE';
    if (p.stopT >= p.dur) return ['red', hold, 'TRAFFIC IN PIT LANE'];
    return ['red', p.assisted ? 'TYRE CHANGE' : hold, `${p.assisted ? 'PIT ASSIST' : 'TYRE CHANGE'} · ${(p.dur - p.stopT).toFixed(1)} s`];
  }
  if (p?.serviced) {
    if (p.greenAt != null && (p.t - p.greenAt < 2 || p.r - p.box < 4)) {
      const merge = (P.boxSide ?? P.side) > 0 ? 'RIGHT' : 'LEFT';
      return ['green', 'GO', p.assisted ? 'PIT ASSIST ON' : `REJOIN ${merge} WHEN CLEAR`];
    }
    return null;
  }
  const db = P.boxes[e.box] - (p?.r ?? P.lim0) + entry;
  const keyboard = !assisted && p && e.input?.keySteer != null;
  // Lead the painted bar by the time it takes to switch keys.
  const brake = db - (assisted ? boxBrakeDistance(e) : brakingDistance(e)) - (keyboard ? .16 * p.v : 0);
  const turnDist = P.turnIn ?? TURN_IN;
  if (db > turnDist + 16 && brake > 22) return null;
  const toBox = ((P.boxAt?.(p?.r ?? P.lim0) ?? P.boxD) - (p?.lat ?? e.d * P.side)) * P.side;
  const turn = toBox > 0 ? 'LEFT' : 'RIGHT';
  const lateral = Math.abs(toBox) < .35 ? 'CENTRED' : `${Math.abs(toBox).toFixed(1)} M ${turn}`;
  if (assisted) {
    const action = race.boxBusy(e) ? 'BOX BUSY' : brake <= .5 ? 'BRAKING' : db > turnDist || Math.abs(toBox) < .9 ? 'PIT ASSIST' : `TURNING ${turn}`;
    return [brake <= .5 ? 'red' : 'blue', action, `BOX ${e.box + 1} · ${Math.ceil(db)} M`];
  }
  if (db < -BOX_LENGTH) return ['amber', 'BOX PASSED', 'HOLD BRAKE TO REVERSE'];
  if (db < 5 && e.body.speed() < 2) {
    if (race.boxBusy(e)) return ['amber', 'BOX BUSY', 'WAIT FOR YOUR TEAMMATE'];
    const target = Math.abs(toBox) > BOX_WIDTH ? `STEER ${turn}` : db > BOX_LENGTH ? 'ROLL FORWARD' : 'STOP';
    return ['amber', target, `${Math.abs(db).toFixed(1)} M ${db < 0 ? 'LONG' : 'SHORT'} · ${lateral}`];
  }
  if (brake <= .5 || p?.brakeError != null && e.input?.brake > .1) {
    return ['red', 'BRAKE', `${Math.max(0, db).toFixed(1)} M · ${lateral}`];
  }
  const cue = keyboard ? turnDist + 6 : turnDist;
  const action = p?.align ? 'LINING UP' : db > cue ? `TURN IN ${Math.ceil(db - cue)} M`
    : Math.abs(toBox) < .9 ? 'STRAIGHTEN' : keyboard && toBox * (P.boxSide ?? P.side) > 0 ? `TAP ${turn}` : `TURN ${turn}`;
  return ['blue', action, `BOX ${e.box + 1} · BRAKE IN ${Math.ceil(brake)} M`];
}

// Show the basics on lap one. Keep the braking prompts in sync with the
// overhead boards on every lap, in both solo practice and the short race.
function practiceCue(race, player, kmh) {
  if (!race.racing || player.launchPending || player.finishedAt != null) return null;
  const { T } = race, { turns } = T.def;
  const key = id => `<kbd>${esc(bindings.text(id))}</kbd>`;
  if (Math.abs(player.d) > T.width / 2 || player.stuckT > 2.5) {
    return ['BACK TO THE ROAD', `Press ${key('reset')} to reset your car.`];
  }
  if (kmh < 5) return ['GET MOVING', `Hold ${key('throttle')} to accelerate.`];

  const s = player.s, ahead = s + player.body.speed() * .5;
  const i = turns.findIndex(t => ahead < t.end);
  const turn = turns[i];
  if (turn && (player.lap <= 1 || turn.brakeAt != null)) {
    const title = `TURN ${i + 1} OF ${turns.length} · ${turn.left ? 'LEFT' : 'RIGHT'}`;
    if (turn.brakeAt != null && s >= turn.brakeAt - 90 && s < turn.start) {
      if (s < turn.brakeAt) return [title, 'Brake at the red sign.'];
      if (kmh > turn.targetKmh + 4) {
        return [`BRAKE · TURN ${i + 1}`, `Hold ${key('brake')} to slow to ${turn.targetKmh} km/h.`, 'brake'];
      }
      if (ahead < turn.start) return [title, `Release the brake. Aim for ${turn.targetKmh} km/h.`];
    }
    if (ahead >= turn.start) {
      const steer = key(turn.left ? 'left' : 'right');
      return [title, turn.targetKmh ? `Steer with ${steer} at ${turn.targetKmh} km/h.` : `Tap ${steer} to follow the curve.`];
    }
  }
  return player.lap <= 1 ? ['STRAIGHT', 'Keep going and straighten the car.'] : null;
}

export function fmtTime(t, plus = false) {
  if (t == null || !isFinite(t)) return '--:--.---';
  const neg = t < 0; t = Math.abs(t);
  const m = Math.floor(t / 60), s = t - m * 60;
  const str = m > 0 ? `${m}:${s.toFixed(3).padStart(6, '0')}` : s.toFixed(3);
  return (neg ? '-' : plus ? '+' : '') + str;
}

export class HUD {
  constructor() {
    this.el = $('hud');
    this.tower = $('tower');
    this.mini = $('minimap');
    this.mctx = this.mini.getContext('2d');
    this.toastT = 0;
    this.lastEvt = 0;
    this.revLeds = [];
    const rev = $('revs');
    rev.innerHTML = '';
    for (let i = 0; i < 15; i++) { const d = document.createElement('i'); rev.appendChild(d); this.revLeds.push(d); }
  }

  setTrack(T) {
    this.T = T;
    this.towerT = 0;
    this.swapTower = false;
    delete this.shown?.tower;
    this.tower.innerHTML = '';
    this.tower.classList.remove('race');
    this.dmgWas = null;
    // minimap transform
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (let i = 0; i < T.N; i++) { minx = Math.min(minx, T.x[i]); maxx = Math.max(maxx, T.x[i]); miny = Math.min(miny, T.y[i]); maxy = Math.max(maxy, T.y[i]); }
    const W = this.mini.width, H = this.mini.height, pad = 14;
    const s = Math.min((W - 2 * pad) / (maxx - minx), (H - 2 * pad) / (maxy - miny));
    const ox = (W - (maxx - minx) * s) / 2, oy = (H - (maxy - miny) * s) / 2;
    this.mx = (x) => ox + (x - minx) * s;
    this.my = (y) => H - (oy + (y - miny) * s);
    const path = new Path2D();
    for (let i = 0; i <= T.N; i += 3) {
      const k = i % T.N;
      if (i === 0) path.moveTo(this.mx(T.x[k]), this.my(T.y[k])); else path.lineTo(this.mx(T.x[k]), this.my(T.y[k]));
    }
    path.closePath();
    this.path = path;
    // DRS zones (drawn green on the map) and the pit lane
    this.drsPath = new Path2D();
    for (const z of T.drs) {
      const n = (z.end - z.start + T.N) % T.N;
      for (let q = 0; q <= n; q += 3) { const k = (z.start + q) % T.N; if (q === 0) this.drsPath.moveTo(this.mx(T.x[k]), this.my(T.y[k])); else this.drsPath.lineTo(this.mx(T.x[k]), this.my(T.y[k])); }
    }
    this.pitPath = new Path2D();
    const P = T.pit, o = {};
    for (let r = P.e0; r <= P.x1; r += 8) {
      P.lanePos(r, P.exitPath || P.apron?.forkEnd != null || (P.bypass && r < P.e1) ? 0 : 22, o);
      if (r === P.e0) this.pitPath.moveTo(this.mx(o.x), this.my(o.y)); else this.pitPath.lineTo(this.mx(o.x), this.my(o.y));
    }
    this.drsShown = this.pitHtml = this.bannerHtml = null;
    // the same shapes in world coordinates, for the follow (heading-up) map
    const wp = (path, list) => list.forEach(([x, y], k) => (k ? path.lineTo(x, y) : path.moveTo(x, y)));
    this.wTrack = new Path2D();
    { const pts = []; for (let i = 0; i <= T.N; i += 2) { const k = i % T.N; pts.push([T.x[k], T.y[k]]); } wp(this.wTrack, pts); }
    this.wDrs = new Path2D();
    for (const z of T.drs) { const pts = []; const n = (z.end - z.start + T.N) % T.N; for (let q = 0; q <= n; q += 2) { const k = (z.start + q) % T.N; pts.push([T.x[k], T.y[k]]); } wp(this.wDrs, pts); }
    this.wPit = new Path2D();
    { const pts = []; for (let r = P.e0; r <= P.x1; r += 6) { P.lanePos(r, 0, o); pts.push([o.x, o.y]); } wp(this.wPit, pts); }
  }

  show(on) { this.el.style.display = on ? 'block' : 'none'; }

  toggleTower() {
    if (this.towerStyle !== 'live') return;
    this.swapTower = !this.swapTower;
    this.towerT = 0;
  }

  // Readouts that are set every frame but change a few times a second at most: the element is only
  // written when its text is different (a write, even of the same text, makes the browser lay it out again).
  put(id, text, html = false) {
    const shown = this.shown ??= {};
    if (shown[id] === text) return;
    shown[id] = text;
    if (html) $(id).innerHTML = text; else $(id).textContent = text;
  }

  update(race, player, dt) {
    const T = race.T;
    const b = player.body;
    const v = b.speed() * 3.6;
    this.put('speed', Math.round(v));
    this.put('gear', b.gear === -1 ? 'R' : b.gear === 0 ? 'N' : b.gear);
    const rpmF = (b.rpm / b.p.rpmMax - 0.56) / 0.44;
    const lit = Math.max(0, Math.min(15, Math.round(rpmF * 15)));
    const flash = rpmF > 0.97 && Math.floor(performance.now() / 70) % 2 === 0;
    this.revLeds.forEach((d, i) => {
      const on = i < lit;
      d.className = !on ? '' : flash ? 'p' : i < 5 ? 'g' : i < 10 ? 'r' : 'p';
    });
    $('ers').hidden = $('ersbar').parentElement.hidden = !b.p.ersCap || !!race.practiceKmh;
    if (b.p.ersCap) $('ersbar').style.width = `${(b.ers / b.p.ersCap) * 100}%`;
    $('ers').classList.toggle('on', b.deploying);
    this.put('ers', this.boost && b.deploying ? 'OVERTAKE' : 'ERS');
    const drs = $('drs');
    drs.hidden = !b.p.drsCd || !T.drs.length;
    const inZone = b.p.drsCd && race.inDrsZone(player.idx);
    drs.className = b.drsOpen ? 'open' : player.drsAvail && inZone ? 'avail' : player.drsAvail ? 'armed' : '';
    // big DRS indicator: says what the state is and, after each detection line, why
    {
      let cls = '', txt = '';
      const note = player.drsNote && race.time - player.drsNote.t < 3.5 ? player.drsNote : null;
      if (b.drsOpen) { cls = 'open'; txt = 'OPEN'; }
      else if (player.drsAvail && inZone) { cls = 'avail'; txt = 'AVAILABLE <small>press <kbd>SPACE</kbd></small>'; }
      else if (player.drsAvail) { cls = 'ready'; txt = `READY <small>${note && note.gap != null ? `gap ${note.gap.toFixed(1)}s · ` : ''}opens in the zone ahead</small>`; }
      else if (note && !player.pit && race.state === 'racing') {
        cls = 'no';
        txt = !note.enabled ? '<small>enabled from lap 2</small>' : note.gap == null ? '<small>no car ahead to chase</small>' : `<small>gap ${note.gap.toFixed(1)}s · need under 1.0s at the line</small>`;
      }
      const key = cls + txt;
      if (key !== this.drsShown) {
        this.drsShown = key;
        const el = $('drsbig');
        el.style.display = cls ? 'flex' : 'none';
        el.className = cls;
        $('drstxt').innerHTML = txt;
      }
    }
    $('thr').style.height = `${(player.input?.throttle || 0) * 100}%`;
    $('brk').style.height = `${(player.input?.brake || 0) * 100}%`;
    this.put('tyre', `${COMPOUNDS[b.compound].name[0]} ${Math.round((1 - b.tyreWear) * 100)}%`);
    $('tyre').style.color = COMPOUNDS[b.compound].color;

    // lap / position
    const n = race.entries.length;
    const moment = race.opts.moment;
    if (moment) {
      const left = race.laps - player.lap + 1;
      const status = player.finCross != null ? 'Chequered flag' : left === 1 ? 'Final lap' : `${left} laps left`;
      const detail = player.penalty ? `+${player.penalty}s at the flag` : b.warm < 1 ? 'Cold tyres' : 'No tyre changes';
      this.put('momentGoal', `<b>${moment.name}</b>${objective(moment)}<small>${status} · ${detail}</small>`, true);
    } else this.put('momentGoal', '', true);
    if (race.mode === 'race') {
      const classRank = race.mixed ? `<small>${CLASSES[player.classId]} · P${player.classPos}</small>` : '';
      const position = `<b>P${player.pos}</b><span>/${n}</span>${classRank}`;
      this.put('pos', position, true);
      const cap = race.practiceKmh ? `<small> · ${race.practiceKmh} km/h max</small>` : '';
      this.put('lap', `LAP <b>${Math.min(race.laps, Math.max(1, player.lap))}</b>/${race.laps}${cap}`, true);
    } else if (race.quali) {
      this.put('pos', '<b>Q</b>', true);
      this.put('lap', player.lap < 1 ? 'OUT <b>LAP</b>' : `FLYING LAP <b>${Math.min(2, race.quali.attempts + 1)}</b>/2`, true);
    } else if (race.practiceKmh) {
      this.put('pos', 'PRACTICE');
      this.put('lap', `${race.practiceKmh} km/h max`);
    } else {
      this.put('pos', '<b>TT</b>', true);
      this.put('lap', player.lapStart == null ? 'OUT <b>LAP</b>' : `LAP <b>${player.lap}</b>`, true);
    }
    // weather: what it is doing now and what the track is like
    {
      const w = race.wetness, r = race.rain;
      const surface = w < .08 ? 'DRY' : w < .38 ? 'DAMP' : w < .8 ? 'WET' : 'SOAKED';
      const sky = r > .76 ? 'HEAVY RAIN' : r > .35 ? 'RAIN' : r > .02 ? 'LIGHT RAIN'
        : w >= .08 ? 'DRYING' : LABEL[race.sky].toUpperCase();
      const active = race.forecast.timeSteps.length || race.forecast.weatherSteps.length;
      const txt = active || w || r ? (active ? LABEL[period(race.dayPhase)].toUpperCase() + ' · ' : '') + sky + ' · ' + surface : '';
      if (txt !== this.wxTxt) { this.wxTxt = txt; const el = $('wx'); el.textContent = txt; el.style.display = txt ? 'block' : 'none'; el.className = 'panel' + (w > .38 || r > .35 ? ' wet' : ''); }
    }
    const cur = player.lapStart != null ? race.time - player.lapStart : 0;
    this.put('curlap', fmtTime(cur));
    $('curlap').classList.toggle('invalid', !player.lapValid && player.lapStart != null);
    $('lapinv').style.display = !player.lapValid && player.lapStart != null && race.mode !== 'race' ? 'block' : 'none';
    this.put('lastlap', fmtTime(player.lastLap));
    this.put('bestlap', fmtTime(player.bestLap));
    // sectors
    for (let k = 0; k < 3; k++) {
      const el = $(`s${k + 1}`);
      // purple: fastest of anyone this session; green: your own best so far (your first time through
      // a sector is a best); yellow: slower than your best; struck out: the lap was invalid (track
      // limits), so the sector cannot count
      const cur = player.sectorIdx > k, st = cur ? player.curSectors[k] : player.lastSectors[k];
      const bad = (cur ? player.curBad : player.lastBad)?.[k];
      let cls = '';
      if (st != null) {
        if (bad) cls = 'invalid';
        else if (race.bestSectors && race.bestSectors[k] != null && st <= race.bestSectors[k] + 1e-6) cls = 'purple';
        else if (player.bestSectors[k] != null && st <= player.bestSectors[k] + 1e-6) cls = 'green';
        else cls = 'yellow';
      }
      el.className = 'sec ' + cls;
      el.textContent = st != null ? st.toFixed(3) : '';
    }
    // delta to best lap
    const delta = lapDelta(race, player);
    if (delta !== this.deltaShown) {
      this.deltaShown = delta;
      const dl = $('delta');
      dl.textContent = delta;
      dl.className = !delta ? '' : delta[0] === '-' ? 'faster' : 'slower';
    }

    // timing tower
    this.towerT = (this.towerT || 0) - dt;
    if (race.mode === 'race' && this.towerT <= 1e-9) {
      this.towerT = 0.2;
      // Classic (the default) lists every car with its gap to the leader. The live
      // tower (Options > Graphics & View) shows eight rows of intervals and swaps to cars on track.
      const live = this.towerStyle === 'live';
      const relative = race.mixed !== this.swapTower && player.finishedAt == null;
      this.tower.classList.toggle('race', live);
      this.put('tower', live ? raceTower(race, player, relative) : classicTower(race), true);
      this.tower.style.display = 'block';
    } else if (race.quali && this.towerT <= 0) {
      // qualifying: the times to beat
      this.towerT = 0.5;
      const q = race.quali;
      const order = qualifyingGrid(q.board, player, q.time);
      this.tower.innerHTML = towerRows(order).map(r => {
        const time = r.time != null ? fmtTime(r.time) : player.lap >= 1 && q.endT == null ? fmtTime(cur).slice(0, -2) : 'no time';
        const cls = q.mixed ? `<small>${towerClass[VEHICLES[r.vehicle].classId]}</small>` : '';
        return `<div class="row${r.isPlayer ? ' me' : ''}"><span class="p">${r.time != null ? order.indexOf(r) + 1 : '–'}</span><span class="c" style="background:${esc(r.color)}"></span><span class="n">${esc(r.short)}</span>${cls}<span class="g">${time}</span></div>`;
      }).join('');
      this.tower.style.display = 'block';
    } else if (race.mode !== 'race' && !race.quali) this.tower.style.display = 'none';

    // track map: whole circuit, or a heading-up view of the road ahead
    const c = this.mctx, W = this.mini.width, H = this.mini.height;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    const mode = this.mapMode || 'full';
    this.mini.style.display = mode === 'off' ? 'none' : 'block';
    const drsOn = player.drsAvail || b.drsOpen, pitOn = player.pitReq || player.pit;
    if (mode === 'full') {
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 11; c.stroke(this.path);
      c.strokeStyle = 'rgba(255,255,255,0.92)'; c.lineWidth = 5.5; c.stroke(this.path);
      c.strokeStyle = drsOn ? '#00e676' : 'rgba(0,200,100,0.8)'; c.lineWidth = drsOn ? 7 : 5.5; c.stroke(this.drsPath);
      if (race.pitRule !== 'off' || player.driveThroughDue) { c.strokeStyle = pitOn ? '#35b6ff' : 'rgba(255,255,255,0.5)'; c.lineWidth = 2.5; c.stroke(this.pitPath); }
      c.fillStyle = '#fff'; c.fillRect(this.mx(T.x[0]) - 4, this.my(T.y[0]) - 4, 8, 8);
      for (const e of race.entries) {
        if (e === player || e.dsq || e.gone) continue;
        c.fillStyle = e.color; c.strokeStyle = '#000'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(this.mx(e.body.X), this.my(e.body.Y), 5, 0, 6.3); c.fill(); c.stroke();
      }
      // a crashed or stopped car: a flashing yellow warning triangle where it is
      if (race.hazardCars?.length && Math.floor(performance.now() / 400) % 2) for (const e of race.hazardCars) {
        if (e === player) continue;
        const x = this.mx(e.body.X), y = this.my(e.body.Y);
        c.fillStyle = '#ffd21a'; c.strokeStyle = '#000'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x, y - 9); c.lineTo(x + 8, y + 6); c.lineTo(x - 8, y + 6); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#000'; c.fillRect(x - 1, y - 4, 2, 5); c.fillRect(x - 1, y + 2.5, 2, 2);
      }
      if (race.sc?.vis) { c.fillStyle = Math.floor(performance.now() / 300) % 2 ? '#ffb300' : '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(this.mx(race.sc.X), this.my(race.sc.Y), 6.5, 0, 6.3); c.fill(); c.stroke(); }
      // you: a big arrow pointing the way you are heading
      const px = this.mx(b.X), py = this.my(b.Y);
      c.save(); c.translate(px, py); c.rotate(-b.psi);
      c.beginPath(); c.moveTo(13, 0); c.lineTo(-8, 8.5); c.lineTo(-4, 0); c.lineTo(-8, -8.5); c.closePath();
      c.fillStyle = '#ffe600'; c.strokeStyle = '#000'; c.lineWidth = 2.5; c.stroke(); c.fill();
      c.restore();
    } else if (mode === 'follow') {
      // heading-up: you sit near the bottom, about 520 m of road ahead is in view
      const sc = (H * 0.8) / 430, cx = W / 2, cy = H * 0.84;
      c.save();
      c.beginPath(); c.roundRect(0, 0, W, H, 18); c.clip();
      c.fillStyle = 'rgba(10,12,18,0.55)'; c.fillRect(0, 0, W, H);
      // world (x east, y north) -> screen with the car's heading pointing up
      c.translate(cx, cy); c.rotate(b.psi - Math.PI / 2); c.scale(sc, -sc); c.translate(-b.X, -b.Y);
      c.lineJoin = 'round'; c.lineCap = 'round';
      c.strokeStyle = 'rgba(0,0,0,0.65)'; c.lineWidth = 30; c.stroke(this.wTrack);
      c.strokeStyle = 'rgba(255,255,255,0.92)'; c.lineWidth = 17; c.stroke(this.wTrack);
      c.strokeStyle = drsOn ? '#00e676' : 'rgba(0,200,100,0.85)'; c.lineWidth = 17; c.stroke(this.wDrs);
      if (race.pitRule !== 'off' || player.driveThroughDue) { c.strokeStyle = pitOn ? '#35b6ff' : 'rgba(180,190,200,0.75)'; c.lineWidth = 6; c.stroke(this.wPit); }
      for (const e of race.entries) {
        if (e === player || e.dsq || e.gone) continue;
        c.fillStyle = e.color; c.strokeStyle = '#000'; c.lineWidth = 2.5;
        c.beginPath(); c.arc(e.body.X, e.body.Y, 14, 0, 6.3); c.fill(); c.stroke();
      }
      c.restore();
      c.beginPath(); c.moveTo(cx, cy - 17); c.lineTo(cx + 11, cy + 11); c.lineTo(cx, cy + 5); c.lineTo(cx - 11, cy + 11); c.closePath();
      c.fillStyle = '#ffe600'; c.strokeStyle = '#000'; c.lineWidth = 3; c.stroke(); c.fill();
    }

    // start lights overlay
    const sl = $('startlights');
    if (race.state === 'lights' || (race.racing && player.launchPending && !player.autopilot)) {
      sl.style.display = 'flex';
      $('launchHint').textContent = race.state === 'lights'
        ? (player.driveThroughDue ? 'False start · release the throttle' : race.lightsOn === 5 ? 'Five reds · wait for lights out' : 'Launch on lights out')
        : (player.launchHeld ? 'Lights out · launching' : `Lights out · press ${bindings.text('throttle')} or the throttle trigger`);
      sl.querySelectorAll('div').forEach((d, k) => d.classList.toggle('on', race.state === 'lights' && k < race.lightsOn));
    } else sl.style.display = 'none';

    // Pit strategy, speed limit and local driver guidance
    {
      let html = '', cls = '';
      const signal = pitSignal(race, player), speeds = signal?.[3];
      const gate = speeds ? null : pitGateStatus(race, player);
      const P = T.pit, r = P.rel(player.s);
      if (speeds) {
        $('pitlimit').textContent = speeds.limit;
        $('pitspeed').textContent = speeds.speed;
      } else if (gate) {
        const [state, title, hint] = gate;
        cls = 'gate ' + state;
        const limit = Math.round(P.speed * 3.6);
        const label = state === 'released' ? 'Speed limit ends' : `${limit} kilometres per hour`;
        const sign = race.pitLimit ? `<div class="roundel" role="img" aria-label="${label}">${limit}</div>` : '';
        const current = player.pit && race.pitLimit ? `<div class="current">${Math.round(v)} <small>KM/H</small></div>` : '';
        html = `${sign}${current}<div><div class="h">${title}</div><div class="s">${hint}</div></div>`;
      } else if (race.practiceKmh && !player.pit && !player.pitReq) {
        const cue = practiceCue(race, player, v);
        if (cue) {
          cls = cue[2] ? 'practice ' + cue[2] : 'practice';
          html = `<div class="h">${cue[0]}</div><div class="s">${cue[1]}</div>`;
        }
      } else if (race.isTimeTrial && !player.pit) {
        const side = T.pit.side === 1 ? 'LEFT' : 'RIGHT';
        const key = bindings.text('pit');
        if (player.pitReq || (r > T.pit.e0 - 500 && r < (T.pit.entryEnd ?? T.pit.nose0))) {
          cls = 'req';
          const prompt = player.pitReq ? 'Follow the blue arrows' : 'Setup &amp; lap times';
          html = `<div class="h">PIT ENTRY <span>${side}</span></div><div class="s">${prompt} · <kbd>${esc(key)}</kbd> ${player.pitReq ? 'cancel' : 'show guide'}</div>`;
        }
      } else if (player.driveThroughDue && !player.dsq) {
        cls = 'late';
        html = `<div class="h"><span class="need">FALSE START</span><small>drive-through</small></div><div class="s">${player.pit ? 'Follow the limiter to pit exit to clear the penalty.' : 'Enter the pit lane by the end of lap ' + player.driveThroughDue + ' to avoid disqualification.'}</div>`;
      } else if (race.mode === 'race' && race.pitRule !== 'off' && race.state !== 'grid' && player.finishedAt == null) {
        const [w0, w1] = player.plan.window, lap = Math.max(1, player.lap);
        const win = w1 > w0 ? `laps ${w0}–${w1}` : `lap ${w0}`;
        const next = player.pit?.to || race.nextCompound(player);
        const what = { S: 'fastest tyre, for a sprint to the flag', M: 'balanced pace, lasts to the flag', H: 'a little slower, lasts to the flag', W: 'grooved tyres for a wet track' }[next] || '';
        const tyre = `<div class="t"><i class="on ${next}">${next}</i><span>You will get <b>${COMPOUNDS[next].name.toUpperCase()}</b> tyres: ${what}</span></div>`;
        const done = player.stops > 0;
        // (a race of one or two laps has no compulsory stop, race.pitRule 'optional': nothing here may say a stop
        // is required or threaten the +20 s; only a real reason to come in, the weather, is shown)
        const must = race.pitRule === 'required';
        const side = T.pit.side === 1 ? 'LEFT' : 'RIGHT';
        const how = `At the end of the lap keep <b>${side}</b> and follow the blue arrows into the pit lane.`;
        const wrong = race.wrongTyres(player);
        if (player.pit) { cls = 'req'; html = `<div class="h"><span>IN THE PIT LANE</span></div>${done && !wrong ? '' : tyre}`; }
        else if (wrong && race.state === 'racing' && lap < race.laps) { cls = 'late'; html = `<div class="h"><span class="need">${race.wantWets() ? 'PIT FOR WET TYRES' : 'PIT FOR SLICK TYRES'}</span><small>weather</small></div><div class="s">${how}</div>${tyre}`; }
        else if (!must) html = '';
        else if (done) html = '<div class="h">PIT STOP <span class="ok">DONE ✓</span></div><div class="s">Required stop complete.</div>';
        else if (race.state !== 'racing' || lap < w0) html = `<div class="h">PIT STOP<small>${win}</small></div><div class="s">One stop is required, on ${win}. The pit lane opens for you then.</div>`;
        else if (lap > w1) { cls = 'late'; html = `<div class="h"><span class="need">PIT NOW</span><small>overdue</small></div><div class="s">${lap >= race.laps ? 'Too late to stop: +20s at the flag.' : how}</div>${tyre}`; }
        else { cls = 'open'; html = `<div class="h"><span class="open">PIT WINDOW OPEN</span><small>${win}</small></div><div class="s">${how}</div>${tyre}`; }
      }
      if (html !== this.pitHtml) {
        this.pitHtml = html;
        const el = $('pitbox');
        el.innerHTML = html;
        el.style.display = gate ? 'flex' : html ? 'block' : 'none';
        el.className = 'panel ' + cls;
      }
      const pn = $('pitnow');
      pn.style.display = signal ? 'flex' : 'none';
      pn.className = signal ? 'panel ' + signal[0] + (speeds ? ' entry' : '') : 'panel';
      if (signal) {
        $('pitnowb').textContent = signal[1];
        $('pitnows').textContent = signal[2];
      }
    }
    // damage: what broke (by car class) and how much downforce it costs
    {
      const d = player.dnf ? -1 : Math.round((player.dmg || 0) * 20);
      if (d !== this.dmgWas) { this.dmgWas = d; const el = $('dmg'); el.style.display = d > 3 ? 'block' : 'none'; el.className = d > 10 ? 'bad' : ''; const part = damagePart(player.vehicle); el.innerHTML = d > 3 ? `<b>${part.title}</b><span>−${Math.round(d * 5 * 0.3)}% downforce${race.pitRule !== 'off' ? ` · ${part.fix}` : ''}</span>` : ''; }
    }
    // flags: what is happening and what to do about it, in one place. The safety car (why it is
    // out, who to follow, whether the assist is holding you back), a yellow ahead of you (how far),
    // the restart, green when the track is clear again.
    {
      const c = race.sc, on = race.mode === 'race' && race.racing && player.finishedAt == null && !player.dnf;
      let fl = '';
      if (on && race.scOut) {
        const why = race.scWhy ? `${race.scWhy} has crashed` : 'A car has stopped on the track';
        if (c.phase === 'inlap') fl = `sc|SAFETY CAR IN THIS LAP|Stay in line. The race restarts at the start line`;
        else if (c.phase === 'restart') fl = `sc|RESTART|Hold your place until the start line, then race`;
        else {
          const q = race.queueAhead(player, 2000);
          const who = !q ? '' : q.who === 'sc' ? 'the safety car' : q.who?.name || 'the car ahead';
          const tail = !q ? 'Slow down: the safety car is coming out' : q.gap > 120 ? `Catch up with the queue: ${who} is ${Math.round(q.gap / 50) * 50} m ahead` : `Follow ${who}. No overtaking${player.scHold ? ' · assist holding your gap' : ''}`;
          fl = `sc|SAFETY CAR|${tail}|${why}`;
        }
      } else if (on && race.flagAt(player.idx, player) === 'yellow') {
        const a = race.hazardAhead(player);
        fl = `yellow|YELLOW FLAG|${a != null ? `Car stopped ${Math.max(50, Math.round(a / 50) * 50)} m ahead: slow down, ` : 'Slow down, '}no overtaking${c && c.phase === 'yellow' ? '|Safety car coming out' : ''}`;
      } else if (on && race.time < race.greenUntil) fl = 'green|GREEN FLAG|Racing again';
      if (on && !player.pit && (player.stuckT || 0) > 2.5) fl = `yellow|STUCK?|Press ${bindings.text('reset')} to get back on the track (or wait a moment)`;
      if (fl !== this.flagWas) {
        this.flagWas = fl;
        const [k, t, sub, sub2] = fl.split('|'); const el = $('flag');
        el.className = k || ''; el.style.display = fl ? 'block' : 'none';
        el.innerHTML = fl ? `<b>${esc(t)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}${sub2 ? `<small>${esc(sub2)}</small>` : ''}` : ''; // (driver names and key names are in here)
      }
    }
    // rolling handover, pit and qualifying banners
    {
      let hb = '', hs = '';
      if (moment && race.time === 0) {
        hb = 'TAKE THE WHEEL';
        hs = `Throttle <kbd>${esc(bindings.text('throttle'))}</kbd> or brake <kbd>${esc(bindings.text('brake'))}</kbd> to start · Gamepad triggers work too`;
      } else if (this.pitBanner && !player.pit) { hb = this.pitBanner[0]; hs = this.pitBanner[1]; }
      else if (race.quali && !race.quali.done && !player.pit && race.pitEntryDistance(player) == null) {
        const pole = race.quali.board.find(r => VEHICLES[r.vehicle].classId === player.classId);
        hb = 'QUALIFYING';
        hs = player.lap < 1 ? 'Your flying lap starts when you cross the line' : `One clean lap sets your grid slot${pole ? ` · ${race.quali.mixed ? 'class ' : ''}pole is <b>${fmtTime(pole.time)}</b>` : ''} · stay inside the white lines`;
      }
      const k = hb + hs;
      if (k !== this.bannerHtml) { this.bannerHtml = k; $('banner').style.display = hb ? 'block' : 'none'; $('banner').className = 'panel' + (this.pitBanner ? ' pit' : ''); $('bannerb').textContent = hb; $('banners').innerHTML = hs; }
    }

    // toasts
    if (race.events.length > this.lastEvt) {
      const ev = race.events[race.events.length - 1];
      this.lastEvt = race.events.length;
      // (pit stops off: a weather call must not send the driver to a pit lane that will not change the tyres)
      if (!ev.pitRelease) this.toast(race.pitRule === 'off' ? ev.text.replace(/: PIT FOR (WET|SLICK) TYRES$/, '') : ev.text, ev.type);
    }
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').classList.remove('show'); }
  }

  toast(text, type = '') {
    const t = $('toast');
    t.textContent = text;
    t.className = `show ${type}`;
    this.toastT = 2.5;
  }

  qualiResults(rows, trackName, mixed) {
    const el = $('results');
    let pole, lastClass;
    let html = `<h2>QUALIFYING · ${trackName.toUpperCase()}</h2><table><tr><th>POS</th><th>DRIVER</th><th>CAR</th><th>TIME</th><th>${mixed ? 'CLASS GAP' : 'GAP'}</th></tr>`;
    rows.forEach((r, k) => {
      const { name, classId } = VEHICLES[r.vehicle];
      const first = classId !== lastClass;
      if (first) { pole = r.time; lastClass = classId; }
      html += `<tr class="${r.isPlayer ? 'me' : ''}"><td>${k + 1}</td><td><span class="c" style="background:${esc(r.color)}"></span>${esc(r.name)}</td><td>${name}${mixed ? ' · ' + CLASSES[classId] : ''}</td><td class="${first && r.time != null ? 'purple' : ''}">${r.time != null ? fmtTime(r.time) : 'no time'}</td><td>${first || r.time == null ? '' : fmtTime(r.time - pole, true)}</td></tr>`;
    });
    const me = rows.findIndex((r) => r.isPlayer) + 1;
    html += `</table><div class="qnote">You start <b>P${me}</b> of ${rows.length}${rows[me - 1].time == null ? ' (no valid lap)' : ''}</div>`
      + '<div class="btns"><button id="qRace" class="go">START RACE ▸</button><button id="qAgain">QUALIFY AGAIN</button><button id="qMenu">MAIN MENU</button></div>';
    el.innerHTML = html;
    el.style.display = 'block';
  }

  results(race) {
    const el = $('results');
    let html = `<h2>${race.mode === 'race' ? 'RACE CLASSIFICATION' : 'TIME TRIAL'}</h2><table><tr><th>POS</th><th>DRIVER</th><th>TEAM / CAR</th>${race.mixed ? '<th>CLASS POS</th>' : ''}<th>TIME / GAP</th><th>TYRES</th><th>BEST LAP</th><th>+/-</th></tr>`;
    const lead = race.order.find((e) => e.finishedAt != null && !e.dnf && !e.dsq) || race.finishOrder[0];
    const fastest = Math.min(...race.entries.filter((e) => !e.dsq).map((e) => e.bestLap ?? 1e9));
    for (const e of race.order) {
      const tm = e.dsq ? 'DSQ · false start' : e.dnf ? 'DNF' : e === lead ? fmtTime(e.finishedAt - race.raceStart) : e.finishedAt != null ? ((lead.finLaps ?? 0) > (e.finLaps ?? 0) ? `+${lead.finLaps - e.finLaps} LAP` : fmtTime(e.finishedAt - lead.finishedAt, true)) : 'on track';
      const gained = e.startPos - e.pos;
      html += `<tr class="${e.isPlayer ? 'me' : ''}"><td>${e.dsq ? '–' : e.pos}</td><td><span class="c" style="background:${esc(e.color)}"></span>${esc(e.name)}</td><td>${esc(e.team)}<br><small>${VEHICLES[e.vehicle].name}</small></td>${race.mixed ? '<td>' + CLASSES[e.classId] + (e.dsq || e.dnf ? ' –' : ' P' + e.classPos) + '</td>' : ''}<td>${tm}${e.penalty ? ` <em>(+${e.penalty}s${e.noStop ? ' no stop' : ''})</em>` : ''}</td><td>${[...e.used].join(' → ')}</td><td class="${e.bestLap === fastest ? 'purple' : ''}">${fmtTime(e.bestLap)}</td><td class="${gained > 0 ? 'up' : gained < 0 ? 'down' : ''}">${gained > 0 ? '▲' + gained : gained < 0 ? '▼' + -gained : '–'}</td></tr>`;
    }
    html += '</table><div class="btns"><button id="resRestart">RESTART</button><button id="resReplay">WATCH REPLAY</button><button id="resMenu">MAIN MENU</button></div>';
    el.innerHTML = html;
    el.style.display = 'block';
  }
}
