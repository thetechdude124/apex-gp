// Optional "how to play" guide: a few illustrated pages, opened from the menu, the pause
// screen or with H. Shown once on the very first visit (and skippable straight away).
import { platform } from './platform.js?v=64';
const key = (k, wide = '') => `<kbd class="${wide}">${k}</kbd>`;

const cornerSvg = `
<svg viewBox="0 0 420 230" class="tdiag">
  <path d="M-10 190 L250 190 Q350 190 350 90 L350 -10" fill="none" stroke="#2b2f38" stroke-width="64"/>
  <path d="M-10 190 L250 190 Q350 190 350 90 L350 -10" fill="none" stroke="#fff" stroke-width="64" stroke-dasharray="0" opacity="0.06"/>
  <path d="M-10 160 L250 160 Q320 160 320 90 L320 -10" fill="none" stroke="#fff" stroke-width="2"/>
  <path d="M-10 220 L250 220 Q380 220 380 90 L380 -10" fill="none" stroke="#fff" stroke-width="2"/>
  <path d="M0 208 C120 208 190 206 250 190" fill="none" stroke="#19e06a" stroke-width="7" stroke-dasharray="14 9"/>
  <path d="M150 207 C200 205 235 198 262 184" fill="none" stroke="#ffcf1a" stroke-width="7" stroke-dasharray="14 9"/>
  <path d="M205 201 C260 190 318 168 328 110" fill="none" stroke="#ff2a1a" stroke-width="7" stroke-dasharray="14 9"/>
  <path d="M328 110 C334 70 368 40 372 0" fill="none" stroke="#19e06a" stroke-width="7" stroke-dasharray="14 9"/>
  <text x="18" y="150" class="tl">1 · flat out on green</text>
  <text x="150" y="246" class="tl" dy="-22">2 · brake hard, in a straight line, when it turns red</text>
  <text x="225" y="100" class="tl" text-anchor="end">3 · turn in, clip the inside kerb</text>
  <text x="300" y="30" class="tl" text-anchor="end">4 · back on the power</text>
</svg>`;

const drsSvg = `
<svg viewBox="0 0 420 150" class="tdiag">
  <rect x="0" y="50" width="420" height="56" fill="#2b2f38"/>
  <rect x="150" y="50" width="230" height="56" fill="#0f7a3b" opacity="0.55"/>
  <line x1="70" y1="44" x2="70" y2="112" stroke="#fff" stroke-width="3"/>
  <text x="70" y="34" class="tl" text-anchor="middle">detection line</text>
  <text x="265" y="34" class="tl" text-anchor="middle">DRS zone</text>
  <rect x="28" y="70" width="26" height="12" rx="3" fill="#ffe600"/>
  <rect x="88" y="72" width="26" height="12" rx="3" fill="#8fd3ff"/>
  <path d="M56 92 L86 92" stroke="#fff" stroke-width="2" marker-end="url(#a)"/>
  <text x="70" y="130" class="tl" text-anchor="middle">gap under 1.0 s here…</text>
  <text x="265" y="130" class="tl" text-anchor="middle">…then press SPACE in the green zone</text>
</svg>`;

const pitSvg = `
<svg viewBox="0 0 420 160" class="tdiag">
  <rect x="0" y="26" width="420" height="46" fill="#2b2f38"/>
  <path d="M40 72 C90 72 100 110 150 110 L300 110 C350 110 350 72 395 72" fill="none" stroke="#3a3f4a" stroke-width="26"/>
  <rect x="120" y="84" width="200" height="5" fill="#e9e9e9"/>
  <path d="M40 66 C92 70 102 108 150 110" fill="none" stroke="#35b6ff" stroke-width="5" stroke-dasharray="10 7"/>
  <rect x="196" y="118" width="34" height="22" fill="none" stroke="#ffe600" stroke-width="2"/>
  <rect x="150" y="142" width="170" height="14" fill="#c9cdd2"/>
  <text x="46" y="18" class="tl">keep to the pit side · follow the blue arrows</text>
  <text x="213" y="134" class="tl" text-anchor="middle" style="font-size:9px">BOX</text>
  <text x="335" y="104" class="tl">60 km/h</text>
</svg>`;

