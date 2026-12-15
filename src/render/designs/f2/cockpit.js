import * as T from 'three';
import { workshop, PI, sides } from '../surfaces.js';
import { fittings, face } from '../cockpit/controls.js';
import { sleeve } from './suit.js';
import { xapWheel } from './wheel.js';
import { f2Readings, drawDisplay } from './display.js';

export const column = { x:.722, y:.612, tilt:-.37 };

// Keep both mirrors in view on 4:3 and 3:2 screens.
// Keep the player's saved zoom relative to the normal 68 degree lens.
function fovOffset(aspect) {
  return T.MathUtils.clamp(2*Math.atan(1.15/aspect)*180/PI - 68, 0, 26);
}

// The wheel turns about the steering column. Both cockpit ledges
// are fixed to the survival cell. Dimensions in mm.
export function f2Cockpit(body, spin, team, eye, fine) {
  const accent = team.color2 || team.color;
  const k = workshop([team.color,accent,accent],false,null,null,0,fine);
  const hardware = fittings(k);
  const dash = k.body;
  dash.position.set(...eye);
  dash.rotation.y = -PI/2;
  dash.scale.setScalar(.001);
  body.add(dash);
  const parked = !spin;
  if (parked) {
    spin = new T.Group();
    spin.position.set(column.x,column.y,0);
    spin.rotation.z = column.tilt;
    body.add(spin);
  }
  surround(k,hardware,parked);
  const {screen,shift} = xapWheel(k,spin,hardware,parked ? null : accent);
  // The tub and driver cast the cockpit shadow. Tiny fittings and lit
  // displays do not need a second draw into either shadow cascade.
  for (const group of [dash,spin]) group.traverse(o=>{
    if (o.isMesh) o.castShadow = false;
  });
  if (parked) return {dispose:k.dispose};
  let last, next = 0, gear;
  return {
    screen, sleeve:sleeve(k,team), dispose:k.dispose, f2:true, pitch:-9.5, fovOffset,
    update(race,entry,replay,night,dt) {
      shift(entry.body.gear,dt);
      const {material} = screen;
      material.color.setScalar(night ? .72 : 1.42);
      k.m.caps.color.setScalar(night ? .43 : 1);
      // Repaint at instrument cadence, always catching a shift immediately.
      next -= dt;
      if (next > 0 && gear === entry.body.gear) return;
      next = Math.min(1/30, Math.max(0, next + 1/30));
      gear = entry.body.gear;
      const values = f2Readings(race,entry,replay);
      const key = Object.values(values).join('|');
      if (last === key) return;
      last = key;
      drawDisplay(material.map.image.getContext('2d'),values);
      material.map.needsUpdate = true;
    },
  };
}

function surround(k,{bolt,button},parked) {
  const {m,rod,tube,plate,body,box,oval}=k;
  // Quick release, padded upper edge and the seam around the removable
  // head surround. The Dallara's halo and rear roll hoop are on the shell.
  rod(m.metal,[0,-247,-508],[0,-211,-434],31,27,24);
  rod(m.gold,[0,-223,-457],[0,-214,-439],34,34,32);
  // Close the footwell behind the column and line the inside of the
  // side-impact panels. Their lower edges roll in under the seat.
  box(m.inner,[0,-299,-496],[338,282,27]);
  box(m.black,[0,-420,-263],[362,14,455]);
  for (const s of sides) {
    // The driver's thighs sit either side of the base of the column.
    if (!parked) {
      oval(m.rubber,[s*77,-376,-306],[74,70,169]);
      tube(m.trim,[[s*106,-311,-342],[s*108,-319,-255],[s*108,-362,-185]],2.2);
    }
    const ledge = [[197,-133,-31],[228,-148,-208],[233,-153,-346],[216,-150,-403],[141,-144,-478]];
    const rim = new T.CatmullRomCurve3(ledge.map(([x,y,z])=>new T.Vector3(x*s,y,z)));
    k.surface(m.carbon,32,8,(u,v)=>{
      const point=rim.getPointAt(u);
      return [point.x-s*(5+51*v*v),point.y-265*v,point.z];
    });
    tube(m.rubber,ledge.map(([x,y,z])=>[x*s,y,z]),9);
    tube(m.mesh,ledge.map(([x,y,z])=>[(x-7)*s,y+5,z]),1.5);
  }
  k.flush();

  const panel=new T.Group();
  panel.position.set(-235,-120,-289);
  panel.scale.setScalar(.78);
  panel.rotation.set(-.32,.60,-.115,'YXZ');
  body.add(panel);
  const outline=[[-55,12],[-48,21],[50,21],[58,14],[58,-27],[-55,-27]];
  plate(m.carbon,[[-51,-10],[55,-10],[61,-48],[33,-62],[-42,-48]],-23,30,3);
  plate(m.rubber,outline,-9,16,2);
  face(k,outline,1,({ctx,label,ring})=>{
    label('FIRE',-28,13,7);
    ring(-28,-4,12,'#e32e26',2);
    ctx.fillStyle='#020305';
    ctx.fillRect(-5,-14,49,35);
  });
  // Short louvred cooling duct beside the recessed fire switch.
  for(let i=0;i<5;i++) box(m.mesh,[19,12-6.4*i,2],[46,2,4]);
  for(const x of [-48,50]) for(const y of [-19,13]) bolt(x,y,1);
  button(-28,-4,1,'#ff2720');
  k.flush(panel);
}
