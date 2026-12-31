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
    if (i === 0 || i === 1) {
      g.fillText(i ? 'PIT EXIT' : 'PIT ENTRY', 380, 138, 660);
      g.fillRect(768,0,256,256);
      g.beginPath(); g.arc(896,128,94,0,2*Math.PI);
      g.strokeStyle = !i && limited ? '#e52131' : '#111821';
      g.lineWidth = 16; g.stroke();
      g.font = '900 113px Arial'; g.fillStyle = '#111821';
      if (!i && limited) g.fillText('60',896,138);
      else {
        g.translate(896,128); g.rotate(.69);
        for (let k = -2; k <= 2; k++) g.fillRect(8*k-3,-94,6,188);
      }
    } else if (i === 2) {
      g.fillText('PIT', 335, 138);
      g.beginPath(); g.moveTo(563, 105); g.lineTo(785, 105); g.lineTo(785, 47);
      g.lineTo(932, 128); g.lineTo(785, 209); g.lineTo(785, 151); g.lineTo(563, 151); g.fill();
    } else g.fillText(['PIT ENTRY','PIT EXIT','','C O B A L T'][i], 512, 138, 910);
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
  // Low pit signals and roadside speed boards leave an unobstructed
  // sightline through both bends. The gantry on SC1 spans the main road.
  const lens = new THREE.CircleGeometry(.138, 18);
  for (const [r, exit] of [[P.lim0, false], [P.lim1, true]]) {
    frame(B, P.lanePos(r), P.lanePos(r+1));
    const z = exit ? -3.19 : 3.19;
    const light = exit ? [.06, 3.8, .62] : [3.1, .73, .06];
    B.box(metal,.19,3.02,.19,0,1.51,z,{ color: silver });
    B.box(metal,.35,1.39,.47,-.25,2.05,z,{ color: black });
    for (let i = 0; i < 3; i++) {
      const y = 1.62+i*.43;
      B.tube(metal,[-.43,y,z],[-.475,y,z],.17,14,{ color: navy });
      B.geo(glow,lens,new THREE.Matrix4().makeRotationY(-Math.PI/2).setPosition(-.48,y,z),
        i === (exit ? 0 : 1) ? light : [.02,.02,.025]);
      B.box(metal,.28,.035,.36,-.54,y+.18,z,{ color: black });
    }
    const [u, v, w, h] = label(+exit);
    B.box(metal,.15,.52,1.5,0,3,z,{ color: navy });
    B.quad(art,[-.08,2.75,z-.75],[-.08,2.75,z+.75],[-.08,3.25,z+.75],[-.08,3.25,z-.75],
      { uv:[u,v,.749,h] });
    B.box(metal,.17,.85,.85,-.56,.73,2.93,{ color: white });
    B.quad(art,[-.65,.31,2.51],[-.65,.31,3.35],[-.65,1.15,3.35],[-.65,1.15,2.51],
      { uv:[.751,v,w,h] });
  }
  lens.dispose();
  // Provide an early sighting from Rascasse, outside the opening.
  const r = P.e0 + 12;
  frame(B, P.lanePos(r, 3.4), P.lanePos(r+1, 3.4));
  B.box(metal, .18, 5.25, .2, 0, 2.625, 0, { color: silver });
  B.box(metal, .21, 1.09, 4.2, 0, 5.27, -1.82, { color: navy });
  B.quad(art, [-.12,4.77,-3.82],[-.12,4.77,.18],[-.12,5.77,.18],[-.12,5.77,-3.82], { uv: label(2) });
  // The green chevrons above the low parapet are visible from the
  // service bays before the exit signal comes into view around the bend.
  const clear = P.boxes.at(-1)+7;
  frame(B, P.lanePos(clear,3.25), P.lanePos(clear+1,3.25));
  B.box(metal,.15,2,.15,0,1,0,{color:silver});
  B.box(metal,.27,1.38,.89,0,1.91,0,{color:black});
  for (const y of [1.54,2.04]) for (const sign of [-1,1]) {
    B.beam(glow,[-.151,y,sign*.32],[-.151,y+.34,0],.094,{color:[.05,3.67,.52]});
  }
  B.setFrame(null);
}

