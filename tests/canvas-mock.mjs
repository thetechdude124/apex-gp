// Strict Canvas 2D context mock for headless Node tests.
// Unlike a catch-all Proxy, unknown method calls throw TypeError, numeric geometry
// arguments must be finite, and measureText returns a realistic non-zero width.

function finite(name, ...vals) {
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new TypeError(`${name}: argument ${i} must be a finite number, got ${v}`);
    }
  }
}

function finiteOpt(name, v) {
  if (v !== undefined) finite(name, v);
}

function gradient() {
  return {
    addColorStop(offset) {
      finite('addColorStop', offset);
    },
  };
}

function pixels(w, h) {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function createCanvasContext(canvas = { width: 300, height: 150 }) {
  let dash = [];
  const ctx = {
    canvas,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    lineDashOffset: 0,
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    direction: 'ltr',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowBlur: 0,
    shadowColor: 'rgba(0,0,0,0)',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'low',
    letterSpacing: '0px',
    filter: 'none',

    save() {},
    restore() {},
    resetTransform() {},
    scale(x, y) { finite('scale', x, y); },
    rotate(angle) { finite('rotate', angle); },
    translate(x, y) { finite('translate', x, y); },
    transform(a, b, c, d, e, f) { finite('transform', a, b, c, d, e, f); },
    setTransform(a, b, c, d, e, f) {
      if (a && typeof a === 'object') return;
      finite('setTransform', a, b, c, d, e, f);
    },
    getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; },

    clearRect(x, y, w, h) { finite('clearRect', x, y, w, h); },
    fillRect(x, y, w, h) { finite('fillRect', x, y, w, h); },
    strokeRect(x, y, w, h) { finite('strokeRect', x, y, w, h); },

    beginPath() {},
    closePath() {},
    moveTo(x, y) { finite('moveTo', x, y); },
    lineTo(x, y) { finite('lineTo', x, y); },
    bezierCurveTo(a, b, c, d, e, f) { finite('bezierCurveTo', a, b, c, d, e, f); },
    quadraticCurveTo(a, b, c, d) { finite('quadraticCurveTo', a, b, c, d); },
    arc(x, y, r, s, e) { finite('arc', x, y, r, s, e); },
    arcTo(x1, y1, x2, y2, r) { finite('arcTo', x1, y1, x2, y2, r); },
    ellipse(x, y, rx, ry, rot, s, e) { finite('ellipse', x, y, rx, ry, rot, s, e); },
    rect(x, y, w, h) { finite('rect', x, y, w, h); },
    roundRect(x, y, w, h, radii = 0) {
      finite('roundRect', x, y, w, h);
      if (typeof radii === 'number') finite('roundRect.radii', radii);
      else if (Array.isArray(radii)) {
        for (const r of radii) {
          if (typeof r === 'number') finite('roundRect.radii', r);
          else if (r && typeof r === 'object') finite('roundRect.radii', r.x, r.y);
        }
      }
    },
    fill() {},
    stroke() {},
    clip() {},
    isPointInPath() { return false; },
    isPointInStroke() { return false; },

    fillText(text, x, y, maxWidth) { finite('fillText', x, y); finiteOpt('fillText.maxWidth', maxWidth); },
    strokeText(text, x, y, maxWidth) { finite('strokeText', x, y); finiteOpt('strokeText.maxWidth', maxWidth); },
    measureText(text) {
      const m = String(ctx.font).match(/(\d+(?:\.\d+)?)px/);
      const px = m ? Number(m[1]) : 10;
      const width = String(text ?? '').length * px * 0.56;
      return {
        width,
        actualBoundingBoxAscent: px * 0.8,
        actualBoundingBoxDescent: px * 0.2,
        fontBoundingBoxAscent: px,
        fontBoundingBoxDescent: px * 0.2,
      };
    },

    drawImage(img, ...rest) {
      if (rest.length !== 2 && rest.length !== 4 && rest.length !== 8) {
        throw new TypeError(`drawImage: expected 2, 4, or 8 coordinates, got ${rest.length}`);
      }
      finite('drawImage', ...rest);
    },
    createImageData(w, h) {
      if (w && typeof w === 'object') { finite('createImageData', w.width, w.height); return pixels(w.width, w.height); }
      finite('createImageData', w, h);
      return pixels(w, h);
    },
    getImageData(x, y, w, h) { finite('getImageData', x, y, w, h); return pixels(w, h); },
    putImageData(data, dx, dy) { finite('putImageData', dx, dy); },

    createLinearGradient(x0, y0, x1, y1) { finite('createLinearGradient', x0, y0, x1, y1); return gradient(); },
    createRadialGradient(x0, y0, r0, x1, y1, r1) { finite('createRadialGradient', x0, y0, r0, x1, y1, r1); return gradient(); },
    createConicGradient(angle, x, y) { finite('createConicGradient', angle, x, y); return gradient(); },
    createPattern() { return { setTransform() {} }; },

    setLineDash(segments) {
      if (!Array.isArray(segments)) throw new TypeError('setLineDash expects an array');
      finite('setLineDash', ...segments);
      dash = segments.slice();
    },
    getLineDash() { return dash.slice(); },
  };
  return ctx;
}

export function mockDocument() {
  return {
    createElement() {
      const el = { width: 300, height: 150, style: {} };
      let ctx = null;
      el.getContext = () => (ctx ||= createCanvasContext(el));
      return el;
    },
  };
}
