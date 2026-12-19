'use strict';
const assert=require('node:assert/strict'),G=require('../../nesting-lab/geometry');
const {solve}=require('./solver'),{run}=require('./supervised');
const input={L:150,W:100,pieces:[
  {id:'a',quantity:2,vertices:[[0,0],[55,0],[55,30],[0,30]]},
  {id:'b',quantity:1,vertices:[[0,0],[95,0],[95,8],[0,8]]},
  {id:'c',quantity:1,vertices:[[0,0],[45,0],[45,45],[0,45]]},
]};
(async()=>{
  const orders=['area','span','bbox','minor','void','interleave'];
  for(const pieceOrder of orders){
    const r=solve(input,{mode:'baseline',pieceOrder,timeMs:5000});
    assert(G.validate(input,r.output).valid);
    assert(G.validate(input,r.phase1Output).valid);
    assert.deepEqual([...r.metrics.placementOrder.cell].sort(),['a','a','b','c']);
    assert.deepEqual(r.metrics.placementOrder.cell,r.metrics.placementOrder.repair);
  }
  assert.throws(()=>solve(input,{pieceOrder:'unknown'}));
  const r=solve(input,{mode:'baseline',pieceOrder:'span'});
  assert.equal(r.metrics.placementOrder.cell[0],'b');
  const inter=solve(input,{mode:'baseline',pieceOrder:'interleave'});
  assert.deepEqual(inter.metrics.placementOrder.cell,['c','a','b','a']);
  // Regression from a real checker sample: ordering alone can recover a
  // complete set, without changing collision logic or the candidate cap.
  const garment=require('../../nesting-lab/datasets/11-IU-test05.json');
  const recovered=solve(garment,{mode:'baseline',pieceOrder:'interleave',timeMs:5000});
  assert(G.validate(garment,recovered.output).valid);
  assert(recovered.metrics.final.sets>=1);
  const impossible={L:26,W:20,pieces:[{id:'x',quantity:2,radius:9}]};
  const f=solve(impossible,{mode:'baseline'});
  assert.equal(f.metrics.final.sets,0);
  assert(f.metrics.cellTrials.some(t=>!t.complete&&Number.isInteger(t.failure.depth)));
  assert(f.metrics.phase2.iterations.some(t=>t.failedSet&&t.failedSet.depth===1));
  const tooLarge={L:20,W:20,pieces:[{id:'x',quantity:1,vertices:[[0,0],[30,0],[30,25],[0,25]]}]};
  const g=solve(tooLarge,{mode:'baseline'});
  assert(g.metrics.cellTrials.some(t=>!t.complete&&t.failure.reason==='no_orientation_fits'));
  const p=solve(input,{mode:'nfp-portfolio-order',timeMs:5000});
  assert(G.validate(input,p.output).valid);
  assert.equal(p.metrics.final.sets,Math.max(...p.metrics.portfolio.attempts.map(a=>a.sets)));
  const signatures=p.metrics.portfolio.attempts.filter(a=>a.name.startsWith('greedy')).map(a=>JSON.stringify(a.placementOrder.repair));
  assert.equal(signatures.length,new Set(signatures).size);
  const tiny=await run(input,{mode:'nfp-portfolio-order',timeMs:10});
  assert(G.validate(input,tiny.output).valid);
  console.log('PASS order coverage, multiplicity, diagnostics, distinct variants and timeout');
})().catch(e=>{console.error(e);process.exitCode=1});
