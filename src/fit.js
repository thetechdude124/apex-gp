// Scale-to-fit for small landscape frames (a games site shows the game in frames as small as 821 x 462).
//
// The menus and the race display are laid out for a window of at least 1280 x 720. In a smaller landscape
// frame every panel is drawn at the same layout, uniformly smaller, instead of falling into the narrow
// phone layout. Two things make that work: the full-screen panels are zoomed by one factor, and every
// size in the page's layout breakpoints is multiplied by the same factor, so a breakpoint answers as it
// would in the full-size window. Portrait and near-square windows are left alone (that is the phone layout's job).
// The 3D picture is never scaled: it is always drawn at the frame's own resolution.
const BASE_W = 1280, BASE_H = 720;
const PANELS = '#menu, #moments, #hud, #pause, #results, #podium, #options, #lobby, #tutorial, #replaybar, #rewind, #loading, #birdsEye';
let rules = null;

function mediaRules() {
  const out = [];
  const walk = (list) => { for (const r of list) { if (r instanceof CSSMediaRule) out.push({ rule: r, text: r.media.mediaText }); if (r.cssRules) walk(r.cssRules); } };
  for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch (e) { /* (a sheet from elsewhere: not ours) */ } }
  return out;
}

function apply() {
  const landscape = innerWidth >= innerHeight * 1.25;
  const k = landscape ? Math.min(1, innerWidth / BASE_W, innerHeight / BASE_H) : 1;
  if (k === window.__fit) return;
  window.__fit = k;
  document.documentElement.style.setProperty('--fit', k.toFixed(4));
  for (const { rule, text } of rules) rule.media.mediaText = k === 1 ? text : text.replace(/(\d+(?:\.\d+)?)px/g, (m, n) => `${(n * k).toFixed(1)}px`);
}

export function fit() {
  if (rules) return;
  rules = mediaRules();
  const style = document.createElement('style');
  style.textContent = `${PANELS} { zoom: var(--fit, 1); }`;
  document.head.appendChild(style);
  apply();
  addEventListener('resize', apply);
}
