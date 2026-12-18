// Timing tower only. Keep a minute of position samples at the HUD's 5 Hz cadence,
// including while standings are selected. No changes to the race or DRS clocks.
const traces = new WeakMap();

export function sampleTraffic(race) {
  for (const e of race.entries) {
    const trace = traces.get(e) ?? [];
    // Don't interpolate through a flashback, a pit visit or a break in sampling.
    const last = trace.at(-1);
    if (e.pit || last && (race.time < last.time || race.time - last.time > 1 || e.dist < last.dist)) trace.length = 0;
    if (!e.pit && race.time !== trace.at(-1)?.time) {
      trace.push({ time: race.time, dist: e.dist });
      if (trace.length > 300) trace.shift();
    }
    traces.set(e, trace);
  }
}

// How long ago was the front car at the rear car's current point on the road?
// Use only the front car's own unwrapped distance, regardless of laps completed.
function elapsed(front, metres, now) {
  const trace = traces.get(front) ?? [];
  const target = front.dist - metres;
  for (let i = trace.length - 2; i >= 0; i--) {
    const a = trace[i], b = trace[i + 1];
    if (a.dist > target || b.dist === a.dist) continue;
    return now - (a.time + (target - a.dist) / (b.dist - a.dist) * (b.time - a.time));
  }
  return null; // No passage yet, e.g. on the starting grid. Show metres.
}

export function trackRows(race, player) {
  const length = race.T.length;
  const ahead = [], behind = [];
  for (const e of race.entries) {
    if (e === player || e.pit || e.dsq || e.dnf || e.gone || e.retired) continue;
    // Shortest signed arc: a car five metres behind is never also a lap ahead.
    let ds = e.s - player.s;
    if (ds > length / 2) ds -= length;
    if (ds < -length / 2) ds += length;
    (ds >= 0 ? ahead : behind).push({ e, ds });
  }
  const nearest = (a, b) => Math.abs(a.ds) - Math.abs(b.ds);
  // At the ends of a bunched grid use any spare slots on the populated side.
  const up = ahead.sort(nearest).slice(0, Math.max(2, 4 - behind.length)).reverse();
  const down = behind.sort(nearest).slice(0, Math.max(2, 4 - ahead.length));
  return [...up, { e: player }, ...down].map(({ e, ds }) => {
    if (e === player) return { e, gap: '—' };
    const metres = Math.abs(ds);
    const time = elapsed(ds >= 0 ? e : player, metres, race.time);
    const gap = time == null ? Math.round(metres) + ' m' : time.toFixed(1) + 's';
    return { e, gap: (ds >= 0 ? '↑ ' : '↓ ') + gap };
  });
}
