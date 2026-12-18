'use strict';
const assert=require('node:assert/strict');
const {solve,insideArea}=require('./solver');
const G=require('../../nesting-lab/geometry');
const legacy=require('../../nesting-lab/test-fixtures');
const fixture=id=>legacy.find(f=>f.id===id).input;
let count=0;
function test(name,fn){fn();console.log('PASS',name);count++;}
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('clipped circle quarter and half',()=>{
  near(insideArea({center:[0,0],radius:10},10,10),25*Math.PI);
  near(insideArea({center:[10,10],radius:10},10,20),50*Math.PI);
});
test('clipped concave polygon',()=>{
  const p={vertices:[[0,0],[10,0],[10,2],[2,2],[2,10],[0,10]]};
  near(insideArea(p,5,5),16);
});
test('clipping across disconnected arms',()=>{
  const p={vertices:[[0,0],[2,0],[2,8],[8,8],[8,0],[10,0],[10,10],[0,10]]};
  near(insideArea(p,10,5),20);
});
test('all legacy and current fixture inputs produce complete valid sets',()=>{
  const files=require('../../nesting-lab/datasets/manifest.json').map(m=>m.file||m.id+'.input.json');
  const cases=[...legacy.map(f=>({id:f.id,input:f.input})),...files.map(f=>({id:f,input:require('../../nesting-lab/datasets/'+f)}))];
  for(const {id:f,input} of cases){
    const r=solve(input,{timeMs:2000});
    const a=G.validate(input,r.phase1Output),b=G.validate(input,r.output);
    assert(a.valid,f+' phase1');assert(b.valid,f+' final');
    assert(b.n>=a.n);assert(b.n<=b.upperBound);
    assert.equal(b.n,r.metrics.final.sets);
    for(const it of r.metrics.phase2.iterations){
      assert(it.releasedSets<=Math.floor(a.n/2));
      assert(it.incumbentSets>=a.n);
    }
  }
});
test('adaptive repair improves concave fixture beyond layer zero',()=>{
  const input=fixture('02-concave');
  const r=solve(input,{timeMs:3000});
  const zero=solve(input,{timeMs:3000,maxLayers:0});
  assert(r.metrics.final.sets>zero.metrics.final.sets);
  assert(r.metrics.phase2.iterations.some(it=>it.releasedSets>0&&it.improved));
  assert(G.validate(input,r.output).valid);
});
test('phase 2 disabled expansion via release cap',()=>{
  const r=solve(fixture('02-concave'),{timeMs:2000,maxReleaseFraction:0});
  assert.equal(r.metrics.phase2.iterations.length,1);
  assert.equal(r.metrics.phase2.stopReason,'release_cap');
});
test('no fitting shape and valid empty solution',()=>{
  const input={L:100,W:100,pieces:[{id:'C',quantity:1,radius:60}]};
  const r=solve(input,{timeMs:1000});
  assert.equal(r.metrics.final.sets,0);assert(G.validate(input,r.output).valid);
});
test('area upper bound can stop search',()=>{
  const input={L:10,W:10,pieces:[{id:'P',quantity:1,vertices:[[0,0],[10,0],[10,10],[0,10]]}]};
  const r=solve(input,{timeMs:1000});
  assert.equal(r.metrics.final.sets,1);assert.equal(r.metrics.phase2.stopReason,'area_bound');
});
test('failed partial set is never exported',()=>{
  const input={L:10,W:10,pieces:[{id:'a',quantity:2,radius:4}]};
  const r=solve(input,{timeMs:1000});
  assert.equal(r.output.placements.length,0);assert(G.validate(input,r.output).valid);
});
test('invalid input and options rejected',()=>{
  assert.throws(()=>solve({L:0,W:0,pieces:[]}));
  assert.throws(()=>solve(fixture('08-circles'),{angleStep:0}));
});
test('tiny budget returns retained valid solution',()=>{
  const input=fixture('01-rectangles');
  const r=solve(input,{timeMs:1});
  assert(G.validate(input,r.output).valid);
});
test('IU baseline placement round trip',()=>{
 const {pieces}=require('../../nesting-lab/datasets/07-IU-test01.json');
 const output=JSON.parse(JSON.stringify(solve({pieces}).output));
 assert.deepEqual(output.placements,require('./evidence/07-original.json').placements);
 const report=G.validate({pieces},output);
 assert(report.valid);assert.equal(report.n,19);assert.equal(report.waste,3763315);
});
test('global inserts into internal gaps without moving retained sets',()=>{
 const i=fixture('02-concave'),a=solve(i),b=solve(i,{mode:'baseline-global',globalFraction:.25});
 assert.deepEqual(b.output.placements.slice(0,a.output.placements.length),a.output.placements);
 assert.equal(b.metrics.insertion.before,7);
 assert.equal(b.metrics.insertion.after,8);
 assert(G.validate(i,b.output).valid);
 assert.throws(()=>solve(i,{globalFraction:1}));
 assert.throws(()=>solve(i,{mode:'other'}));
});
console.log(count+' solver tests passed');
