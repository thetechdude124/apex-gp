import test from 'node:test';
import assert from 'node:assert/strict';

async function loadPlatform({ hostname = 'thetechdude124.github.io', search = '', sdk = null } = {}) {
  const appended = [];
  globalThis.location = { hostname, search };
  globalThis.window = sdk ? { CrazyGames: { SDK: sdk } } : {};
  globalThis.document = {
    createElement: (tag) => ({ tag }),
    head: { appendChild: (el) => { appended.push(el); } },
  };
  const mod = await import(`../src/platform.js?t=${Math.random()}`);
  return { platform: mod.platform, appended };
}

test('rejects spoofed hostnames and falsy query flags without loading the SDK', async () => {
  for (const cfg of [
    { hostname: 'thetechdude124.github.io', search: '' },
    { hostname: 'thetechdude124.github.io', search: '?crazygames=0' },
    { hostname: 'thetechdude124.github.io', search: '?useLocalSdk=false' },
    { hostname: 'crazygames.com.evil.com', search: '' },
    { hostname: 'notcrazygames.com', search: '' },
  ]) {
    const { platform, appended } = await loadPlatform(cfg);
    await platform.init();
    assert.equal(appended.length, 0, JSON.stringify(cfg));
    assert.equal(platform.active, false);
  }
});

test('init times out cleanly if sdk.init never settles', async (t) => {
  const timers = [];
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { const entry = { fn, ms, cleared: false }; timers.push(entry); return entry; });
  t.mock.method(globalThis, 'clearTimeout', (entry) => { if (entry) entry.cleared = true; });
  const sdk = { init: () => new Promise(() => {}), environment: 'crazygames' };
  const { platform } = await loadPlatform({ hostname: 'kerbstone-gp.game-files.crazygames.com', sdk });
  const p = platform.init();
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 8000);
  timers[0].fn();
  await p;
  assert.equal(platform.active, false);
});

test('adBreak deduplicates concurrent calls, skips unmute on immediate error, and ignores late adStarted', async (t) => {
  const timers = [];
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { const entry = { fn, ms, cleared: false }; timers.push(entry); return entry; });
  t.mock.method(globalThis, 'clearTimeout', (entry) => { if (entry) entry.cleared = true; });
  const calls = [];
  const sdk = {
    environment: 'crazygames',
    init: async () => {},
    game: { gameplayStart() {}, gameplayStop() {}, settings: { muteAudio: false }, addSettingsChangeListener() {} },
    ad: { requestAd(type, cb) { calls.push({ type, cb }); } },
  };
  const { platform } = await loadPlatform({ hostname: 'kerbstone-gp.game-files.crazygames.com', sdk });
  await platform.init();
  assert.equal(platform.active, true);

  // Concurrent calls share one requestAd; adError before adStarted does not emit mute(false).
  const mutes = [];
  const p1 = platform.adBreak({ mute: (m) => mutes.push(m) });
  const p2 = platform.adBreak({ mute: (m) => mutes.push(m) });
  assert.equal(p1, p2);
  assert.equal(calls.length, 1);
  calls[0].cb.adError();
  await p1;
  assert.deepEqual(mutes, []);

  // Late adStarted after the 90 s guard must not mute permanently.
  const p3 = platform.adBreak({ mute: (m) => mutes.push(m) });
  const guard = timers.at(-1);
  guard.fn();
  await p3;
  calls[1].cb.adStarted();
  assert.deepEqual(mutes, []);

  // Normal ad mutes then unmutes once.
  const p4 = platform.adBreak({ mute: (m) => mutes.push(m) });
  calls[2].cb.adStarted();
  calls[2].cb.adFinished();
  await p4;
  assert.deepEqual(mutes, [true, false]);
});
