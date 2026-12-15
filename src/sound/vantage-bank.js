// One immutable download for the grid and Engine Lab. Bump together with
// the processor when the order table, excitation or shift tuning changes.
export const vantageRevision = 1;
let pending;
export function loadVantageBank() {
  return pending ??= fetch(new URL('../../assets/sound/vantage.bin?v=' + vantageRevision, import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('Vantage GT3 audio HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeVantageBank).catch(error => {
      pending = null;
      throw error;
    });
}

export function decodeVantageBank(buffer) {
  const invalid = () => { throw new Error('Invalid Vantage GT3 audio bank'); };
  if (buffer.byteLength < 8 || buffer.byteLength % 2) invalid();
  const header = new Uint16Array(buffer);
  const [version, period, turns, count] = header;
  // Each RPM has three loads. Each row starts with one coherent cycle
  // followed by a circular buffer of synthesized firing variation.
  const size = 2 * period * (1 + turns);
  if (version !== 0xa301 || period !== 640 || turns < 12 || count < 2 ||
      header.length !== 4 + count + 3 * count * size) invalid();
  const bands = header.slice(4, 4 + count);
  if (bands[0] < 15 || bands[count - 1] > 65 || bands.some((hz, i) => i && hz <= bands[i-1])) invalid();
  const rows = Array.from({length: 3 * count}, (_, i) =>
    new Int16Array(buffer, 2 * (4 + count + i * size), size));
  return { period, turns, bands, rows };
}
