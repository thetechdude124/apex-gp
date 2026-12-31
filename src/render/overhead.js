// Canvas 2D view for machines without WebGL 2. Draw in simulation metres,
// with the player's heading up and more room ahead as the car accelerates.
import { period } from '../sim/conditions.js';
import { tyreGrip } from '../sim/physics.js';
import { boxOffset } from '../sim/pit.js';

function stroke(c, colour, width) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.stroke();
}

function circuit(c, race, idx, reach) {
  const T = race.T;
  // Only trace the local stretch of road. At a crossover, follow the deck
  // the player is actually on, even when the other one is directly overhead.
  const n = Math.ceil(reach / T.ds);
  const at = k => (idx + k + T.N) % T.N;
  const edge = i => T.halfWidth?.[i] ?? T.width / 2;
  function trace(side, width, active) {
    let pen = false;
    for (let k = -n; k <= n; k++) {
      const i = at(k);
      if (active && !active[i]) { pen = false; continue; }
      const d = side * width(i), x = T.x[i] + d * T.nx[i], y = T.y[i] + d * T.ny[i];
      if (pen) c.lineTo(x, y); else c.moveTo(x, y);
      pen = true;
    }
  }
  c.lineJoin = 'round';
  c.beginPath();
  trace(1, edge);
  for (let k = n; k >= -n; k--) {
    const i = at(k);
    c.lineTo(T.x[i] - edge(i) * T.nx[i], T.y[i] - edge(i) * T.ny[i]);
  }
  c.closePath();
  stroke(c, '#242e31', 3.2);
  c.fillStyle = race.wetness > .25 ? '#39414c' : '#525760';
  c.fill();
  stroke(c, '#f7f6e9', .32);
  if (race.mode === 'race') for (const { gridS, gridD } of race.entries) {
    const p = T.pit.pos(gridS + 2.9, gridD);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(Math.atan2(T.ty[p.i], T.tx[p.i]));
    c.beginPath();
    c.moveTo(-1.5, 1.25); c.lineTo(0, 1.25); c.lineTo(0, -1.25); c.lineTo(-1.5, -1.25);
    stroke(c, '#ffffffa0', .17);
    c.restore();
  }
  for (const side of [-1, 1]) {
    c.beginPath();
    trace(side, i => edge(i) + .8, side === 1 ? T.kerbL : T.kerbR);
    stroke(c, '#fff6ea', 1.2);
    c.setLineDash([2.5, 2.5]);
    c.lineDashOffset = (idx - n) * T.ds;
    stroke(c, '#ea3936', 1.2);
    c.setLineDash([]);
    c.lineDashOffset = 0;
    const wall = side === 1 ? T.wallL : T.wallR;
    c.beginPath();
    trace(side, i => wall[i]);
    stroke(c, '#1a2528', 1.4);
    stroke(c, '#c0cbd1', .66);
  }
  c.save();
  c.translate(T.x[0], T.y[0]);
  c.rotate(Math.atan2(T.ty[0], T.tx[0]));
  for (let j = 0; j < 2; j++) for (let k = 0; k < 24; k++) {
    c.fillStyle = (k + j) % 2 ? '#fff' : '#17191c';
    c.fillRect((j - 1) * .65, edge(0) * (k / 12 - 1), .65, edge(0) / 12);
  }
  c.restore();
}

function pits(c, P, player, guide) {
  const r = player.pit?.r ?? P.rel(player.s);
  if (r < P.e0 - 350 || r > P.x1 + 350) return;
  const mark = P.boxes[player.box], pos = {};
  function route(offset) {
    c.beginPath();
    for (let s = P.e0; s <= P.x1; s += 3) {
      P.lanePos(s, offset(s), pos);
      c.lineTo(pos.x, pos.y);
    }
  }
  route(() => 0);
  stroke(c, '#d5d8df', 7.4);
  stroke(c, '#414550', 6.8);
  const stopping = player.pit?.stop && !player.pit.serviced;
  if (Number.isFinite(mark)) {
    const a = P.lanePos(mark, P.boxD - P.laneD), b = P.lanePos(mark + 1, P.boxD - P.laneD);
    c.save();
    c.translate(a.x, a.y);
    c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    c.fillStyle = '#434a50';
    c.fillRect(-10, -4, 20, 8);
    c.strokeStyle = '#ffde49'; c.lineWidth = .4;
    c.strokeRect(-3, -1.7, 6, 3.4);
    c.restore();
  }
  if (guide || player.pit) {
    if (stopping) route(s => boxOffset(P, mark - s));
    c.setLineDash([2, 2]);
    stroke(c, '#44caff', .8);
    c.setLineDash([]);
  }
}

