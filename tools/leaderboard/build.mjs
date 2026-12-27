// Bake sparse centreline samples and sector pace limits into the Worker at
// build time. No track generation, game code or external calls on submission.
import { buildTrack } from '../../src/sim/trackgen.js';
import { TRACKS } from '../../src/sim/tracks.js';
import { carParams, VEHICLES, SETUPS } from '../../src/sim/vehicles.js';
import { computeProfile } from '../../src/sim/physics.js';
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function circuitRules(T) {
  const n = Math.ceil(T.length / 8);
  const line = [], bank = T.bankHeight ? [] : undefined;
  for (let k = 0; k <= n; k++) {
    const u = k * T.N / n, i = Math.floor(u) % T.N, f = u - Math.floor(u);
    for (const a of [T.x, T.y, T.h]) line.push(Math.round(100 * (a[i] + f * (a[(i + 1) % T.N] - a[i]))));
    line.push(Math.round(100 * (T.halfWidth?.[i] ?? T.width / 2)));
    // Signed rise per horizontal metre, in thousandths. The inside
    // shoulder is the pivot between the bank and the level apron.
    if (bank) bank.push(Math.round(1000 * (T.bankHeight(i, 1) * (1 - f) + T.bankHeight((i + 1) % T.N, 1) * f)));
  }
  const minimum = {};
  for (const [id, car] of Object.entries(VEHICLES)) {
    for (const weather of ['dry', 'wet']) {
      const key = car.classId + '/' + weather;
      const best = minimum[key] ||= [Infinity, Infinity, Infinity];
      const profile = computeProfile(T, T.rl, carParams(id), 1, weather === 'wet' ? .8 : 1);
      T.sectors.forEach((start, sector) => {
        let time = 0;
        for (let j = start; j < (T.sectors[sector + 1] ?? T.N); j++) time += T.rl.ds[j] / profile.v[j];
        // Leave room for different setups, DRS, ERS and faster human lines.
        best[sector] = Math.min(best[sector], Math.floor(time * 1000 * .86));
      });
    }
  }
  return { length: Math.round(T.length * 100), sectors: T.sectors.slice(1).map(i => Math.round(i * T.ds * 100)), line, bank, minimum };
}

export function rules(tracks) {
  const cars = Object.fromEntries(Object.entries(VEHICLES).map(([id, car]) =>
    [id, { classId: car.classId, speed: Math.ceil(carParams(id).gears.at(-1) * 1.08) }]));
  return { cars, wings: Object.keys(SETUPS), circuits: Object.fromEntries(tracks.map(t => [t.id, circuitRules(t)])) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error('Supply the Sites Worker ESM project directory.');
  const target = resolve(process.argv[2]);
  const src = await readFile(new URL('worker.js', import.meta.url), 'utf8');
  const data = rules(TRACKS.map(def => buildTrack(def)));
  await mkdir(resolve(target, 'worker'), { recursive: true });
  await writeFile(resolve(target, 'worker/index.js'), src + '\nexport default createWorker(' + JSON.stringify(data) + ');\n');
  await cp(new URL('drizzle/', import.meta.url), resolve(target, 'drizzle'), { recursive: true });
}
