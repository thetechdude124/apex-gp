// Keep the data schema and processor on the same revision. A mixed grid
// needs only one download, even if several cars are starting together.
export const evoRevision = 1;
let pending;
export function loadEvoBank() {
  return pending ??= fetch(new URL('../../assets/sound/marlow.bin?v=' + evoRevision, import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('720S GT3 EVO audio HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeEvoBank).catch(error => {
      pending = null;
      throw error;
    });
}

export function decodeEvoBank(buffer) {
  const invalid = () => { throw new Error('Invalid 720S GT3 EVO audio bank'); };
  if (buffer.byteLength < 8 || buffer.byteLength % 2) invalid();
  const words = new Uint16Array(buffer);
  const [version, period, on, off] = words;
  const stride = 1 + period * 6; // frequency, then three stereo cycles
  if (version !== 0x720e || period !== 1024 || on < 2 || off < 2 ||
      words.length !== 4 + stride * (on + off)) invalid();
  let pos = 4;
  function bands(count) {
    const rows = [];
    for (let i = 0; i < count; i++) {
      const hz = words[pos] / 100;
      if (hz <= (rows[i-1]?.hz ?? 0) || hz > 80) invalid();
      const pcm = new Int16Array(buffer, 2 * (pos + 1), stride - 1);
      rows.push({hz, pcm});
      pos += stride;
    }
    return rows;
  }
  return {period, pull:bands(on), lift:bands(off)};
}
