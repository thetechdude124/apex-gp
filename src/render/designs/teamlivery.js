import * as T from 'three';

// Team liveries for every car on the grid, drawn by the paint shader rather than by extra geometry.
// The pattern is worked out from each point's position on the car (axle-relative length, height
// and distance from the centre line), so the same team design falls on all eight bodies and on
// every level of detail without new UVs. The partner's wordmark and the race number come from
// one small texture per car, projected onto side-facing and top-facing paint.
//   applyLivery(material, team, number, frame, { shell })
// frame: { a, b, y0, y1, half, family } in the car's own metres (+X nose, +Y up, ±Z flanks).

export const STYLES = ['aurora', 'vanta', 'fulmine', 'halcyon', 'kestrel', 'nordline', 'solace', 'ironbark', 'meridian', 'tundra'];

// Roughness and metalness for each team's paint finish.
const FINISH = {
  matte: [.62, .08], gloss: [.2, .22], metallic: [.27, .55], pearl: [.24, .34], satin: [.44, .24], satinmetal: [.38, .6],
};

// Where the partner wordmark and the numbers go, per body family. Side boxes are
// [x centre as a share of the wheelbase from the rear axle, y centre as a share of the height,
//  length (m), height (m)]; the wordmark is drawn 4:1 and the number 2:1. The top number is
// [x centre (share of wheelbase), across the car (m), along the car (m)].
const LAYOUT = {
  f2: { word: [.408, .317, .765, .168], num: [-.168, .552, .248, .17], top: [1.165, .218, -.236] },
  sf21: { word: [.456,.39,.73,.155], num: [.056,.72,.32,.163], top: [1.05,.219,.169] },
  formula: { word: [.45, .40, .9, .22], num: [.12, .5, .5, .25], top: [.86, .3, .16] },
  gt: { word: [.58, .22, .76, .19], num: [.58, .42, .52, .26], top: [1.13, .5, .25] },
  oreca: { word: [.21, .42, .62, .155], num: [.77, .28, .41, .205], top: [1.04, .32, .16] },
  prototype: { word: [.28, .41, .9, .22], num: [.66, .37, .5, .25], top: [1.07, .4, .2] },
};

const decals = new Map(), DECAL_LIMIT = 64;
function decalTexture(partner, font, spacing, number) {
  const key = partner + '|' + font + '|' + spacing + '|' + number;
  if (decals.has(key)) { const tex = decals.get(key); decals.delete(key); decals.set(key, tex); return tex; } // (most recently worn last)
  if (typeof document === 'undefined') return null; // (tests run without a page)
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  // the wordmark fills the top half, the number the bottom-left quarter
  const word = String(partner || 'KERB').toUpperCase();
  const px = 92;
  g.font = (font || '800 {px}px Arial').replace('{px}', px);
  if ('letterSpacing' in g) g.letterSpacing = Math.round((spacing || 0) * px) + 'px';
  const outlined = (text, x, y, w, lw) => { g.lineWidth = lw; g.lineJoin = 'round'; g.strokeStyle = '#000'; g.strokeText(text, x, y, w); g.fillText(text, x, y, w); };
  outlined(word, 256, 68, 488, 9);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.font = 'italic 900 112px "Arial Black", "Helvetica Neue", Arial, sans-serif';
  outlined(String(number ?? ''), 128, 196, 236, 11);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  decals.set(key, tex);
  // A full grid wears a few dozen. The oldest belong to earlier grids, online rivals and numbers the player has since changed.
  if (decals.size > DECAL_LIMIT) { const [stale, old] = decals.entries().next().value; decals.delete(stale); old.dispose(); }
  return tex;
}

