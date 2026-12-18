/* Offline worker: build from the same factories loaded by the page.
 * Blob avoids file:// restrictions on external Worker scripts. Only static
 * application functions become source; input JSON is sent via structured clone.
 */
(function(root){
'use strict';
function workerSource(geometryFactory,solverFactory,nfpFactory,clipperFactory) {
  return `
'use strict';
const G = (${geometryFactory.toString()})();
const N = ${nfpFactory?'('+nfpFactory.toString()+')(('+clipperFactory.toString()+')())':'null'};
const {solve} = (${solverFactory.toString()})(G,performance,N);
self.onmessage = ({data}) => {
  try {
    const result = solve(data.input, data.options, data.supervised ? result=>self.postMessage({checkpoint:true,result}) : undefined, data.epoch ? Date.now()-data.epoch : 0);
    self.postMessage({ok:true,result});
  } catch(error) {
    self.postMessage({ok:false,error:error.message || String(error)});
  }
};
`;
}
function createWorker() {
  if(typeof root.NestingGeometryFactory!=='function'||typeof root.NestingSolverFactory!=='function')
    throw Error('Không tìm thấy solver. Hãy mở nesting-lab/index.html từ đầy đủ thư mục repo.');
  const url=URL.createObjectURL(new Blob([workerSource(root.NestingGeometryFactory,root.NestingSolverFactory,root.NestingNfpFactory,root.ClipperFactory)],{type:'text/javascript'}));
  try {
    const worker=new Worker(url);
    let closed=false;
    return {worker,close(){if(!closed){closed=true;worker.terminate();URL.revokeObjectURL(url);}}};
  } catch(error){URL.revokeObjectURL(url);throw error;}
}
// Both hosts supervise the same worker protocol. Retain the last validated
// layout even if synchronous clipping or final validation blocks the worker.
function supervise(worker,prepared,start,finish){
  const {input,options,empty}=prepared;
  let incumbent=empty,done=false;
  const remaining=options.timeMs*118/120-(performance.now()-start);
  const timer=setTimeout(()=>{
    incumbent.metrics.phase2.stopReason='watchdog';
    complete({ok:true,result:incumbent});
  },Math.max(0,remaining));
  function complete(data){
    if(done)return;
    done=true;clearTimeout(timer);
    if(data.result)data.result.metrics.wallMs=performance.now()-start;
    finish(data);
  }
  worker.onmessage=({data})=>{
    if(data.checkpoint)incumbent=data.result;
    else complete(data);
  };
  worker.onerror=e=>complete({ok:false,error:e.message});
  worker.onmessageerror=()=>complete({ok:false,error:'Worker message error'});
  worker.postMessage({input,options,supervised:true,epoch:Date.now()-(performance.now()-start)});
  return ()=>{done=true;clearTimeout(timer);};
}
if(typeof module==='object'&&module.exports)module.exports={workerSource,supervise};
else root.NestingWorker={createWorker,supervise,
  prepare:root.NestingSolverFactory(root.Nesting,performance).prepare};
})(globalThis);
