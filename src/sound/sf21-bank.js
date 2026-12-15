// The cycles and interpolation code are versioned together. Never accept a
// stale bank as raw audio (e.g. an HTML error page returned by a cache).
export const sf21Revision = 3;
let pending;

export function decodeSF21(buffer) {
  if (buffer.byteLength < 8) throw new Error('Invalid SF21 header');
  const header = new DataView(buffer);
  const period = header.getUint16(4, true), bands = header.getUint16(6, true);
  if (header.getUint32(0) !== 0x53463231 || period !== 512 || bands !== 15 ||
      buffer.byteLength !== 8 + 4*bands + 2*period*bands*3*8) throw new Error('Invalid SF21 bank');
  const centres = new Float32Array(buffer, 8, bands);
  if (!centres.every((v,i) => v > (i ? centres[i-1] : 0) && v < 110)) throw new Error('Invalid engine orders');
  return {period, centres, pcm:new Int16Array(buffer, 8 + 4*bands)};
}

export function loadSF21() {
  return pending ??= fetch(new URL('../../assets/sound/sf21.bin?v=' + sf21Revision, import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error('SF21 audio HTTP ' + response.status);
      return response.arrayBuffer();
    }).then(decodeSF21).catch(error => { pending = null; throw error; });
}
