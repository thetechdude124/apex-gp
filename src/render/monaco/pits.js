// Paving, guardrails, timing gates and garage floors use the same route
// as the limiter, pit arrows, collision projection and service AI.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { FRONT_X, REAR_X } from '../carmodel.js';
import { cnv, canvasTex } from '../scenery_textures.js';
import { barrierKit, netProfile, railProfiles } from './perimeter.js';
import { garages } from './garages.js';
import { recovery } from './recovery.js';

const white = lin('#f4f3ee'), yellow = lin('#ffca24'), red = lin('#d71d34');
const navy = lin('#1f2530'), silver = lin('#aeb6be'), black = lin('#161c22');
const concrete = lin('#b1b2ae');
const xyz = (p, h = 0) => [p.x, p.h+h, -p.y];

function signs(limited) {
  const [c, g] = cnv(1024, 1024);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  for (let i = 0; i < 4; i++) {
    g.save(); g.translate(0, i*256);
    const bg = ['#121620', '#006844', '#17366d', '#ac0527'][i];
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 256);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(10, 10, 1004, 236);
    g.font = i === 3 ? 'bold 120px Georgia' : 'italic 900 136px Arial';
    g.fillStyle = '#ffffff';
    if (i === 0 && limited) {
      g.fillText('PIT ENTRY', 397, 138, 690);
      g.beginPath(); g.arc(878, 128, 91, 0, 2*Math.PI); g.fill();
      g.strokeStyle = '#e52131'; g.lineWidth = 21; g.stroke();
      g.font = '900 106px Arial'; g.fillStyle = '#111821'; g.fillText('60', 878, 138);
    } else if (i === 2) {
      g.fillText('PIT', 335, 138);
      g.beginPath(); g.moveTo(563, 105); g.lineTo(785, 105); g.lineTo(785, 47);
      g.lineTo(932, 128); g.lineTo(785, 209); g.lineTo(785, 151); g.lineTo(563, 151); g.fill();
    } else g.fillText(['PIT ENTRY','PIT EXIT','','M O N A C O'][i], 512, 138, 910);
    g.restore();
  }
  return new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: .54 });
}
const label = i => [.001, 1-(i+1)/4+.002, .999, 1-i/4-.002];

function frame(B, p, q) {
  B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(q.y-p.y, q.x-p.x))
    .setPosition(p.x, p.h, -p.y));
}

function gates(B, P, { metal, glow, art }) {
  const lens = new THREE.CircleGeometry(.169, 14);
  for (const [r, exit] of [[P.lim0, false], [P.lim1, true]]) {
    frame(B, P.lanePos(r), P.lanePos(r+1));
    const light = exit ? [.06, 3.8, .62] : [3.1, .73, .06];
    for (const side of [-1, 1]) {
      const z = side*3.55;
      B.box(metal, 1.3, 1.2, .75, 0, .6, z, { color: concrete });
      for (const dx of [-.29, .29]) B.box(metal, .12, 5, .14, dx, 3.4, z, { color: silver });
      for (let i = 0; i < 7; i++) {
        const h = 1.15 + i*.65, x = (i%2 ? -.29 : .29);
        B.beam(metal, [-x,h,z], [x,h+.65,z], .065, { color: silver });
      }
      B.box(metal, .48, 1.17, .56, -.34, 2.45, z-side*.36, { color: black });
      for (const y of [2.17, 2.73]) {
        const cz = z-side*.36;
        B.geo(glow, lens, new THREE.Matrix4().makeRotationY(-Math.PI/2).setPosition(-.59,y,cz), light);
        B.box(metal, .35, .045, .45, -.69, y+.22, cz, { color: black });
      }
    }
    B.box(metal, .78, 1.63, 7.44, 0, 5.06, 0, { color: navy });
    B.quad(art, [-.4,4.32,-2.96],[-.4,4.32,2.96],[-.4,5.8,2.96],[-.4,5.8,-2.96], { uv: label(+exit) });
    for (const s of [-1,1]) B.box(glow, .1, 1.28, .22, -.36, 5.06, s*3.32, { color: light });
  }
  // Provide an early sighting from Rascasse, outside the opening.
  const r = P.e0 + 12;
  frame(B, P.lanePos(r, 3.4), P.lanePos(r+1, 3.4));
  B.box(metal, .18, 4.7, .2, 0, 2.35, 0, { color: silver });
  B.box(metal, .21, 1.09, 4.2, 0, 4.8, -1.82, { color: navy });
  B.quad(art, [-.12,4.3,-3.82],[-.12,4.3,.18],[-.12,5.3,.18],[-.12,5.3,-3.82], { uv: label(2) });
  B.setFrame(null);
}

