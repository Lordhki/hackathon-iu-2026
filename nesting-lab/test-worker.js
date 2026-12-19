'use strict';
// Exercise the browser factory path and actual worker message protocol in Node.
// Does not depend on a browser binary or a DOM package.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {Worker}=require('node:worker_threads');
const nodeSolver=require('../experiments/periodic-boundary/solver');
const G=require('./geometry');
const {workerSource}=require('./solver-worker');
const context=vm.createContext({});
for(const path of [__dirname+'/geometry.js',__dirname+'/../experiments/periodic-boundary/vendor/clipper.js',__dirname+'/../experiments/periodic-boundary/nfp.js',__dirname+'/../experiments/periodic-boundary/solver.js'])
  vm.runInContext(fs.readFileSync(path,'utf8'),context,{filename:path});
assert.equal(typeof context.NestingGeometryFactory,'function');
assert.equal(typeof context.NestingSolverFactory,'function');
const script=workerSource(context.NestingGeometryFactory,context.NestingSolverFactory,context.NestingNfpFactory,context.ClipperFactory);
function run(input,options){
  const bootstrap=`const {parentPort}=require('node:worker_threads');
const self={postMessage:msg=>parentPort.postMessage(msg)};
${script}
parentPort.on('message',data=>self.onmessage({data}));`;
  const worker=new Worker(bootstrap,{eval:true});
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{worker.terminate();reject(Error('Worker timed out'));},10000);
    const finish=(cb,value)=>{clearTimeout(timer);worker.terminate();cb(value);};
    worker.once('message',data=>finish(resolve,data));
    worker.once('error',error=>finish(reject,error));
    worker.postMessage({input,options});
  });
}
(async()=>{
  const input=require('./test-fixtures').find(f=>f.id==='02-concave').input;
  const options={timeMs:5000,angleStep:90,maxLayers:2,maxReleaseFraction:.5};
  for(const mode of ['baseline-global','nfp','nfp-global','nfp-portfolio','nfp-beam','nfp-portfolio-beam','nfp-beam-rotation','nfp-portfolio-rotation']){
    const o={...options,mode},a=await run(input,o);
    assert(a.ok,a.error);assert.deepEqual(a.result.output,nodeSolver.solve(input,o).output);
    assert(G.validate(input,a.result.output).valid);
  }
  console.log('PASS global and NFP modes match offline Worker');
  const actual=await run(input,options),expected=nodeSolver.solve(input,options);
  assert(actual.ok,actual.error);
  assert.deepEqual(actual.result.output,expected.output);
  assert.deepEqual(actual.result.phase1Output,expected.phase1Output);
  assert.equal(actual.result.metrics.final.sets,7);
  assert.equal(actual.result.metrics.phase1.sets,5);
  assert(G.validate(input,actual.result.output).valid);
  assert(G.validate(input,actual.result.phase1Output).valid);
  console.log('PASS browser factories + worker protocol reproduce CLI layouts');
  const invalid=await run({L:0,W:0,pieces:[]},options);
  assert.equal(invalid.ok,false);assert.equal(typeof invalid.error,'string');
  console.log('PASS malformed input returns worker error');
  const fixed=await run(input,{...options,maxLayers:0});
  assert(fixed.ok);assert.equal(fixed.result.metrics.phase2.iterations.length,1);
  assert.equal(fixed.result.metrics.final.sets,5);
  console.log('PASS worker solver options are applied');
})().catch(error=>{console.error(error);process.exitCode=1;});
