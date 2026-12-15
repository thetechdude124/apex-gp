// Cache the cycle format and the processor as one revision.
export const cadillacRevision = 2;
let pending;
export function loadCadillacBank() {
  return pending ??= fetch(new URL('../../assets/sound/cadillac.bin?v=' + cadillacRevision, import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('Cadillac audio HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeCadillacBank).catch(error => { pending = null; throw error; });
}

export function decodeCadillacBank(buffer) {
  const invalid = () => { throw new Error('Invalid Cadillac engine bank'); };
  if (buffer.byteLength < 8 || buffer.byteLength % 2) invalid();
  const words = new Uint16Array(buffer);
  const [format, period, count, cycles] = words;
  // Three loads per RPM, three channels and three basis waves per cycle.
  if (format !== 0xca01 || period !== 512 || count < 2 || cycles < 16 ||
      words.length !== 4 + count + period * (27 * count + 4 * cycles)) invalid();
  const hz = Float32Array.from(words.subarray(4, 4 + count), v => v / 100);
  if (hz.some((v, i) => v <= (hz[i-1] ?? 0) || v > 90)) invalid();
  const data = new Int16Array(buffer, (4 + count) * 2);
  const split = period * count * 27;
  return { hz, period, waves: data.subarray(0, split), texture: data.subarray(split) };
}
