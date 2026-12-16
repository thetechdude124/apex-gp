import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as nodeModule from 'node:module';
import { CARS, defaultDesign, hasLiveries, previewName, previewUrl } from '../src/render/designs/catalog.js';
import { STUDIES, ferrari, readLivery, saveLivery, studyLivery } from '../src/render/designs/studies/catalog.js';
import { readReview, writeReview, report, draftId } from '../showroom/review.js';
import { lineup, parseSelection } from '../showroom/catalog.js';
import { CLASSES, VEHICLES, carParams, vehicleSlug, vehicleId } from '../src/sim/vehicles.js';

test('the 3D showroom and its cockpit scenery load with the page import map', async t => {
  const page = new URL('../showroom/index.html', import.meta.url);
  const html = readFileSync(page, 'utf8');
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  // Node 22.15+ resolves through the page's own import map. Older versions cannot, so they load the
  // same vendored Three.js through the loader the other suites use instead of skipping every subtest.
  const hooks = nodeModule.registerHooks ? nodeModule.registerHooks({
    resolve(specifier, context, next) {
      const key = Object.keys(imports).find(k => k === specifier || (k.endsWith('/') && specifier.startsWith(k)));
      if (!key) return next(specifier, context);
      return { shortCircuit: true, url: new URL(imports[key] + specifier.slice(key.length), page).href };
    },
  }) : (nodeModule.register('./three-loader.mjs', import.meta.url), null);
  t.after(() => hooks?.deregister());
  const { Studio, views } = await import('../showroom/studio.js');
  assert.equal(typeof Studio, 'function');
  assert.ok(views.cockpit && views.pod && views.bottom[1] < -89);
  assert.ok(views.quarter[0] < -90 && views.quarter[0] > -180);
  for(const key of ['lights','diffuser','wing','splitter','headlamp','skirt','lampSide','tailSide']) {
    const studio=Object.create(Studio.prototype);
    studio.preset(key);
    assert.ok([studio.yaw,studio.lift].every(Number.isFinite));
    assert.equal(studio.focus,key);
    studio.preset('angle');
    assert.equal(studio.focus,null);
  }
  const { buildDesign, distantDesign } = await import('../src/render/designs/index.js');
  const { skin } = await import('../src/render/designs/studies/skin.js');
  const { showModel } = await import('../showroom/models.js');
  assert.throws(() => showModel('hybrid'), RangeError);
  assert.throws(() => showModel('constructor'), RangeError);
  assert.throws(() => buildDesign('formA',4), RangeError);

  await t.test('the studio loads the race body for every car and reuses only the selected model', t=>{
    const ctx=new Proxy({measureText:s=>({width:7*String(s).length}), createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})},
      {get:(o,key)=>key in o?o[key]:()=>ctx});
    globalThis.document={createElement:()=>({getContext:()=>ctx})};
    globalThis.Path2D=class {};
    t.after(()=>{delete globalThis.document; delete globalThis.Path2D;});
    const studio=Object.create(Studio.prototype);
    studio.preset('angle');
    try {
      for(const [id,car] of Object.entries(lineup)) {
        studio.load(id,false,3);
        const {mesh}=studio.model;
        assert.equal(mesh.name,car.name);
        assert.equal(mesh.userData.design,defaultDesign[id]);
        if(hasLiveries(id)) assert.equal(mesh.userData.livery,3);
        studio.load(id,false,3);
        assert.equal(studio.model.mesh,mesh);
      }
    } finally {studio.model?.mesh.userData.dispose();}
  });

  for(const id of ['falke','ashford']) await t.test(STUDIES[id].name+' uses the final body and cockpit for the race default', () => {
    const car=STUDIES[id];
    const {a,b}=carParams(id);
    const reference=skin({id,a,b,variant:3});
    const approved=buildDesign(id,defaultDesign[id],{low:true});
    const raceShell=distantDesign(approved.userData).children[0].geometry;
    const details=new Set();
    try {
      for (const variant of car.options.keys()) {
        const shell=skin({id,a,b,variant});
        assert.deepEqual(shell.roof,reference.roof);
        for(const x of [-b,0,a,shell.nose]) {
          assert.equal(shell.width(x),reference.width(x));
          assert.equal(shell.edge(x),reference.edge(x));
        }
        assert.equal(shell.width(shell.tail),reference.width(reference.tail));
        const shorter=id==='falke' && variant===2;
        assert.ok(Math.abs(shell.tail-reference.tail-(shorter?.02:0))<1e-6);
        for(const x of [a,-b]) {
          assert.ok(shell.edge(x)>.703, 'fender must clear the wheel well');
          assert.ok(shell.width(0)>.91*shell.width(x), 'pinched waist');
        }
        // Test the actual panel joins at the new, rounded bumper ends.
        const close=(p,q)=>assert.ok(Math.hypot(...p.map((a,i)=>a-q[i]))<1e-6, p+' and '+q);
        for (const [x,at] of [[shell.nose,shell.front],[shell.tail,shell.back]]) {
          for(const s of [-1,1]) for(let i=0;i<=20;i++) {
            const z=s*shell.width(x), q=z*i/20;
            const y=shell.bottom(x)+(shell.edge(x)-shell.bottom(x))*i/20;
            close(at(z,y),shell.flank(x,y,s));
            close(at(q,shell.deck(x,q)[1]),shell.deck(x,q));
          }
        }
        for(let j=0;j<=100;j++) {
          const z=shell.opening*j/100;
          assert.ok(shell.chin(z)<=shell.mouth(z)+1e-8);
          assert.ok(shell.mouth(z)<shell.deck(shell.nose,z)[1], 'opening above the hood');
          assert.ok(shell.exit(z)<shell.deck(shell.tail,z)[1]);
        }
        assert.ok(Math.abs(shell.chin(shell.opening)-shell.mouth(shell.opening))<1e-8);
        if(id==='falke') {
          assert.ok(shell.back(.86,.65)[0]>shell.back(0,.65)[0]+.15, 'square tail');
          assert.ok(shell.exit(0)>shell.exit(.8)+.2, 'insufficient diffuser space');
          assert.ok(shell.deck(a,.72)[1]>shell.deck(a+.344,.72)[1]);
          const diameter=shell.lamp.point(1,0)[2]-shell.lamp.point(-1,0)[2];
          if(variant===2) {
            assert.ok(diameter>.28 && diameter<.295);
            const center=shell.lamp.point(0,0);
            assert.ok(center[2]>.715 && center[2]<.726,'headlight setback');
            assert.ok(center[0]>2.098 && center[0]<2.106,'projector depth');
          } else assert.ok(diameter>.29);
          assert.ok(shell.lamp.point(0,1)[1]-shell.lamp.point(0,-1)[1]>.24);
          // The deck curves back towards the wheel. Find the actual
          // station under each point of the headlamp seal in world space.
          for(let j=0;j<48;j++) {
            const q=Math.PI*j/24;
            const rim=shell.lamp.point(1.034*Math.cos(q),1.034*Math.sin(q));
            let lo=a,hi=shell.nose;
            for(let step=0;step<24;step++) {
              const mid=(lo+hi)/2;
              if(shell.deck(mid,rim[2])[0]<rim[0]) lo=mid;
              else hi=mid;
            }
            close(shell.deck(hi,rim[2]),rim);
          }
        }
        const model=buildDesign(id,variant,{low:true});
        const data=model.userData;
        try {
          assert.equal(data.wheels.length,4);
          assert.ok(data.rearLight);
          assert.equal(data.mirrors.length,2);
          assert.equal(data.design,variant);
          if(id==='falke' && variant===car.preferred) {
            // Inspect the actual emitters. A correct fender recess alone
            // doesn't guarantee the four optics are seated in its plane.
            const leds=model.children.find(o=>o.material?.emissiveIntensity>2).geometry.attributes.position;
            for(const s of [-1,1]) for(const u of [-.471,.471]) for(const v of [-.41,.41]) {
              const [x,y,z]=shell.lamp.point(u,v,.027);
              let distance=Infinity;
              for(let j=0;j<leds.count;j++) {
                distance=Math.min(distance,Math.hypot(leds.getX(j)-x,leds.getY(j)-y,leds.getZ(j)-s*z));
              }
              assert.ok(distance<.005,'projector off its seat');
            }
            for(const {mesh} of data.mirrors) {
              const {position,uv}=mesh.geometry.attributes;
              const depth=Array.from({length:position.count},(_,i)=>position.getZ(i));
              assert.ok(Math.max(...depth)-Math.min(...depth)>.004,'flat mirror');
              for(const axis of ['getX','getY']) {
                const range=Array.from({length:uv.count},(_,i)=>uv[axis](i));
                assert.equal(Math.min(...range),0);
                assert.equal(Math.max(...range),1);
              }
            }
          }
          if(id==='ashford') {
            const axles=data.wheels.map(w=>w.steer.position.x);
            assert.ok(Math.abs(Math.max(...axles)-Math.min(...axles)-2.705)<1e-6);
            assert.equal(data.mirrors[0].mesh.geometry.attributes.position.count,17*9);
            assert.ok(shell.bridge(0)-shell.bridge(.79)>.08);
            // Each lamp sits down in a physical well below its cover.
            for(const t of [-.4,0,.4]) {
              const [station,z]=shell.lamp.station(0,t);
              const floor=shell.deck(station,z)[1];
              assert.ok(floor<.609+.098*t-.085);
            }
          }
          const eye=id==='falke'?[.235,.999,-.283]:[-.039,.996,-.283];
          assert.ok(data.eye.every((v,i)=>Math.abs(v-eye[i])<1e-6));
          for (const anchor of [data.eye,data.pod,data.lampAt]) {
            assert.equal(anchor.length,3);
            assert.ok(anchor.every(Number.isFinite));
          }
          // Measure the rig itself. The distant shells omit rolled lips,
          // hardware on the wing tips and other millimetre-scale details.
          let overhang=0,wing=0,splitter=0,clearance=Infinity;
          const vanes=[];
          model.traverse(o=>{
            if(!o.geometry) return;
            const {position,normal}=o.geometry.attributes;
            assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite),car.name);
            if(o.parent!==model) return;
            for(let j=0;j<position.count;j++) {
              const x=position.getX(j),y=position.getY(j);
              if(y<.31) overhang=Math.max(overhang,shell.tail-x);
              if(x<-1.9 && y>1) wing=Math.max(wing,Math.abs(position.getZ(j)));
              if(x>shell.nose && y<.1) splitter=Math.max(splitter,x-shell.nose);
              if(x>shell.nose || x<shell.tail) clearance=Math.min(clearance,y);
              if(x<shell.tail && y<.1) vanes.push(position.getZ(j));
            }
          });
          if(id==='falke' && variant===car.preferred) {
            assert.ok(clearance>.03,'aero below ride height');
            assert.ok(splitter>.12 && splitter<.17,'splitter overhang');
            // Count separate fins below the five tunnel exits.
            vanes.sort((a,b)=>a-b);
            assert.equal(vanes.filter((z,i)=>!i || z-vanes[i-1]>.1).length,6);
          }
          // The two draws now separate the entire shell from the live lights.
          const [body,lights]=distantDesign(data).children;
          assert.equal(body.geometry===raceShell,variant===car.preferred);
          assert.equal(lights.material,data.rearLight.material);
          const pos=body.geometry.attributes.position;
          details.add(createHash('sha256').update(pos.array).digest('hex'));
          assert.ok(overhang>.09 && overhang<.135,'diffuser extension '+overhang);
          if(variant===3) assert.ok(Math.abs(overhang-.123)<.003);
          if(id==='falke') assert.ok(wing>1.04 && wing<1.13);
          else assert.ok(Math.abs(wing-.996)<.003);
        } finally { data.dispose(); }
      }
      assert.equal(details.size,4);
      assert.equal(distantDesign(approved.userData).children[0].geometry,raceShell);
      assert.equal(approved.userData.design,2);
      assert.equal(approved.userData.livery,id==='falke'?1:2);
      assert.equal('#'+approved.userData.paint.color.getHexString(),id==='falke'?'#e2e5e4':'#007f79');
    } finally { approved.userData.dispose(); }
  });
  await t.test('296 GT3 finishes keep the homologated stance, driver eye and wheel centres',()=>{
    const geometry = new Set();
    for(const [livery, [,color]] of ferrari.options.entries()) {
      const car=buildDesign('volante',defaultDesign.volante,{low:true,livery});
      const data=car.userData;
      try {
        assert.equal(car.name,'Emberfin Rondo');
        assert.equal(data.livery,livery);
        assert.equal('#'+data.paint.color.getHexString(),color);
        assert.deepEqual(data.eye,[.153,.913,-.304]);
        assert.ok(data.lampAt[0]>2 && data.rearLight);
        assert.notEqual(data.rainLight.material,data.rearLight.material);
        assert.equal(data.rainLight.material.emissiveIntensity,0);
        const [fl,fr,rl,rr]=data.wheels.map(w=>w.steer.position);
        assert.equal(Math.round((fl.x-rl.x)*1000),2660);
        assert.equal(Math.abs(fl.z-fr.z),1.726);
        assert.equal(Math.abs(rl.z-rr.z),1.71);
        assert.equal(fl.y,.34);
        assert.equal(rl.y,.355);
        const paint=car.children.find(o=>o.material===data.paint);
        geometry.add(createHash('sha256').update(paint.geometry.attributes.position.array).digest('hex'));
        paint.geometry.computeBoundingBox();
        assert.ok(Math.abs(paint.geometry.boundingBox.max.z-1.025)<.009);
      } finally { data.dispose(); }
    }
    assert.equal(geometry.size,1);
  });
  await t.test('V-Series.R fits the 2023 LMDh envelope in all four finishes', async()=>{
    const {coachwork}=await import('../src/render/designs/cadillac/body.js');
    const {deck}=coachwork();
    for(const livery of [0,1,2,3]) {
      const mesh=buildDesign('proto1',defaultDesign.proto1,{low:true,livery});
      const d=mesh.userData;
      try {
        assert.equal(mesh.name,'Vesperweald Pike');
        assert.equal(d.livery,livery);
        const [front,,rear]=d.wheels.map(w=>w.steer.position);
        assert.equal(Math.round((front.x-rear.x)*1000),3148);
        assert.equal(front.y,.355);
        for(const x of [front.x,rear.x]) {
          assert.ok(deck(x,.82)[1]>.74);
          assert.ok(Math.abs(deck(x,1)[2]-1)<.001);
        }
        assert.ok(deck(front.x,.8)[1]>deck(front.x,0)[1]+.2);
        assert.equal(d.mirrors.length,2);
        assert.ok(d.mirrors.every(m=>m.mesh.geometry.attributes.position.count>4));
        assert.ok(d.eye[1]>.8 && d.eye[1]<d.roofHeight && d.pod[1]>d.roofHeight);
        assert.ok(d.lampAt[0]>2.4 && d.rearLight);
        assert.notEqual(d.rainLight.material,d.rearLight.material);
        assert.equal(d.rainLight.material.emissiveIntensity,0);
        for(const level of ['mid','far','tiny']) {
          const [shell,lights]=distantDesign(d,level).children;
          assert.equal(lights.material,d.rearLight.material);
          lights.geometry.computeBoundingBox();
          const box=lights.geometry.boundingBox;
          assert.ok(box.min.z<-.9 && box.max.z>.9 && box.max.y-box.min.y>.32);
          shell.geometry.computeBoundingBox();
          const {min,max}=shell.geometry.boundingBox;
          assert.ok(min.y>=-.0001 && Math.abs(max.x-min.x-5.1)<.011);
        }
      } finally { d.dispose(); }
    }
  });
  await t.test('720S GT3 EVO dimensions, headlamps, sightlines and lights across all finishes',async()=>{
    const {evoShell}=await import('../src/render/designs/studies/mclaren.js');
    const close=(value,target)=>assert.ok(Math.abs(value-target)<1e-5,value+' vs '+target);
    const colors=new Set();
    for(const livery of STUDIES.marlow.options.keys()) {
      const car=buildDesign('marlow',defaultDesign.marlow,{low:true,livery});
      const d=car.userData;
      try {
        assert.equal(car.name,'Sablewick Swift');
        assert.equal(d.livery,livery);
        assert.equal('#'+d.paint.color.getHexString(),STUDIES.marlow.options[livery][1]);
        colors.add(d.paint.color.getHexString());
        const [a,b]=[true,false].map(front=>{
          const [l,r]=d.wheels.filter(w=>w.front===front).map(w=>w.steer.position);
          close(Math.abs(l.z-r.z),front?1.745:1.716);
          return Math.abs(l.x);
        });
        close(a+b,2.696);
        const h=evoShell(a,b);
        close(h.splitter-h.tail,4.664);
        close(h.splitter-a,1.155);
        close(-h.tail-b,.813);
        for(const x of [a,-b]) {
          close(h.width(x)*2,2.04);
          assert.ok(h.edge(x)>.701);
        }
        assert.ok(h.deck(1.33,0)[1]+.065<h.deck(1.33,.49)[1]);
        assert.ok(h.deck(2.31,.74)[1]<h.deck(2.31,.93)[1]);
        assert.ok(d.lampAt[0]>a && d.lampAt[0]<h.nose);
        assert.ok(d.eye[1]>.90 && d.eye[1]<d.roofHeight && d.pod[1]>d.roofHeight);
        assert.equal(d.mirrors.length,2);
        for(const {mesh,side} of d.mirrors) {
          assert.ok(mesh.position.z*side>1.02 && mesh.geometry.attributes.position.count>4);
        }
        for(const mesh of car.children) if(mesh.geometry) {
          mesh.geometry.computeBoundingBox();
          assert.ok(mesh.position.y+mesh.geometry.boundingBox.min.y>=-.0001,'bodywork below ground');
        }
        for(const level of ['mid','far','tiny']) {
          const [body,lights]=distantDesign(d,level).children;
          assert.equal(lights.material,d.rearLight.material);
          body.geometry.computeBoundingBox();
          assert.ok(body.geometry.boundingBox.min.y>=-.0001);
          assert.ok(body.geometry.boundingBox.max.x>2.6);
          assert.ok(body.geometry.boundingBox.min.x<-2.26);
          if(level==='tiny') {
            // The palette UV identifies primary paint, accent or fixed trim.
            const {position,uv}=body.geometry.attributes;
            const paintedNose=position.array.some((x,i)=>i%3===0 && x>2.45 && uv.getX(i/3)<.3);
            assert.equal(paintedNose,livery===0 || livery===3);
          }
        }
      } finally { d.dispose(); }
    }
    assert.equal(colors.size,4);
    assert.equal(studyLivery('marlow',2),1);
  });

  await t.test('the four ORECA 07 paints keep the same ELMS envelope, wheel centres and camera anchors', async()=>{
    const { Box3 }=await import('three');
    const near=(a,b,tol=.0001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
    const colors=new Set();
    for(let livery=0;livery<4;livery++) {
      const car=buildDesign('proto2',defaultDesign.proto2,{low:true,livery});
      const data=car.userData;
      try {
        const {min,max}=new Box3().setFromObject(car,true);
        near(max.x-min.x,4.745);
        near(max.z-min.z,1.895,.004); // arch edging and fixings
        near(min.y,0);
        near(max.y,1.096,.002); // the camera sits above the 1.045 m body
        const [fl,fr,rl,rr]=data.wheels.map(w=>w.steer.position);
        near(fl.x-rl.x,3.005);
        near(fr.z-fl.z,1.570);
        near(rr.z-rl.z,1.550);
        near(fr.y,.335);
        near(rr.y,.350);
        assert.ok(data.eye[1]<1 && data.eye[2]<0 && data.pod[1]>max.y);
        assert.equal(data.mirrors.length,2);
        assert.equal(data.livery,livery);
        colors.add(data.paint.color.getHexString());
      } finally { data.dispose(); }
    }
    assert.equal(colors.size,4);
  });

  // These two paint the whole upper shell. The 720S splits its nose
  // between paint and carbon by finish, as checked separately above.
  for(const id of ['falke','ashford']) await t.test(STUDIES[id].name+' finishes share the same body and retain independent graphics',()=>{
    const body=new Set(), graphics=new Set(), colors=new Set();
    for(let livery=0;livery<4;livery++) {
      const car=buildDesign(id,defaultDesign[id],{low:true,livery});
      const data=car.userData;
      try {
        assert.equal(data.design,2);
        assert.equal(data.livery,livery);
        assert.equal('#'+data.paint.color.getHexString(),STUDIES[id].options[livery][1]);
        colors.add(data.paint.color.getHexString());
        const paint=car.children.find(o=>o.material===data.paint);
        const [shell]=distantDesign(data).children;
        const hash=mesh=>createHash('sha256').update(mesh.geometry.attributes.position.array).digest('hex');
        body.add(hash(paint));
        graphics.add(hash(shell));
      } finally { data.dispose(); }
    }
    assert.equal(body.size,1);
    assert.equal(graphics.size,4);
    assert.equal(colors.size,4);
    assert.equal(studyLivery('falke',2),1);
    assert.equal(studyLivery('falke',2,99),1);
    assert.equal(studyLivery('ashford',2,1),1);
    assert.equal(studyLivery('falke',3,1),3);
  });
});

