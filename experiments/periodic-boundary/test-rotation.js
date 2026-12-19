'use strict';
const assert=require('node:assert/strict');
const {solve}=require('./solver');
const {run}=require('./supervised');
const G=require('../../nesting-lab/geometry');
// A 100 x 10 rectangle expressed at atan2(3,4). Neither 0 nor 90 degrees
// fits in the narrow sheet, but long-edge alignment yields two complete sets.
const input={L:105,W:25,pieces:[{id:'strip',quantity:1,vertices:[[6,0],[86,60],[80,68],[0,8]]}]};
(async()=>{
  const baseline=solve(input,{timeMs:5000,mode:'nfp-beam'});
  assert.equal(baseline.metrics.final.sets,0);
  for(const mode of ['nfp-beam-rotation','nfp-portfolio-rotation']){
    const r=solve(input,{mode,timeMs:5000});
    assert(G.validate(input,r.output).valid);
    assert(G.validate(input,r.phase1Output).valid);
    assert.equal(r.metrics.final.sets,2);
    assert(r.metrics.rotation.extraInCell>0);
    assert(r.metrics.rotation.types[0].extra.length<=4);
    assert(r.metrics.rotation.types[0].extra.some(a=>Math.abs(a-323.130102)<1e-5));
  }
  const mixed={L:200,W:150,pieces:[{id:'square',quantity:1,vertices:[[0,0],[40,0],[40,40],[0,40]]},{id:'circle',quantity:1,radius:10}]};
  const r=solve(mixed,{mode:'nfp-beam-rotation',rotationLimit:8});
  assert(G.validate(mixed,r.output).valid);
  assert(r.metrics.rotation.types.every(t=>t.extra.length===0));
  for(const rotationLimit of [0,9,1.5])assert.throws(()=>solve(input,{mode:'nfp-beam-rotation',rotationLimit}));
  const tiny=await run(input,{mode:'nfp-portfolio-rotation',timeMs:10});
  assert(G.validate(input,tiny.output).valid);
  console.log('PASS long-edge alignment, complete sets, cardinal polygons, circles, limits, deadline');
})().catch(e=>{console.error(e);process.exitCode=1;});
