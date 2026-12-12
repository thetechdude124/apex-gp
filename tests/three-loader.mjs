// Use the same vendored Three.js as the browser import map in index.html.
export function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') {
    return { url: new URL('../vendor/three/build/three.module.js', import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