test('the showroom and race picker share nine model names, classes and public links', () => {
  assert.deepEqual(Object.keys(lineup),Object.keys(VEHICLES));
  assert.deepEqual(Object.values(lineup).map(({className,name})=>[className,name]), [
    ['Grand Formula','Cinderlark Redshift'],
    ['Formula Junior','Kitewake Cadet'],
    ['Hypercar','Vesperweald Pike'],
    ['LMP2','Rillstone Dart'],
    ['GT3','Flintmere Quill'],
    ['GT3','Sablewick Swift'],
    ['GT3','Emberfin Rondo'],
    ['GT3','Alderrook Gale'],
    ['GT3','Ironthrush Toll'],
  ]);
  assert.deepEqual(Object.values(lineup).map(car=>car.tab),
    ['Grand Formula','Formula Junior','Hypercar','LMP2','Flintmere','Sablewick','Emberfin','Alderrook','Ironthrush']);
  for(const [id,car] of Object.entries(lineup)) {
    assert.equal(car.name,VEHICLES[id].name);
    assert.equal(car.name,CARS[id].name);
    assert.equal(car.className,CLASSES[VEHICLES[id].classId]);
    assert.equal(parseSelection(new URLSearchParams({car:vehicleSlug(id)})).id,id);
  }
  assert.deepEqual(Object.keys(lineup).map(vehicleSlug),
    ['f1','f2','cadillac','oreca','porsche','mclaren','ferrari','aston','mercedes']);
  for(const alias of ['lmp2','proto2','oreca']) assert.equal(vehicleId(alias),'proto2');
  for(const alias of ['hypercar','hybrid','cadillac']) assert.equal(vehicleId(alias),'proto1');
});

