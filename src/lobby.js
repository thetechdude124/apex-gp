// "Play with friends": create a room or join one with its code, see who is in, and (as the host)
// choose the circuit and start the race for everyone.
import { CLASSES, VEHICLES, vehicleId, roomVehicle } from './sim/vehicles.js';
import { GRID_SIZE, defaultOpponents, roomRivals } from './sim/grid.js';
import { createRivalPicker } from './rivalPicker.js';
import { cleanCode, supported, MAX_PLAYERS } from './net/session.js';
import { platform } from './platform.js?v=64';
import { meetStatus, relayStatus, relayParam, relayAsk, allowRelay, BUILD } from './net/link.js';

const CHECK = 'If it keeps happening, try a phone hotspot on one side: that rules out a network that blocks games.';
const WHY = {
  noroom: (c) => `No room with the code ${c}. Check the code, and that your friend still has the room open (the host's tab has to stay open).`,
  blocked: () => `Could not connect to the host by any route: a direct connection failed and the servers that pass the game on could not be reached from one of the two networks. ${CHECK}`,
  timeout: () => `The host's room was found but the connection did not finish in time. Press TRY AGAIN. ${CHECK}`,
  offline: () => 'Could not reach any of the game\'s servers. Check your internet connection and press TRY AGAIN.',
  version: () => 'That room is running a different version of the game. Refresh this page, ask your friend to do the same, and try again.',
  full: () => 'That room is full.',
  taken: () => 'Could not make a new room code. Press TRY AGAIN.',
};
// how a player's link to the host runs (see src/net/link.js)
const VIA = {
  direct: { tag: 'DIRECT', text: 'Connected directly to the host.' },
  relay: { tag: 'VIA SERVER', text: 'Connected through the game\'s relay server (a direct connection is not possible between your two networks, or is still being set up).' },
  mesh: { tag: 'VIA PUBLIC SERVERS', text: 'Connected through public servers, because a direct connection is not possible between your two networks. Rivals\' cars update less often (15 times a second) and may look a little less smooth.' },
};
// A link can ask the page to join unasked (?autojoin=1, for the two-browser tests). Opening a link
// must never put somebody in a room, so that is only honoured where the tests run: a page served
// from this same machine, or the same-browser transport.
const testPage = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || /[?&]net=local/.test(location.search);
const timeout = (ms) => { if (AbortSignal.timeout) return AbortSignal.timeout(ms); const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; }; // (Safari before 16)

