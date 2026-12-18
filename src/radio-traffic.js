// A timing interval belongs to a particular pair of cars, in that order. Keep
// comparisons only while we've followed the same car on the same side.
import { fixed as F, named as N, gap as G, MAX_SEC } from './radio-lines.js';

const SETTLE = 8; // seconds after trading places
const CLOSING = 0.3; // ignore small fluctuations between timing lines

function running(e) {
  return e && !e.pit && !e.retired && !e.gone && !e.dnf && !e.dsq && e.finishedAt == null;
}

function justPitted(r) {
  if (r?.car.pit && r.car.finishedAt == null && r.gap != null && r.gap < 4) return r.car;
}

function follow(previous, car, chasing, swapped, race, split, lap) {
  if (!running(car)) return null;
  // DRS can stay armed from a detection line crossed before the pass.
  const rival = previous?.car === car ? previous : {
    car, since: race.time, settleUntil: swapped ? race.time + SETTLE : 0,
    inherited: (swapped || !!previous) && chasing.drsAvail, told: -Infinity,
  };
  if (!chasing.drsAvail || chasing.drsNote?.t > rival.since) rival.inherited = false;
  const ready = race.time >= rival.settleUntil;
  rival.drs = ready && !rival.inherited && race.drsEnabled && chasing.body.p.drsCd > 0 && chasing.drsAvail;
  // Zero often means the checkpoint hasn't caught up with a pass. Neither
  // that nor an interval beyond the recordings should be rounded into a gap.
  const gap = chasing.interval;
  rival.gap = ready && Number.isFinite(gap) && gap >= 0.05 && gap <= MAX_SEC ? gap : null;
  if (split || lap) {
    const last = lap ? rival.lapGap : rival.splitGap;
    rival.gain = last != null && rival.gap != null ? last - rival.gap : 0;
    rival.splitGap = rival.gap;
    if (lap) rival.lapGap = rival.gap;
  }
  return rival;
}

function gapCall(side, rival, reason) {
  const call = [N(side, rival.car), G(rival.gap)];
  if (reason) call.push(F(reason));
  else if (rival.gain >= CLOSING) call.push(F(side === 'ahead' ? 'catch_by' : 'close_by'), G(rival.gain));
  else if (side === 'ahead' && rival.gain <= -0.5) call.push(F('away'));
  return call;
}

export class Traffic {
  watch(race, p, split, lap) {
    const i = race.order.indexOf(p), a = race.order[i - 1], b = race.order[i + 1];
    const pitted = justPitted(this.ahead) || justPitted(this.behind);
    const passed = p.pos < this.pos || this.ahead?.car === b;
    const lost = p.pos > this.pos || this.behind?.car === a;
    this.ahead = follow(this.ahead, a, p, lost, race, split, lap);
    this.behind = follow(this.behind, b, b, passed, race, split, lap);
    this.pos = p.pos;
    return pitted;
  }

  // Pick one decision for the driver. At a sector line only call a developing
  // fight. At the lap line compare a full lap. A request can also ask for a
  // steady gap at any point, without treating an old split as a live trend.
  report(race, p, left, lap, request) {
    const a = this.ahead, b = this.behind;
    const front = a?.gap != null, rear = b?.gap != null;
    if (lap || request) {
      if (rear && left <= 2 && p.penalty > b.car.penalty && b.gap < p.penalty - b.car.penalty + 2)
        return gapCall('behind', b, 'pen_carry');
      if (front) {
        let reason = null;
        if (a.gap < a.car.penalty - p.penalty) reason = 'pen_ahead';
        else if (a.gap < 3 && race.pitRule === 'required' && !a.car.stops && p.stops > 0 && left > 1) reason = 'must_stop';
        const changed = a.reason !== reason;
        a.reason = reason;
        if (reason && (request || changed || left === 1)) return gapCall('ahead', a, reason);
      }
    }
    const range = lap ? 8 : 1.25;
    const closing = r => r?.gap != null && r.gap <= range && r.gain >= CLOSING && (lap || r.gap + r.gain > range);
    if (!request || lap) {
      if (closing(b) && (!closing(a) || b.gap <= a.gap)) return gapCall('behind', b);
      if (closing(a)) return gapCall('ahead', a);
    }
    if (!lap && !request) return null;
    if (lap && front && a.gap < 8 && a.gain <= -0.5) return gapCall('ahead', a);
    // Give an opening target, then leave steady gaps for the button.
    if (request && rear && (!front || b.gap < a.gap)) return [N('behind', b.car), G(b.gap)];
    if (!front || (!request && (p.lap !== 2 || a.gap > 8))) return null;
    const tyre = a.car.body.compound;
    const call = [N('ahead', a.car), G(a.gap)];
    if (a.gap < 2.5 && tyre !== p.body.compound && /^[SMH]$/.test(tyre)) call.push(F(`t_${tyre}`));
    return call;
  }
}
