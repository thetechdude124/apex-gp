// The picture of the player's car on the menu, career and moments screens, in the paint it will race in.
import { cfg } from './options.js';
import { TEAMS, customTeam } from './teams.js';
import { SCUDERIA, previewUrl } from './render/designs/catalog.js';
import { finishes, readLivery } from './render/designs/studies/catalog.js';

const seatNumber = (team) => +cfg.get('number') || TEAMS[team].drivers[1][2];
// The Cadet has no finishes of its own, so it keeps its team's design.
const inShowroomPaint = (vehicle) => cfg.get('livery') === 'showroom' && (vehicle === 'formA' || !!finishes[vehicle]);

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => rgb(hex).reduce((sum, v, i) => { const c = v / 255; return sum + [.2126, .7152, .0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); }, 0);
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + .05) / (lo + .05); };

// What the car wears, and the menu colours that go with it: `field` is the paint's dark shade (white
// text and the car itself both stand out on it), `accent` its second colour and `ink` the text on that.
export function carPaint(vehicle, team) {
  let source = 'team', pair;
  if (cfg.get('livery') === 'custom') { source = 'custom'; pair = [cfg.get('color'), cfg.get('color2')]; }
  else if (inShowroomPaint(vehicle)) {
    source = 'showroom';
    if (vehicle === 'formA') pair = [SCUDERIA.color, SCUDERIA.color2];
    else { const [, color, , color2] = finishes[vehicle].options[readLivery(vehicle)]; pair = [color, color2]; }
  }
  const { base, deep, accent } = (pair ? customTeam(TEAMS[team], { color: pair[0], color2: pair[1] }) : TEAMS[team]).livery;
  const field = contrast(deep, '#ffffff') < 7 ? '#22262b' : deep; // (a white car's own shade is a mid grey)
  const button = contrast(accent, field) < 2 ? '#ffffff' : accent;
  return { source, color: pair?.[0], color2: pair?.[1], base, field, accent: button, ink: contrast(button, '#101114') >= contrast(button, '#ffffff') ? '#101114' : '#ffffff' };
}

// Team cars are rendered ahead of time (tools/dev/menu_cars.py); a player's own colours cannot be,
// so those are drawn once here and kept.
export const teamCardUrl = (vehicle, team) => new URL(`../assets/menu/cars/${vehicle}-${team}.webp?v=70`, import.meta.url).href;
export const CARD = { width: 1040, height: 450, yaw: -49, lift: 10 };
const drawn = new Map();
let studio = null;
async function drawCard(img, key, vehicle, team, paint) {
  await new Promise((done) => setTimeout(done, 200)); // (a colour being dragged: draw the one it stops on)
  if (img.dataset.car !== key) throw new Error('superseded');
  studio ??= import('../showroom/studio.js').then(({ Studio }) => new Studio(document.createElement('canvas')));
  const s = await studio;
  s.size(CARD.width, CARD.height, 1);
  s.yaw = CARD.yaw; s.lift = CARD.lift;
  s.load(vehicle, false, undefined, { team: customTeam(TEAMS[team], paint), number: seatNumber(team) });
  s.draw(true);
  return s.renderer.domElement.toDataURL('image/webp', 0.85);
}

export function showCar(img, vehicle, team) {
  const paint = carPaint(vehicle, team);
  const key = [vehicle, team, paint.source, paint.color, paint.color2, seatNumber(team)].join('|');
  if (img.dataset.car === key) return;
  img.dataset.car = key;
  if (paint.source === 'showroom') img.src = previewUrl(vehicle, readLivery(vehicle));
  else if (paint.source === 'team') img.src = teamCardUrl(vehicle, team);
  else {
    if (!drawn.has(key)) drawn.set(key, drawCard(img, key, vehicle, team, paint));
    drawn.get(key).then((src) => { if (img.dataset.car === key) img.src = src; })
      .catch(() => { drawn.delete(key); if (img.dataset.car === key) img.src = teamCardUrl(vehicle, team); }); // (no second WebGL context to be had)
  }
}
