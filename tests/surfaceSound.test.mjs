import test from 'node:test';
import assert from 'node:assert/strict';
import { Audio } from '../src/audio.js';
import { tyreContacts } from '../src/sound/contacts.js';
import { SurfaceSynth } from '../src/sound/surface.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { hallberg } from '../src/sim/track_hallberg.js';
import { TRACKS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';

const T = buildTrack(hallberg);
const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle: 'formA' }] });
const car = race.entries[0];
const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
const frame = (material, speed = 48) => ({
  speed, gain: 1, wet: 0, pan: 0, spread: .5,
  wheels: [{ material, load: 1 }, null, null, null],
});

test('Hallberg tyres read different surfaces on each side and across an axle transition', () => {
  race.place(car, 1749, 6.15, 40);
  const names = () => tyreContacts(race, car, 'COCKPIT').wheels.map(w => w?.material);
  assert.deepEqual(names(), ['kerb', undefined, 'kerb', undefined]);
  race.place(car, 2190, -5.9, 40);
  assert.deepEqual(names(), [undefined, 'kerbFlat', undefined, 'kerbFlat']);
  race.place(car, 1782, 6.1, 40);
  assert.deepEqual(names(), ['runoff', undefined, 'kerb', undefined]);
  race.place(car, 4110, -7.1, 40);
  assert.deepEqual(names(), ['kerb', 'sausage', 'kerb', 'sausage']);
  const wide = tyreContacts(race, car, 'TV POD').wheels[1];
  race.place(car, 4108, -6.77, 40);
  const shoulder = tyreContacts(race, car, 'TV POD').wheels[1];
  assert.equal(shoulder.material, 'sausage');
  assert.ok(wide.load > shoulder.load * 1.5);
  race.place(car, 4377, 6.15, 40);
  assert.deepEqual(names(), ['kerbFlat', undefined, 'kerbFlat', undefined]);
  assert.ok(tyreContacts(race, car, 'TRACKSIDE', 120, -.5).gain < .2);
  assert.equal(tyreContacts(race, { ...car, pit: {} }, 'TV POD'), null);
  race.place(car, 4110, 0, 40);
  assert.equal(tyreContacts(race, car, 'TV POD'), null);
  race.place(car, 4110, -7.1, 0);
  assert.equal(tyreContacts(race, car, 'TV POD'), null);
});

test('tyre sound follows the two open verges on the Hallberg pit road', () => {
  const P = T.pit, bp = P.bypass;
  const r = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, vehicle: 'formA' }] });
  const e = r.player;
  r.place(e, (P.e0 + P.e1) / 2, 0, 20);
  for (const side of [0, 1, -1]) {
    const p = bp.sample(.5, side * bp.halfW);
    e.body.setPose(p.x, p.y, Math.atan2(p.ty, p.tx), 20);
    r.updateTrackPos(e);
    const left = side > 0 ? 'grass' : 'runoff', right = side < 0 ? 'grass' : 'runoff';
    assert.deepEqual(tyreContacts(r, e, 'COCKPIT').wheels.map(w => w.material), [left, right, left, right]);
  }
});

test('wet and dry materials pass through to the stereo renderer, including front-only contact', () => {
  race.place(car, 15, 0, 50);
  for (const table of [SURF, SURF_WET]) {
    for (const material of Object.keys(table).filter(name => name !== 'track')) {
      const testRace = {
        T, surf: table, wetness: Number(table === SURF_WET),
        surfaceAt: (i, d, f) => (i + f) * T.ds > car.s && d > 0 ? table[material] : table.track,
      };
      const state = tyreContacts(testRace, car, 'COCKPIT');
      assert.deepEqual(state.wheels.map(w => w?.material), [material, undefined, undefined, undefined]);
      for (const rate of [44100, 48000]) {
        const synth = new SurfaceSynth(rate);
        const l = new Float32Array(8192), r = l.slice();
        synth.set(state);
        synth.render(l, r);
        assert.ok(l.every(x => Math.abs(x) < 1) && r.every(x => Math.abs(x) < 1));
        assert.ok(rms(l) > .001 && rms(l) > rms(r) * 1.5, material);
      }
    }
  }
});

function render(state) {
  const synth = new SurfaceSynth(48000);
  const l = new Float32Array(48000), r = l.slice();
  for (let i = 0; i < l.length; i += 128) {
    if (i % 768 === 0) synth.set(state);
    synth.render(l.subarray(i, i + 128), r.subarray(i, i + 128));
  }
  return l;
}