test('only race cars and their distinct finishes have preview files', () => {
  const dir=new URL('../showroom/previews/',import.meta.url);
  const renders=new Set(), files=[];
  for(const [id,car] of Object.entries(lineup)) {
    assert.equal(hasLiveries(id),car.family!=='formula');
    for(const choice of hasLiveries(id)?[0,1,2,3]:[undefined]) {
      const file=previewName(id,choice)+'.webp';
      files.push(file);
      const url=new URL(previewUrl(id,choice));
      assert.equal(url.pathname,new URL(file,dir).pathname);
      const image=readFileSync(url);
      assert.equal(image.toString('ascii',8,12),'WEBP');
      renders.add(createHash('sha256').update(image).digest('hex'));
    }
  }
  assert.equal(previewName('falke'),previewName('falke',1));
  assert.equal(previewName('ashford',2),'ashford-current');
  assert.equal(renders.size,30);
  assert.deepEqual(readdirSync(dir,{recursive:true}).filter(f=>f.endsWith('.webp')).sort(),files.sort());
});

test('retired comparison links keep the car and finish but cannot change the body',()=>{
  const parse=s=>parseSelection(new URLSearchParams(s),3);
  assert.deepEqual(parse('car=mclaren&livery=4'),{id:'marlow',livery:3});
  assert.equal(previewName('marlow',3),'liveries/marlow-4');
  assert.equal(previewName('marlow',1),'marlow-current');
  assert.deepEqual(parse('car=ashford&design=4&round=9&compare=1'),{id:'ashford',livery:3});
  assert.deepEqual(parse('car=ferrari&livery=3'),{id:'volante',livery:2});
  assert.equal(parse('car=constructor&version=4').id,'falke');
  assert.deepEqual(parse('car=falke&version=previous&compare=1&livery=2'),{id:'falke',livery:1});
  for(const id of Object.keys(VEHICLES)) {
    const base=parse('car='+id);
    assert.equal(base.id,id);
    assert.deepEqual(parse('car='+vehicleSlug(id)+'&version=previous&compare=1'),base);
  }
});

