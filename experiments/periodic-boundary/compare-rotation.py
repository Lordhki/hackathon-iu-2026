"""Compare Main, PR4 Beam portfolio and Rotation Refinement sequentially; JSONL to stdout. Requires Python 3 and Node."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import time

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("main_checkout", type=Path)
parser.add_argument("pr4_checkout", type=Path)
parser.add_argument("--time-ms", type=int, default=5000)
parser.add_argument("--repeats", type=int, default=3)
parser.add_argument("--angle-step", type=int, default=90)
parser.add_argument("--dataset-dir", type=Path, help="Optional separate manifest for additional offline fixtures")
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
datasets = args.dataset_dir.resolve() if args.dataset_dir else root / "nesting-lab/datasets"
configs = [
    (args.main_checkout.resolve(), "main"),
    (args.pr4_checkout.resolve(), "nfp-portfolio-beam"),
    (root, "nfp-beam-rotation"),
    (root, "nfp-portfolio-rotation"),
]
validator = """const fs=require('fs'),g=require(process.argv[1]);
const r=g.validate(JSON.parse(fs.readFileSync(process.argv[2])),
JSON.parse(fs.readFileSync(process.argv[3])));
console.log(JSON.stringify({valid:r.valid,n:r.n,waste:r.waste,utilization:r.utilization}));"""
with tempfile.TemporaryDirectory() as tmp:
    output, metrics = Path(tmp) / "output.json", Path(tmp) / "metrics.json"
    for entry in json.loads((datasets / "manifest.json").read_text()):
        dataset = datasets / entry.get("file", entry["id"] + ".input.json")
        for trial in range(args.repeats):
            for offset in range(len(configs)):
                checkout, mode = configs[(offset + trial) % len(configs)]
                cmd = [
                    "node", str(checkout / "experiments/periodic-boundary/run.js"),
                    str(dataset), str(output), "--time-ms", str(args.time_ms),
                    "--angle-step", str(args.angle_step), "--max-layers", "2",
                    "--max-release-fraction", ".5", "--candidates", "256",
                    "--metrics", str(metrics),
                ]
                if mode.startswith("beam-"):
                    cmd += ["--mode", "nfp-beam", "--beam-width", mode.split("-")[-1]]
                elif mode != "main":
                    cmd += ["--mode", mode]
                start = time.perf_counter()
                subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL,
                               timeout=args.time_ms / 1000 + 10)
                elapsed = (time.perf_counter() - start) * 1000
                m = json.loads(metrics.read_text())
                v = json.loads(subprocess.check_output([
                    "node", "-e", validator, str(root / "nesting-lab/geometry.js"),
                    str(dataset), str(output)
                ], text=True))
                if not v["valid"] or v["n"] != m["final"]["sets"]:
                    raise RuntimeError(f"Invalid result: {dataset.name}, {mode}")
                p = json.loads(output.read_text())
                digest = hashlib.sha256(json.dumps(
                    p, sort_keys=True, separators=(",", ":")
                ).encode()).hexdigest()
                print(json.dumps(dict(
                    dataset=dataset.name, mode=mode, trial=trial, cli_ms=elapsed,
                    solver_ms=m["final"]["timeMs"], phase1=m["phase1"]["sets"],
                    sets=v["n"], waste=v["waste"], utilization=v["utilization"],
                    valid=v["valid"], reported_sets=m["final"]["sets"], hash=digest,
                    portfolio=m.get("portfolio"), cellTrials=m.get("cellTrials"), rotation=m.get("rotation")
                )), flush=True)