export class Lobby {
  // api: { net, tracks, teams, profile(), setName(v), setTeam(i), roomDefaults(), start(), audio(), notice(text) }
  constructor(api) {
    this.api = api; this.net = api.net;
    this.el = document.getElementById('lobby');
    this.isOpen = false; this.busy = false;
    if (!this.el) return;
    const opt = (v, t) => `<option value="${v}">${t}</option>`;
    this.el.innerHTML = `
      <div class="lcard">
        <div class="lhead"><span>PLAY WITH FRIENDS</span><button id="lClose">BACK ✕</button></div>
        <div class="lme">
          <label>Your name<input type="text" id="lName" maxlength="24" placeholder="Your name" autocomplete="off" spellcheck="false"></label>
          <label>Your car<select id="lVehicle" aria-describedby="lClassNote"></select><small id="lClassNote" hidden></small></label>
          <label>Team<select id="lTeam">${api.teams.map((t, i) => opt(i, t.name)).join('')}</select></label>
        </div>
        <div id="lEntry">
          <p class="lnote">Everyone plays on their own computer. One of you creates a room and sends the others the link; up to ${MAX_PLAYERS} can join.</p>
          <button id="lCreate" class="lbig">CREATE A ROOM</button>
          <div class="lor"><span>or join a friend's room</span></div>
          <div class="ljoin"><input type="text" id="lCode" maxlength="5" placeholder="CODE" autocomplete="off" spellcheck="false"><button id="lJoin">JOIN</button></div>
        </div>
        <div id="lRoom">
          <div class="lroom"><div><small>ROOM CODE</small><b id="lCodeBig"></b></div><div class="linv"><button id="lCopy">COPY INVITE LINK</button><small id="lLink"></small></div></div>
          <div id="lRelayNote" style="display:none;margin-top:6px;font-size:12px;line-height:1.4;color:#e8c26a"></div>
          <div class="lcols">
            <div><h3>Drivers <span id="lCount"></span></h3><div id="lPlayers"></div></div>
            <div class="lset"><h3>Race <span id="lWho"></span></h3>
              <label>Circuit<select id="lTrack">${api.tracks.map((t) => opt(t.id, t.name)).join('')}</select></label>
              <label id="lTimeL" class="hidden">Lighting<select id="lTime"></select></label>
              <label>Laps<input type="number" id="lLaps" min="1" max="50"></label>
              <label>Weather<select id="lWeather">${opt('random', 'Random')}${opt('dry', 'Dry')}${opt('changing', 'Changeable')}${opt('wet', 'Rain all race')}</select></label>
              <label>Car class rule<select id="lField">${opt('mixed', 'Each driver chooses')}${opt('single', 'Lock to host’s class')}</select></label>
              <label>Computer drivers<select id="lAi">${opt('auto', 'Auto')}${opt('full', `Fill the grid (${GRID_SIZE} cars)`)}${opt('custom', 'Choose by car')}${opt('none', 'None: friends only')}</select></label>
              <div id="lRivals" hidden></div>
              <label id="lDiffL">Their skill: <span id="lDiffV"></span><input type="range" id="lDiff" min="0" max="110"></label>
            </div>
          </div>
          <div class="lbtns"><button id="lLeave">LEAVE ROOM</button><button id="lStart" class="lbig">START RACE ▸</button></div>
        </div>
        <div id="lRelayAsk" style="display:none;margin-top:14px;padding:12px 14px;border:1px solid #e8c26a;border-radius:6px">
          <p class="lnote" id="lRelayText" style="margin-bottom:12px;overflow-wrap:anywhere"></p>
          <div class="lbtns" style="margin-top:0"><button id="lRelayNo">NO: THE GAME'S OWN SERVERS</button><button id="lRelayYes">YES, USE IT</button></div>
        </div>
        <div id="lStatus"></div>
        <button id="lRetry" style="display:none;margin-top:8px">TRY AGAIN</button>
        <div id="lNet" style="margin-top:8px;font-size:11.5px;letter-spacing:.04em;color:#5d6b7c"></div>
      </div>`;
    const q = (id) => this.el.querySelector('#' + id);
    this.q = q;
    this.updateRivals = createRivalPicker(q('lRivals'), rivalCounts => this.net.setCfg({ rivalCounts }));
    q('lClose').onclick = () => this.close();
    q('lName').oninput = () => { api.setName(q('lName').value); this.net.setProfile(api.profile()); };
    q('lVehicle').onchange = () => { api.setVehicle(q('lVehicle').value); this.net.setProfile(api.profile()); };
    q('lTeam').onchange = () => { api.setTeam(+q('lTeam').value); this.net.setProfile(api.profile()); };
    q('lCode').oninput = () => { q('lCode').value = cleanCode(q('lCode').value); };
    q('lCode').onkeydown = (e) => { if (e.key === 'Enter') q('lJoin').click(); };
    q('lCreate').onclick = () => this.create();
    q('lJoin').onclick = () => this.join(q('lCode').value, true);
    for (const [id, yes] of [['lRelayYes', true], ['lRelayNo', false]]) q(id).onclick = () => { allowRelay(yes); const f = this.asking; this.asking = null; q('lRelayAsk').style.display = 'none'; this.refresh(); f?.(); };
    q('lLeave').onclick = () => { this.net.leave(); this.status(''); this.refresh(); };
    q('lCopy').onclick = () => this.copy();
    q('lRetry').onclick = () => { const r = this.retry; this.retry = null; q('lRetry').style.display = 'none'; r?.(); };
    q('lStart').onclick = () => { if (this.net.isHost && !this.net.inRace) api.start(); };
    for (const [id, key] of [['lField', 'fieldType'], ['lTrack', 'track'], ['lTime', 'time'], ['lLaps', 'laps'], ['lWeather', 'weather'], ['lAi', 'ai'], ['lDiff', 'diff']]) {
      q(id).addEventListener('input', () => {
        if (!this.net.isHost) return;
        const el = q(id), v = key === 'laps' ? Math.max(1, Math.min(50, Math.round(+el.value) || 1)) : key === 'diff' ? +el.value : el.value;
        if (key === 'track') {
          const def = api.tracks.find((t) => t.id === v);
          this.net.setCfg({ track: v, time: def?.timeOptions ? def.time : '' });
          return;
        }
        if (key === 'fieldType' && v === 'single' && this.net.cfg.ai === 'custom') {
          this.net.setCfg({ fieldType: v, ai: 'auto' });
          return;
        }
        this.net.setCfg({ [key]: v });
      });
    }
    // keys typed here are not game controls
    for (const t of ['keydown', 'keyup']) this.el.addEventListener(t, (e) => e.stopPropagation());
  }

