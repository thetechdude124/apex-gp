// How difficulty looks on the menu: a face that goes from friendly to demonic as the rivals get
// quicker, and a five-bar gauge for how hard a circuit is. Both use the same green-to-red scale.
import { NIGHTMARE, NIGHTMARE_FROM, diffName } from './sim/difficulty.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => +(a + (b - a) * t).toFixed(2);

export const RIVAL_MOOD = {
  Beginner: 'They brake early and leave you plenty of room',
  Easy: 'Relaxed, and they make mistakes',
  Medium: 'A fair fight',
  Hard: 'They brake late and fight back',
  Expert: 'Quick everywhere, with few mistakes',
  Nightmare: 'Even quicker, and they dive for every gap',
};

// 0 green .. 0.5 yellow .. 1 red
export const heat = (t) => {
  const k = clamp(t, 0, 1);
  return `hsl(${Math.round(mix(135, 0, k))} ${Math.round(mix(62, 82, k))}% ${Math.round(mix(52, 55, k))}%)`;
};
// (past 110 the red turns through magenta to purple while the face changes into the Nightmare one)
const turned = (v) => clamp((v - NIGHTMARE_FROM) / (NIGHTMARE - NIGHTMARE_FROM), 0, 1);
export const moodColor = (v) => (v > NIGHTMARE_FROM ? `hsl(${mix(360, 278, turned(v))} ${mix(82, 72, turned(v))}% ${mix(55, 53, turned(v))}%)` : heat(v / NIGHTMARE_FROM));

// The mouth and eyes at a few levels; everything between is blended, so dragging the slider changes
// the expression a little at each step. y: mouth corners, up / lo: how far its lips bow, w: half width,
// brow: tilt in degrees, by: brow height, lid: how much of the eye the slanted lid covers.
const LOOKS = [
  { v: 0,   y: 61, up: 65,  lo: 94, w: 20, brow: -15, by: 27, lid: 0,   pupil: 6.4 },
  { v: 30,  y: 64, up: 67,  lo: 82, w: 17, brow: -6,  by: 29, lid: 0,   pupil: 6 },
  { v: 55,  y: 71, up: 71,  lo: 73, w: 13, brow: 7,   by: 33, lid: .2,  pupil: 5.4 },
  { v: 80,  y: 75, up: 62,  lo: 76, w: 17, brow: 19,  by: 36, lid: .42, pupil: 4.8 },
  { v: 110, y: 77, up: 52,  lo: 82, w: 21, brow: 27,  by: 38, lid: .55, pupil: 4 },
  { v: NIGHTMARE, y: 63, up: 72, lo: 106, w: 25, brow: 29, by: 37, lid: .45, pupil: 6 },
];
function look(v) {
  const i = Math.max(1, LOOKS.findIndex((l) => v <= l.v)), a = LOOKS[i - 1], b = LOOKS[i], t = (v - a.v) / (b.v - a.v);
  return Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)]));
}