const VERT_HEAD = '#include <common>\nvarying vec3 vLivP;\nvarying vec3 vLivN;\n';
const VERT_BODY = '#include <begin_vertex>\nvLivP = position;\nvLivN = objectNormal;\n';
const FRAG_HEAD = `#include <common>
varying vec3 vLivP;
varying vec3 vLivN;
uniform vec3 livBase, livDeep, livAccent, livThird;
uniform float livStyle;
uniform vec4 livFrame;   // rear axle x, wheelbase, floor y, height
uniform float livHalf;
uniform sampler2D livDecal;
uniform vec4 livWord, livNum;
uniform vec3 livTop;
// (edges are softened by one pixel's worth of the car's own coordinates, worked out once per pixel:
// derivatives taken inside the branches below would be undefined)
float livW = 1e-4;
float livIn(float d) { return clamp(.5 + d / livW, 0., 1.); }
float livBand(float v, float a, float b) { return livIn(v - a) * livIn(b - v); }
vec3 livPattern(float X, float Y, float Z, vec3 n) {
  float up = n.y;
  vec3 c = livBase;
  int s = int(livStyle + .5);
  if (s == 0) {           // a sweep of the deep tone rising to the rear, edged in silver
    float e = .34 + .26 * (1. - X);
    c = mix(c, livDeep, livIn(e - Y));
    c = mix(c, livAccent, livBand(Y, e, e + .03));
    c = mix(c, livAccent, livIn(X - 1.24));
  } else if (s == 1) {    // black, one neon line from nose to tail and a neon nose
    float e = .2 + .08 * X;
    c = mix(c, livAccent, livBand(Y, e, e + .022) * livBand(X, -.25, 1.15));
    c = mix(c, livAccent, livIn(X - 1.22));
    c = mix(c, livDeep, livIn(.16 - Y));
  } else if (s == 2) {    // red with a cream lightning strike along the flank
    float k = fract(X * 2.6) ; float tri = abs(k - .5) * 2.;
    float e = .17 + .07 * tri;
    c = mix(c, livDeep, livIn(.15 - Y));
    c = mix(c, livAccent, livBand(Y, e, e + .04) * livBand(X, .02, .98) * step(.25, abs(n.z)));
    c = mix(c, livAccent, livBand(Z, -1., .05) * step(.55, up) * livBand(X, .1, 1.3));
  } else if (s == 3) {    // blue, yellow nose cut on a diagonal, dark rear
    c = mix(c, livAccent, livIn(X + .3 * Y - 1.1));
    c = mix(c, livDeep, livIn(.1 - (X - .45 * Y)));
    c = mix(c, livAccent, livBand(Z, -1., .045) * step(.6, up) * livBand(X, -.1, 1.1));
  } else if (s == 4) {    // white over dark, a red slash ahead of the cockpit
    float e = .42 - .12 * X;
    c = mix(c, livDeep, livIn(e - Y));
    float d = X - .74 - .3 * (Y - .5);
    c = mix(c, livAccent, livBand(d, -.045, .045) * livIn(Y - e));
    c = mix(c, livAccent, livIn(X - 1.26));
  } else if (s == 5) {    // ice blue over navy with a wave and a white edge
    float e = .26 + .04 * sin(X * 13.);
    c = mix(c, livDeep, livIn(e - Y));
    c = mix(c, livAccent, livBand(Y, e, e + .022));
    c = mix(c, livDeep, livIn(X - 1.22));
  } else if (s == 6) {    // purple with a gold spine and a gold waistline
    c = mix(c, livDeep, livIn(.28 - Y));
    c = mix(c, livAccent, livBand(Y, .28, .3));
    c = mix(c, livAccent, livBand(Z, -1., .09) * step(.5, up) * livBand(X, -.3, 1.4));
  } else if (s == 7) {    // olive with a sand band and orange ends
    float d = X + .6 * Y;
    c = mix(c, livThird, livBand(d, .95, 1.15));
    c = mix(c, livAccent, livIn(X - 1.14));
    c = mix(c, livAccent, livIn(-.06 - X));
    c = mix(c, livDeep, livIn(.15 - Y));
  } else if (s == 8) {    // pink with two white diagonal bands and a dark sill
    float d = X + .45 * Y;
    c = mix(c, livDeep, livIn(.2 - Y));
    c = mix(c, livAccent, max(livBand(d, 1.03, 1.13), livBand(d, 1.19, 1.23)));
  } else if (s == 9) {    // grey front, charcoal rear split by a cyan line, cyan nose
    float d = X - .18 * Y;
    c = mix(c, livDeep, livIn(.18 - d));
    c = mix(c, livAccent, livBand(d, .18, .205));
    c = mix(c, livAccent, livIn(X - 1.24));
  } else {
    c = mix(c, livDeep, livIn(.25 - Y));
  }
  return c;
}
// Lettering in the team's accent where it stands out from the paint under it (taken at the middle
// of the lettering, so one word keeps one colour), otherwise the deep tone, white or near-black.
float livL(vec3 c) { return 116. * pow(max(dot(c, vec3(.2126, .7152, .0722)), 1e-5), 1. / 3.) - 16.; }
vec3 livInkOn(vec3 under) {
  float l = livL(under);
  if (abs(livL(livAccent) - l) > 36.) return livAccent;
  if (abs(livL(livDeep) - l) > 36.) return livDeep;
  return l > 55. ? vec3(.006) : vec3(.9);
}
// the decal texture holds white lettering with a thin black edge: the edge takes the opposite tone
vec3 livDecalOn(vec3 c, vec3 ink, vec2 uv) {
  vec4 d = texture2D(livDecal, uv);
  vec3 edge = livL(ink) > 50. ? vec3(.008) : vec3(.85);
  return mix(c, mix(edge, ink, d.r), d.a);
}
vec3 livPaint(vec3 p, vec3 n) {
  float X = (p.x - livFrame.x) / livFrame.y, Y = (p.y - livFrame.z) / livFrame.w, Z = abs(p.z) / livHalf;
  livW = max(1e-4, max(max(fwidth(X), fwidth(Y)), fwidth(Z)));
  vec3 c = livPattern(X, Y, Z, n);
  livW = 1e-4;
  float up = n.y;
  // partner wordmark and number on the flanks, the number again on top of the nose
  vec3 flank = vec3(0., 0., 1.);
  if (abs(n.z) > .7 && livWord.z > 0.) {
    float side = p.z >= 0. ? 1. : -1.;
    vec2 q = vec2((X - livWord.x) * livFrame.y / livWord.z, (Y - livWord.y) * livFrame.w / livWord.w) + .5;
    if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.)
      c = livDecalOn(c, livInkOn(livPattern(livWord.x, livWord.y, .95, flank)), vec2(side > 0. ? q.x : 1. - q.x, mix(.5, 1., q.y)));
    q = vec2((X - livNum.x) * livFrame.y / livNum.z, (Y - livNum.y) * livFrame.w / livNum.w) + .5;
    if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.)
      c = livDecalOn(c, livInkOn(livPattern(livNum.x, livNum.y, .95, flank)), vec2((side > 0. ? q.x : 1. - q.x) * .5, q.y * .5));
  }
  if (abs(up) > .5 && Y > .12 && livTop.y > 0.) {
    vec2 q = vec2((p.z / livTop.y) + .5, (X - livTop.x) * livFrame.y / livTop.z + .5);
    if (livTop.z < 0.) q.x = 1. - q.x; // face the approaching spectator
    if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.)
      c = livDecalOn(c, livInkOn(livPattern(livTop.x, .9, 0., vec3(0., 1., 0.))), vec2(q.x * .5, q.y * .5));
  }
  return c;
}
`;
const FRAG_PAINT = '#include <color_fragment>\ndiffuseColor.rgb = livPaint(vLivP, normalize(vLivN));\n';
// the distant shells keep paint in the first third of a three-texel palette (see shellMaterial)
const FRAG_SHELL = '#include <color_fragment>\nif (vMapUv.x < .3333) diffuseColor.rgb = livPaint(vLivP, normalize(vLivN));\n';

