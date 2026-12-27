// Road paint projected in the local street grid. Use the exact paving
// triangles so these markings also follow the descending side streets.
import * as THREE from 'three';
import { cnv, canvasTex, rng } from '../scenery_textures.js';

export function junctionPaint(root, T) {
  const random = rng(1955);
  for (const bay of T.escapes) {
    const { vertices, triangles, turn } = bay;
    const x = vertices.map(v => v.x), y = vertices.map(v => v.y);
    const l = Math.min(...x), b = Math.min(...y), w = Math.max(...x) - l, h = Math.max(...y) - b;
    const [c, g] = cnv(Math.ceil(w * 16), Math.ceil(h * 16));
    g.setTransform(c.width / w, 0, 0, -c.height / h, -l * c.width / w, (b + h) * c.height / h);
    const white = '#dbdcd4de', faint = '#c8c8ba79';
    function line(points, width, color, dash = []) {
      g.setLineDash(dash);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (const [x, y] of points) g.lineTo(x, y);
      g.stroke();
    }
    // Uneven pairs of lock-up marks fade out towards the stops.
    function tracks(ax, ay, bx, by, cx, cy, pairs) {
      const angle = Math.atan2(cy - ay, cx - ax);
      for (let i = 0; i < pairs; i++) {
        const shift = 4 * random() - 2, drift = 1.8 * random() - .9;
        const reach = .45 + .54 * random();
        for (const side of [-1, 1]) {
          const d = shift + side * .81;
          const dx = -Math.sin(angle), dy = Math.cos(angle);
          const points = [];
          for (let j = 0; j <= 20; j++) {
            const t = reach * j / 20, u = 1 - t;
            const off = d + drift * t + .026 * random();
            points.push([ax*u*u + 2*bx*u*t + cx*t*t + off*dx,
              ay*u*u + 2*by*u*t + cy*t*t + off*dy]);
          }
          const fade = g.createLinearGradient(...points[0], ...points.at(-1));
          fade.addColorStop(0, '#00000000');
          fade.addColorStop(.56, i % 2 ? '#0b0b0c77' : '#0b0b0c55');
          fade.addColorStop(1, '#00000000');
          line(points, .15 + random() * .19, fade);
        }
      }
    }
    if (turn === 1) {
      line([[116, 770], [113, 784], [108, 794], [97, 810]], .16, faint, [2.3, 2.2]);
      tracks(115, 768, 116, 785, 99, 807, 6);
    } else if (turn === 5) {
      line([[711, 1241], [715.3, 1256], [717.7, 1287]], .16, faint, [2.45, 2.1]);
      line([[708.8, 1248], [711, 1255.3], [713.5, 1281]], .13, faint);
      tracks(706, 1235, 716, 1247, 717, 1288, 6);
    } else if (turn === 8) {
      line([[823, 1239], [847, 1239.2]], .15, faint, [1.5, 1.7]);
      tracks(823, 1236, 836, 1238, 847, 1237, 4);
    } else if (turn === 10) {
      // Green infill behind the right apex, with a white border that
      // sweeps away from the through lane as it returns to the quayside.
      const island = [[440, 796], [428, 795.5], [408, 792.2], [398, 789.5]];
      g.beginPath();
      for (const [x, y] of [...island, [418, 778], [440, 782]]) g.lineTo(x, y);
      g.fillStyle = '#348255d9'; g.fill();
      line(island, .32, white);
      line([[445, 803], [421, 798.7], [386, 794.2]], .14, faint);
      line([[442, 802], [435, 800], [421, 797.6]], .43, white, [.93, .87]);
      line([[383.5, 799], [386, 790]], .38, white);
      tracks(445, 803, 413, 798, 381, 792, 4);
      tracks(442, 800, 429, 791, 399, 791, 6);
    } else if (turn === 15) {
      line([[196, 457], [197.7, 442], [196.6, 425]], .14, faint, [1.38, 1.67]);
      line([[186, 440], [183.7, 433], [184.7, 425.8], [188, 415]], .18, white);
      tracks(197, 457, 199, 438, 191, 416, 5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap(v => [v.x, v.h, -v.y]), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(vertices.flatMap(v => [(v.x-l)/w, (v.y-b)/h]), 2));
    geo.setIndex(triangles.flat());
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map: canvasTex(c), transparent: true, depthWrite: false, roughness: .84,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}
