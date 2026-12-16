import { sides } from './surfaces.js';

// Smooth inverted foil. Each span station sets leading edge, chord, rise and thickness.
export function foil(k, mat, half, section, steps=50) {
  const point = (t, u, up=1) => {
    const [x,y,chord,rise,thick] = section(t);
    const d = (.22*sqrtProfile(u) + .78*u*(1-u))*thick;
    return [x-u*chord, y + rise*(.44*u+.56*u*u) + d*(up*1.6-1), t*half];
  };
  const sqrtProfile = u => Math.sqrt(u)*(1-u);
  for (const s of sides) k.surface(mat,steps,16,(v,u)=>point(v*2-1,u,s));
  return point;
}
