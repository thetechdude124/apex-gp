import * as T from 'three';
import { workshop, PI, sides, canvasMap } from '../surfaces.js';
import { fittings, face } from '../porsche/controls.js';
import { demo, ferrariReadings, paintDisplay } from './instruments.js';
import { raceSleeve } from './gloves.js';
import { sf21Wheel } from './controls.js';

// Keep the glass in frame on a 16:10 laptop or a 4:3 display. Apply the
// driver's FOV adjustment on top without touching the saved preference.
export function sf21Fov(fov,aspect) {
  const fit=Math.atan(1.13 / aspect)*360/PI;
  return fov+Math.max(0,Math.min(14,fit-68));
}

// Millimetres, viewed from the seat. X to driver's right, Y up, Z aft.
function assembly(parent) {
  const group=new T.Group();
  parent.add(group);
  group.rotation.y=-PI/2;
  group.scale.setScalar(.001);
  return group;
}

export function sf21Cockpit(body, spin, team) {
  const k=workshop([0xaf0919,0xc40012,0xffcd0a],false);
  const hardware=fittings(k), {m}=k;
  m.indicator=new T.MeshBasicMaterial({color:0x4eff95});
  m.cloth=new T.MeshStandardMaterial({color:0xdb1019,emissive:0x6b080f,roughness:.94});
  m.gold.emissive.set(0x553411);
  m.inner.emissive.set(0x090a0f);
  // Set the weave pitch in mm for the castings and the paddle blades.
  m.carbon.map.repeat.set(.025,.025);
  m.carbon.emissive.set(0x101317);
  const dash=assembly(body);
  dash.position.set(...body.userData.driverEye);
  coaming(k,dash,hardware,team.color);
  const rightMonitor=monitor(k,dash,hardware);
  const wheel=assembly(spin);
  const shift=sf21Wheel(k,wheel,hardware);
  k.box(m.black,[0,47,11.9],[124,90,1.6]);
  const map=canvasMap(576,384,g=>paintDisplay(g,demo));
  map.generateMipmaps=false;
  map.minFilter=T.LinearFilter;
  map.anisotropy=1;
  const display=new T.MeshBasicMaterial({map,toneMapped:false});
  k.add(display,new T.PlaneGeometry(120,80).translate(0,51,12.85));
  const screen=k.flush(wheel).get(display);
  const ctx=map.image.getContext('2d');
  let elapsed=0, last, gear;
  return {
    sf21:true, screen, rightMonitor, sleeve:raceSleeve(k,team.color), dispose:k.dispose,
    update(race,entry,replay,night,dt) {
      const next=entry.body.gear;
      shift(next,!replay && (race.state==='lights' || !!entry.launchPending),dt);
      display.color.setScalar(night ? .77 : 1.45);
      m.caps.color.setScalar(night ? .84 : 1.24);
      elapsed+=dt;
      if (gear===next && elapsed<1/30) return;
      elapsed=0;
      gear=next;
      const data=ferrariReadings(race,entry,replay);
      const key=Object.values(data).join('|');
      if (key===last) return;
      last=key;
      paintDisplay(ctx,data);
      map.needsUpdate=true;
    },
  };
}

function coaming(k,dash,{bolt},color) {
  const {m,rod,tube,box}=k;
  // Cover the front bulkhead all the way down to the leg opening.
  box(m.inner,[0,-312,-440],[378,194,54]);
  box(m.inner,[0,-382,-344],[380,92,171]);
  const suit=new T.MeshStandardMaterial({color:new T.Color(color).multiplyScalar(.41),roughness:.94});
  for(const s of sides) {
    // The driver's knees are visible at the bottom of a wider FOV.
    k.oval(suit,[87*s,-352,-309],[73,61,118]);
    tube(m.black,[[127*s,-306,-247],[118*s,-297,-310],[109*s,-304,-375]],2.5,false,18);
    tube(m.mesh,[[86*s,-357,-423],[99*s,-331,-410],[104*s,-287,-409],[119*s,-254,-411],[164*s,-234,-425]],3.4,false,14);
    rod(m.metal,[143*s,-258,-412],[143*s,-258,-408],7,6,12);
    rod(m.black,[143*s,-258,-408],[143*s,-258,-407],3.6,3.6,6);
  }
  // The column runs forward into the front bulkhead, below the halo foot.
  rod(m.carbon,[0,-234,-508],[0,-206,-400],39,25,24);
  for (const s of sides) {
    const seam=[[211,-149,-110],[214,-154,-215],[209,-158,-317],[185,-162,-394],[128,-169,-472]];
    tube(m.rubber,seam.map(([x,y,z])=>[s*x,y,z]),13,false,28);
    tube(m.mesh,seam.map(([x,y,z])=>[s*(x-6),y+11,z]),1,false,28);
    for(let j=0;j<22;j++) {
      const z=-150-7*j;
      rod(m.metal,[s*205,-137+z*.045,z],[s*205,-137+z*.045,z-3.6],.52,.52,5);
    }
    box(m.carbon,[s*163,-192,-471],[91,60,24]);
    bolt(s*193,-172,-458);
  }
  // Footwell ventilation slot on the left, set into the cockpit lip.
  box(m.black,[-163,-194,-457],[70,23,5]);
  for(let j=0;j<7;j++) box(m.mesh,[-190+j*9,-194,-453],[2.2,22,5],-.23);
  // An articulated mount follows the rim outboard, below the mirror stay.
  rod(m.mesh,[231,-171,-368],[276,-149,-364],9,7);
  rod(m.metal,[276,-149,-364],[302,-127,-340],6.6);
  rod(m.rubber,[265,-154,-366],[285,-145,-362],11);
  box(m.rubber,[297,-160,-342],[83,9,19]);
  box(m.carbon,[297,-166,-349],[93,5,23]);
  k.flush(dash);
}

function monitor(k,dash,{bolt}) {
  const mount=new T.Group();
  dash.add(mount);
  mount.position.set(302,-127,-336);
  mount.scale.setScalar(.73);
  mount.rotation.set(-.23,-.085,0,'YXZ');
  const outline=[[-76,-31],[-71,-36],[71,-36],[76,-31],[76,35],[71,40],[-71,40],[-76,35]];
  k.plate(k.m.rubber,outline,-6,12,2.2);
  face(k,outline,2.4,({label})=>label('RIGHT CAM',0,33.5,8.4));
  for (const s of sides) for (const t of sides) bolt(71*s,29*t,2.5);
  k.rod(k.m.indicator,[35,33.5,2.4],[35,33.5,3.1],2,2);
  k.box(k.m.black,[0,-2,2.9],[136,58,.9]);
  // Installed by setupPlayerCar. Use exactly the same UVs as the glass.
  const lcd=new T.MeshBasicMaterial({color:0x171b20});
  k.add(lcd,new T.PlaneGeometry(132,54).translate(0,-2,3.5));
  return k.flush(mount).get(lcd);
}
