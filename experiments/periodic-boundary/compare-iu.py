"""Benchmark the five IU checker samples on any solver checkout, sequentially.
All checkouts receive the same inputs; validation is independent of each solver.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import time

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--solver", nargs=3, action="append", required=True,
                    metavar=("LABEL", "CHECKOUT", "MODE"),
                    help="Repeat for each solver; use 'default' for old Main without --mode")
parser.add_argument("--time-ms", type=int, default=5000)
parser.add_argument("--angle-step", type=int, default=90)
parser.add_argument("--repeats", type=int, default=3)
args = parser.parse_args()
if not (1 <= args.time_ms <= 120000 and 1 <= args.angle_step <= 360 and args.repeats >= 1):
    parser.error("Invalid benchmark limits")
if len({s[0] for s in args.solver}) != len(args.solver):
    parser.error("Duplicate solver label")
root = Path(__file__).resolve().parents[2]
datasets = root / "nesting-lab/datasets"
entries = [e for e in json.loads((datasets / "manifest.json").read_text())
           if e.get("source") == "iu-checker"]
if len(entries) != 5:
    raise RuntimeError("Expected the five fixed checker samples")
validator = """const fs=require('fs'),g=require(process.argv[1]);
const input=JSON.parse(fs.readFileSync(process.argv[2]));
const r=g.validate(input,JSON.parse(fs.readFileSync(process.argv[3])));
const p=g.validate(input,JSON.parse(fs.readFileSync(process.argv[4])));
console.log(JSON.stringify({valid:r.valid,phase1Valid:p.valid,n:r.n,phase1:p.n,
waste:r.waste,utilization:r.utilization,upper:r.upperBound}));"""
with tempfile.TemporaryDirectory() as tmp:
    output, metrics, phase1 = (Path(tmp) / s for s in ("output.json", "metrics.json", "phase1.json"))
    for entry in entries:
        dataset = datasets / entry["file"]
        digest = hashlib.sha256(dataset.read_bytes()).hexdigest()
        for trial in range(args.repeats):
            for offset in range(len(args.solver)):
                label, checkout, mode = args.solver[(offset + trial) % len(args.solver)]
                cmd = ["node", str(Path(checkout).resolve() / "experiments/periodic-boundary/run.js"),
                       str(dataset), str(output), "--time-ms", str(args.time_ms),
                       "--angle-step", str(args.angle_step), "--max-layers", "2",
                       "--max-release-fraction", ".5", "--candidates", "256",
                       "--metrics", str(metrics), "--phase1", str(phase1)]
                if mode != "default":
                    cmd += ["--mode", mode]
                for target in [output, metrics, phase1]:
                    target.unlink(missing_ok=True)
                start = time.perf_counter()
                subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL,
                               timeout=args.time_ms / 1000 + 10)
                elapsed = (time.perf_counter() - start) * 1000
                m = json.loads(metrics.read_text())
                v = json.loads(subprocess.check_output([
                    "node", "-e", validator, str(root / "nesting-lab/geometry.js"),
                    str(dataset), str(output), str(phase1)
                ], text=True))
                if not v["valid"] or not v["phase1Valid"] or v["n"] != m["final"]["sets"] or v["phase1"] != m["phase1"]["sets"]:
                    raise RuntimeError(f"Invalid output or inconsistent metrics: {entry['checkerFile']}, {label}")
                print(json.dumps(dict(dataset=entry["id"], checkerFile=entry["checkerFile"],
                    input_sha256=digest, label=label, mode=mode, trial=trial,
                    budget_ms=args.time_ms, angle_step=args.angle_step, cli_ms=elapsed,
                    solver_ms=m["final"]["timeMs"], sets=v["n"], phase1=v["phase1"],
                    upper=v["upper"], waste=v["waste"], utilization=v["utilization"],
                    valid=v["valid"], phase1Valid=v["phase1Valid"],
                    output_sha256=hashlib.sha256(output.read_bytes()).hexdigest(),
                    phase2_stop=m["phase2"]["stopReason"],
                    portfolio_winner=(m.get("portfolio") or {}).get("winner"))), flush=True)