test('old picks stay archived, and comments, pins and livery choices persist independently', t => {
  const data = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const p2Draft={part:'Mirrors',text:'Keep the mirrors'};
  data.set('apex-showroom-review-v8',JSON.stringify({notes:[],drafts:{'proto2-0':p2Draft}}));
  assert.deepEqual(readReview().drafts,{[draftId('proto2',1)]:{...p2Draft,livery:1}});
  // Start the legacy migration with no current review. Even an empty
  // current review deliberately takes precedence over an archived one.
  data.clear();
  const previous={'falke':3,'ashford':3,'volante':1,'marlow':2};
  const oldPin={car:'falke',index:3,type:'Change',part:'Rear end',text:'Revise',pin:[-2,.65,.4]};
  data.set('apex-showroom-picks-v1','{"formA":0}');
  data.set('apex-showroom-picks-v2',JSON.stringify(previous));
  data.set('apex-showroom-review-v2',JSON.stringify({notes:[oldPin],favorites:previous}));
  const last={falke:3,ashford:0};
  data.set('apex-showroom-picks-v3',JSON.stringify(last));
  data.set('apex-showroom-review-v3',JSON.stringify({favorites:last,notes:[{...oldPin,text:'Keep lights'}]}));
  const fourth={falke:3,ashford:3};
  data.set('apex-showroom-picks-v4',JSON.stringify(fourth));
  data.set('apex-showroom-review-v4',JSON.stringify({favorites:fourth,notes:[{...oldPin,text:'Shorter diffuser'}]}));
  const third={falke:2,ashford:2};
  data.set('apex-showroom-picks-v5',JSON.stringify(third));
  data.set('apex-showroom-review-v5',JSON.stringify({notes:[{...oldPin,index:2,text:'Keep all liveries'}]}));
  const retired={falke:0,ashford:3,falkeLivery:0};
  data.set('apex-showroom-picks-v6',JSON.stringify(retired));
  data.set('apex-showroom-review-v6',JSON.stringify({notes:[oldPin]}));
  const review=readReview();
  assert.deepEqual(review,{notes:[],drafts:{}});
  assert.equal(readLivery(),1);
  assert.equal(readLivery('proto2'),1);
  assert.equal(saveLivery(3,'proto2'),true);
  assert.equal(readLivery(),1);
  assert.equal(readLivery('proto2'),3);
  assert.equal(parseSelection(new URLSearchParams('car=oreca')).livery,3);
  assert.equal(parseSelection(new URLSearchParams('car=proto2&livery=1')).livery,0);
  assert.equal(readLivery('proto2'),3);
  const clean=report(review).json;
  assert.equal(clean.revision,12);
  assert.deepEqual(clean.previousRound.picks,retired);
  assert.deepEqual(clean.previousRound.notes,[oldPin]);
  assert.equal(clean.previousRound.revision,9);
  const round8=clean.previousRound.previousRound, round7=round8.previousRound, round6=round7.previousRound;
  assert.equal(round8.revision,8);
  assert.deepEqual(round8.picks,third);
  assert.equal(round8.notes[0].text,'Keep all liveries');
  assert.equal(round7.revision,7);
  assert.deepEqual(round7.picks,fourth);
  assert.equal(round7.notes[0].text,'Shorter diffuser');
  assert.equal(round6.revision,6);
  assert.deepEqual(round6.picks,last);
  assert.equal(round6.notes[0].text,'Keep lights');
  assert.deepEqual(round6.previousRound.notes,[oldPin]);
  assert.deepEqual(round6.previousRound.previousRound.picks,{formA:0});
  assert.deepEqual(clean.cars.map(car=>car.id),Object.keys(lineup));
  for(const car of clean.cars) {
    assert.equal(car.name,lineup[car.id].name);
    assert.deepEqual(car.comments,[]);
  }
  const feedback={part:'Headlights',text:'Keep the LED strip'};
  data.set('apex-showroom-review-v7',JSON.stringify({drafts:{'volante-0':feedback,'proto2-0':p2Draft}}));
  const moved=readReview();
  assert.deepEqual(moved.drafts[draftId('volante',1)],{...feedback,livery:1});
  assert.deepEqual(moved.drafts[draftId('proto2',1)],{...p2Draft,livery:1});
  assert.match(report(moved).summary,/Scarlet .*Keep the LED strip/);
  const note={car:'falke',livery:3,type:'Like',part:'Taillights',text:'Keep this lens',
    pin:[-2,.71,.63],camera:{view:'quarter',yaw:-141,lift:10,zoom:1.24,pan:[0,0]}};
  review.notes.push(note);
  for(const livery of [1,2]) review.drafts[draftId('falke',livery)]={livery,part:'Paint and graphics',text:'Paint '+(livery+1)};
  assert.equal(writeReview(review),true);
  assert.deepEqual(readReview(),review);
  assert.equal(readLivery(),1);
  assert.equal(readLivery('proto1'),1);
  assert.equal(saveLivery(2,'proto1'),true);
  assert.equal(readLivery('proto1'),2);
  assert.equal(readLivery('marlow'),1);
  assert.equal(saveLivery(3,'marlow'),true);
  assert.equal(saveLivery(3,'mercedes'),true);
  assert.equal(readLivery('mercedes'),3);
  assert.equal(readLivery(),1);
  assert.equal(saveLivery(0),true);
  assert.equal(readLivery('volante'),1);
  assert.equal(saveLivery(3,'volante'),true);
  assert.equal(readLivery('volante'),3);
  assert.equal(readLivery('marlow'),3);
  assert.equal(readLivery(),0);
  assert.equal(readLivery('ashford'),2);
  assert.equal(saveLivery(3,'ashford'),true);
  assert.equal(readLivery('ashford'),3);
  assert.equal(readLivery('falke'),0);
  const {summary,json}=report(readReview());
  const find=id=>json.cars.find(car=>car.id===id);
  assert.deepEqual(find('falke').comments,[note]);
  assert.equal(find('falke').livery,0);
  assert.equal(find('ashford').livery,3);
  assert.match(summary,/Keep this lens/);
  assert.match(summary,/pin -2, 0.71, 0.63/);
  assert.match(summary,/quarter/);
  assert.match(summary,/Livery 4 · Ice blue/);
  assert.match(summary,/In game · Livery 1/);
  assert.match(summary,/Livery 2 .*Paint 2/);
  assert.match(summary,/Livery 3 .*Paint 3/);
  assert.deepEqual(JSON.parse(data.get('apex-showroom-picks-v6')),retired);
  data.delete('apex-falke-livery-v1');
  data.set('apex-showroom-picks-v6','{"falke":2,"falkeLivery":3}');
  assert.equal(readLivery(),3);
  data.set('apex-showroom-picks-v6','{"falke":2,"falkeLivery":99}');
  assert.equal(readLivery(),1);
  data.set('apex-showroom-picks-v6','{');
  assert.equal(readLivery(),1);
  assert.deepEqual(readReview(),review);
  data.delete('apex-showroom-review-v9');
  data.set('apex-showroom-review-v7',JSON.stringify({drafts:{'ashford-0':{text:'Review bonnet'}}}));
  const saved=readReview().drafts;
  assert.deepEqual(saved[draftId('ashford',2)],{livery:2,text:'Review bonnet'});
});

