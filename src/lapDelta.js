// The HUD and cockpit share one reading per car, independent of their frame rates.
const samples = new WeakMap();
const INTERVAL = 0.8; // seconds of race time

export function lapDelta(race, entry) {
  const { time } = race;
  const { lapStart, bestTrace } = entry;
  const last = samples.get(entry);
  // A new lap, a changed reference or a flashback needs a fresh reading.
  if (last && last.lapStart === lapStart && last.bestTrace === bestTrace &&
      time >= last.time && time - last.time < INTERVAL - 1e-9) return last.text;

  const reference = bestTrace?.[Math.floor(entry.idx / 10)];
  if (lapStart == null || !reference) {
    if (last) samples.delete(entry);
    return '';
  }
  const delta = time - lapStart - reference;
  const text = (delta >= 0 ? '+' : '') + delta.toFixed(2);
  samples.set(entry, { time, lapStart, bestTrace, text });
  return text;
}
