import test from 'node:test';
import assert from 'node:assert/strict';
import {
  heat, moodColor, rivalFace, snapRivals, showRivals,
  trackRating, trackLevel, trackGauge, RIVAL_MOOD,
} from '../src/difficultyView.js';
import { NIGHTMARE, NIGHTMARE_FROM } from '../src/sim/difficulty.js';
import { TRACKS } from '../src/sim/tracks.js';

test('heat clamps out-of-range inputs and interpolates green-to-red HSL', () => {
  assert.equal(heat(-2), heat(0));
  assert.equal(heat(2), heat(1));
  assert.match(heat(0), /^hsl\(135 62% 52%\)$/);
  assert.match(heat(1), /^hsl\(0 82% 55%\)$/);
  for (const t of [-5, -0.1, 0, 0.25, 0.5, 0.75, 1, 1.5, 10]) {
    const m = heat(t).match(/^hsl\((\d+) (\d+)% (\d+)%\)$/);
    assert.ok(m, `valid hsl for t=${t}: ${heat(t)}`);
    const [, h, s, l] = m.map(Number);
    assert.ok(h >= 0 && h <= 135 && s >= 62 && s <= 82 && l >= 52 && l <= 55);
  }
});

test('moodColor and rivalFace cover every difficulty band including Nightmare', () => {
  assert.equal(moodColor(0), heat(0));
  assert.equal(moodColor(NIGHTMARE_FROM), heat(1));
  assert.match(moodColor(NIGHTMARE), /^hsl\(278 72% 53%\)$/);

  const friendly = rivalFace(10);
  const expert = rivalFace(NIGHTMARE_FROM);
  const nightmare = rivalFace(NIGHTMARE);
  for (const svg of [friendly, expert, nightmare]) {
    assert.ok(svg.startsWith('<svg viewBox="0 0 100 100" aria-hidden="true">'));
    assert.ok(svg.endsWith('</svg>'));
    assert.ok(!svg.includes('NaN'));
  }
  assert.ok(!friendly.includes('#1c0626'), 'no horns below Nightmare');
  assert.ok(!expert.includes('#1c0626'), 'no horns at Expert');
  assert.ok(nightmare.includes('#1c0626') && nightmare.includes('#ff8a1c'), 'horns and flames in Nightmare');
  assert.notEqual(friendly.match(/id="(rf\d+)s"/)[1], expert.match(/id="(rf\d+)s"/)[1], 'unique SVG ids');
});

test('snapRivals snaps into Nightmare when dragging up and exits cleanly when stepping down', () => {
  const step = (value, was) => {
    const range = { value: String(value) };
    snapRivals(range, was);
    return +range.value;
  };
  assert.equal(step(111, 110), NIGHTMARE, 'crossing past 110 enters Nightmare');
  assert.equal(step(119, NIGHTMARE), NIGHTMARE_FROM, 'stepping down from 120 exits to 110');
  assert.equal(step(114, 115), NIGHTMARE_FROM, 'dragging down from any value > 110 exits to 110');
  assert.equal(step(110, 109), 110, '110 stays 110');
  assert.equal(step(120, 110), NIGHTMARE, '120 stays 120');
  assert.equal(step(55, 50), 55, 'mid-range values are untouched');
});

test('showRivals updates label, description, aria-valuetext, CSS vars, and SVG immediately under reduced motion', (t) => {
  const prevMatchMedia = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { globalThis.matchMedia = prevMatchMedia; });

  const attrs = new Map(), props = new Map();
  const face = { innerHTML: '' };
  const name = { textContent: '' };
  const note = { textContent: '' };
  const range = {
    setAttribute: (k, v) => attrs.set(k, v),
    style: { setProperty: (k, v) => props.set(k, v) },
  };
  showRivals(NIGHTMARE, { face, name, note, range });
  assert.equal(name.textContent, 'Nightmare');
  assert.equal(note.textContent, RIVAL_MOOD.Nightmare);
  assert.equal(attrs.get('aria-valuetext'), `Nightmare, ${NIGHTMARE}`);
  assert.equal(props.get('--at'), 1);
  assert.equal(props.get('--mood'), moodColor(NIGHTMARE));
  assert.ok(face.innerHTML.includes('<svg'));
});

test('trackRating, trackLevel and trackGauge cover every circuit in TRACKS', () => {
  assert.equal(trackRating('meadow'), 1);
  assert.equal(trackLevel('meadow'), 'Beginner');
  assert.equal(trackRating('monaco'), 5);
  assert.equal(trackLevel('monaco'), 'Brutal');
  assert.equal(trackRating('unknown-id'), 3);
  for (const tr of TRACKS) {
    const r = trackRating(tr.id);
    assert.ok(r >= 1 && r <= 5, tr.id);
    const html = trackGauge(tr.id);
    assert.ok(html.includes(`Difficulty ${r} of 5`), tr.id);
    assert.equal((html.match(/class="on"/g) || []).length, r, tr.id);
  }
});