test('pre-Dallara F2 notes and comparison drafts stay in the review archive', t => {
  const stored = { notes: [
    {car:'formB',index:0,text:'Nose',part:'Front',pin:[2,.2,0]},
    {car:'formB',index:1,text:'Wing',part:'Rear'},
    {car:'falke',index:0,text:'Keep',part:'Roof'},
  ], drafts: {'formB-0':{text:'Old'},'formB-1':{text:'Earlier'}} };
  const data = new Map([['apex-showroom-review-v7',JSON.stringify(stored)]]);
  const original = globalThis.localStorage;
  globalThis.localStorage = {getItem:k=>data.get(k), setItem:(k,v)=>data.set(k,v)};
  t.after(()=>{ if(original) globalThis.localStorage=original; else delete globalThis.localStorage; });
  const current=readReview();
  assert.deepEqual(current.notes,[{car:'falke',text:'Keep',part:'Roof'}]);
  assert.deepEqual(current.drafts,{});
  current.drafts[draftId('formB')]={text:'New'};
  writeReview(current);
  assert.deepEqual(readReview(),current);
  const prior=report(current).json.previousRound;
  assert.equal(prior.revision,10);
  assert.deepEqual(prior.notes,stored.notes);
  assert.deepEqual(prior.drafts,stored.drafts);
});

