// Three throws even when its second, default-attribute WebGL probe succeeds.
// Select the context first, before attaching any renderer event listeners.
export function gameContext(canvas) {
  const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false })
    ?? canvas.getContext('webgl2', { antialias: false });
  if (gl) return { gl };
  const flat = canvas.getContext('2d', { alpha: false });
  if (!flat) throw new Error('No supported canvas context');
  return { flat };
}
