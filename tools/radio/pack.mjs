// Bundles every engineer clip into one file, so the game fetches them all in a single request:
//   node --experimental-default-type=module tools/radio/pack.mjs
// assets/radio/pack.bin is the mp3s end to end; assets/radio/pack.json says where each one is.
import fs from 'node:fs';
import { allClips } from '../../src/radio-lines.js';
const dir = new URL('../../assets/radio/', import.meta.url), parts = [], at = {};
let off = 0;
for (const { id } of allClips()) { const b = fs.readFileSync(new URL(`${id}.mp3`, dir)); at[id] = [off, b.length]; parts.push(b); off += b.length; }
fs.writeFileSync(new URL('pack.bin', dir), Buffer.concat(parts));
fs.writeFileSync(new URL('pack.json', dir), JSON.stringify(at));
console.log(`${parts.length} clips, ${(off / 1048576).toFixed(1)} MB`);
