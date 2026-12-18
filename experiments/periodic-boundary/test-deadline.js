'use strict';
const assert=require('node:assert/strict');
const {supervise}=require('../../nesting-lab/solver-worker');
const {prepare,solve}=require('./solver');
const {run}=require('./supervised');
const G=require('../../nesting-lab/geometry');
const input=require('../../nesting-lab/test-fixtures').find(f=>f.id==='02-concave').input;
(async()=>{
 const saved=solve(input);
 for(const received of [false,true]){
   const prepared=prepare(input,{timeMs:40});
   const worker={postMessage(){if(received)this.onmessage({data:{checkpoint:true,result:saved}});}};
   const reply=await new Promise(done=>supervise(worker,prepared,performance.now(),done));
   assert(reply.ok);assert.equal(reply.result.metrics.phase2.stopReason,'watchdog');
   assert.equal(G.validate(input,reply.result.output).n,received?7:0);
 }
 const r=await run(input,{mode:'nfp-global',timeMs:10});
 assert(G.validate(input,r.output).valid);
 assert.equal(r.metrics.phase2.stopReason,'watchdog');
 console.log('PASS interrupted Worker returns empty or last validated complete checkpoint');
})().catch(e=>{console.error(e);process.exitCode=1;});
