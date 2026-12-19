'use strict';
const assert=require('node:assert/strict');
const {solve}=require('./solver');
const {run}=require('./supervised');
const G=require('../../nesting-lab/geometry');
const fixtures=require('../../nesting-lab/test-fixtures');
const input=fixtures.find(f=>f.id==='02-concave').input;
(async()=>{
  const options={mode:'nfp-portfolio',timeMs:5000};
  const checkpoints=[];
  const r=solve(input,options,x=>checkpoints.push(structuredClone(x)));
  const report=G.validate(input,r.output);
  assert(report.valid);
  assert.equal(report.n,r.metrics.final.sets);
  assert(G.validate(input,r.phase1Output).valid);
  assert.equal(r.metrics.options.mode,options.mode);
  const p=r.metrics.portfolio;
  assert.equal(p.attempts[0].name,'greedy');
  assert.equal(report.n,Math.max(...p.attempts.map(x=>x.sets)));
  assert(p.attempts.every(x=>x.cellTrials.length>0&&x.cellTrials.every(t=>typeof t.complete==='boolean')));
  for(let i=0;i<checkpoints.length;i++){
    assert(G.validate(input,checkpoints[i].output).valid);
    assert.equal(checkpoints[i].metrics.options.mode,options.mode);
    if(i)assert(checkpoints[i].metrics.final.sets>checkpoints[i-1].metrics.final.sets);
  }
  assert.equal(checkpoints.at(-1).metrics.final.sets,report.n);
  const empty=solve({L:10,W:10,pieces:[{id:'C',quantity:1,radius:6}]},options);
  assert.equal(empty.metrics.final.sets,0);
  assert(G.validate({L:10,W:10,pieces:[{id:'C',quantity:1,radius:6}]},empty.output).valid);
  const timeout=await run(input,{mode:'nfp-portfolio',timeMs:10});
  assert(G.validate(input,timeout.output).valid);
  assert.equal(timeout.metrics.options.mode,'nfp-portfolio');
  console.log('PASS portfolio selection, valid increasing checkpoints, diagnostics and timeout fallback');
})().catch(e=>{console.error(e);process.exitCode=1});
