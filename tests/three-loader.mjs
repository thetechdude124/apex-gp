// Use the same vendored Three.js as the browser import map in index.html.
import { registerHooks } from 'node:module';

let installed = false;

export function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') {
    return { url: new URL('../vendor/three/build/three.module.js', import.meta.url).href, shortCircuit: true };
  }
  if (specifier.startsWith('three/addons/')) {
    const file = specifier.slice('three/addons/'.length);
    return { url: new URL('../vendor/three/examples/jsm/' + file, import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export function registerThree() {
  if (installed) return;
  installed = true;
  registerHooks({ resolve });
}