let faces = 0;
export function rivalFace(value) {
  const v = clamp(+value || 0, 0, NIGHTMARE), t = Math.min(1, v / NIGHTMARE_FROM), evil = turned(v), L = look(v), id = 'rf' + ++faces;
  const hue = evil ? mix(362, 278, evil) : mix(128, 2, t), sat = evil ? mix(84, 72, evil) : mix(62, 84, t);
  const skin = (l, s = sat) => `hsl(${Math.round(hue)} ${Math.round(s)}% ${l}%)`;
  const base = evil ? mix(52, 29, evil) : mix(50, 52, t), ink = skin(11, 45);
  // a point on the upper or lower lip, u = 0..1 from corner to corner
  const lip = (c, u) => [mix(50 - L.w, 50 + L.w, u), +((1 - u) ** 2 * L.y + 2 * u * (1 - u) * c + u * u * L.y).toFixed(2)];
  const mouth = `M${50 - L.w} ${L.y}Q50 ${L.up} ${50 + L.w} ${L.y}Q50 ${L.lo} ${50 - L.w} ${L.y}Z`;
  // teeth: a smooth row while they are friendly, points once they are not
  const sharp = clamp((v - 62) / 35, 0, 1), n = 9, size = evil ? mix(8, 11, evil) : mix(5.5, 8, sharp);
  const row = (c, dir, len) => {
    let d = `M${lip(c, 0).join(' ')}`;
    for (let k = 0; k < n; k++) {
      const [x0, y0] = lip(c, k / n), [x, y] = lip(c, (k + .5) / n), [x1, y1] = lip(c, (k + 1) / n), full = len * dir;
      d += `L${mix(x0, x0 + .4, 1 - sharp)} ${(y0 + full * (1 - sharp)).toFixed(2)}L${x} ${(y + full).toFixed(2)}L${x1} ${(y1 + full * (1 - sharp)).toFixed(2)}`;
    }
    return `<path d="${d}L${50 + L.w} ${L.y + dir * -20}H${50 - L.w}Z" fill="#fffdf4"/>`;
  };
  const eye = (x, s) => {
    const y = 48, drop = L.lid * 21, slant = L.lid * 11; // the lid falls further on the side next to the nose
    const px = x + s * (.8 + 1.8 * t), py = y + 1 + t * 1.6;
    return `<clipPath id="${id}e${x}"><ellipse cx="${x}" cy="${y}" rx="10" ry="11.5"/></clipPath>
      <ellipse cx="${x}" cy="${y + .8}" rx="11.2" ry="12.6" fill="${skin(base - 20)}" opacity=".55"/>
      <g clip-path="url(#${id}e${x})"><rect x="${x - 12}" y="34" width="24" height="28" fill="#fff"/>${evil ? `<rect x="${x - 12}" y="34" width="24" height="28" fill="url(#${id}g)" opacity="${evil}"/>` : ''}
      <ellipse cx="${px}" cy="${py}" rx="${evil ? mix(4, 1.9, evil) : L.pupil}" ry="${evil ? mix(4, 8, evil) : L.pupil}" fill="#15171c"/><circle cx="${px - 1.9}" cy="${py - 2.3}" r="${L.pupil * .33}" fill="#fff" opacity="${1 - evil}"/>
      <path d="M${x - 13} 30H${x + 13}V${36 + drop + (s > 0 ? slant : -slant)}L${x - 13} ${36 + drop + (s > 0 ? -slant : slant)}Z" fill="${skin(base - 13)}"/></g>
      <path d="M${x - 11} ${L.by + 1.4}Q${x} ${L.by - 5.2} ${x + 11} ${L.by + 1.4}Q${x} ${L.by + 1.6} ${x - 11} ${L.by + 1.4}Z" transform="rotate(${L.brow * s} ${x} ${L.by})" fill="${ink}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>`;
  };
  const h = evil * 1.15; // horns and fire belong to Nightmare alone
  const horn = h ? ['', 'matrix(-1 0 0 1 100 0)'].map((m) => `<path transform="${m}" d="M19 34Q${19 - 13 * h} ${26 - 10 * h} ${20 - 9 * h} ${26 - 24 * h}Q${25 + 1 * h} ${19 - 3 * h} 38 18Z" fill="url(#${id}h)" stroke="#1c0626" stroke-width="1.2"/>`).join('') : '';
  const flame = (d, k, fill) => `<path d="${d}" transform="translate(50 ${mix(70, 58, evil)}) scale(${mix(.6, k, evil)}) translate(-50 -58)" fill="${fill}" opacity="${evil}"/>`;
  const FIRE = 'M4 66Q-7 47 5 30Q6 41 12 42Q10 22 23 8Q23 20 29 23Q35 6 48-9Q48 8 57 14Q65 9 67-2Q77 10 75 24Q82 21 83 11Q95 27 90 43Q96 40 97 32Q106 50 96 66Q90 97 50 98Q10 97 4 66Z';
  const fire = evil ? flame(FIRE, 1.1, '#e0320f') + flame(FIRE, 1, '#ff8a1c') : '';
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>
    <radialGradient id="${id}s" cx=".36" cy=".25" r=".82"><stop offset="0" stop-color="${skin(base + 21)}"/><stop offset=".45" stop-color="${skin(base)}"/><stop offset="1" stop-color="${skin(base - 23)}"/></radialGradient>
    <linearGradient id="${id}h" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#ffe0b0"/><stop offset="1" stop-color="#7a1f2b"/></linearGradient>
    <radialGradient id="${id}g"><stop offset="0" stop-color="#fff7a8"/><stop offset="1" stop-color="#ff9a1f"/></radialGradient>
    <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="${id}m"><path d="${mouth}"/></clipPath></defs>
    ${fire}${horn}<circle cx="50" cy="54" r="41" fill="url(#${id}s)"/><ellipse cx="44" cy="24" rx="23" ry="9.5" transform="rotate(-12 44 24)" fill="url(#${id}w)"/>
    ${eye(35, 1)}${eye(65, -1)}
    <path d="${mouth}" fill="#3a0a12" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>
    <g clip-path="url(#${id}m)"><ellipse cx="50" cy="${mix(L.y, L.lo, .56)}" rx="${L.w * .62}" ry="6" fill="#e2465a"/>${row(L.up, 1, size)}${sharp > .3 ? row(L.lo, -1, size * .72) : ''}</g></svg>`;
}

// Everything past 110 is one level, Nightmare: the slider clicks into it, and out again to 110.
export function snapRivals(range, was) {
  const v = +range.value;
  if (v > NIGHTMARE_FROM && v < NIGHTMARE) range.value = was > NIGHTMARE_FROM ? NIGHTMARE_FROM : NIGHTMARE;
}

// Keep a face, a name and a line of description in step with a slider. The face glides from the
// expression it has to the one asked for, however far the slider jumped.
const moods = new WeakMap(); // face -> { now, to, frame }
export function showRivals(value, { face, name, note, range }) {
  const label = diffName(value), to = value > NIGHTMARE_FROM ? NIGHTMARE : value;
  name.textContent = label;
  if (note) note.textContent = RIVAL_MOOD[label];
  range.setAttribute('aria-valuetext', `${label}, ${value}`);
  range.style.setProperty('--at', value / NIGHTMARE);
  const draw = (v) => { face.innerHTML = rivalFace(v); range.style.setProperty('--mood', moodColor(v)); };
  const m = moods.get(face);
  if (!m || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (m?.frame) cancelAnimationFrame(m.frame);
    moods.set(face, { now: to, to, frame: 0 });
    return draw(to);
  }
  m.to = to;
  if (m.frame) return;
  let last = performance.now();
  const glide = (time) => {
    const dt = clamp(time - last, 0, 50); last = time;
    m.now += (m.to - m.now) * (1 - Math.exp(-dt / 85));
    if (Math.abs(m.to - m.now) < 0.15) m.now = m.to;
    draw(m.now);
    m.frame = m.now === m.to ? 0 : requestAnimationFrame(glide);
  };
  m.frame = requestAnimationFrame(glide);
}

// How hard each circuit is to learn and to keep a car on: a guide for picking where to start.
// 1 Beginner: guided practice or a short race with a speed cap.
// 2 Novice: wide, few corners, room for error. 3 Amateur: more corners and some blind or technical ones.
// 4 Hard: long, fast, narrow or unforgiving. 5 Brutal: close walls or sustained, high-speed changes of direction.
const LEVELS = ['Beginner', 'Novice', 'Amateur', 'Hard', 'Brutal'];
const TRACK_LEVEL = { meadow: 1, vallmar: 2, styria: 2, dunes: 3, valles: 3, hallberg: 3, monza: 3, indianapolis: 3, aerodrome: 4, santerno: 4, ardennes: 4, daytona: 4, monaco: 5, suzuka: 5 };
export const trackRating = (id) => TRACK_LEVEL[id] || 3;
export const trackLevel = (id) => LEVELS[trackRating(id) - 1];
export function trackGauge(id) {
  const n = trackRating(id);
  return `<em class="gauge" role="img" aria-label="Difficulty ${n} of 5" style="--heat:${heat((n - 1) / 4)}">${LEVELS.map((_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</em>`;
}