function patch(shader) {
  Object.assign(shader.uniforms, this.userData.livery);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT_BODY);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAG_HEAD)
    .replace('#include <color_fragment>', this.userData.liveryShell ? FRAG_SHELL : FRAG_PAINT);
}

// The car frame the pattern is laid out on, from the paint geometry of a body.
export function liveryFrame(body, paint, a, b, family) {
  const box = new T.Box3();
  body.traverse((o) => { if (o.isMesh && o.material === paint) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); } });
  if (box.isEmpty()) box.set(new T.Vector3(-b, 0, -1), new T.Vector3(a, 1, 1));
  return { a, b, y0: box.min.y, y1: box.max.y, half: Math.max(.5, Math.max(-box.min.z, box.max.z)), family };
}

// Paint a material with the team's livery. Returns the material, or nothing if the team has none.
export function applyLivery(mat, team, number, frame, { shell = false } = {}) {
  const v = team?.livery;
  if (!v || !frame || !mat) return null;
  const style = STYLES.indexOf(v.style);
  // Full-detail SF21 markings are fitted directly to its body panels.
  const lay = frame.family==='sf21' && !shell && mat.isMeshPhysicalMaterial
    ? {word:[0,0,0,0],num:[0,0,0,0],top:[0,0,0]} : LAYOUT[frame.family] || LAYOUT.gt;
  const wb = frame.a + frame.b, h = Math.max(.2, frame.y1 - frame.y0);
  const col = (hex, d) => new T.Color(hex || d);
  mat.userData.livery = {
    livBase: { value: col(v.base, team.color) },
    livDeep: { value: col(v.deep, '#111') },
    livAccent: { value: col(v.accent, team.color2 || '#fff') },
    livThird: { value: col(v.third, v.accent || '#ddd') },
    livStyle: { value: style < 0 ? 99 : style },
    livFrame: { value: new T.Vector4(-frame.b, wb, frame.y0, h) },
    livHalf: { value: frame.half },
    livDecal: { value: frame.family === 'f2' ? decalTexture('KITEWAKE', 'italic 900 {px}px Arial', 0, number) : decalTexture(frame.make ?? v.partner, v.font, v.spacing, number) },
    livWord: { value: new T.Vector4(...lay.word) },
    livNum: { value: new T.Vector4(...lay.num) },
    livTop: { value: new T.Vector3(...lay.top) },
  };
  mat.userData.liveryShell = shell;
  const f = FINISH[v.finish];
  if (f && !shell) { mat.roughness = f[0]; mat.metalness = f[1]; }
  else if (f) { mat.roughness = Math.min(.6, f[0] + .05); mat.metalness = f[1] * .8; }
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => (shell ? 'team-livery-shell' : 'team-livery');
  mat.needsUpdate = true;
  return mat;
}