test('296 GT3 kerb sound needs real tyre contact and vanishes on clean asphalt', () => {
  const r = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, vehicle: 'volante' }] });
  const contacts = d => {
    r.place(r.player, 1749, d, 40);
    return tyreContacts(r, r.player, 'COCKPIT');
  };
  assert.equal(contacts(0), null);
  assert.equal(rms(render(null)), 0);
  const state = contacts(6.15);
  assert.deepEqual(state.wheels.map(w => w?.material), ['kerb', undefined, 'kerb', undefined]);
  assert.ok(rms(render(state)) > .02);
  assert.equal(contacts(0), null);
});

test('ORECA 07 kerb strikes require tyre contact, including in the wet', () => {
  for (const weather of ['dry', 'wet']) {
    const session = new Race(T, { mode: 'trial', weather, grid: [{ isPlayer: true, vehicle: 'proto2' }] });
    const at = offset => {
      session.place(session.player, 1749, offset, 40);
      return tyreContacts(session, session.player, 'COCKPIT');
    };
    assert.equal(at(0), null);
    const left = at(6.15);
    assert.deepEqual(left.wheels.map(w => w?.material), ['kerb', undefined, 'kerb', undefined]);
    assert.ok(rms(render(left)) > .001);
    assert.equal(at(0), null);
    assert.equal(rms(render(null)), 0);
  }
});

for (const vehicle of ['falke', 'marlow', 'proto2']) test(vehicle + ' kerbs on every circuit use the local pitch and respond to how far the tyre climbs', () => {
  // Left kerbs, in lap metres. Undefined uses the sound profile's spacing.
  const passes = {
    // Meadow's 1.12 m flat strip peaks .535 m from the edge, under the left tyre (+.8 m).
    meadow: [340, undefined, .535 - .8],
    vallmar: [735, undefined], hallberg: [575, undefined], styria: [357, .5], valles: [792, 1],
    santerno: [1324, .6], ardennes: [2375, 1], dunes: [1455, .5], aerodrome: [479, .55], monza: [3643, .55],
    daytona: [1430, .6], monaco: [232, .54], suzuka: [2612, .55],
  };
  for (const def of TRACKS) {
    if (def.id === 'indianapolis') {
      // The oval's white line borders smooth asphalt, with no kerb teeth.
      const track = buildTrack(def);
      const race = new Race(track, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle }] });
      for (const s of [704, 1308, 2716, 3319]) {
        race.place(race.player, s, track.halfWidth[Math.floor(s / track.ds)] + .17, 50);
        assert.equal(tyreContacts(race, race.player, 'COCKPIT').wheels[0].material, 'runoff');
      }
      continue;
    }
    const [s, pitch, crownOffset = .17] = passes[def.id];
    const track = buildTrack(def);
    const session = new Race(track, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle }] });
    const i = Math.floor(s / track.ds);
    const edge = track.edges?.[1].edge?.[i] ?? track.halfWidth?.[i] ?? track.width / 2;
    function at(d) {
      session.place(session.player, s, d, 50);
      return tyreContacts(session, session.player, 'COCKPIT');
    }
    assert.equal(at(0), null, def.id);
    const crown = at(edge + crownOffset);
    assert.match(crown.wheels[0].material, /^kerb/, def.id);
    assert.equal(crown.wheels[0].pitch, pitch, def.id);
    const level = rms(render(crown).subarray(4800));
    assert.ok(level > .02 && level < .25, def.id);
    const lip = at(edge - .77);
    assert.ok(rms(render(lip).subarray(4800)) < .8 * level, def.id);
    if (def.id === 'valles') {
      session.place(session.player, 490, 6.65, 50);
      assert.equal(tyreContacts(session, session.player, 'COCKPIT').wheels[0].pitch, 0);
    }
  }
});

test('smooth kerbs thump on entry without repeated strikes, raised blocks hit harder', () => {
  const smooth = frame('kerb');
  smooth.wheels[0].pitch = 0;
  const flat = render(smooth), ribs = render(frame('kerb')), block = render(frame('sausage'));
  const entry = samples => rms(samples.subarray(0, 1440));
  const rolling = samples => rms(samples.subarray(4800));
  assert.ok(entry(flat) > 3 * rolling(flat));
  assert.ok(rolling(ribs) > 3 * rolling(flat));
  assert.ok(entry(block) > 1.5 * entry(flat));
  assert.ok(rolling(block) < .6 * rolling(ribs));
});

