// Both cars use the same stereo angle-domain format. Fetch only the selected
// car and share the promise across the race grid and Engine Lab.
export const onboardRevision = 3;
const pending = new Map();
export function loadOnboard(model = 'falke') {
  if (!pending.has(model)) {
    const url = new URL('../../assets/sound/' + model + '.bin?v=' + onboardRevision, import.meta.url);
    const request = fetch(url).then(response => {
      if (!response.ok) throw new Error(model + ' onboard HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeFalkeBank).catch(error => {
      pending.delete(model);
      throw error;
    });
    pending.set(model, request);
  }
  return pending.get(model);
}

// Cached Build 12 rigs still import the original Porsche entry point.
export const loadFalkeBank = () => loadOnboard();

export function decodeFalkeBank(buffer) {
  const invalid = () => { throw new Error('Invalid stereo audio bank'); };
  if (buffer.byteLength < 8 || buffer.byteLength % 2) invalid();
  const words = new Uint16Array(buffer);
  const [version, period, on, off] = words;
  let pos = 4;
  if (version !== 0xfa01 || !period || on < 2 || off < 2) invalid();
  function read(shift = false) {
    const hz = words[pos++] / 100, frames = words[pos++];
    if (!(frames >= 2) || pos + 2 * frames > words.length ||
        (shift ? hz !== 0 : !hz || frames % period)) invalid();
    const pcm = new Int16Array(buffer, 2 * pos, frames * 2);
    pos += pcm.length;
    return { hz, frames, pcm };
  }
  function bands(count) {
    const rows = [];
    for (let i = 0; i < count; i++) {
      const row = read();
      if (i && row.hz <= rows[i - 1].hz) invalid();
      rows.push(row);
    }
    return rows;
  }
  const pull = bands(on), lift = bands(off);
  const up = read(true), down = read(true);
  if (pos !== words.length) invalid();
  return { period, pull, lift, up, down };
}
