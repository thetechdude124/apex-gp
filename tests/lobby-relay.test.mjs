// The lobby (src/lobby.js) and links made by other people: opening a link never joins a room by
// itself, and a relay server named in a link is asked about before anything connects.
//   node --test tests/lobby-relay.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

// just enough of a page for the lobby to draw itself
const els = new Map();
const mkEl = () => ({ style: { setProperty() {} }, setAttribute() {}, dataset: {}, options: [], children: [], value: '', textContent: '', className: '', disabled: false, hidden: false,
  classList: { add() {}, remove() {}, contains() { return false; } }, addEventListener() {}, append() {}, appendChild() {}, click() { this.onclick?.(); },
  querySelector(sel) { if (!els.has(sel)) els.set(sel, mkEl()); return els.get(sel); }, querySelectorAll() { return [mkEl(), mkEl()]; } });
const root = mkEl();
globalThis.matchMedia = () => ({ matches: true }); // no animation frames here
globalThis.document = { getElementById: (id) => (id === 'lobby' ? root : null), createElement: mkEl, activeElement: null };
globalThis.sessionStorage = { getItem: () => null, setItem() {} };
globalThis.fetch = async () => { throw new Error('offline'); };
globalThis.WebSocket = class {};
const page = (search, hostname = 'thetechdude124.github.io') => { globalThis.location = { search, origin: 'https://' + hostname, pathname: '/kerbstone/', hostname, href: 'https://' + hostname + '/kerbstone/' + search }; };
page('?room=ABCDE&autojoin=1&relay=wss://attacker.example&name=X');
const { Lobby } = await import('../src/lobby.js');
const { TEAMS } = await import('../src/teams.js');
const { TRACKS } = await import('../src/sim/tracks.js');

function lobby() {
  const calls = [];
  const net = { active: false, isHost: false, inRace: false, players: [], cfg: null, code: '', id: 0, me: null, via: '', on: {},
    async join(code) { calls.push(['join', code]); this.active = true; this.code = code; this.cfg = {}; }, async host() { calls.push(['host']); this.active = true; this.isHost = true; this.code = 'QQQQQ'; this.cfg = {}; },
    setProfile() {}, setCfg() {}, leave() { this.active = false; } };
  const l = new Lobby({ net, tracks: TRACKS, teams: TEAMS, profile: () => ({ name: 'Me', team: 0, vehicle: 'formA' }), setName() {}, setTeam() {}, setVehicle() {}, vehicleOptions: () => '', roomDefaults: () => ({}), start() {}, audio() {} });
  const q = (id) => root.querySelector('#' + id);
  return { l, net, calls, q };
}
const tick = () => new Promise((r) => setTimeout(r, 5));

test('a link cannot join a room by itself, and its relay server is asked about first', async () => {
  const { l, calls, q } = lobby();
  l.open('ABCDE');
  await l.join('ABCDE'); // what ?autojoin=1 does
  assert.deepEqual(calls, [], 'opening the link joined nothing');
  assert.match(q('lStatus').textContent, /invited to room ABCDE/);
  // the player presses JOIN: the question comes first
  q('lCode').value = 'ABCDE'; q('lJoin').click(); await tick();
  assert.deepEqual(calls, []);
  assert.equal(q('lRelayAsk').style.display, '');
  assert.match(q('lRelayText').textContent, /wss:\/\/attacker\.example/);
  assert.equal(q('lJoin').disabled, true);
  // no: joins with the game's own servers, and the invite does not carry the address
  q('lRelayNo').click(); await tick();
  assert.deepEqual(calls, [['join', 'ABCDE']]);
  assert.equal(q('lRelayAsk').style.display, 'none');
  assert.ok(!l.link().includes('relay='), l.link());
  assert.equal(q('lRelayNote').style.display, 'none');
  clearInterval(l.netT);
});

test('where the tests run, a link may still join unasked', async () => {
  page('?room=ABCDE&autojoin=1&relay=ws://127.0.0.1:8790', '127.0.0.1');
  const { l, calls, q } = lobby();
  l.open('ABCDE');
  await l.join('ABCDE');
  assert.deepEqual(calls, [['join', 'ABCDE']]);
  assert.ok(l.link().includes('relay=ws%3A%2F%2F127.0.0.1%3A8790'));
  assert.equal(q('lRelayNote').style.display, '', 'an invite that carries a server address says so');
  clearInterval(l.netT);
});