  // the invite: opening it shows this lobby with the code filled in (a test relay or the same-browser
  // transport is passed on, so the invite reaches the same room)
  link() {
    const extra = (/[?&]net=local/.test(location.search) ? '&net=local' : '') + (relayParam() ? '&relay=' + encodeURIComponent(relayParam()) : '');
    return platform.inviteLink(this.net.code) || `${location.origin}${location.pathname}?room=${this.net.code}${extra}`;
  }

  // The page's address names a relay server that is not the game's own (?relay=): nothing connects
  // to it until the player has said yes here. True if the question is now on screen; `then` runs
  // when it is answered (with the game's own servers if the answer is no).
  relayGate(then) {
    const u = relayAsk();
    if (!u) return false;
    this.asking = then;
    this.q('lRelayText').textContent = `The link you opened asks the game to connect through a server that is not the game's own: ${u.slice(0, 120)} · Whoever runs it sees your network address and everything sent in the room. Say yes only if somebody you trust set it up for you.`;
    this.q('lRelayAsk').style.display = '';
    this.status('');
    this.refresh();
    return true;
  }

  // which meeting servers this room is reachable through, and the build of the game that is running
  netLine() {
    if (!this.el || !this.isOpen) return;
    const st = meetStatus(), up = st.filter((x) => x.up), rs = relayStatus(), live = this.net.active || this.busy;
    const relay = rs.configured && live ? `Relay server: ${rs.up ? 'connected' : 'not connected'} · ` : '';
    this.q('lNet').textContent = relay + (st.length && live ? `Meeting servers: ${up.length} of ${st.length} connected${up.length ? ' (' + up.map((x) => x.name).join(', ') + ')' : ''} · ` : '') + `build ${BUILD}`;
  }
  // Browsers keep the game's files for a while, so a page can be running an older build than the
  // one that is out: fetch every file of the page afresh and load it again (once; never in a room).
  async checkBuild(canReload) {
    try {
      const got = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: timeout(4000) })).json();
      if (!(got.build > BUILD) || this.net.active || this.busy) return;
      if (sessionStorage.getItem('agpUpdate') === String(got.build)) {
        const text = 'A newer version of the game is out. Close this tab and open the game again to get it.';
        this.status(text, 'err');
        if (!this.isOpen) this.api.notice?.(text); // (asked from the menu: the status line above is in the hidden lobby)
        return;
      }
      sessionStorage.setItem('agpUpdate', String(got.build));
      this.status('Getting the latest version of the game…');
      const files = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.(js|mjs|css)$/.test(u.split('?')[0]));
      await Promise.allSettled([...new Set([location.href.split('#')[0], ...files])].map((u) => fetch(u, { cache: 'reload' })));
      if (this.net.active || this.busy || (canReload && !canReload())) return; // (a race or the lobby opened while the files were fetched)
      location.reload();
    } catch (e) { /* offline, or no version file: carry on with what we have */ }
  }
  status(text, kind = '') { const s = this.q('lStatus'); s.textContent = text; s.className = kind; if (kind !== 'err') { this.retry = null; this.q('lRetry').style.display = 'none'; } }
  // a failure the player can try again from
  failed(text, again) { this.status(text, 'err'); this.retry = again; this.q('lRetry').style.display = again ? '' : 'none'; }

  open(code) {
    if (!this.el) return;
    this.isOpen = true;
    this.el.style.display = 'flex';
    const p = this.api.profile();
    this.q('lName').value = p.name === 'You' ? '' : p.name;
    this.q('lTeam').value = p.team;
    if (!supported()) this.status('This browser cannot make the connections online play needs. Try a current version of Chrome, Edge, Firefox or Safari.', 'err');
    else if (code && !this.net.active) { this.q('lCode').value = cleanCode(code); this.status(`You have been invited to room ${cleanCode(code)}. Check your name and team, then press JOIN.`); }
    this.refresh();
    if (!this.net.active) this.checkBuild();
    clearInterval(this.netT); this.netT = setInterval(() => this.netLine(), 1500);
  }

  // shown again after a race, or when the room was lost (why: a message to show)
  show(why) { this.open(); if (why) this.status(why, 'err'); }
  hide() { clearInterval(this.netT); this.isOpen = false; if (this.el) { this.el.style.display = 'none'; this.asking = null; this.q('lRelayAsk').style.display = 'none'; } }
  close() { if (this.net.active) this.net.leave(); this.status(''); this.hide(); }

  async create() {
    if (this.busy || this.asking || this.relayGate(() => this.create())) return;
    this.busy = true; this.api.audio();
    this.status('Creating the room…');
    try {
      await this.net.host(this.api.profile(), this.api.roomDefaults());
      this.net.setProfile(this.api.profile()); // picks can change while the broker connects
      this.status('');
    }
    catch (e) { this.failed((WHY[e.message] || WHY.offline)(''), () => this.create()); }
    this.busy = false; this.refresh();
  }

  // asked: the player pressed JOIN (see testPage)
  async join(code, asked = false) {
    code = cleanCode(code);
    if (this.busy || this.asking || (!asked && !testPage())) return;
    if (code.length < 5) { this.status('Type the five-character room code your friend sent you.', 'err'); return; }
    if (this.relayGate(() => this.join(code, true))) return;
    this.busy = true; this.api.audio();
    this.status(`Connecting to room ${code}…`);
    this.refresh();
    // a direct connection can take a while to give up on: say what is happening
    const slow = setTimeout(() => { if (this.busy) this.status(`Connecting to room ${code}… a direct connection is slow, so other routes are being tried as well.`); }, 6000);
    try {
      await this.net.join(code, this.api.profile());
      this.net.setProfile(this.api.profile());
      this.status('');
    }
    catch (e) { this.failed((WHY[e.message] || WHY.blocked)(code), () => this.join(code, true)); }
    clearTimeout(slow);
    this.busy = false; this.refresh();
  }

  async copy() {
    const url = this.link(), b = this.q('lCopy');
    try { await navigator.clipboard.writeText(url); b.textContent = 'LINK COPIED ✓'; }
    catch (e) { const r = document.createRange(); r.selectNodeContents(this.q('lLink')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'SELECTED: PRESS CTRL/CMD+C'; }
    clearTimeout(this.copyT); this.copyT = setTimeout(() => { b.textContent = 'COPY INVITE LINK'; }, 2500);
  }

  // redraw from the room's current state (called whenever it changes)
  refresh() {
    if (this.net.active) platform.room(this.net.code, this.net.players.length < MAX_PLAYERS); else platform.leftRoom();
    if (!this.el || !this.isOpen) return;
    const net = this.net, q = this.q, inRoom = net.active;
    this.netLine();
    q('lEntry').style.display = inRoom ? 'none' : '';
    q('lRoom').style.display = inRoom ? '' : 'none';
    q('lClose').style.display = inRoom ? 'none' : '';
    for (const id of ['lCreate', 'lJoin', 'lCode']) q(id).disabled = this.busy || !!this.asking || !supported();
    const hostDriver = net.players.find(p => p.host);
    const hostCar = vehicleId(hostDriver?.vehicle);
    const rule = net.cfg?.fieldType;
    const allowedClass = hostDriver && !net.isHost && rule === 'single' ? VEHICLES[hostCar].classId : '';
    const picker = q('lVehicle');
    if (picker.dataset.allowedClass !== allowedClass) {
      picker.innerHTML = this.api.vehicleOptions(allowedClass);
      picker.dataset.allowedClass = allowedClass;
    }
    const requested = this.api.profile().vehicle;
    picker.value = allowedClass ? roomVehicle(requested, hostCar, rule) : requested;
    picker.disabled = picker.options.length === 1;
    q('lClassNote').hidden = !allowedClass;
    q('lClassNote').textContent = allowedClass ? `Room locked to ${CLASSES[allowedClass]}` : '';
    if (!inRoom) return;
    q('lCodeBig').textContent = net.code;
    q('lLink').textContent = this.link();
    // (an invite that carries a server address says so: friends are asked before it is used)
    const relay = /^wss?:/.test(relayParam()) ? relayParam() : '', note = q('lRelayNote');
    note.style.display = relay ? '' : 'none';
    note.textContent = relay ? `This invite also carries the address of the relay server this room uses (${relay.slice(0, 120)}). Friends who open it are asked before their game connects to it.` : '';
    q('lCount').textContent = `${net.players.length} / ${MAX_PLAYERS}`;
    const list = q('lPlayers');
    list.textContent = '';
    for (const p of net.players) {
      const team = this.api.teams[p.team], row = document.createElement('div');
      row.className = 'lp' + (p.id === net.id ? ' me' : '');
      const dot = document.createElement('i'); dot.style.background = p.car.custom ? p.car.color : team.color;
      const name = document.createElement('b'); name.textContent = p.name;
      const tm = document.createElement('span');
      tm.textContent = team.name + ' · ' + VEHICLES[roomVehicle(p.vehicle, hostCar, rule)].name;
      const tag = document.createElement('em');
      const via = !p.host ? VIA[p.id === net.id && !net.isHost ? net.via : p.via]?.tag : '';
      tag.textContent = [p.host ? 'HOST' : '', p.id === net.id ? 'YOU' : '', p.waiting ? 'JOINS NEXT RACE' : '', via || '', !p.host && p.ping ? `${Math.round(p.ping)} ms` : ''].filter(Boolean).join(' · ');
      row.append(dot, name, tm, tag);
      list.appendChild(row);
    }
    const c = net.cfg || {}, host = net.isHost, hostName = hostDriver?.name || 'the host';
    q('lWho').textContent = host ? '· you choose' : `· chosen by ${hostName}`;
    for (const [id, key] of [['lField', 'fieldType'], ['lTrack', 'track'], ['lLaps', 'laps'], ['lWeather', 'weather'], ['lAi', 'ai'], ['lDiff', 'diff']]) {
      const el = q(id);
      el.disabled = !host;
      if (document.activeElement !== el && c[key] !== undefined) el.value = c[key];
    }
    const trackDef = this.api.tracks.find((t) => t.id === c.track);
    const timeOpts = trackDef?.timeOptions;
    const timeL = q('lTimeL'), timeSel = q('lTime');
    if (timeOpts && timeOpts.length) {
      timeL.classList.remove('hidden');
      const sig = `${trackDef.id}:${timeOpts.map((o) => o.value).join(',')}`;
      if (timeSel.dataset.opts !== sig) {
        timeSel.innerHTML = timeOpts.map((o) => `<option value="${o.value}">${o.label}${o.detail ? ` (${o.detail})` : ''}</option>`).join('');
        timeSel.dataset.opts = sig;
      }
      timeSel.disabled = !host;
      const chosen = timeOpts.some((o) => o.value === c.time) ? c.time : (trackDef.time || timeOpts[0].value);
      if (document.activeElement !== timeSel) timeSel.value = chosen;
    } else {
      timeL.classList.add('hidden');
    }
    q('lDiffV').textContent = c.diff ?? '';
    q('lDiffL').style.display = c.ai === 'none' ? 'none' : '';
    const custom = q('lAi').querySelector('[value="custom"]');
    custom.disabled = custom.hidden = rule !== 'mixed';
    q('lRivals').hidden = rule !== 'mixed' || c.ai !== 'custom';
    const capacity = GRID_SIZE - net.players.length;
    q('lAi').querySelector('[value="auto"]').textContent = `Auto (${Math.min(defaultOpponents(rule === 'mixed'), capacity)} AI)`;
    const rivals = roomRivals(c, hostCar, net.players.length);
    if (!q('lRivals').hidden) this.updateRivals(rivals, capacity, !c.rivalCounts, !host);
    const start = q('lStart');
    start.style.display = host ? '' : 'none';
    start.disabled = net.inRace || rivals.length > capacity;
    const me = net.me;
    if (!this.q('lStatus').classList.contains('err')) {
      this.status(rivals.length > capacity ? 'The host needs to reduce the AI field to fit everyone on the grid.'
        : host ? (net.players.length < 2 ? 'Send your friends the invite link. You can start as soon as they are in (or right away, to try it alone).' : 'Everyone in? Press START RACE.')
        : (me?.waiting || net.hostRacing ? 'A race is running. You are in the next one: this screen changes when it ends.' : `Waiting for ${hostName} to start the race.`) + (VIA[net.via] ? ' ' + VIA[net.via].text : ''));
    }
  }
}
