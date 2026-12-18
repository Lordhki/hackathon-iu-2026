'use strict';
const {Worker,isMainThread,parentPort}=require('node:worker_threads');
const {solve,prepare}=require('./solver');
const {supervise}=require('../../nesting-lab/solver-worker');
if(!isMainThread){
  parentPort.once('message',({input,options,epoch})=>{
    try{
      const result=solve(input,options,result=>parentPort.postMessage({checkpoint:true,result}),Date.now()-epoch);
      parentPort.postMessage({ok:true,result});
    }catch(error){parentPort.postMessage({ok:false,error:error.message});}
  });
}
function run(input,options){
  const start=performance.now();
  return new Promise((resolve,reject)=>{
    const prepared=prepare(input,options);
    const worker=new Worker(__filename);
    const port={postMessage:data=>worker.postMessage(data)};
    worker.on('message',data=>port.onmessage({data}));
    worker.on('error',e=>port.onerror(e));
    worker.on('messageerror',()=>port.onmessageerror());
    supervise(port,prepared,start,data=>{
      worker.terminate();
      if(data.ok)resolve(data.result);
      else reject(Error(data.error));
    });
  });
}
module.exports={run};
