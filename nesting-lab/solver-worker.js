/* Offline worker: build from the same factories loaded by the page.
 * Blob avoids file:// restrictions on external Worker scripts. Only static
 * application functions become source; input JSON is sent via structured clone.
 */
(function(root){
'use strict';
function workerSource(geometryFactory,solverFactory) {
  return `
'use strict';
const G = (${geometryFactory.toString()})();
const {solve} = (${solverFactory.toString()})(G,performance);
self.onmessage = ({data}) => {
  try {
    const result = solve(data.input, data.options);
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
  const url=URL.createObjectURL(new Blob([workerSource(root.NestingGeometryFactory,root.NestingSolverFactory)],{type:'text/javascript'}));
  try {
    const worker=new Worker(url);
    let closed=false;
    return {worker,close(){if(!closed){closed=true;worker.terminate();URL.revokeObjectURL(url);}}};
  } catch(error){URL.revokeObjectURL(url);throw error;}
}
if(typeof module==='object'&&module.exports)module.exports={workerSource};
else root.NestingWorker={createWorker};
})(globalThis);
