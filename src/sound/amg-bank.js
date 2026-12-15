// Keep the order data and the reader versioned together across deployments.
export const amgRevision = 1;
let pending;
export function loadAmgBank() {
  return pending ??= fetch(new URL('../../assets/sound/mercedes.bin?v=' + amgRevision, import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('AMG audio HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeAmgBank).catch(error => {
      pending = null;
      throw error;
    });
}

export function decodeAmgBank(buffer) {
  const invalid = () => { throw new Error('Invalid AMG audio bank'); };
  if (buffer.byteLength < 8 || buffer.byteLength % 2) invalid();
  const words = new Uint16Array(buffer);
  const [version, period, textures, bands] = words;
  const stride = 2 * period * (1 + textures);
  if (version !== 0x1901 || period !== 768 || textures < 4 || bands < 2 ||
      words.length !== 4 + bands * 2 * (stride + 3)) invalid();
  const rows = [];
  let pos = 4;
  for (let i = 0; i < bands * 2; i++) {
    const rpm = words[pos++], mesh = words[pos++] / 65535, octave = words[pos++] / 65535;
    if (!rpm || (i % 2 ? rpm !== rows[i-1].rpm : i && rpm <= rows[i-1].rpm)) invalid();
    const pcm = new Int16Array(buffer, pos * 2, stride);
    pos += stride;
    rows.push({ rpm, mesh, octave, pcm });
  }
  return { period, textures, rows };
}
