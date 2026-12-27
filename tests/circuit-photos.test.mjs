import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRACKS } from '../src/sim/tracks.js';
import { circuitLabel, circuitPhoto, createPhotoTour, scenes } from '../src/circuitPhotos.js';

test('the picker and boards share a ranked list with a photograph and thumbnail for every circuit', () => {
  const ids = TRACKS.map(t => t.id);
  assert.deepEqual(ids.slice(0, 4), ['monaco', 'indianapolis', 'daytona', 'hallberg']);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    assert.ok(scenes[id].landmark);
    for (const small of [false, true]) {
      const file = new URL('../' + circuitPhoto(id, small), import.meta.url);
      const bytes = readFileSync(file);
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', id);
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, id);
    }
  }
});

test('tour captions follow loaded images, and only selecting a photo changes the race', t => {
  const elements = {};
  const requests = [];
  const stub = (name, value) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
    globalThis[name] = value;
  };
  stub('document', {
    getElementById: id => elements[id] ??= {
      style: {}, setAttribute() {}, matches: () => false, classList: { toggle() {}, add() {}, remove() {} },
    },
    addEventListener() {},
  });
  stub('matchMedia', () => ({ matches: true, addEventListener() {} }));
  stub('Image', class { constructor() { requests.push(this); } });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const tick = () => t.mock.timers.tick(7000);
  let selected = TRACKS[0];
  const tour = createPhotoTour(TRACKS, track => { selected = track; tour(track); }, () => true);
  const { photoCaption, photoChoose, photoToggle } = elements;
  tour(selected);
  requests.pop().onload();
  tick();
  assert.equal(requests.length, 0, 'reduced motion starts paused');
  photoToggle.onclick();
  for (const track of [...TRACKS.slice(1), TRACKS[0]]) {
    tick();
    const image = requests.pop();
    assert.equal(image.src, circuitPhoto(track.id));
    image.onload();
    assert.ok(photoCaption.textContent.startsWith(circuitLabel(track)));
    assert.equal(selected, TRACKS[0]);
    assert.equal(photoChoose.hidden, track === selected);
  }
  tick();
  const late = requests.pop();
  selected = TRACKS[3];
  tour(selected);
  requests.pop().onload();
  late.onload();
  assert.match(photoCaption.textContent, /Hallberg/);
  tick();
  requests.pop().onload();
  photoChoose.onclick();
  assert.equal(selected.id, 'monza');
  assert.ok(photoChoose.hidden);
  photoToggle.onclick();
  tick();
  assert.equal(requests.length, 0);
});
