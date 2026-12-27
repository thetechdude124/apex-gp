// The inactive road course is a scenery layer. Local metres (+x north, +z
// east) refitted to leave both ends behind the oval's continuous inner wall.
// Source https://github.com/bacinger/f1-circuits/blob/master/circuits/us-1909.geojson
/*
Copyright (c) 2019-2025 Tomislav Bacinger

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import * as THREE from 'three';
import { cnv, canvasTex } from '../scenery_textures.js';

const course = [
  [489,41],[489,70],[496,89],[518,106],[542,109],[588,106],[617,112],
  [652,132],[675,158],[695,198],[706,240],[692,278],[665,296],[613,298],
  [552,298],[519,287],[483,242],[420,158],[383,141],[353,152],[329,193],
  [339,230],[363,279],[355,307],[332,327],[300,335],[202,335],[-150,335],
  [-228,335],[-262,350],[-286,396],[-286,456],[-300,490],[-334,506],
  [-359,529],[-365,560],[-363,625],[-374,650],[-428,664],[-516,657],
  [-590,638],[-649,595],[-686,541],[-703,468],[-705,300],[-697,216],
  [-672,153],[-624,99],[-558,60],[-509,49],[-469,49],
];

export const gates = [[...course[0], 0], [...course.at(-1), -Math.PI/2]];

// The infield holes, cart track, parking stripes and pin positions all
// share the same plan as the course. Each fairway ends at a putting green.
export const fairways = [
  [[-224,391],[-143,389],[-40,403],[143,398]],
  [[226,375],[302,390],[422,381],[573,407]],
  [[598,477],[514,463],[429,470],[314,505]],
  [[257,543],[106,534],[-65,551],[-220,546]],
];
export const lots = [
  // x, z, stalls per row, rows
  [-547,200,26,5],[-513,497,42,5],[-219,144,52,4],
  [-213,239,48,4],[128,244,42,3],[567,213,13,4],
];

function drawPlan(g) {
  function line(pts, width, color, close = false) {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x,z]) => new THREE.Vector3(x,0,z)), close);
    g.beginPath();
    for (const p of curve.getPoints(pts.length * 10)) g.lineTo(p.x, p.z);
    if (close) g.closePath();
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  function oval(x,z,a,b,rot,color) {
    g.beginPath();
    g.ellipse(x,z,a,b,rot,0,Math.PI*2);
    g.fillStyle = color;
    g.fill();
  }
  g.lineJoin = g.lineCap = 'round';
  for (const pts of fairways) {
    line(pts, 50, '#507339');
    line(pts, 42, '#658442');
    line(pts, 30, '#6c8d47');
    const [x,z] = pts.at(-1);
    const dir = Math.sign(pts[0][0] - x);
    oval(x,z,23,19,.3,'#59793e');
    oval(x,z,20,16,.3,'#87a455');
    for (const side of [-1,1]) {
      const u = x + side * 11 * dir;
      oval(u,z+side*18,10,5,-.5*dir,'#415e2d');
      oval(u,z+side*18,9,4,-.5*dir,'#d9c891');
    }
    g.fillStyle = '#799652';
    for (let i = 0; i < 3; i++) g.fillRect(pts[0][0] + dir * i * 9 - 3,pts[0][1]-5,6,10);
  }
  line([[-262,404],[-248,360],[50,365],[174,374],[264,359],[570,357],[622,405],
    [647,464],[612,516],[484,499],[364,525],[289,558],[43,572],[-180,583],
    [-263,548],[-255,469],[-191,432],[-131,440],[28,436],[173,434],[317,443],[544,432]], 3, '#b3af95');

  // Concourse from the museum to the north gates, and the RV lanes.
  for (const pts of [
    [[-469,49],[-463,84],[-430,99],[-79,99],[37,105],[67,157],[135,175],[341,174],[372,140],[453,106],[489,81]],
    [[-699,352],[-640,352],[-596,347]],
    [[-420,99],[-409,195],[-409,370],[-413,558],[-474,568],[-555,552],[-620,505],[-631,359],[-616,200],[-559,134],[-463,89]],
    [[-631,248],[-566,248],[-483,248],[-409,240]],
    [[-637,444],[-551,444],[-409,444]],
    [[-408,192],[-162,192],[-77,190],[-22,164],[59,153]],
    [[-409,285],[-234,285],[-44,292],[212,292],[273,244],[285,176]],
    [[-62,99],[-63,283],[-63,335]], [[28,293],[30,182],[71,169]],
    [[-352,112],[-352,99]],
    [[212,292],[309,291],[391,266],[460,245],[506,161],[585,150],[632,214],[663,294],[608,326],[300,335]],
    [[-363,598],[-320,589],[-199,590],[237,590],[336,597],[426,620],[517,617],[564,573],[538,519]],
    [[-331,617],[-260,617],[315,617],[426,620]],
  ]) line(pts, 7, '#80827b');
  // Each parking row has a way out to the service road.
  for (const [x,z,u,v] of [
    [-589,235,-589,248],[-447,460,-447,444],[-138,173,-138,192],
    [-138,210,-138,192],[62,224,63,172],[546,180,546,147],
    [342,616,341,598],[340,597,339,576],[-308,589,-308,617],
  ]) line([[x,z],[u,v]], 6, '#888984');
  g.fillStyle = '#a09e92';
  g.fillRect(-601,252,175,188);
  for (const [x,z,cols,rows] of lots) {
    const w = cols*3, h = rows*15;
    g.fillStyle = '#747777';
    g.fillRect(x-w/2-6,z-h/2-4,w+12,h+8);
    g.fillStyle = '#cdcbb5';
    for (let j = 0; j < rows; j++) {
      const top = z - h/2 + 15*j;
      g.fillRect(x-w/2,top+7.25,w,.5);
      for (let k = 0; k <= cols; k++) g.fillRect(x-w/2+k*3,top+2,.38,11);
    }
  }

  // Gravel traps, striped kerbs confined to the bends and double white
  // edge lines. Draw these after the service roads at the crossings.
  const bends = [[0,6],[6,13],[14,25],[28,38],[39,45]];
  for (const [i,j] of [[7,12],[18,23],[29,32],[36,39]]) line(course.slice(i,j+1), 34, '#b4a684');
  g.lineCap = 'butt';
  line(course, 19, '#858584');
  for (const [i,j] of bends) {
    line(course.slice(i,j+1), 17, '#e3e0cc');
    g.setLineDash([3.3,3.3]);
    line(course.slice(i,j+1), 17, '#a73532');
    g.setLineDash([]);
  }
  line(course, 13.8, '#e8e5d7');
  line(course, 12.6, '#535656');
  line(course, 6.8, '#494d4d');
}

// One transparent mask on the existing ground shader. This avoids floating
// markings and depth fighting, even looking across the entire oval.
export function paintInfield(material) {
  const [canvas, g] = cnv(2048,1024);
  g.setTransform(2048/1536,0,0,1024/768,1024,0);
  drawPlan(g);
  const map = canvasTex(canvas);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.addEventListener('dispose', () => map.dispose());
  material.customProgramCacheKey = () => key + '|indy-infield';
  material.onBeforeCompile = (sh, renderer) => {
    compile(sh, renderer);
    sh.uniforms.uInfield = { value: map };
    sh.fragmentShader = 'uniform sampler2D uInfield;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        vec2 infieldUV = vec2(.5 + vApxW.x / 1536., 1. - vApxW.z / 768.);
        vec4 ground = texture2D(uInfield, infieldUV);
        diffuseColor.rgb = mix(diffuseColor.rgb, ground.rgb * (.83 + .34 * apxC), ground.a);
        #include <roughnessmap_fragment>`);
  };
}