// Rail sweep in metres along each wall, including the independent bends.
// Right edge of the track uses the same triple W-profile as the perimeter.
const skirt = [[.17,-2.5,0],[.17,.1,.4],[.4,.1,.74],[.4,-2.5,1]];
const parapet = [[0,-1.1,0],[0,.86,.82],[.055,1,.94],[.42,1,1],[.42,-1.1,0]];
function rail(B, kit, at, from, to, side, armco, fenced) {
  const n = Math.ceil((to-from)/2);
  function section(r) {
    const p = at(r, 0), q = at(r, side);
    return (d,h) => [p.x + (q.x-p.x)*d, p.h+h, -p.y - (q.y-p.y)*d];
  }
  let a = section(from), s = 0;
  for (let k = 1; k <= n; k++) {
    const b = section(from + (to-from)*k/n), p = a(0,0), q = b(0,0);
    const t = s + Math.hypot(p[0]-q[0], p[2]-q[2]);
    const wall = (mat, shape, len, color) => {
      for (let j = 1; j < shape.length; j++) {
        const [x,y,u] = shape[j-1], [w,h,v] = shape[j];
        B.quad(mat, a(x,y), b(x,y), b(w,h), a(w,h), { color, uv: [s/len,u,t/len,v] });
      }
    };
    if (armco) {
      for (const profile of railProfiles) wall(kit.armco, profile, 4);
      wall(kit.metal, skirt, 1, navy);
    } else {
      wall(kit.metal, parapet, 1, concrete);
      wall(kit.metal, [[-.008,.69,0],[-.008,.89,1]], 1, (Math.floor(s/4)%2) ? white : red);
    }
    if (fenced) {
      wall(kit.net, netProfile, 1.12);
      if (k%2) {
        B.beam(kit.metal, a(.31,.94), a(.31,3.56), .08, { color: silver });
        B.beam(kit.metal, a(.31,3.56), a(-.28,4.27), .08, { color: silver });
      }
      B.beam(kit.metal, a(-.31,4.25), b(-.31,4.25), .04, { color: navy });
    }
    a = b; s = t;
  }
}

// The approach and merge share the outer row of the street mesh.
// Interpolate along the real road edge, including the fractional stations.
function roadEdge(T, r, offset = 0) {
  const t = (r < 0 ? r + T.length : r)/T.ds;
  const k = Math.floor(t), i = k % T.N, j = (k+1) % T.N, f = t-k;
  const d = T.edges[-1].paved;
  const value = (a, n) => (a[i] - n[i]*(d[i]+offset))*(1-f) + (a[j] - n[j]*(d[j]+offset))*f;
  return { x: value(T.x,T.nx), y: value(T.y,T.ny), h: T.h[i]*(1-f) + T.h[j]*f };
}

function walls(B, T, kit) {
  const P = T.pit;
  const right = (r,d) => P.lanePos(r, P.laneHalf + d);
  const left = (r,d) => P.lanePos(r, -P.leftWidth(r)+d);
  const divider = (r,d) => roadEdge(T, r, d);
  // Each pair of rails converges into one tapered divider. The two
  // surfaces are at different heights on the climb. Build each face
  // directly from its own edge, keeping both roads clear to the tip.
  function nose(tip, main, pit) {
    const n = Math.ceil(Math.abs(pit-tip));
    const row = t => [divider(tip+(main-tip)*t), left(tip+(pit-tip)*t,0)];
    let [a,b] = row(0);
    for (let i = 1; i <= n; i++) {
      const [c,d] = row(i/n), color = i%4 < 2 ? red : white;
      for (const [p,q] of [[a,c],[d,b]]) {
        B.quad(kit.metal, xyz(p,-.35), xyz(q,-.35), xyz(q,.65), xyz(p,.65), { color: concrete });
        B.quad(kit.metal, xyz(p,.65), xyz(q,.65), xyz(q,1), xyz(p,1), { color });
      }
      B.quad(kit.metal, xyz(c,1), xyz(d,1), xyz(b,1), xyz(a,1), { color });
      a = c; b = d;
    }
  }
  const fork = P.entryEnd, merge = P.x0;
  nose(fork, fork+2, fork+2);
  nose(merge, merge-18, merge-22);
  rail(B, kit, divider, fork+2, merge-18, 1, true, true);
  rail(B, kit, right, P.e0, P.lim0, 1, true, true);
  rail(B, kit, right, P.lim0, P.lim1, 1, false, true);
  rail(B, kit, right, P.lim1, P.x1, 1, true, true);
  rail(B, kit, left, fork+2, P.lim0+28, -1, false, true);
  rail(B, kit, left, P.lim0+28, P.boxes[0]-10, -1, false, false);
  rail(B, kit, left, P.boxes.at(-1)+10, P.lim1, -1, false, false);
  rail(B, kit, left, P.lim1, merge-22, -1, false, true);

  // Red split bollards are deliberately behind the impact point. Leave
  // both carriageways clear all the way to their collision faces.
  for (const [r,dir] of [[fork,1],[merge-15,-1]]) {
    const a = divider(r + dir*5,.33), b = divider(r + dir*7,.33);
    frame(B, a, b);
    B.tube(kit.metal, [0,0,0],[0,1.72,0], .145, 8, { color: red });
    for (const h of [1.21,1.51]) B.tube(kit.metal,[0,h,0],[0,h+.12,0],.15,8,{color:white});
  }
  B.setFrame(null);
}

