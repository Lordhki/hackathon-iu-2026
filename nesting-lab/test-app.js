'use strict';
// DOM contract smoke test; actual rendering remains a manual browser check.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {solve}=require('../experiments/periodic-boundary/solver');
class Element {
  constructor(){this.children=[];this.attrs=new Map();this.style={};this.value='';this.hidden=false;this.disabled=false;this.textContent='';}
  replaceChildren(...children){this.children=children;}
  append(...children){this.children.push(...children);}
  setAttribute(k,v){this.attrs.set(k,String(v));}
  getAttribute(k){return this.attrs.get(k)??null;}
  addEventListener(){}
  checkValidity(){return true;}
  click(){this.onclick?.();}
}
const ids=new Map();
const html=fs.readFileSync(__dirname+'/index.html','utf8');
for(const match of html.matchAll(/\bid="([^"]+)"/g))ids.set(match[1],new Element());
const $=id=>{assert(ids.has(id),'missing HTML id: '+id);return ids.get(id);};
for(const [id,v] of Object.entries({solverTime:'5',solverAngle:'90',solverLayers:'2',solverRelease:'50'}))$(id).value=v;
const jobs=[];
const context=vm.createContext({
  console,performance,structuredClone,setInterval,clearInterval,setTimeout,requestAnimationFrame:()=>1,
  confirm:()=>true,Option:class extends Element{constructor(text,value){super();this.textContent=text;this.value=value;}},
  document:{getElementById:$,createElement:()=>new Element(),createElementNS:()=>new Element(),createTextNode:s=>s},
  NestingWorker:{createWorker(){const job={worker:{postMessage(data){job.data=structuredClone(data);}},close(){job.closed=true;}};jobs.push(job);return job;}}
});
for(const f of ['geometry.js','fixtures.js','app.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+f,'utf8'),context,{filename:f});
(async()=>{
  const input=require('./datasets/02-concave.input.json');
  await $('inputFile').onchange({target:{files:[{name:'concave.json',text:async()=>JSON.stringify(input)}]}});
  assert.equal($('count').textContent,0);
  $('runSolver').click();
  const job=jobs.at(-1);
  assert($('runSolver').disabled);assert(!$('cancelSolver').disabled);
  assert.deepEqual(job.data.input,input);
  const result=solve(job.data.input,job.data.options);
  job.worker.onmessage({data:{ok:true,result}});
  assert(job.closed);assert.equal($('count').textContent,7);
  assert.equal($('showFinal').getAttribute('aria-pressed'),'true');
  assert(!$('solverResults').hidden);
  assert.equal($('solverIterations').children.length,result.metrics.phase2.iterations.length);
  $('showPhase1').click();assert.equal($('count').textContent,5);
  $('showFinal').click();assert.equal($('count').textContent,7);
  console.log('PASS import JSON, run, phase switching, iteration log');
  $('runSolver').click();
  const cancelled=jobs.at(-1);
  $('cancelSolver').click();assert(cancelled.closed);
  cancelled.worker.onmessage({data:{ok:true,result}});
  assert($('solverStatus').textContent.includes('Đã dừng'));
  assert.equal($('count').textContent,7);
  console.log('PASS cancellation retains output and rejects stale reply');
  $('runSolver').click();
  const stale=jobs.at(-1);
  await $('inputFile').onchange({target:{files:[{name:'new.json',text:async()=>JSON.stringify(input)}]}});
  stale.worker.onmessage({data:{ok:true,result}});
  assert(stale.closed);
  assert($('solverResults').hidden);assert.equal($('count').textContent,0);
  console.log('PASS importing input resets solver state');
  $('runSolver').click();
  const failed=jobs.at(-1);
  failed.worker.onmessage({data:{ok:false,error:'test error'}});
  assert(failed.closed);assert(!$('runSolver').disabled);assert($('solverStatus').textContent.includes('test error'));
  console.log('PASS worker errors restore controls');
})().catch(error=>{console.error(error);process.exitCode=1;});
