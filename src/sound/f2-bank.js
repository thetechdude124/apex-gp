// Only the F2 race voice needs this bank. Keep the processor and the
// crank-angle samples at the same revision, including after a failed fetch.
export const f2Revision = 1;
let pending;
export function loadF2Bank() {
  return pending ??= fetch(new URL('../../assets/sound/f2.bin?v=' + f2Revision, import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('F2 audio HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeF2Bank).catch(error => {
      pending = null;
      throw error;
    });
}

export function decodeF2Bank(buffer) {
  const invalid = () => { throw new Error('Invalid F2 engine bank'); };
  if (buffer.byteLength < 10 || buffer.byteLength % 2) invalid();
  const words = new Uint16Array(buffer);
  const [version, period, lift, hold, pull] = words;
  if (version !== 0xf202 || period !== 512 ||
      words.length !== 5 + (lift + hold + pull) * (1 + 10 * period)) invalid();
  let pos = 5;
  const layers = [lift, hold, pull].map(count => {
    if (count < 2 || count > 64) invalid();
    const rows = [];
    for (let j = 0; j < count; j++) {
      const rpm = words[pos++];
      if (rpm <= (rows[j-1]?.rpm ?? 0) || rpm > 8750) invalid();
      // Interleaved stereo, one 720 degree cycle, two variations, low I/Q.
      const pcm = new Int16Array(buffer, 2 * pos, 10 * period);
      if (!pcm.subarray(0, 2 * period).some(x => x)) invalid();
      rows.push({ rpm, pcm });
      pos += pcm.length;
    }
    return rows;
  });
  return { period, layers };
}
