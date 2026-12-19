'use strict';
const fs=require('node:fs');
const {run:solve}=require('./supervised');
const usage='Usage: node run.js INPUT.json OUTPUT.json [--mode baseline|baseline-global|nfp|nfp-global|nfp-portfolio|nfp-beam|nfp-portfolio-beam|nfp-portfolio-order] [--time-ms 5000] [--angle-step 90] [--max-layers 2] [--max-release-fraction 0.5] [--roi-patience 0] [--min-roi 0] [--candidates 256] [--beam-width 1..8] [--piece-order area|span|bbox|minor|void|interleave] [--global-fraction 0.2] [--nfp-fraction 0.5] [--metrics METRICS.json] [--phase1 PHASE1.json]';
async function main() {
  const [source,dest,...args]=process.argv.slice(2);
  if(!source||!dest||args.length%2)throw Error(usage);
  const fields={'--time-ms':'timeMs','--angle-step':'angleStep','--max-layers':'maxLayers','--max-release-fraction':'maxReleaseFraction','--roi-patience':'roiPatience','--min-roi':'minRoi','--candidates':'candidates','--beam-width':'beamWidth','--global-fraction':'globalFraction','--nfp-fraction':'nfpFraction'};
  const options={};let metricsPath,phase1Path;
  for(let i=0;i<args.length;i+=2) {
    const [key,value]=args.slice(i,i+2);
    if(key==='--mode')options.mode=value;
    else if(key==='--piece-order')options.pieceOrder=value;
    else if(key==='--metrics')metricsPath=value;
    else if(key==='--phase1')phase1Path=value;
    else if(fields[key])options[fields[key]]=Number(value);
    else throw Error('Unknown option '+key+'\n'+usage);
  }
  const path=require('node:path');
  const paths=[source,dest,metricsPath,phase1Path].filter(Boolean).map(p=>path.resolve(p));
  if(new Set(paths).size!==paths.length)throw Error('Input and output paths must be distinct');
  const result=await solve(JSON.parse(fs.readFileSync(source,'utf8')),options);
  const write=(p,data)=>fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n');
  write(dest,result.output);
  if(metricsPath)write(metricsPath,result.metrics);
  if(phase1Path)write(phase1Path,result.phase1Output);
  console.log(JSON.stringify(result.metrics,null,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
