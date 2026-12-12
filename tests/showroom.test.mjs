import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as nodeModule from 'node:module';
import { defaultDesign } from '../src/render/designs/catalog.js';
import { STUDIES, validStudy, PICK_KEY, readPicks, revision } from '../src/render/designs/studies/catalog.js';
import { readReview, writeReview, report } from '../showroom/review.js';
import { carParams } from '../src/sim/vehicles.js';

test('the 3D showroom and its cockpit scenery load with the page import map', {
  skip: !nodeModule.registerHooks && 'Import map resolution needs Node 22.15 or newer',
}, async t => {
  const page = new URL('../showroom/index.html', import.meta.url);
  const html = readFileSync(page, 'utf8');
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  const hooks = nodeModule.registerHooks({
    resolve(specifier, context, next) {
      const key = Object.keys(imports).find(k => k === specifier || (k.endsWith('/') && specifier.startsWith(k)));
      if (!key) return next(specifier, context);
      return { shortCircuit: true, url: new URL(imports[key] + specifier.slice(key.length), page).href };
    },
  });
  t.after(() => hooks.deregister());
  const { Studio, views } = await import('../showroom/studio.js');
  assert.equal(typeof Studio, 'function');
  assert.ok(views.cockpit && views.pod && views.bottom[1] < -89);
  assert.ok(views.quarter[0] < -90 && views.quarter[0] > -180);
  const { buildDesign, distantDesign } = await import('../src/render/designs/index.js');
  const { skin } = await import('../src/render/designs/studies/skin.js');
  assert.throws(() => buildDesign('f1',0,{study:true}), RangeError);

  for(const [id,car] of Object.entries(STUDIES)) await t.test(car.name+' has four separate bodies and an independent race default', () => {
    const {a,b}=carParams(id);
    const approved=buildDesign(id,defaultDesign[id],{low:true});
    const raceShell=distantDesign(approved.userData).children[0].geometry;
    const shapes=new Set();
    try {
      for (const variant of car.options.keys()) {
        const shell=skin({id,a,b,variant});
        for(const x of [a,-b]) {
          assert.ok(shell.edge(x)>.703, 'fender must clear the wheel well');
          assert.ok(shell.width(0)>.91*shell.width(x), 'pinched waist');
        }
        for(let j=0;j<=100;j++) {
          const z=shell.opening*j/100;
          assert.ok(shell.chin(z)<=shell.mouth(z)+1e-8);
          assert.ok(shell.mouth(z)<shell.deck(shell.nose,z)[1], 'opening above the hood');
          assert.ok(shell.exit(z)<shell.deck(shell.tail,z)[1]);
        }
        assert.ok(Math.abs(shell.chin(shell.opening)-shell.mouth(shell.opening))<1e-8);
        if(id==='porsche') {
          assert.ok(shell.back(.86,.65)[0]>shell.back(0,.65)[0]+.15, 'square tail');
          assert.ok(shell.exit(0)>shell.exit(.8)+.2, 'insufficient diffuser space');
          assert.ok(shell.deck(a,.72)[1]>shell.deck(a+.344,.72)[1]);
        }
        const car=buildDesign(id,variant,{study:true,low:true});
        const data=car.userData;
        try {
          assert.equal(data.wheels.length,4);
          assert.ok(data.rearLight);
          assert.equal(data.mirrors.length,2);
          assert.equal(data.design,variant);
          for (const anchor of [data.eye,data.pod,data.lampAt]) {
            assert.equal(anchor.length,3);
            assert.ok(anchor.every(Number.isFinite));
          }
          car.traverse(o=>{
            if(!o.geometry) return;
            const {position,normal}=o.geometry.attributes;
            assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite),car.name);
          });
          const geometry=distantDesign(data).children[0].geometry;
          assert.notEqual(geometry,raceShell);
          shapes.add(createHash('sha256').update(geometry.attributes.position.array).digest('hex'));
        } finally { data.dispose(); }
      }
      assert.equal(shapes.size,4);
      assert.equal(distantDesign(approved.userData).children[0].geometry,raceShell);
      assert.equal(approved.userData.design,3);
    } finally { approved.userData.dispose(); }
  });
});

