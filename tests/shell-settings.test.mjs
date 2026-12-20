// Saved settings and key bindings are untrusted: whatever is in the browser's storage, nothing
// from it may reach the page as markup, and the defaults the owner asked for must hold.
import test from 'node:test';
import assert from 'node:assert/strict';

const evil = '"><img src=x onerror=alert(1)>';
const stored = { cfg: { color: evil, color2: `#fff${evil}`, number: evil, tyres: evil, laps: evil, quality: { a: 1 }, steerSpeed: 'NaN', opps: '7', team: 4, time: 'night',
  mode: '<b>', pitAssist: null }, keys: { throttle: [evil, 'KeyT'], brake: [{ toString: 1 }, 42], camera: 'KeyC', left: ['ArrowLeft'] }, driverName: evil, fov: { COCKPIT: evil, CHASE: 500 } };
globalThis.localStorage = { data: JSON.stringify(stored), getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
const box = { style: {}, innerHTML: '', addEventListener() {}, querySelector: () => null };
globalThis.document = { getElementById: () => box };

const { cfg, view, Options, AIDS } = await import('../src/options.js');
const { bindings } = await import('../src/bindings.js');
const { prefs, esc } = await import('../src/prefs.js');

test('a poisoned setting falls back to its default', () => {
  assert.equal(cfg.get('color'), '#1f4fff');
  assert.equal(cfg.get('color2'), '#ffd400');
  assert.equal(cfg.get('number'), '');
  assert.equal(cfg.get('tyres'), 'M');
  assert.equal(cfg.get('laps'), 5);
  assert.equal(cfg.get('quality'), 'auto');
  assert.equal(cfg.get('steerSpeed'), 100);
  assert.equal(cfg.get('mode'), 'race');
  assert.equal(view.fov('COCKPIT'), 68);
  assert.equal(view.fov('CHASE'), 60);
  // what the menus themselves write is kept
  assert.equal(cfg.get('opps'), 7);
  assert.equal(cfg.get('team'), 4);
  assert.equal(cfg.get('time'), 'night');
  cfg.set('color', '#12abEF'); cfg.set('number', '7'); cfg.set('tyres', 'S'); cfg.set('laps', 12);
  assert.deepEqual(['color', 'number', 'tyres', 'laps'].map((k) => cfg.get(k)), ['#12abEF', '7', 'S', 12]);
});

test('saved key bindings can only be key codes', () => {
  assert.deepEqual(bindings.keys('throttle'), [null, 'KeyT']);
  assert.ok(!bindings.hit('tower', new Set(['KeyT'])), 'keep an existing assignment to T');
  assert.deepEqual(bindings.keys('brake'), [null, null]);
  assert.deepEqual(bindings.keys('camera'), ['KeyC']); // (not a list: the default)
  for (const [id] of Object.entries({ throttle: 1, brake: 1, left: 1 })) assert.ok(!/[<>"]/.test(bindings.text(id)), bindings.text(id));
  bindings.set('drs', 0, evil);
  assert.ok(!/[<>"]/.test(bindings.text('drs')));
  bindings.set('drs', 0, 'KeyX');
  assert.equal(bindings.text('drs'), 'X');
  bindings.set('drs', 7, 'KeyY'); bindings.set('nope', 0, 'KeyY'); // (neither throws nor binds)
  assert.equal(bindings.text('drs'), 'X');
  bindings.reset();
  assert.equal(bindings.text('tower'), 'T');
});

test('Engineer update rebinds in Controls, survives reload and respects pre-existing custom keys', async () => {
  const options = new Options();
  options.open('controls');
  assert.match(box.innerHTML, /Engineer update<\/span>.*data-id="engineer" data-slot="0">G<\/button>/);
  options.click({ target: { closest: () => ({ dataset: { act: 'bind', id: 'engineer', slot: '0' } }) } });
  options.key('KeyU');
  assert.ok(!bindings.hit('engineer', new Set(['KeyG'])));
  assert.ok(bindings.hit('engineer', new Set(['KeyU'])));
  assert.equal((await import('../src/bindings.js?reload')).bindings.text('engineer'), 'U');
  assert.equal(bindings.text('throttle'), 'W / ↑');
  options.click({ target: { closest: () => ({ dataset: { act: 'resetkeys' } }) } });
  assert.equal(bindings.text('engineer'), 'G');
  prefs.set('keys', { shiftUp: ['KeyG'] });
  const { bindings: legacy } = await import('../src/bindings.js?legacy');
  assert.equal(legacy.text('shiftUp'), 'G');
  assert.ok(!legacy.hit('engineer', new Set(['KeyG'])));
  bindings.reset();
});

test('hold-to-look bindings can be remapped without stealing older custom keys', async () => {
  const options = new Options();
  options.open('controls');
  assert.match(box.innerHTML, /data-id="lookLeft" data-slot="0">J<\/button>/);
  assert.match(box.innerHTML, /data-id="lookRight" data-slot="0">K<\/button>/);
  bindings.set('lookLeft', 0, 'KeyU');
  const { bindings: saved } = await import('../src/bindings.js?look');
  const down = new Set(['KeyU']);
  assert.ok(saved.held('lookLeft', down));
  down.clear();
  assert.ok(!saved.held('lookLeft', down));
  prefs.set('keys', { throttle: ['KeyK'] });
  const { bindings: legacy } = await import('../src/bindings.js?oldLook');
  assert.ok(!legacy.held('lookRight', new Set(['KeyK'])));
  bindings.reset();
});

test('Look to apex slider persists its percentage and accepts zero', () => {
  prefs.set('cfg', {});
  const options = new Options(), label = {};
  options.open('view');
  assert.match(box.innerHTML, /aria-label="Look to apex" min="0" max="100" step="1" value="35" data-key="apexLook"/);
  for (const value of [100, 47, 0]) {
    options.input({ target: { type: 'range', value: String(value), dataset: { key: 'apexLook', unit: '%' },
      parentElement: { querySelector: () => label } } });
    assert.equal(label.textContent, value + '%');
    assert.equal(JSON.parse(localStorage.data).cfg.apexLook, value);
    assert.equal(cfg.get('apexLook'), value);
  }
  cfg.set('apexLook', 900);
  assert.equal(cfg.get('apexLook'), 100);
  cfg.set('apexLook', evil);
  assert.equal(cfg.get('apexLook'), 35);
});

test('the settings pages carry no markup from storage', () => {
  prefs.set('cfg', { ...stored.cfg });
  const options = new Options();
  for (const tab of ['assists', 'race', 'view', 'controls', 'car']) {
    options.open(tab);
    assert.ok(!box.innerHTML.includes('<img'), tab);
    assert.ok(!/value="[^"]*"[^>]*onerror/.test(box.innerHTML), tab);
  }
  options.open('car');
  assert.match(box.innerHTML, /value="&quot;&gt;&lt;img src=x onerror=ale" data-pref="driverName"/); // (the saved name, cut to 24 characters, as text)
  assert.equal(esc(`<a href="x" onclick='y'>&`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;');
  assert.equal(esc(null), '');
});

test('storage that is not a settings object at all is ignored', async () => {
  for (const data of ['null', '"text"', '[1,2]', '{"cfg":null,"fov":null,"keys":"x"}', '{broken']) {
    globalThis.localStorage.data = data;
    const o = await import('../src/options.js?fresh=' + encodeURIComponent(data)); // (its prefs.js is the shared, already loaded one: read through a fresh copy too)
    const p = await import('../src/prefs.js?fresh=' + encodeURIComponent(data));
    assert.equal(p.prefs.get('cfg', 'dflt') ?? 'dflt', 'dflt');
    p.prefs.set('x', 1);
    assert.equal(p.prefs.get('x'), 1);
    assert.equal(o.cfg.get('laps'), 5);
  }
});

test('Time Trial ghost visibility defaults to off and is remembered independently of lap sharing', () => {
  prefs.set('cfg', {});
  prefs.set('postLaps', true);
  const options = new Options();
  options.open('view');
  assert.equal(cfg.get('showGhost'), 'off');
  assert.match(box.innerHTML, /data-key="showGhost" data-v="off" class="on"/);
  for (const v of ['on', 'off']) {
    options.click({ target: { closest: () => ({ dataset: { act: 'seg', key: 'showGhost', v } }) } });
    options.close();
    options.open('view');
    assert.equal(cfg.get('showGhost'), v);
    assert.equal(JSON.parse(localStorage.data).cfg.showGhost, v);
    assert.equal(prefs.get('postLaps'), true);
  }
  cfg.set('showGhost', 'invalid');
  assert.equal(cfg.get('showGhost'), 'off');
});

test('pit assist is on by default and no preset switches it off', () => {
  prefs.set('cfg', {});
  assert.equal(cfg.get('pitAssist'), 'on');
  assert.equal(cfg.get('pits'), 'required');
  for (const [id, aids] of Object.entries(AIDS)) assert.notEqual(aids.pitAssist, 'off', id);
  // PRO: every driving aid off, pit assist untouched
  const options = new Options();
  options.open('assists');
  options.click({ target: { closest: () => ({ dataset: { act: 'aids', v: 'pro' } }) } });
  assert.equal(cfg.get('tc'), 'off');
  assert.equal(cfg.get('gearbox'), 'manual');
  assert.equal(cfg.get('pitAssist'), 'on');
  // the player's own choice is the only thing that turns it off, and PRO then leaves that alone too
  cfg.set('pitAssist', 'off');
  options.click({ target: { closest: () => ({ dataset: { act: 'aids', v: 'pro' } }) } });
  assert.equal(cfg.get('pitAssist'), 'off');
});

test('race rules save the two opponent totals independently and cap each at 39', () => {
  prefs.set('cfg', {});
  const options = new Options();
  options.open('race');
  for (const [key, count] of [['opps', 19], ['mixedOpps', 29]]) {
    assert.equal(cfg.get(key), count);
    assert.ok(box.innerHTML.includes(`max="39" step="1" value="${count}" data-key="${key}"`));
  }
  cfg.set('opps', 7);
  assert.equal(cfg.get('mixedOpps'), 29);
  cfg.set('mixedOpps', 39);
  assert.equal(cfg.get('opps'), 7);
  for (const key of ['opps', 'mixedOpps']) {
    cfg.set(key, 70);
    assert.equal(cfg.get(key), 39);
    cfg.set(key, -2);
    assert.equal(cfg.get(key), 0);
  }
  prefs.set('cfg', {});
});
