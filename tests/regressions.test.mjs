import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { rivalVehicle } from '../src/sim/vehicles.js';
import { Radio } from '../src/radio.js';
import { rules } from '../tools/leaderboard/build.mjs';
import { createWorker } from '../tools/leaderboard/worker.js';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';

registerThree();

const byId = id => buildTrack(TRACKS.find(t => t.id === id));
const hallberg = byId('hallberg');

test('leaderboard worker rate-limits null-IP starts, rate-limits /ghost, and rejects prototype vehicle names', async () => {
  const data = rules([hallberg]);
  const worker = createWorker(data);
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../tools/leaderboard/drizzle/0000_times.sql', import.meta.url), 'utf8'));
  const env = {
    DB: {
      prepare: q => ({ bind(...args) {
        const st = db.prepare(q);
        return {
          run: () => st.columns().length ? { results: st.all(...args) } : { meta: st.run(...args) },
          first: () => st.get(...args),
        };
      } }),
      batch: list => list.map(s => s.run()),
    },
  };
  const origin = 'https://thetechdude124.github.io';
  let ok = 0, limited = 0;
  for (let i = 0; i < 45; i++) {
    const key = i.toString(16).padStart(64, '0');
    const res = await worker.fetch(new Request('https://example.test/v1/hallberg/formA/dry/start', {
      method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ key }),
    }), env);
    if (res.status === 200) ok++;
    else if (res.status === 429) limited++;
  }
  assert.equal(ok, 40, '40 starts allowed per minute for null-IP bucket');
  assert.equal(limited, 5, 'subsequent starts rejected with 429');

  let ghost429 = 0;
  for (let i = 0; i < 65; i++) {
    const res = await worker.fetch(new Request('https://example.test/v1/hallberg/formA/dry/ghost', {
      method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': '198.51.100.7' },
    }), env);
    if (res.status === 429) ghost429++;
  }
  assert.ok(ghost429 >= 5, `ghost endpoint rate-limited: ${ghost429}`);

  const key = 'f'.repeat(64);
  const startRes = await worker.fetch(new Request('https://example.test/v1/hallberg/formA/dry/start', {
    method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': '198.51.100.8' }, body: JSON.stringify({ key }),
  }), env);
  const { ticket } = await startRes.json();
  const lapRes = await worker.fetch(new Request('https://example.test/v1/hallberg/formA/dry/lap', {
    method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': '198.51.100.8' },
    body: JSON.stringify({ key, ticket, vehicle: 'constructor', downforce: 'balanced', name: 'A', ms: 90000, sectors: [30000, 30000, 30000], trace: [[0, 0, 0, 0, 0, 0], [90000, 0, 0, 0, 0, 0]] }),
  }), env);
  assert.equal(lapRes.status, 400);
});

test('Radio.bytes waits for preload bundle instead of fetching individual mp3 files', async () => {
  const prevFetch = globalThis.fetch;
  const fetched = [];
  let releasePack;
  const payload = Uint8Array.from([1, 2, 3, 4]).buffer;
  globalThis.fetch = url => {
    const href = String(url);
    fetched.push(href);
    if (href.includes('pack.json')) return new Promise(r => { releasePack = () => r({ ok: true, json: async () => ({ hi: [0, 4] }) }); });
    if (href.includes('pack.bin')) return Promise.resolve({ ok: true, arrayBuffer: async () => payload });
    return Promise.resolve({ ok: false });
  };
  try {
    const radio = new Radio({});
    radio.preload();
    const pending = radio.bytes('hi');
    assert.ok(fetched.every(u => u.includes('pack.')), 'no loose mp3 fetch while bundle is in flight');
    releasePack();
    const bytes = await pending;
    assert.equal(bytes.byteLength, 4);
    assert.ok(fetched.every(u => u.includes('pack.')));
    assert.equal(await radio.bytes('missing'), null, 'no loose mp3 fetch when bundle succeeded');
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('vehicles.js normalizes rivalVehicle slugs', () => {
  assert.equal(rivalVehicle(0, 'porsche', false), rivalVehicle(0, 'falke', false));
  assert.equal(rivalVehicle(0, 'ferrari', false), rivalVehicle(0, 'volante', false));
});

test('interior cockpit meshes do not cast shadows across all 8 closed/open cockpit builders', async () => {
  const prevDoc = globalThis.document, prevPath = globalThis.Path2D;
  globalThis.document = mockDocument();
  globalThis.Path2D = class {};
  try {
    const { buildCar } = await import('../src/render/carmodel.js');
    const { TEAMS } = await import('../src/teams.js');
    for (const id of ['falke', 'volante', 'mercedes', 'ashford', 'marlow', 'formA', 'proto2', 'proto1']) {
      const car = buildCar(TEAMS[0], 12, '#fff', id, false, 1, 0.5);
      try {
        const { screen, steeringWheel } = car.userData;
        for (const root of [screen?.parent, steeringWheel].filter(Boolean)) {
          root.traverse(m => { if (m.isMesh) assert.equal(m.castShadow, false, `${id} cockpit mesh casts shadow`); });
        }
      } finally {
        car.userData.dispose();
      }
    }
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevPath === undefined) delete globalThis.Path2D; else globalThis.Path2D = prevPath;
  }
});