test('Round 6 has only Porsche and Aston Martin and eight distinct rendered cards', () => {
  assert.equal(revision,6);
  assert.deepEqual(Object.keys(STUDIES),['porsche','aston']);
  assert.ok(!validStudy('f1',0) && !validStudy('constructor',0));
  const renders=new Set();
  const dir=new URL('../showroom/previews/',import.meta.url);
  assert.equal(readdirSync(dir).filter(file=>file.endsWith('.webp')).length,8);
  for(const [id,{options}] of Object.entries(STUDIES)) {
    assert.deepEqual(options.map(([name])=>name),['Candidate 1','Candidate 2','Candidate 3','Candidate 4']);
    for (const i of options.keys()) {
      assert.ok(validStudy(id,i));
      const image=readFileSync(new URL(id+'-'+(i+1)+'.webp',dir));
      assert.equal(image.toString('ascii',8,12),'WEBP');
      renders.add(createHash('sha256').update(image).digest('hex'));
    }
    assert.ok(!validStudy(id,4) && !validStudy(id,-1) && !validStudy(id,'1'));
  }
  assert.equal(renders.size,8);
});

test('old choices and pins remain archived while new feedback and trial models round trip independently', t => {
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
  const previous={'porsche':3,'aston':3,'ferrari':1,'mclaren':2};
  const oldPin={car:'porsche',index:3,type:'Change',part:'Rear end',text:'Revise',pin:[-2,.65,.4]};
  data.set('apex-showroom-picks-v1','{"f1":0}');
  data.set('apex-showroom-picks-v2',JSON.stringify(previous));
  data.set('apex-showroom-review-v2',JSON.stringify({notes:[oldPin],favorites:previous}));
  const review=readReview();
  assert.deepEqual(review,{favorites:{},picks:{},notes:[],drafts:{}});
  const clean=report(review).json;
  assert.equal(clean.revision,6);
  assert.deepEqual(clean.previousRound.notes,[oldPin]);
  assert.deepEqual(clean.previousRound.previousRound.picks,{f1:0});
  for(const car of clean.cars) {
    assert.deepEqual(car.approved,{revision:5,index:3});
    assert.ok(car.designs.every(d=>!d.inGame));
  }
  review.favorites.porsche=2;
  review.picks.porsche=0;
  review.picks.aston=3;
  const note={car:'porsche',index:2,type:'Like',part:'Taillights',text:'Keep this lens',
    pin:[-2,.71,.63],camera:{view:'quarter',yaw:-141,lift:10,zoom:1.24,pan:[0,0]}};
  review.notes.push(note);
  review.drafts['aston-3']={part:'Headlights',text:'Narrow the lens'};
  assert.equal(writeReview(review),true);
  assert.deepEqual(readReview(),review);
  const {summary,json}=report(readReview());
  const [porsche,aston]=json.cars;
  assert.equal(porsche.designs[2].favorite,true);
  assert.equal(porsche.designs[2].inGame,false);
  assert.deepEqual(porsche.designs[2].comments,[note]);
  assert.equal(porsche.designs[0].inGame,true);
  assert.equal(aston.designs[3].inGame,true);
  assert.deepEqual(aston.designs[3].draft,review.drafts['aston-3']);
  assert.match(summary,/Keep this lens/);
  assert.match(summary,/pin -2, 0.71, 0.63/);
  assert.match(summary,/quarter/);
  assert.deepEqual(JSON.parse(data.get('apex-showroom-picks-v2')),previous);
  delete review.picks.porsche;
  assert.equal(writeReview(review),true);
  assert.deepEqual(readPicks(),{aston:3});
  data.set(PICK_KEY,'{"f1":0,"porsche":5,"mclaren":2,"aston":2}');
  assert.deepEqual(readPicks(),{aston:2});
  data.set(PICK_KEY,'{');
  assert.deepEqual(readPicks(),{});
  assert.deepEqual(readReview().notes,[note]);
});