const PAGES = [
  {
    title: 'Controls',
    body: `
      <div class="tkeys">
        <div>${key('W')} or ${key('↑')}<span>Throttle</span></div>
        <div>${key('S')} or ${key('↓')}<span>Brake (hold when stopped to reverse)</span></div>
        <div>${key('A')} ${key('D')} or ${key('←')} ${key('→')}<span>Steer. Tap for small corrections, hold for more lock</span></div>
        <div>${key('SPACE', 'w')}<span>DRS, when the DRS light is green</span></div>
        <div>${key('SHIFT', 'w')}<span>Overtake: full battery boost while held</span></div>
        <div>${key('F')}<span>Flashback: rewind ten seconds after a mistake</span></div>
        <div>${key('G')}<span>Ask the race engineer for an update</span></div>
        <div>${key('C')} ${key('B')} ${key('V')} ${key('N')}<span>Camera · look back · mirror · track map</span></div>
        <div>${key('J')} ${key('K')}<span>Hold to look left or right, or use D-pad left or right</span></div>
        <div>${key('T')}<span>Live timing tower (Options) · standings or cars around you on track</span></div>
        <div>${key('[')} ${key(']')}<span>Field of view of the current camera</span></div>
        <div>${key(platform.active ? 'TAB' : 'ESC', 'w')}<span>Pause: replay, options, this guide</span></div>
      </div>
      <p class="tnote">First drive? Pick <b>Meadow Loop → Practice solo</b>. Follow the yellow arrows. Brake under the red signs at turns 2 and 4.</p>
      <p class="tnote">Change these keys in Settings · Controls. Adjust Look to apex, field of view and track map style in Settings · Graphics &amp; View.</p>
      <p class="tnote">On a gamepad, use the triggers for pedals, left stick to steer, A for DRS, X for ERS and D-pad up for an engineer update. Follow the arrows for pit entry.</p>`,
  },
  {
    title: 'Driving: follow the racing line',
    body: `${cornerSvg}
      <p>The arrows on the road show the fastest path, and their colour tells you what to do <b>right now</b>:
      <b class="g">green</b> = flat out, <b class="y">yellow</b> = lift off, <b class="r">red</b> = brake.</p>
      <p>These cars stop astonishingly quickly but only in a straight line. Brake first, <i>then</i> turn. Come off the brakes as you turn in,
      and wait until the car is pointing down the next straight before going back to full throttle.</p>
      <p class="tnote">Slow in, fast out. If you keep sliding wide, you are arriving too fast: brake a little earlier.</p>`,
  },
  {
    title: 'Grid position and the start',
    body: `
      <p><b>Grid position.</b> Choose Random to draw a starting spot or Custom to pick a position from P1 to the back of your field.</p>
      <div class="tlights"><i></i><i></i><i></i><i></i><i></i></div>
      <p><b>The start.</b> Five red lights come on one by one. When all five go <b>out</b>, press your accelerator key or squeeze the trigger.
      Pressing while all five reds are lit earns a drive-through. Earlier presses are free. A throttle held from before the lights still gets you away, a moment after lights-out: a press timed on the lights is the quicker start. To serve a penalty, follow the pit-entry arrows by the end of lap three (or the final lap on a shorter race).
      Missing the deadline disqualifies you. A drive-through clears at pit exit and tyre service takes a separate visit.
      Turn 1 on the opening lap is crowded: brake earlier than usual and leave room.</p>
      <p class="tnote">The mirror at the top of the screen shows who is right behind you. Finish in the top three and you are on the podium.</p>`,
  },
  {
    title: 'DRS and ERS: how to overtake',
    body: `${drsSvg}
      <p>The single-seaters have <b>DRS</b>. It opens a flap in the rear wing for more top speed. You get it when you cross a <b>detection line</b> less than
      <b>one second</b> behind another car (from lap 2). The HUD then shows <b class="g">DRS READY</b>; when you reach the zone it flashes
      <b class="g">DRS AVAILABLE</b>: press ${key('SPACE', 'w')} once. It closes by itself when you brake.
      Boards beside the track and green "DRS" paint on the road mark each zone. In time trial you can use it every lap.</p>
      <p>The Cinderlark Redshift and the Vesperweald Pike have <b>ERS</b>. Hold ${key('SHIFT', 'w')} at full throttle for an extra 160 hp in the Cinderlark Redshift or 275 hp in the Vesperweald Pike.
      The battery recharges under braking. Save some boost for attacking or defending on the straights.</p>
      <p class="tnote">Sit in the slipstream behind a car to gain speed, then pull out and brake later on the inside.</p>`,
  },
  {
    title: 'The pit stop',
    body: `${pitSvg}
      <p>Follow the <b class="b">blue arrows</b>. <b>Pit assist</b> brakes on approach and drives between the entry and exit lines.
      The limiter holds the car to <b>60 km/h</b> between those lines. There is no penalty for arriving fast: the limiter brakes the car for the entry line itself, assist on or off. Dive in too late and it brakes in the lane, then holds the car slower for a moment. Choose <b>Unlimited</b> under Settings to switch the limiter off.</p>
      <p>With assist off, steer into your box. On keyboard, tap toward the box when prompted to line up, or steer away to cancel.
      Brake on the red cue and stop on the yellow mark.
      Hold the brake on red and <b class="g">go on green</b>. An early launch costs 1.5 seconds.</p>
      <p>In <b>Time Trial</b>, press ${key('P')} for arrows. Stop to open <b>Setup</b> or <b>Leaderboard</b>.
      Choose <b>Global</b> to compare times or race the record ghost. Return to track and finish your out lap to restart timing.</p>
      <p>In a <b>Grand Prix</b>, check your pit window and next tyres at bottom left.
      <span class="tyre s">S</span> Soft wears fastest, <span class="tyre m">M</span> Medium balances grip and life,
      <span class="tyre h">H</span> Hard lasts longest. Missing a required stop costs 20 seconds.</p>`,
  },
  {
    title: 'Racing with friends',
    body: `
      <p><b>Everyone plays on their own computer.</b> One of you presses <b>With friends</b> on the main menu, then <b>CREATE A ROOM</b>,
      and sends the others the invite link (or reads out the five-character room code). The others open the link, check their name and team, and press <b>JOIN</b>.</p>
      <p>Each driver can choose a car independently. The host can lock the room to their class. A GT3 lock lets each driver pick any of the five GT3 cars.</p>
      <p><b>The host</b> (whoever made the room) picks the circuit, laps, time of day, weather and whether computer drivers fill the rest of the grid,
      then presses START RACE. The grid is drawn at random and the lights go out at the same moment for everyone.</p>
      <p><b>In the race</b> everything works as usual: pit stops, DRS, weather, track limits. Friends have their name above their car and a blue row in the
      timing tower. Two things are different: the race cannot be paused (${key(platform.active ? 'TAB' : 'ESC', 'w')} opens the menu, the race carries on) and there are no flashbacks.</p>
      <p>If someone leaves, the computer drives their car home. After the flag the host takes everyone back to the room for the next race.</p>
      <p class="tnote">The computer drivers run on the host's computer, so the host should keep the game in the front tab. Cannot connect? One of the two
      networks is blocking direct connections (some school and office networks do): try another network or a phone hotspot.</p>`,
  },
  {
    title: 'Track limits, flags and assists',
    body: `
      <p><b>Track limits.</b> The white lines are the edge of the track. Put all four wheels beyond them and the lap is flagged:
      three warnings, then a 3 second penalty on every fourth offence. Kerbs are fine; grass and gravel are very slippery.</p>
      <p><b>Stuck or facing the wrong way?</b> Press ${key('R')} to be put back on the track.</p>
      <p><b>Assists</b>: traction control and ABS stop wheelspin and lock-ups, stability assist catches slides,
      brake assist slows you for corners if you miss the braking point, DRS assist opens the wing for you and ERS assist
      spends the battery for you. They live under Settings · Driving aids; turn them off one at a time as you get quicker.</p>
      <p class="tnote">Start with AI difficulty around 30. If you are winning from the midfield every time, raise it by 10.</p>`,
  },
];

