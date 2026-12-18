'use strict';
// One JSON record per run, so long comparisons can be inspected as they progress.
const fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto');
const {run:solve}=require('./supervised');
const G=require('../../nesting-lab/geometry');
const dir=__dirname+'/../../nesting-lab/datasets/';
const timeMs=Number(process.argv[2]||5000),repeats=Number(process.argv[3]||3);
const preliminary=process.argv[4]==='global-only';
const modes=['baseline','baseline-global'];
if(!preliminary)modes.push('nfp','nfp-global');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
 const environment={node:process.version,cpu:os.cpus()[0].model,solver:hash(fs.readFileSync(__dirname+'/solver.js'))};
 for(const entry of require(dir+'manifest.json')){
  const holdout=/^0[56]-/.test(entry.id);
  if(preliminary&&holdout)continue;
  const file=entry.file||entry.id+'.input.json',raw=fs.readFileSync(dir+file),input=JSON.parse(raw);
  for(let trial=0;trial<repeats;trial++)for(let j=0;j<modes.length;j++){
    const mode=modes[(j+trial)%modes.length];
    const start=performance.now();
    const {output,metrics}=await solve(input,{mode,timeMs});
    const wallMs=performance.now()-start;
    const json=JSON.stringify(output),report=G.validate(input,JSON.parse(json));
    if(!report.valid||report.n!==metrics.final.sets)throw Error('Invalid result '+file+' '+mode);
    console.log(JSON.stringify({file,holdout,sha256:hash(raw),environment,trial,mode,wallMs,
      outputHash:hash(json),processMaxRSSKiB:process.resourceUsage().maxRSS,metrics}));
  }
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
