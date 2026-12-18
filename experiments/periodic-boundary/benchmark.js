'use strict';
const fs=require('node:fs'),path=require('node:path');
const {solve}=require('./solver');
const root=process.argv[2]||path.join(__dirname,'../../nesting-lab/datasets');
const timeMs=Number(process.argv[3]||5000);
if(!Number.isFinite(timeMs)||timeMs<1||timeMs>120000)throw Error('Invalid budget in ms');
const files=fs.existsSync(path.join(root,'manifest.json'))
  ? JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))).map(m=>m.file||m.id+'.input.json')
  : fs.readdirSync(root).filter(f=>f.endsWith('.input.json')).sort();
if(!files.length)throw Error('No *.input.json files found');
const cases=files.map(file=>{
  const input=JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
  const zero=solve(input,{timeMs,maxLayers:0});
  const full=solve(input,{timeMs});
  return {file,upper:full.metrics.areaUpperBound,periodic:full.metrics.phase1.sets,
    staticBoundary:zero.metrics.final.sets,adaptive:full.metrics.final.sets,
    gain:full.metrics.phase2.gain,ms:+full.metrics.final.timeMs.toFixed(2),
    valid:full.metrics.final.valid,stop:full.metrics.phase2.stopReason};
});
console.log(JSON.stringify({timeMs,cases},null,2));