test('only race-car feedback migrates from the comparison showroom, preserving old pins in JSON', t=>{
  const note={car:'formB',text:'Keep this',part:'Wing',pin:[-2,.6,.2]};
  const stored={
    notes:[{...note,index:0},{...note,index:1,text:'Retired car'}],
    drafts:{'formB-0':{text:'Nose'},'formB-1':{text:'Old nose'},
      'falke-1':{text:'Earlier light'},'falke-0-3':{livery:3,text:'Stripe'}},
  };
  const data=new Map([['apex-showroom-review-v8',JSON.stringify(stored)]]);
  const original=globalThis.localStorage;
  globalThis.localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  t.after(()=>{ if(original) globalThis.localStorage=original; else delete globalThis.localStorage; });
  const review=readReview();
  assert.deepEqual(review.notes,[note]);
  assert.deepEqual(review.drafts,{[draftId('formB')]:{text:'Nose'},[draftId('falke',3)]:{livery:3,text:'Stripe'}});
  writeReview(review);
  assert.deepEqual(readReview(),review);
  const {summary,json}=report(review);
  assert.doesNotMatch(summary,/Retired car|Old nose|Earlier light/);
  assert.deepEqual(json.previousRound.notes,stored.notes);
  assert.deepEqual(json.previousRound.drafts,stored.drafts);
});
