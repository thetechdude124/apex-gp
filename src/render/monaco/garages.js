// Temporary two-storey garages along Boulevard Albert Ier. Local +X follows
// the lane. +Z faces the cranes, swimming pool stands and Port Hercule.
import * as THREE from 'three';
import { lin } from '../batch.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';

const white = lin('#eeeae2'), red = lin('#c41c30'), dark = lin('#202633');
const zinc = lin('#a7acb2'), blue = lin('#425362'), rubber = lin('#191a20');
const frame = lin('#e0e3e8'), charcoal = lin('#393e49');
const uv = (x, y, w, h) => [(x+1)/1024, 1-(y+h-1)/2048, (x+w-1)/1024, 1-(y+1)/2048];

function atlas(teams, night) {
  const [c,g] = cnv(1024,2048), rand = rng(4033);
  function rect(color,x,y,w,h) {
    g.fillStyle = color; g.fillRect(x,y,w,h);
  }
  const label = (text,x,y,font,width) => {
    g.font = font; g.fillStyle = '#ffffff'; g.fillText(text,x,y,width);
  };
  rect('#111923',0,0,1024,2048);
  g.textBaseline = 'middle';
  for (let i = 0; i < 10; i++) {
    const team = teams[i], y = i*96;
    rect('#171b22',0,y,1024,96);
    rect(team?.color ?? '#7c858c',0,y,171,96);
    rect(team?.color2 ?? '#ced2db',171,y,13,96);
    rect('#191e26',21,y+6,121,84);
    label(String(i+1).padStart(2,'0'),38,y+55,'italic 900 69px Arial',90);
    label((team?.name ?? 'MONACO').toUpperCase(),217,y+52,'italic 800 57px Arial',600);
    rect('#f8f5eb',895,y+25,80,48); rect('#c80f2e',895,y+25,80,24);
    rect('#080d1666',0,y+90,1024,6);
  }
  // Hospitality windows. Differently illuminated suites, recessed ceiling
  // lights and high-contrast reflections through the mullions.
  const glazing = g.createLinearGradient(0,960,0,1320);
  for (const [p,t] of [[0,'#162732'],[.29,'#718ca1'],[.34,'#597282'],[.75,'#273940'],[1,'#1c2732']]) glazing.addColorStop(p,t);
  rect(glazing,0,960,1024,360);
  for (let i = 0; i < 56; i++) {
    const x = rand()*1024, w = 16+rand()*100, y = 1055+rand()*140;
    rect(i%2 ? '#aaa58329' : '#20263145', x,y,w,1320-y);
    for (let j = 0; j < 4; j++) rect('#eef9ff25',x,y+j*17,w,4);
  }
  for (let i = 0; i < 6; i++) {
    const x = i*171;
    rect(i%3 ? '#23272d39' : '#deb57832',x,960,171,360);
    rect('#0d151f',x,960,6,360); rect('#e6eef971',x+6,960,3,360);
    rect('#fff1c298',x+31,992,99,7);
    rect('#161b2388',x,1245,171,7);
  }

  // Ribbed silver shutters on the track side.
  for (let j = 0; j < 36; j++) {
    rect('#a8acb3',0,1320+j*8,1024,6);
    rect('#d9dce6',0,1320+j*8,1024,2);
    rect('#777e87',0,1326+j*8,1024,2);
  }
  for (const x of [0,506,1012]) rect('#454c5a',x,1320,12,288);
  // Tool drawers, shadow boards, lockers and a live-timing display.
  rect('#323842',0,1608,1024,440);
  for (let j = 0; j < 4; j++) {
    const x = 256*j;
    rect('#131621',x+5,1617,246,183);
    rect('#dadfe5',x+8,1805,240,8);
    rect('#0d1218',x+8,1822,240,211);
    for (let i = 0; i < 7; i++) {
      const y = 1826 + 29*i;
      rect('#414854',x+14,y,227,24); rect('#b1b7c0',x+18,y+2,220,4);
      rect(['#f1d733','#5cdff7','#db5061','#76ff9b'][i%4],x+17,1632+i*23,18,8);
      for (let k = 0; k < 5; k++) rect('#dce8fc',x+48+37*k,1633+i*23,8+rand()*25,5);
    }
  }
  const map = canvasTex(c);
  return new THREE.MeshStandardMaterial({ map, roughness:.42, emissive:0xffffff,
    emissiveMap:map, emissiveIntensity:night ? .47 : .08 });
}

