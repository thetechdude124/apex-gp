// One download per page. The revision changes with both halves of the decoder.
export const gibsonRevision = 1;
let pending;
export function loadGibsonBank() {
  return pending ??= fetch(new URL('../../assets/sound/gibson.bin?v=' + gibsonRevision, import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('GK428 audio HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeGibsonBank).catch(error => {
      pending = null;
      throw error;
    });
}

export function decodeGibsonBank(buffer) {
  const invalid = () => { throw new Error('Invalid GK428 order bank'); };
  if (buffer.byteLength < 12 || buffer.byteLength % 2) invalid();
  const words = new Uint16Array(buffer);
  const [version, period, cycles, lift, part, pull] = words;
  const size = 2 * period * (1 + cycles);
  if (version !== 0x4701 || period !== 512 || cycles !== 32 || Math.min(lift, part, pull) < 2
      || words.length !== 6 + (1 + size) * (lift + part + pull)) invalid();
  let pos = 6;
  function bands(count) {
    const rows = [];
    for (let i = 0; i < count; i++) {
      const rpm = words[pos++];
      if (rpm < 2800 || rpm > 9000 || (i && rpm <= rows[i - 1].rpm)) invalid();
      const pcm = new Int16Array(buffer, 2 * pos, size);
      rows.push({ rpm, core: pcm.subarray(0, 2 * period), grain: pcm.subarray(2 * period) });
      pos += size;
    }
    return rows;
  }
  return { period, cycles, lift: bands(lift), part: bands(part), pull: bands(pull) };
}
