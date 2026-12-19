'use strict';
const assert=require('node:assert/strict');
const {solve}=require('./solver');
const {run}=require('./supervised');
const G=require('../../nesting-lab/geometry');
const fixture=require('../../nesting-lab/test-fixtures').find(f=>f.id==='02-concave').input;
(async()=>{
  for(const k of [1,2,4,8]){
    const r=solve(fixture,{mode:'nfp-beam',beamWidth:k,timeMs:5000});
    assert(G.validate(fixture,r.output).valid);
    assert(G.validate(fixture,r.phase1Output).valid);
    assert.equal(r.metrics.options.beamWidth,k);
    const trials=r.metrics.cellTrials;
    assert(trials.length);
    for(const t of trials){
      assert(t.beam.maxFrontier<=k);
      assert(t.beam.children<=t.beam.expanded*k);
      assert(t.beam.depth<=fixture.pieces.reduce((n,p)=>n+p.quantity,0));
    }
    if(k>1)assert(trials.some(t=>t.beam.maxFrontier>1),'beam must retain alternative states');
  }
  for(const k of [0,9,1.5])assert.throws(()=>solve(fixture,{mode:'nfp-beam',beamWidth:k}));
  const impossible={L:10,W:10,pieces:[{id:'c',quantity:2,radius:4}]};
  assert.equal(solve(impossible,{mode:'nfp-beam'}).output.placements.length,0);
  const r=solve(fixture,{mode:'nfp-portfolio-beam',timeMs:5000});
  assert(G.validate(fixture,r.output).valid);
  assert(r.metrics.portfolio.attempts.some(a=>a.name.startsWith('nfp-beam-')));
  assert.equal(r.metrics.final.sets,Math.max(...r.metrics.portfolio.attempts.map(t=>t.sets)));
  const tiny=await run(fixture,{mode:'nfp-portfolio-beam',timeMs:10});
  assert(G.validate(fixture,tiny.output).valid);
  console.log('PASS bounded beam, alternative states, complete sets, portfolio and deadline safety');
})().catch(e=>{console.error(e);process.exitCode=1});