export function garages(B, P, { metal, glow, art }, teams, night) {
  const panels = atlas(teams,night), rand = rng(275);
  const w = 20, depth = 10.35, z0 = -depth;
  const block = (x,y,z,sx,sy,sz,color,opts) => B.box(metal,sx,sy,sz,x,y,z,{color,...opts});
  const lamp = (x,y,z,sx,sy,sz) => B.box(glow,sx,sy,sz,x,y,z,{ color: [1.17,1.12,.99] });
  const beam = (a,b,t,color) => B.beam(metal,a,b,t,{ color });
  const face = (x,y,z,width,height,tex,area,back = false) => {
    const a = x - (back ? -width : width)/2, b = 2*x - a;
    B.quad(tex,[a,y,z],[b,y,z],[b,y+height,z],[a,y+height,z],{uv:area});
  };
  function align(r, length = w) {
    const p = P.pos(r, -P.wallD-P.wallHalf), q = P.pos(r+.2,-P.wallD-P.wallHalf);
    // The bay drawings use a 20-unit grid. Size them to the spacing
    // of the actual stopping marks, including the two end half-bays.
    B.setFrame(new THREE.Matrix4().makeRotationY(Math.atan2(q.y-p.y,q.x-p.x))
      .scale(new THREE.Vector3(length/w,1,1)).setPosition(p.x,p.h,-p.y));
  }
  const handrail = (y,z) => {
    for (const h of [.52,1.02]) block(0,y+h,z,w,.052,.056,zinc);
    for (let j = -9; j <= 9; j += 2) block(j,y+.52,z,.048,1.05,.048,frame);
  };
  for (const [i,r] of P.boxes.entries()) {
    align(r, P.boxes[1]-P.boxes[0]);
    const team = teams[i], color = lin(team?.color ?? '#59636d'), accent = lin(team?.color2 ?? '#eeeeea');
    if (i === 0) {
      // The incoming driver sees the end elevation before the doors.
      // Continue the hospitality glazing and ground-floor fascia around it.
      block(-10.07,2.24,-5.1,.18,2.48,9.66,charcoal);
      B.quad(art,[-10.18,1.14,-9.82],[-10.18,1.14,-.38],
        [-10.18,3.34,-.38],[-10.18,3.34,-9.82],{uv:[.01,.007,.99,.243]});
      B.quad(panels,[-10.02,4.29,-9.09],[-10.02,4.29,-1.23],
        [-10.02,7.5,-1.23],[-10.02,7.5,-9.09],{uv:uv(0,960,1024,360)});
      for (let j = 0; j < 5; j++) block(-10.04,5.89,-9.1+j*1.97,.1,3.33,.094,zinc);
    }
    // Shared centre pier and pair of open bays. The opening faces the pit
    // lane. Equipment and hoses stop short of the animated crews.
    block(0,-.17,z0/2,w,.34,depth,charcoal);
    block(0,1.86,z0+.18,w,4.1,.38,blue);
    block(0,3.93,z0/2,w,.5,depth+.17,white);
    for (const x of [-9.86,0,9.86]) {
      block(x,1.85,z0/2,.28,3.92,depth,white);
      block(x,1.8,.01,.28,3.6,.09,color);
      block(x,.56,.09,.29,.82,.08,accent);
      // Columns, sill guards and conduit at the shutter jambs.
      block(x,1.78,z0-.08,.24,3.64,.14,frame);
      block(x,.37,z0-.17,.34,.72,.12,charcoal);
    }
    // Facing oncoming drivers, suspended over the stopping mark.
    block(.08,3.6,3.62,.14,1.07,1.72,dark);
    block(.08,3.95,1.86,.14,.19,3.83,zinc);
    B.quad(panels,[0,3.13,2.79],[0,3.13,4.45],[0,4.07,4.45],[0,4.07,2.79],
      { uv:uv(0,i*96,171,96) });
    for (const x of [-5,5]) {
      // Track-side rolling shutters and a projecting Monaco fascia.
      face(x,.1,z0-.07,9.42,3.3,panels,uv(0,1320,1024,288),true);
      block(x,3.46,z0-.19,9.9,.31,.41,red);
      block(x,1.63,-7.5,9.3,3.34,.4,dark);
      face(x,.22,-7.28,8.99,2.84,panels,uv(0,1608,1024,440));
      // Recessed timing screens and waist-high coloured cabinets along
      // the returns are visible on the approach to each opening.
      const end = x+4.66;
      block(end,1.07,-3.88,.26,1.92,5.63,charcoal);
      block(end,2.89,-3.88,.26,.19,5.63,color);
      block(end,2.12,-3.88,.32,.09,5.75,zinc);
      B.quad(panels,[end-.14,.19,-6.62],[end-.14,.19,-1.14],
        [end-.14,2.07,-1.14],[end-.14,2.07,-6.62],{ uv:uv(0,1608,1024,440) });
      block(end,.25,-.63,.27,.42,.99,color);
      for (const dz of [-6.2,-3.25,-.42]) lamp(x,3.56,dz,7.84,.075,.15);
      block(x,3.36,-.13,9.5,.62,.27,dark);
      face(x,3.04,.019,9.51,.74,panels,uv(0,i*96,1024,96));
      // Mobile tool trolley, extinguisher, and two stacks of tyres.
      block(x+2.93,.57,-2.2,1.95,1.08,1.02,color);
      block(x+2.93,1.14,-2.2,2.05,.1,1.08,zinc);
      for (let n = 0; n < 4; n++) block(x+2.93,.35+.19*n,-1.67,1.71,.035,.055,accent);
      for (const dx of [-3.22,-2.36]) {
        for (let n = 0; n < 3; n++) {
          const y = .356*n, z = -1.62;
          B.tube(metal, [x+dx,y,z], [x+dx,y+.337,z], .357, 10, { color: rubber });
          B.tube(metal, [x+dx,y+.19,z], [x+dx,y+.215,z], .36, 10, { color: n%2 ? white : red });
        }
      }
      B.tube(metal,[x-4.33,.14,-.35],[x-4.33,.9,-.35],.118,8,{color:red});
      block(x-4.33,.94,-.35,.3,.11,.13,dark);
      // Pit boom, overhead work light and coiled pneumatic lines.
      block(x,3.92,1.8,.17,.29,4.1,zinc);
      lamp(x,3.75,2.44,.14,.055,2.29);
      beam([x,4,.02],[x,4.6,.08],.12,frame);
      beam([x,4.6,.08],[x,4,3.7],.067,frame);
      for (const dx of [0,.09]) {
        beam([x+dx,3.8,3.62],[x+dx,2.89,3.08],.04,dark);
        beam([x+dx,2.89,3.08],[x+dx,3.8,.52],.04,dark);
      }
    }

    // Recessed glass suites between two viewing balconies.
    block(0,5.91,z0/2,w,3.45,7.9,blue);
    block(0,7.68,z0/2,w,.29,depth+.32,white);
    for (const s of [-1,1]) {
      const z = z0/2 + s*3.98;
      for (const x of [-5,5]) face(x,4.29,z,10,3.21,panels,uv(0,960,1024,360),s<0);
      for (let j = -10; j <= 10; j += 5) block(j,5.9,z+.095*s,.12,3.39,.18,white);
      const edge = z0/2+s*5.12;
      handrail(4.2,edge);
      handrail(7.81,edge);
      block(0,7.37,edge,w,.39,.18,red);
      block(0,4.3,edge,w,.31,.15,zinc);
      if (s < 0) {
        // The rear of the garages is what drivers on the lap see.
        face(0,3.52,edge-.19,18.6,1.49,art,[.01,.007,.99,.243],true);
        for (const x of [-9.72,9.72]) block(x,4.24,edge-.16,.67,1.52,.1,red);
      }
    }
    // Alternating canvas sails over the top deck. Leave gaps for camera
    // positions, broadcast masts and air handling equipment.
    for (const x of [-5,5]) {
      if (rand() < .21) {
        block(x,8.42,-4.88,4,1.23,2.61,zinc);
        for (let k = -1; k <= 1; k++) {
          block(x+k*1.21,8.52,-3.54,1.1,.75,.07,charcoal);
          block(x+k*1.21,8.52,-6.24,1.1,.75,.07,charcoal);
        }
        continue;
      }
      for (const dx of [-4.25,4.25]) for (const dz of [-3.05,3.05]) {
        block(x+dx,9.06,z0/2+dz,.092,2.58,.092,white);
      }
      for (const s of [-1,1]) {
        const z = z0/2;
        B.quad(metal,[x-4.72,10.95,z],[x-4.72,10.35,z+s*3.84],
          [x+4.72,10.35,z+s*3.84],[x+4.72,10.95,z],{color:white});
        block(x,10.25,z+3.81*s,9.46,.23,.1,(i%4 === 2) ? red : white);
      }
      block(x,8.3,z0/2,3,.98,.82,charcoal);
      block(x,8.81,z0/2,3.07,.07,.88,white);
    }
    // Flag on the track-facing roof rail. Fold the fabric onto two planes.
    block(-7.8,10,-9.42,.068,4.38,.068,frame);
    for (let k = 0; k < 2; k++) {
      const y = 12.06-.57*k;
      for (const [a,b,dz,end] of [[-7.8,-6.71,0,.26],[-6.71,-5.74,.26,-.04]]) {
        B.quad(metal,[a,y,-9.42+dz],[b,y-.12,-9.42+end],[b,y-.69,-9.42+end],[a,y-.57,-9.42+dz],
          { color:k ? white : red });
      }
    }
  }

  // Timing tower and the glazed race-control room at the outgoing end.
  align(P.boxes.at(-1)+16.5);
  block(0,4,-6,15,8.6,9,white);
  block(0,9.84,-6,16.2,3.3,10,dark);
  block(0,11.55,-6,16.9,.34,10.6,white);
  block(0,8.44,-6,16.4,.35,10.36,red);
  for (const s of [-1,1]) {
    face(0,8.65,-6+s*5.02,16,2.63,panels,uv(0,960,1024,360),s<0);
    for (let x = -8; x <= 8; x += 2) block(x,10,-6+s*5.06,.11,2.78,.12,zinc);
    face(0,5,-6+s*4.53,14,2.54,panels,uv(0,960,1024,360),s<0);
    block(0,4.62,-6+s*4.59,15,.31,.18,red);
    for (const x of [-4,4]) block(x,13.31,-6+s*2,.094,3.8,.094,zinc);
  }
  B.setFrame(null);
}
