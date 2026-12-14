// The stereo bank is needed only for the 911 RSR onboard. Share the download
// across the player, rivals and Engine Lab A/B comparisons. Version the
// recordings and their crossfade tuning together in the browser cache.
export const onboardRevision = 2;
let pending;
export function loadFalkeBank() {
  return pending ??= fetch(new URL('../../assets/sound/falke.bin?v=' + onboardRevision, import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('911 RSR audio HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeFalkeBank).catch(error => {
      pending = null;
      throw error;
    });
}

export function decodeFalkeBank(buffer) {
  const invalid = () => { throw new Error('Invalid 911 RSR audio bank'); };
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