function pave(B, T, kit) {
  const P = T.pit;
  const asphalt = lin('#c3c5c9'), edge = lin('#999da2'), pad = lin('#e1e1dd');
  const offset = (r,d,h) => xyz(P.lanePos(r,d),h);
  function stripe(a,b,l,r,color=white) {
    B.quad(kit.paint,offset(a,l,.014),offset(a,r,.014),offset(b,r,.014),offset(b,l,.014),{ color });
  }
  function run(from,to,shared) {
    const n = shared ? Math.round((to-from)/T.ds) : Math.ceil(to-from);
    for (let i = 0; i < n; i++) {
      const a = from + (to-from)*i/n, b = from + (to-from)*(i+1)/n;
      const band = (l1,l2,r,colors) => {
        const start = l1 == null ? xyz(roadEdge(T,a)) : offset(a,l1);
        const end = l2 == null ? xyz(roadEdge(T,b)) : offset(b,l2);
        const right = offset(a,r);
        const tip = Math.hypot(start[0]-right[0],start[2]-right[2]) < .0001;
        B.quad(kit.asphalt,start,right,offset(b,r),end,
          { colors, normal: tip ? [0,1,0] : null, uv:[(l1 ?? -3)/7,a/7,r/7,b/7] });
      };
      if (shared) {
        band(null,null,3,[asphalt,edge,edge,asphalt]);
      } else {
        const l1 = P.leftWidth(a), l2 = P.leftWidth(b);
        if (l1 > 3 || l2 > 3) band(-l1,-l2,-3,[edge,pad,pad,edge]);
        band(-3,-3,3,[asphalt,edge,edge,asphalt]);
        stripe(a,b,-2.36,-2.19);
        if (l1 > 4) stripe(a,b,-2.84,-2.65,yellow);
      }
      stripe(a,b,2.04,2.22);
    }
  }
  run(P.e0,P.entryEnd,true);
  run(P.entryEnd,P.lim0,false);
  run(P.lim0,P.lim1,false);
  run(P.lim1,P.x0,false);
  run(P.x0,P.x1,true);
  for (const r of [P.lim0, P.lim1]) stripe(r-.18,r+.18,-3,3);
  // Box outlines, air-jack marks, service lane separation and the four
  // contact patches use the actual wheelbase of the rendered chassis.
  const base = P.boxD-P.laneD;
  for (const r of P.boxes) {
    stripe(r-9,r-3.6,base-.065,base+.065,yellow);
    stripe(r+3.7,r+9,base-.065,base+.065,yellow);
    for (const d of [-1,1]) {
      const z = base + d*1.79;
      stripe(r-3.6,r+3.7,z-.055,z+.055);
      for (const x of [FRONT_X,REAR_X]) {
        stripe(r+x-.34,r+x+.34,base+.81*d-.23,base+.81*d+.23,yellow);
      }
    }
    for (const x of [-3.6,3.58]) stripe(r+x,r+x+.12,base-1.84,base+1.84);
    stripe(r+FRONT_X-.08,r+FRONT_X+.08,base-2,base-1.1);
    stripe(r+FRONT_X-.08,r+FRONT_X+.08,base+1.1,base+2);
    stripe(r-10,r-9.86,base-3.45,base+2.15);
    // High contrast diagonal hatching on the no-stop margin.
    for (let k = -9; k < 10; k += 2) {
      const x = r+k;
      B.quad(kit.paint,offset(x,2.31,.013),offset(x+.55,2.91,.013),
        offset(x+.72,2.91,.013),offset(x+.17,2.31,.013),{color:yellow});
    }
  }
}

export function buildMonacoPits(root, T, limited = true, night = false, teams = []) {
  const { armco, net, steel } = barrierKit(root);
  const asp = root.userData.pitAsphalt;
  const kit = {
    armco, net, metal: steel,
    art: signs(limited),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    asphalt: new THREE.MeshStandardMaterial({ map: asp?.map ?? null, normalMap: asp?.normal ?? null, roughnessMap: asp?.rough ?? null,
      vertexColors: true, roughness: .91, normalScale: new THREE.Vector2(.27,.27) }),
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
  };
  const B = new Batch();
  pave(B, T, kit);
  walls(B, T, kit);
  gates(B, T.pit, kit);
  garages(B, T.pit, kit, teams, night);
  recovery(B, kit.metal);
  B.flush(root, m => ({
    cast: m === kit.metal, receive: m !== kit.glow,
    noAO: m === net, renderOrder: m === net ? 3 : 0,
  }));
  return { pit: kit.asphalt, pitPaint: kit.paint };
}
