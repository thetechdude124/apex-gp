// Hallberg's moulded anti-cuts sit behind a painted strip. Distances and
// heights in metres. Rendering, tyre contact and inspection share the profiles.
export const STRIP = 1.25;
export const raised = { name: 'Raised', width: 1.04, height: 0.19, cap: 1.5, shoulder: 0.27 };
export const wide = { name: 'Wide', width: 1.16, height: 0.16, cap: 1.65, shoulder: 0.30 };
export const low = { name: 'Low', width: 0.90, height: 0.072, cap: 1.8, shoulder: 0.39 };

function smooth(x) {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
}

// Narrow the nose and tail, then roll over the shoulders into a gently
// crowned centre. At the panel joints the two edges have a small bevel.
export function halfSpan(k, s) {
  const u = Math.min(s - k.start, k.end - s) / k.profile.cap;
  return k.profile.width * (0.11 + 0.39 * smooth(u * 1.45));
}

export function mouldingHeight(k, s, offset) {
  const { height, cap, shoulder } = k.profile;
  const x = Math.abs(offset) / halfSpan(k, s);
  if (x >= 1) return 0;
  const ramp = smooth(Math.min(s - k.start, k.end - s) / cap);
  const joint = Math.abs((s - k.start + 1) % 2 - 1);
  const top = (height - 0.007 * (1 - smooth(joint / 0.04))) * (1 - 0.2 * x * x);
  return top * ramp * smooth((1 - x) / (2 * shoulder));
}

export function antiCutHeight(T, i, fraction, d) {
  const s = (i + fraction) * T.ds;
  for (const k of T.def.antiCuts) {
    if (k.side * d > 0 && s >= k.start && s <= k.end) {
      const offset = Math.abs(d) - T.width / 2 - STRIP - k.profile.width / 2;
      return mouldingHeight(k, s, offset);
    }
  }
  return 0;
}

// Vallmar's single ramp, measured across the strip from its painted edge.
export function rampHeight(t) {
  return t < .84 ? .012 + .07 * Math.sin((t / .84) * Math.PI * .5) : .082 - .1 * ((t - .84) / .16) ** 2;
}

// Shared cross-sections for multi-profile painted strips.
export const stripWidths = [0, 1.4, 1.55, STRIP, 2.1, 1.12];
export function stripHeight(type, i, t) {
  const rib = t > 0.15 && t < 0.85 ? Math.sin(i * 1.57) : 0;
  switch (type) {
    case 1: return 0.015 + Math.sin(t * Math.PI) * 0.045 + t * 0.018 + 0.008 * rib;
    case 2: {
      const base = t <= 0.45 ? 0.018 + t * 0.12 : t <= 0.85 ? 0.072 + (t - 0.45) * 0.085 : 0.106 * (1 - (t - 0.85) / 0.15);
      return base + 0.009 * rib;
    }
    case 3: return 0.016 + Math.sin(t * Math.PI) * 0.048 + t * 0.015;
    case 4: return 0.014 + Math.sin(t * Math.PI) * 0.032 + (t > 0.12 && t < 0.88 ? 0.006 * Math.sin(i * 1.57) : 0);
    case 5: return 0.01 + Math.sin(t * Math.PI) * 0.016;
    default: return 0;
  }
}

export function kerbContactHeight(T, i, fraction, d) {
  const x = Math.abs(d) - T.width / 2;
  if (x <= 0) return 0;
  const type = d > 0 ? T.kerbL[i] : T.kerbR[i];
  if (type === 3 && x > STRIP) return antiCutHeight(T, i, fraction, d);
  if (x > stripWidths[type]) return 0;
  return stripHeight(type, i + fraction, (x + 0.05) / (stripWidths[type] + 0.05));
}
