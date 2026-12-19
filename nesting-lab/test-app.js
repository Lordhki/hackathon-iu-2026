'use strict';
// DOM contract smoke test; actual rendering remains a manual browser check.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {solve}=require('../experiments/periodic-boundary/solver');
class Element {
  constructor(){this.children=[];this.attrs=new Map();this.style={};this.value='';this.hidden=false;this.disabled=false;this.textContent='';this.listeners=new Map();}
  replaceChildren(...children){this.children=children;}
  append(...children){this.children.push(...children);}
  setAttribute(k,v){this.attrs.set(k,String(v));}
  getAttribute(k){return this.attrs.get(k)??null;}
  addEventListener(name,handler){this.listeners.set(name,handler);}
  fire(name,e){this.listeners.get(name)?.(e);}
  createSVGPoint(){return {x:0,y:0,matrixTransform(){return {x:this.x,y:this.y}}}}
  getScreenCTM(){return {a:1,inverse(){return this}}}
  setPointerCapture(){}
  checkValidity(){return true;}
  getBoundingClientRect(){return {width:224,height:150}}
  focus(){}
  select(){}
  contains(target){return this===target||this.children.some(c=>c.contains?.(target))}
  click(){this.onclick?.();}
}
const ids=new Map();
const html=fs.readFileSync(__dirname+'/index.html','utf8');
for(const match of html.matchAll(/\bid="([^"]+)"/g))ids.set(match[1],new Element());
const $=id=>{assert(ids.has(id),'missing HTML id: '+id);return ids.get(id);};
for(const [id,v] of Object.entries({solverTime:'5',solverAngle:'90',solverLayers:'2',solverRelease:'50'}))$(id).value=v;
const jobs=[],docEvents=new Map(),winEvents=new Map();
const context=vm.createContext({
  console,performance,structuredClone,setInterval,clearInterval,setTimeout,requestAnimationFrame:()=>1,
  confirm:()=>true,Option:class extends Element{constructor(text,value){super();this.textContent=text;this.value=value;}},
  document:{getElementById:$,createElement:()=>new Element(),createElementNS:()=>new Element(),createTextNode:s=>s,addEventListener(name,handler){docEvents.set(name,handler)}},
  window:{innerWidth:800,innerHeight:600,addEventListener(name,handler){winEvents.set(name,handler)}},
  NestingWorker:{prepare:require('../experiments/periodic-boundary/solver').prepare,supervise:require('./solver-worker').supervise,createWorker(){const job={worker:{postMessage(data){job.data=structuredClone(data);}},close(){job.closed=true;}};jobs.push(job);return job;}}
});
for(const f of ['geometry.js','fixtures.js','app.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+f,'utf8'),context,{filename:f});
(async()=>{
  const boundary=()=>$('canvas').children.find(e=>e.getAttribute('id')==='phase1Boundary');
  assert.equal(boundary(),undefined);assert($('phase1BoundaryLegend').hidden);
  const manifest=require('./datasets/manifest.json');
  assert.equal($('fixture').children.length,manifest.length);
  for(let i=0;i<manifest.length;i++){
    $('fixture').value=String(i);$('fixture').onchange();
    const current=vm.runInContext('JSON.stringify(input)',context);
    assert.deepEqual(JSON.parse(current),require('./datasets/'+(manifest[i].file||manifest[i].id+'.input.json')));
    assert.equal($('count').textContent,0);
  }
  console.log('PASS all current datasets load from offline dropdown');
  const input=require('./test-fixtures').find(f=>f.id==='02-concave').input;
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
  const [X,Y]=result.metrics.phase1.rectangle;
  function checkBoundary(){
    const layer=boundary();assert(layer);assert.equal(layer.children.length,2);
    assert(!$('phase1BoundaryLegend').hidden);
    assert.equal(layer.getAttribute('pointer-events'),'none');
    const [vertical,horizontal]=layer.children;
    const lineCoords=line=>['x1','y1','x2','y2'].map(k=>Number(line.getAttribute(k)));
    assert.deepEqual(lineCoords(vertical),[X,0,X,input.W]);
    assert.deepEqual(lineCoords(horizontal),[0,input.W-Y,input.L,input.W-Y]);
    for(const line of layer.children){assert.equal(line.getAttribute('stroke'),'#ff5555');assert.equal(line.getAttribute('stroke-dasharray'),'2 6');assert.equal(line.getAttribute('pointer-events'),'none');}
  }
  checkBoundary();
  $('showPhase1').click();assert.equal($('count').textContent,5);checkBoundary();
  $('showFinal').click();assert.equal($('count').textContent,7);checkBoundary();
  $('zoomIn').click();checkBoundary();$('fitView').click();
  console.log('PASS fixed phase-1 dotted boundary in both snapshots and after zoom');
  console.log('PASS import JSON, run, phase switching, iteration log');
  assert.equal(job.data.options.mode,'baseline');
  for(const mode of ['baseline','baseline-global','nfp','nfp-global','nfp-portfolio','nfp-beam','nfp-portfolio-beam','nfp-beam-rotation','nfp-portfolio-rotation'])assert(html.includes('value="'+mode+'"'));
  $('solverMode').value='nfp-global';
  $('runSolver').click();
  const cancelled=jobs.at(-1);
  assert.equal(cancelled.data.options.mode,'nfp-global');
  assert($('solverMode').disabled);
  $('solverMode').value='baseline';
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
  assert.equal(boundary(),undefined);assert($('phase1BoundaryLegend').hidden);
  console.log('PASS importing input resets solver state');
  $('runSolver').click();
  const failed=jobs.at(-1);
  failed.worker.onmessage({data:{ok:false,error:'test error'}});
  assert(failed.closed);assert(!$('runSolver').disabled);assert($('solverStatus').textContent.includes('test error'));
  console.log('PASS worker errors restore controls');
  // Select polygon and rotate it by dragging the visible SVG handle.
  await $('outputFile').onchange({target:{files:[{name:'result.json',text:async()=>JSON.stringify(result.output)}]}});
  const canvas=$('canvas');
  const get=source=>vm.runInContext(source,context);
  const event=(target,x,y)=>({target,clientX:x,clientY:y,button:0,pointerId:1});
  function descendants(node){return [node,...node.children.flatMap(descendants)]}
  const findAttr=(key,value)=>descendants(canvas).find(node=>node.getAttribute(key)===String(value));
  const geometry=require('./geometry');
  const isolated={placements:[{piece_id:'L',set_id:1,vertices:geometry.transform(input.pieces.find(p=>p.id==='L').vertices,0,[2000,750])},{piece_id:'C',set_id:1,center:[5000,1000]}]};
  await $('outputFile').onchange({target:{files:[{name:'isolated.json',text:async()=>JSON.stringify(isolated)}]}});
  const original=structuredClone(get('output.placements[0]'));
  canvas.fire('pointerdown',event(findAttr('data-i',0),100,1400));
  canvas.fire('pointerup',{});
  const handle=findAttr('data-rotate',0);
  assert(handle,'selected polygon must have rotate handle');
  const x=Number(handle.getAttribute('cx')),y=Number(handle.getAttribute('cy'));
  const pivot=get('G.mean(output.placements[0].vertices)');
  const px=pivot[0],py=input.W-pivot[1];
  canvas.fire('pointerdown',event(handle,x,y));
  canvas.fire('pointermove',event(handle,px+(y-py),py-(x-px)));
  canvas.fire('pointerup',{});
  const actual=structuredClone(get('output.placements[0]'));
  const fit=geometry.fit(original.vertices,actual.vertices);
  assert(Math.abs(fit.angle-Math.PI/2)<1e-9);
  assert(fit.error<1e-6);
  assert(geometry.mean(actual.vertices).every((v,i)=>Math.abs(v-pivot[i])<1e-6));
  assert.equal($('showFinal').getAttribute('aria-pressed'),'false');
  console.log('PASS direct 90-degree handle rotation preserves shape and center');
  await $('outputFile').onchange({target:{files:[{name:'result.json',text:async()=>JSON.stringify(result.output)}]}});
  canvas.fire('pointerdown',event(findAttr('data-i',1),450,1000));
  canvas.fire('pointerup',{});
  assert(!findAttr('data-rotate',1),'circle must not have rotate handle');
  const length=get('output.placements.length');
  $('delete').click();assert.equal(get('output.placements.length'),length-1);
  assert($('delete').disabled);
  console.log('PASS circle has no handle; deletion remains available');
  // Right-click a piece without a prior selection, change the set in place.
  const contextClick=i=>{let prevented=false;canvas.fire('contextmenu',{target:findAttr('data-i',i),clientX:790,clientY:590,preventDefault(){prevented=true;}});assert(prevented)};
  contextClick(0);
  assert.equal(get('selected'),0);
  assert(!$('pieceContext').hidden);
  assert.equal($('contextSet').value,String(get('output.placements[0].set_id')));
  assert.equal($('pieceContext').style.left,'568px');assert.equal($('pieceContext').style.top,'442px');
  const vertices=structuredClone(get('output.placements[0].vertices'));
  const previousId=get('output.placements[0].set_id');
  $('contextSet').value='1.5';$('contextSetForm').onsubmit({preventDefault(){}});
  assert.equal(get('output.placements[0].set_id'),previousId);assert(!$('pieceContext').hidden);
  $('contextSet').value='23';$('contextSetForm').onsubmit({preventDefault(){}});
  assert.equal(get('output.placements[0].set_id'),23);
  assert.deepEqual(structuredClone(get('output.placements[0].vertices')),vertices);
  assert($('pieceContext').hidden);
  console.log('PASS right-click opens clamped menu and reassigns selected piece');
  contextClick(1);
  const count=get('output.placements.length');
  $('contextDelete').click();
  assert.equal(get('output.placements.length'),count-1);assert.equal(get('selected'),-1);
  assert($('pieceContext').hidden);
  console.log('PASS context deletion removes only targeted piece');
  contextClick(0);docEvents.get('keydown')({key:'Escape'});assert($('pieceContext').hidden);
  contextClick(0);docEvents.get('pointerdown')({target:$('canvas')});assert($('pieceContext').hidden);
  contextClick(0);$('fixture').value='0';$('fixture').onchange();assert($('pieceContext').hidden);
  const emptyCount=get('output.placements.length');
  $('contextDelete').click();assert.equal(get('output.placements.length'),emptyCount);
  console.log('PASS context menu dismisses on Escape, outside click and layout replacement');
  await $('inputFile').onchange({target:{files:[{name:'concave.json',text:async()=>JSON.stringify(input)}]}});
  await $('outputFile').onchange({target:{files:[{name:'baseline.json',text:async()=>JSON.stringify(result.output)}]}});
  assert.equal($('count').textContent,7);
  $('pieceType').value='L';$('pieceType').onchange();$('addPiece').click();
  assert.equal(get('output.placements.length'),15);assert.equal(get('output.placements.at(-1).set_id'),8);
  $('pieceType').value='C';$('pieceType').onchange();$('addPiece').click();
  assert.equal($('count').textContent,8);assert(get('G.validate(input,output).valid'));
  assert.deepEqual(structuredClone(get('output.placements.slice(0,14)')),result.output.placements);
  console.log('PASS concave baseline: add L and circle to set 8 without moving original seven sets');
  // Collision-safe editing and automatic latest-set construction.
  const simple={L:1000,W:800,pieces:[{id:'P',quantity:1,vertices:[[0,0],[100,0],[100,50],[0,50]]},{id:'C',quantity:1,radius:20}]};
  const loadInput=async data=>$('inputFile').onchange({target:{files:[{name:'simple.json',text:async()=>JSON.stringify(data)}]}});
  const loadOutput=async data=>$('outputFile').onchange({target:{files:[{name:'manual.json',text:async()=>JSON.stringify(data)}]}});
  const rect=(id,x,y)=>({piece_id:'P',set_id:id,vertices:simple.pieces[0].vertices.map(([a,b])=>[a+x,b+y])});
  await loadInput(simple);
  await loadOutput({placements:[rect(1,100,100),{piece_id:'C',set_id:1,center:[150,185]},rect(2,220,100)]});
  const before=structuredClone(get('output.placements[0]'));
  canvas.fire('pointerdown',event(findAttr('data-i',0),150,675));
  canvas.fire('pointermove',event(findAttr('data-i',0),270,675)); // overlap next rectangle
  assert.deepEqual(structuredClone(get('output.placements[0]')),before);
  canvas.fire('pointermove',event(findAttr('data-i',0),169.5,675)); // 0.5 mm gap
  assert.deepEqual(structuredClone(get('output.placements[0]')),before);
  canvas.fire('pointermove',event(findAttr('data-i',0),-10,675)); // outside cloth
  assert.deepEqual(structuredClone(get('output.placements[0]')),before);
  canvas.fire('pointerup',{});
  const blockedHandle=findAttr('data-rotate',0),bx=Number(blockedHandle.getAttribute('cx')),by=Number(blockedHandle.getAttribute('cy'));
  canvas.fire('pointerdown',event(blockedHandle,bx,by));
  canvas.fire('pointermove',event(blockedHandle,150+(by-675),675-(bx-150)));
  canvas.fire('pointerup',{});
  assert.deepEqual(structuredClone(get('output.placements[0]')),before);
  canvas.fire('pointerdown',event(findAttr('data-i',0),150,675));
  canvas.fire('pointermove',event(findAttr('data-i',0),150,755));
  canvas.fire('pointerup',{});
  assert.deepEqual(structuredClone(get('output.placements[0]')),rect(1,100,20));
  console.log('PASS drag and rotation reject overlap, narrow gap and out-of-bounds; legal drag works');
  const seven={placements:Array.from({length:7},(_,i)=>[rect(i+1,i*120,0),{piece_id:'C',set_id:i+1,center:[i*120+20,200]}]).flat()};
  await loadOutput(seven);assert.equal($('count').textContent,7);
  $('pieceType').value='P';$('pieceType').onchange();
  assert($('nextSetId').textContent.startsWith('Bộ 8'));
  $('addPiece').click();
  assert.equal(get('output.placements.at(-1).set_id'),8);
  assert($('nextSetId').textContent.startsWith('Bộ 8'));
  assert(!findAttr('data-i',14).getAttribute('class').includes('bad'));
  $('pieceType').value='P';$('pieceType').onchange();assert($('addPiece').disabled);
  $('pieceType').value='C';$('pieceType').onchange();$('addPiece').click();
  assert.equal(get('output.placements.at(-1).set_id'),8);assert.equal($('count').textContent,8);
  assert($('nextSetId').textContent.startsWith('Bộ 9'));
  assert(get('G.validate(input,output).valid'));
  console.log('PASS automatic set 8 from seven complete sets, quantity guard, collision-free addition and next set 9');
  const full={L:100,W:50,pieces:[simple.pieces[0]]};
  await loadInput(full);$('pieceType').value='P';$('pieceType').onchange();$('addPiece').click();assert.equal($('count').textContent,1);
  $('addPiece').click();assert.equal(get('output.placements.length'),1);assert($('message').textContent.includes('Chưa tìm được'));
  console.log('PASS no legal space means no new placement');
  const impossible={L:100,W:100,pieces:[{id:'C',quantity:1,radius:60}]};
  await $('inputFile').onchange({target:{files:[{name:'empty-phase1.json',text:async()=>JSON.stringify(impossible)}]}});
  $('runSolver').click();const emptyJob=jobs.at(-1);
  const emptyResult=solve(emptyJob.data.input,emptyJob.data.options);
  assert.equal(emptyResult.metrics.phase1.sets,0);
  emptyJob.worker.onmessage({data:{ok:true,result:emptyResult}});
  assert.equal($('count').textContent,0);assert.equal(boundary(),undefined);assert($('phase1BoundaryLegend').hidden);
  console.log('PASS empty phase 1 hides boundary and legend');
})().catch(error=>{console.error(error);process.exitCode=1;});