function arrows(c, race, player) {
  const { N, ds } = race.T, b = player.body, v = b.speed();
  const grip = Math.floor(b.gripMul * tyreGrip(b.tyreWear) * 50 + 1e-6) / 50;
  const path = race.drivingLine(), speeds = race.humanProfile(grip);
  const step = Math.max(1, Math.round(5 / ds));
  for (let k = 1; k <= 45; k++) {
    const i = ((Math.floor(player.idx / step) + k) * step) % N, j = (i + 1) % N;
    const over = v - speeds[(i + Math.round(v * .3 / ds)) % N];
    c.save();
    c.translate(path.x[i], path.y[i]);
    c.rotate(Math.atan2(path.y[j] - path.y[i], path.x[j] - path.x[i]));
    c.beginPath();
    c.moveTo(-.6, -.85); c.lineTo(.55, 0); c.lineTo(-.6, .85);
    stroke(c, over > 1 ? '#ff4d45' : over > -5 ? '#ffdc43' : '#59ff94', .5);
    c.restore();
  }
}

function car(c, x, y, yaw, colour, formula, braking, focus) {
  c.save();
  c.translate(x, y);
  c.rotate(yaw);
  const rect = (colour, x, y, w, h) => { c.fillStyle = colour; c.fillRect(x, y, w, h); };
  if (focus) {
    c.beginPath(); c.arc(0, 0, 3.45, 0, 2 * Math.PI);
    stroke(c, '#15222c99', .55);
    stroke(c, '#ffde48', .25);
  }
  rect('#11171d99', -2.65, -1.15, 5.1, 2.1);
  for (const x of [-2, 1.2]) for (const y of [-1, .55]) rect('#0c1014', x, y, .85, .45);
  rect(colour, -2.2, -.48, 4.55, .96);
  rect(colour, -1.35, -.86, formula ? 2.1 : 3.45, 1.72);
  rect('#eaf5ff', -2.2, -.13, 4.55, .26);
  rect('#142639', -.48, -.49, formula ? .95 : 1.75, .98);
  rect('#85aec4', .22, -.42, .15, .84);
  if (formula) {
    c.fillStyle = '#faf7db';
    c.beginPath(); c.arc(-.12, 0, .23, 0, 2 * Math.PI); c.fill();
  }
  if (formula) rect(colour, 2.05, -1, .43, 2);
  rect('#0c1014', -2.47, -.94, .55, 1.88);
  rect(braking ? '#ff3326' : colour, -2.42, -.86, .26, 1.72);
  c.restore();
}

export function draw(c, race, player, { wideView, lookBack, lookSide = 0, ghost, line, guidePit }) {
  const { width, height } = c.canvas, b = player.body, T = race.T;
  const metres = (wideView ? 115 : 68) + Math.min(110, b.speed() * 1.3);
  const scale = height / metres;
  c.fillStyle = T.def.scenery === 'desert' ? '#ba965e' : '#447954';
  c.fillRect(0, 0, width, height);
  c.save();
  c.translate(width / 2, height * .72);
  c.rotate((player.rPsi ?? b.psi) - Math.PI / 2 + (lookBack ? Math.PI : lookSide * Math.PI / 2));
  c.scale(scale, -scale);
  c.translate(-(player.rX ?? b.X), -(player.rY ?? b.Y));
  // Mown stripes are fixed in world coordinates so speed remains visible on straights.
  c.fillStyle = '#08182716';
  const span = (width + height) / scale;
  for (let x = Math.floor((b.X - span) / 24) * 24; x < b.X + span; x += 24) c.fillRect(x, b.Y - span, 12, 2 * span);
  circuit(c, race, player.idx, Math.max(250, 1.6 * metres));
  pits(c, T.pit, player, guidePit);
  if (period(race.dayPhase) === 'night') {
    c.fillStyle = '#03133488';
    c.fillRect(b.X - span, b.Y - span, 2 * span, 2 * span);
  }
  if (line) arrows(c, race, player);
  if (ghost?.visible) {
    c.globalAlpha = .4;
    car(c, ghost.position.x, -ghost.position.z, ghost.rotation.y, '#fff', true);
    c.globalAlpha = 1;
  }
  function entry(e) {
    car(c, e.rX ?? e.body.X, e.rY ?? e.body.Y, e.rPsi ?? e.body.psi, e.color,
      e.vehicle === 'formA' || e.vehicle === 'formB', e.input?.brake > .1, e === player);
  }
  for (const e of race.entries) if (e !== player && !e.gone && !e.dsq) entry(e);
  entry(player);
  c.restore();
}
