"""Run fixed piece-order ablations with baseline Greedy and failure diagnostics.
Use the official manifest; JSON lines are reproducible evidence, not optimums.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import time

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--time-ms",type=int,default=5000)
parser.add_argument("--sample",action="append",help="Checker filename; repeat to select samples")
args=parser.parse_args()
root=Path(__file__).resolve().parents[2]
ds=root/"nesting-lab/datasets"
entries=[e for e in json.loads((ds/"manifest.json").read_text()) if e.get("source")=="iu-checker" and (not args.sample or e["checkerFile"] in args.sample)]
if not entries or not 1<=args.time_ms<=120000:
    parser.error("No checker samples or invalid budget")
validator="""const fs=require('fs'),g=require(process.argv[1]);
const d=JSON.parse(fs.readFileSync(process.argv[2]));
const r=g.validate(d,JSON.parse(fs.readFileSync(process.argv[3])));
console.log(JSON.stringify({valid:r.valid,n:r.n,waste:r.waste}));"""
with tempfile.TemporaryDirectory() as temp:
    out,mp=(Path(temp)/n for n in ("out.json","metrics.json"))
    for e in entries:
        for order in ("area","span","bbox","minor","void","interleave"):
            cmd=["node",str(root/"experiments/periodic-boundary/run.js"),str(ds/e["file"]),str(out),
                 "--mode","baseline","--piece-order",order,"--time-ms",str(args.time_ms),"--metrics",str(mp)]
            start=time.perf_counter()
            subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL,timeout=args.time_ms/1000+10)
            elapsed=(time.perf_counter()-start)*1000
            m=json.loads(mp.read_text())
            v=json.loads(subprocess.check_output(["node","-e",validator,str(root/"nesting-lab/geometry.js"),str(ds/e["file"]),str(out)],text=True))
            if not v["valid"] or v["n"]!=m["final"]["sets"]:
                raise RuntimeError("Invalid output")
            print(json.dumps(dict(checkerFile=e["checkerFile"],order=order,sets=v["n"],waste=v["waste"],valid=v["valid"],
                phase1=m["phase1"]["sets"],cli_ms=elapsed,placementOrder=m.get("placementOrder"),
                cellTrials=m.get("cellTrials"),phase2Failures=[i.get("failedSet") for i in m["phase2"]["iterations"] if i.get("failedSet")],
                stop=m["phase2"]["stopReason"])),flush=True)
