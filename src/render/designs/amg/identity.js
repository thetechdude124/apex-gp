import { PI, sin, cos } from '../surfaces.js';

export function amgMark(k,at,ink='#fff') {
  if(!k.low && !k.clay) k.label('IRONTHRUSH',at,ink,7);
}

export function star(k,at,r) {
  // Flush round fastener on the grille, tail and steering-wheel hub.
  k.surface(k.m.metal,24,2,(u,v)=>at(r*v*sin(2*PI*u),r*v*cos(2*PI*u),r*.04));
}