test('distance between strikes follows car speed and the actual kerb tooth pitch', () => {
  function tone(samples, hz) {
    let a = 0, b = 0;
    for (let i = 9600; i < 43700; i++) {
      const phase = i * hz * 2 * Math.PI / 48000;
      a += samples[i] * Math.sin(phase);
      b += samples[i] * Math.cos(phase);
    }
    return Math.hypot(a, b);
  }
  const slow = render(frame('kerb', 36.5)), fast = render(frame('kerb', 73));
  assert.ok(tone(slow, 50) > tone(fast, 50) * 2);
  assert.ok(tone(fast, 100) > tone(fast, 50) * 2);
  const short = frame('kerb', 36.5);
  short.wheels[0].pitch = .365;
  const frequent = render(short);
  assert.ok(tone(frequent, 100) > tone(frequent, 50) * 2);
  assert.ok(rms(render(frame('kerbFlat'))) < rms(render(frame('kerbHigh'))) / 2);
  const roughness = a => rms(a.map((v, i) => v - (a[i - 1] || 0))) / rms(a);
  assert.ok(roughness(render(frame('gravel'))) > 2 * roughness(render(frame('grass'))));
});

test('worklet and fallback agree, fade on pause and stop on stale telemetry', async () => {
  let Processor, fallback;
  globalThis.sampleRate = 48000;
  globalThis.AudioWorkletProcessor = class { port = {}; };
  globalThis.registerProcessor = (name, cls) => { assert.equal(name, 'apex-tyres'); Processor = cls; };
  await import('../src/sound/surface-worklet.js');
  const processor = new Processor(), audio = new Audio();
  audio.ctx = { sampleRate, createScriptProcessor: () => fallback = { connect() {} } };
  await audio.initSurfaces();
  const l = new Float32Array(512), r = l.slice(), samples = [l.slice(), r.slice()];
  const outputBuffer = { getChannelData: i => samples[i] };
  for (const [state, blocks, audible] of [
    [frame('gravel'), 5, true], [{ mute: true }, 3, false],
    [frame('kerbHigh'), 5, true], [null, 40, false], [frame('grass'), 40, false],
  ]) {
    processor.port.onmessage({ data: state });
    audio.sendSurface(state);
    for (let i = 0; i < blocks; i++) {
      assert.equal(processor.process([], [[l, r]]), true);
      fallback.onaudioprocess({ outputBuffer });
      assert.deepEqual(samples, [l, r]);
    }
    if (audible) assert.ok(rms(l) > .01);
    else assert.equal(rms(l) + rms(r), 0);
  }
});

test('GT3 Evo over the Hallberg kerb excites a separate surface voice only on contact', () => {
  const session = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, vehicle: 'mercedes' }] });
  const contact = offset => {
    session.place(session.player, 1749, offset, 40);
    return tyreContacts(session, session.player, 'COCKPIT');
  };
  const dry = contact(0);
  assert.equal(dry, null);
  assert.equal(rms(render(dry)), 0);
  const kerb = contact(6.15);
  assert.deepEqual(kerb.wheels.map(w => w?.material), ['kerb', undefined, 'kerb', undefined]);
  assert.ok(rms(render(kerb)) > .001);
  assert.equal(contact(0), null);
});

test('F2 at Hallberg triggers the kerb voice only on contact, in the dry and the wet', () => {
  for (const weather of ['dry','wet']) {
    const r = new Race(T, { mode:'trial', weather, grid:[{isPlayer:true,vehicle:'formB'}] });
    const synth = new SurfaceSynth(48000);
    const left = new Float32Array(8192), right = left.slice();
    function place(d) {
      r.place(r.player,1749,d,40);
      const contacts = tyreContacts(r,r.player,'COCKPIT');
      synth.set(contacts);
      synth.render(left,right);
      return contacts;
    }
    assert.equal(place(0),null);
    assert.equal(rms(left)+rms(right),0);
    assert.deepEqual(place(6.15).wheels.map(w=>w?.material), ['kerb',undefined,'kerb',undefined]);
    assert.ok(rms(left)>.001 && rms(left)>rms(right)*1.5);
    assert.equal(place(0),null);
    for(let i=0;i<5;i++) synth.render(left,right);
    assert.equal(rms(left)+rms(right),0);
  }
});

test('Vantage kerb signal starts at contact and clears when back on the racing line', () => {
  const r = new Race(T, {mode:'trial',grid:[{isPlayer:true,vehicle:'ashford'}]});
  const synth = new SurfaceSynth(48000);
  function drive(offset) {
    r.place(r.player,1749,offset,40);
    const contact = tyreContacts(r, r.player, 'COCKPIT');
    if (offset) assert.equal(contact.wheels[0].material, 'kerb');
    else assert.equal(contact, null);
    const l = new Float32Array(48000), right = l.slice();
    for (let i=0;i<l.length;i+=128) {
      if (i%768===0) synth.set(contact);
      synth.render(l.subarray(i,i+128),right.subarray(i,i+128));
    }
    return rms(l.subarray(24000));
  }
  assert.equal(drive(0),0);
  assert.ok(drive(6.15)>.003);
  assert.ok(drive(0)<1e-6);
});
