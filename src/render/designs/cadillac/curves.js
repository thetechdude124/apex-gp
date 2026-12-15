import { mix } from '../surfaces.js';
export const line = (n,f) => Array.from({length:n+1},(_,i)=>f(i/n));
export const between = (a,b,t) => a.map((v,i)=>mix(v,b[i],t));
