'use strict';
const fs=require('node:fs'),G=require('./geometry');
if(process.argv.length!==4){console.error('Usage: node check.js <input.json> <output.json>');process.exit(2)}
try{const [input,output]=process.argv.slice(2).map(p=>JSON.parse(fs.readFileSync(p,'utf8')));const {fitted,...report}=G.validate(input,output);console.log(JSON.stringify(report,null,2));process.exitCode=report.valid?0:1}catch(e){console.error(e.message);process.exitCode=2}
