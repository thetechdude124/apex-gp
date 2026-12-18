// The menu music's scheduler (src/music.js) against a stand-in AudioContext: what it schedules when the
// page has been away, what it keeps in memory, and how many nodes it makes. No sound is rendered here.
import test from 'node:test';
import assert from 'node:assert/strict';

const STEP = 60 / 158 / 4, LOOP = 256 * STEP;
let now = 0, nodes = [], buffers = [], ticker = null, later = [], onVisible = null;
const param = () => ({ value: 0, log: [], setValueAtTime(v) { this.value = v; this.log.push('set'); }, linearRampToValueAtTime(v) { this.value = v; this.log.push('lin'); }, exponentialRampToValueAtTime(v) { assert.notEqual(v, 0); this.value = v; this.log.push('exp'); }, setTargetAtTime(v) { this.value = v; this.log.push('tgt'); }, cancelScheduledValues() { this.log.push('cancel'); } });
const node = (kind) => {
  const n = new Proxy({ kind, at: null, until: null, buffer: null, connect: (d) => d, start(t) { n.at = t; }, stop(t) { n.until = t; } },
    { get: (o, k) => (k in o || typeof k !== 'string' ? o[k] : (o[k] = param())) });
  nodes.push(n); return n;
};
class Ctx {
  sampleRate = 48000; destination = {}; state = 'running';
  get currentTime() { return now; }
  resume() { this.state = 'running'; } suspend() { this.state = 'suspended'; }
  createBuffer(ch, len) { const b = { bytes: ch * len * 4, duration: len / 48000, getChannelData: () => new Float32Array(len) }; buffers.push(b); return b; }
}
for (const kind of ['Gain', 'BiquadFilter', 'Oscillator', 'BufferSource', 'DynamicsCompressor', 'StereoPanner', 'WaveShaper', 'Delay', 'Convolver']) Ctx.prototype['create' + kind] = () => node(kind);
let ctx = null;
globalThis.window = { AudioContext: function () { return (ctx = new Ctx()); } };
globalThis.document = { hidden: false, addEventListener(type, fn) { assert.equal(type, 'visibilitychange'); onVisible = fn; } };
globalThis.setInterval = (fn, ms) => { assert.equal(ticker, null, 'one timer at a time'); ticker = fn; return 1; };
globalThis.clearInterval = () => { ticker = null; };
globalThis.setTimeout = (fn) => { later.push(fn); return 0; };
const { music } = await import('../src/music.js');
// the page's 60 ms timer, on time, for some seconds
const run = (seconds) => { for (const end = now + seconds; now < end; now += 0.06) ticker(); };
const strings = () => buffers.filter((b) => b.strung);

test('one loop of the music: every note fits its plucked string, and the node count stays down', () => {
  music.play();
  assert.ok(ticker);
  const fixed = nodes.length;
  run(LOOP);
  for (const b of buffers.slice(2)) b.strung = true; // (the first two are the drum kit's noise and its room)
  const notes = nodes.filter((n) => n.kind === 'BufferSource' && n.buffer?.strung);
  assert.ok(notes.length > 400, notes.length);
  // a string is plucked into a buffer of fixed length: nothing in the score may be held past the end of it
  // (the lead's vibrato bends the rate by 26 cents at most; the last 12 ms of a buffer are its fade)
  for (const n of notes) assert.ok((n.until - n.at) * n.playbackRate.value * 2 ** (26 / 1200) < n.buffer.duration - 0.012, 'a note outlasts its string');
  // 125.5 a second before a chord's three strings shared one envelope
  const perSecond = (nodes.length - fixed) / LOOP;
  assert.ok(perSecond < 115, perSecond.toFixed(1) + ' nodes a second');
  // 18.0 MiB at 48 kHz when every open string was plucked for 2.2 s
  const mib = strings().reduce((sum, b) => sum + b.bytes, 0) / 2 ** 20;
  assert.ok(mib < 8.5, mib.toFixed(2) + ' MiB of strings');
  // the second time round nothing new is plucked
  const had = buffers.length;
  run(LOOP);
  assert.equal(buffers.length, had);
});

test('a timer that fell behind rejoins the loop in time instead of scheduling everything it missed', () => {
  for (const away of [1, 60, 300]) {
    run(2);
    const before = nodes.length, was = now;
    now += away; // (a frozen or throttled page: the clock ran on, the timer did not)
    ticker();
    const fresh = nodes.slice(before), starts = fresh.filter((n) => n.at != null).map((n) => n.at);
    assert.ok(fresh.length < 120, fresh.length + ' nodes after ' + away + ' s');   // (7,687 after a minute before the cap)
    assert.ok(starts.length > 0 && Math.min(...starts) >= now - STEP - 1e-9, 'nothing is scheduled in the past');
    assert.ok(Math.max(...starts) < now + 0.25 + 0.02);
    // still on the grid it was on: the notes land on sixteenths counted from the same origin
    const origin = nodes.find((n) => n.at != null).at;
    for (const t of starts) { const k = (t - origin) / STEP, off = Math.abs(k - Math.round(k)) * STEP; assert.ok(off < 1e-6 || Math.abs(off - 0.011) < 1e-6, 'off the grid by ' + off); }
    assert.ok(was < now);
  }
});

test('a hidden page stops the clock and the timer, and the loop carries on from the same step when it is shown again', () => {
  run(1);
  const before = nodes.length;
  document.hidden = true; onVisible();
  assert.equal(ticker, null);
  assert.equal(ctx.state, 'suspended');
  assert.equal(nodes.length, before);
  document.hidden = false; onVisible();   // (a suspended context's clock has not moved)
  assert.ok(ticker);
  assert.equal(ctx.state, 'running');
  assert.ok(nodes.length - before < 60);
  run(1);
  // asked to play while hidden (back to the menu from a background tab): it waits for the page
  music.stop(0); for (const fn of later.splice(0)) fn();
  document.hidden = true;
  music.play();
  assert.ok(music.playing);
  assert.equal(ticker, null);
  assert.equal(ctx.state, 'suspended');
  document.hidden = false; onVisible();
  assert.ok(ticker);
  assert.equal(ctx.state, 'running');
});

test('stopping for a session lets the plucked strings go, and they are plucked again on the way back', () => {
  run(LOOP);
  const had = buffers.length;
  run(LOOP);
  assert.equal(buffers.length, had);
  music.stop(0.6);
  assert.equal(ticker, null);
  for (const fn of later.splice(0)) fn();
  assert.equal(ctx.state, 'suspended');
  // a page shown again while the music is off does not start it
  document.hidden = true; onVisible(); document.hidden = false; onVisible();
  assert.equal(ticker, null);
  assert.equal(ctx.state, 'suspended');
  music.play();
  run(LOOP);
  assert.equal(buffers.length - had, strings().length, 'every string was plucked afresh');
});

test('setMuted cancels an in-flight fade-in ramp before targeting zero', () => {
  music.stop(0); for (const fn of later.splice(0)) fn();
  music.play();
  const bus = nodes.find((n) => n.kind === 'Gain' && n.gain.log.includes('lin'));
  assert.ok(bus);
  const start = bus.gain.log.length;
  music.setMuted(true);
  assert.deepEqual(bus.gain.log.slice(start), ['cancel', 'set', 'tgt']);
  assert.equal(bus.gain.value, 0);
  music.setMuted(false);
});