// Rail sweep in metres along each wall, including the independent bends.
// Right edge of the track uses the same triple W-profile as the perimeter.
const skirt = [[0,-2.5,0],[0,.055,.4],[.4,.055,.74],[.4,-2.5,1]];
const parapet = [[0,-1.1,0],[0,.86,.82],[.055,1,.94],[.42,1,1],[.42,-1.1,0]];
function rail(B, kit, at, from, to, side, armco, fenced) {
  const n = Math.ceil((to-from)/2);
  function section(r) {
    const p = at(r, 0), q = at(r, side);
    return (d,h) => [p.x + (q.x-p.x)*d, p.h+h, -p.y - (q.y-p.y)*d];
  }
  let a = section(from), s = 0, nextPost = 0;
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
      // The inside of T1 covers only a fraction of the centreline
      // distance. Space fence posts in actual metres along the wall.
      if (s >= nextPost) {
        nextPost = s + 3.6;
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
  // The two short noses end at the fork and the start of the painted
  // exit. Build each face from its own edge to meet at the tip.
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
  const bay = (P.boxes[1]-P.boxes[0])/2;
  nose(fork, fork+2, fork+2);
  nose(merge, merge-4, merge-4);
  rail(B, kit, divider, fork+2, -23, 1, true, true);
  rail(B, kit, divider, -23, merge-4, 1, true, false);
  rail(B, kit, right, P.e0, P.lim0, 1, true, true);
  rail(B, kit, right, P.lim0, P.lim1, 1, false, false);
  rail(B, kit, right, P.lim1, P.x1, 1, true, true);
  rail(B, kit, left, fork+2, P.boxes[0]-bay, -1, false, false);
  rail(B, kit, left, P.boxes.at(-1)+bay, merge-4, -1, false, false);
  // Mount individual panels on the pit side opposite each pair of doors.
  for (const r of P.boxes) {
    frame(B, right(r,0), right(r+1,0));
    B.box(kit.metal,4.22,.9,.04,0,.49,0,{color:navy});
    B.quad(kit.art,[2.06,.07,-.03],[-2.06,.07,-.03],[-2.06,.91,-.03],[2.06,.91,-.03],{uv:label(3)});
  }

  // Red split bollards are deliberately behind the impact point. Leave
  // both carriageways clear all the way to their collision faces.
  for (const [r,dir] of [[fork,1],[merge,-1]]) {
    const a = divider(r + dir*5,.33), b = divider(r + dir*7,.33);
    frame(B, a, b);
    B.tube(kit.metal, [0,0,0],[0,1.72,0], .145, 8, { color: red });
    for (const h of [1.21,1.51]) B.tube(kit.metal,[0,h,0],[0,h+.12,0],.15,8,{color:white});
  }
  B.setFrame(null);
}

function pave(B, T, kit) {
  const P = T.pit;
  const asphalt = lin('#e6e5e2'), edge = lin('#cccac9'), pad = lin('#ebe3d8');
  const chestnut = lin('#f4beb1'), faded = lin('#deb3a6');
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
        const limited = a >= P.lim0 && a < P.lim1;
        band(-3,-3,3,limited ? [chestnut,faded,faded,chestnut] : [asphalt,edge,edge,asphalt]);
        if (l1 > 4) stripe(a,b,-2.97,-2.83);
      }
      // One continuous white line on the shared straight. At Sainte
      // Dévote it leaves the red and white island to the driver's left.
      stripe(a,b,-2.46,-2.29);
      if (a < P.x0) stripe(a,b,2.20,2.35);
    }
  }
  run(P.e0,P.entryEnd,true);
  run(P.entryEnd,P.lim0,false);
  run(P.lim0,P.lim1,false);
  run(P.lim1,P.x0,false);
  run(P.x0,P.x1,true);
  // The second branch of the white Y leads past the divider at SC1
  // and up to the near tip of the striped island at Sainte Dévote.
  function fork(from,to,endD) {
    const startD = P.lat(from)-2.375;
    const point = (t,d) => xyz(P.pos(from+t*(to-from), d-startD-(endD-startD)*t*(2-t)),.014);
    const n = Math.ceil(to-from);
    for (let i = 0; i < n; i++) {
      const a = i/n, b = (i+1)/n;
      B.quad(kit.paint,point(a,.07),point(a,-.07),point(b,-.07),point(b,.07),{color:white});
    }
  }
  fork(P.e0+8,P.entryEnd+4,4.44);
  fork(171,190,5.42);
  for (const r of [P.lim0, P.lim1]) stripe(r-.115,r+.115,-3,3);
  // Safety car lines span the entire street at the two junctions.
  for (const r of [P.e0,P.x1]) {
    const i = Math.round((r < 0 ? r+T.length : r)/T.ds);
    const cross = (x,d) => xyz(P.pos(r+x,d),.015);
    const l = T.wallL[i], right = -T.wallR[i];
    B.quad(kit.paint,cross(-.08,l),cross(-.08,right),cross(.08,right),cross(.08,l),{color:white});
  }
  // Box outlines, air-jack marks, service lane separation and the four
  // contact patches use the actual wheelbase of the rendered chassis.
  const base = P.boxD-P.laneD, bay = (P.boxes[1]-P.boxes[0])/2;
  for (const r of P.boxes) {
    stripe(r-bay+1,r-3.6,base-.065,base+.065,yellow);
    stripe(r+3.7,r+bay-1,base-.065,base+.065,yellow);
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
    stripe(r-bay,r-bay+.14,base-3.45,base+2.15);
    // High contrast diagonal hatching on the no-stop margin.
    for (let k = 1-bay; k < bay; k += 2) {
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