export class Tutorial {
  constructor() {
    this.el = document.getElementById('tutorial');
    this.page = 0;
    this.isOpen = false;
    if (!this.el) return;
    this.el.innerHTML = `
      <div class="tcardbox">
        <div class="thead"><span id="tstep"></span><button id="tclose">SKIP ✕</button></div>
        <h2 id="ttitle"></h2>
        <div id="tbody"></div>
        <div class="tnav"><button id="tprev">◂ BACK</button><div id="tdots"></div><button id="tnext">NEXT ▸</button></div>
      </div>`;
    this.el.querySelector('#tclose').onclick = () => this.close();
    this.el.querySelector('#tprev').onclick = () => this.go(-1);
    this.el.querySelector('#tnext').onclick = () => this.go(1);
  }

  firstRun() {
    try {
      if (new URLSearchParams(location.search).get('auto')) return;
      if (localStorage.getItem('apex.tutorial')) return;
      this.open();
      return true;
    } catch (e) { /* storage unavailable: just do not auto-open */ }
  }

  open(page = 0) {
    if (!this.el) return;
    this.page = page; this.isOpen = true;
    this.el.style.display = 'flex';
    this.render();
    try { localStorage.setItem('apex.tutorial', '1'); } catch (e) { /* ignore */ }
  }

  close() { this.isOpen = false; if (this.el) this.el.style.display = 'none'; }

  go(d) {
    const n = this.page + d;
    if (n >= PAGES.length) { this.close(); return; }
    this.page = Math.max(0, n);
    this.render();
  }

  keys(pressed) {
    if (pressed.has('Escape')) this.close();
    else if (pressed.has('ArrowRight') || pressed.has('Enter') || pressed.has('KeyD')) this.go(1);
    else if (pressed.has('ArrowLeft') || pressed.has('KeyA')) this.go(-1);
  }

  render() {
    const p = PAGES[this.page], q = (id) => this.el.querySelector(id);
    q('#tstep').textContent = `HOW TO PLAY · ${this.page + 1} / ${PAGES.length}`;
    q('#ttitle').textContent = p.title;
    q('#tbody').innerHTML = p.body;
    q('#tprev').style.visibility = this.page ? 'visible' : 'hidden';
    q('#tnext').textContent = this.page === PAGES.length - 1 ? 'GOT IT ✓' : 'NEXT ▸';
    q('#tdots').innerHTML = PAGES.map((_, k) => `<i class="${k === this.page ? 'on' : ''}"></i>`).join('');
  }
}
