"""Generate browser-loadable fixtures from datasets/manifest.json.

The JSON files remain the source of truth. Input-only entries open with an
empty layout; an optional <id>.output.json is loaded if it exists.
"""
import json
from pathlib import Path

ROOT = Path(__file__).parent
D = ROOT / "datasets"
manifest = json.loads((D / "manifest.json").read_text(encoding="utf-8"))
cases = []
seen = set()
for meta in manifest:
    id = meta["id"]
    if id in seen or Path(id).name != id:
        raise ValueError(f"Invalid or duplicate dataset ID: {id}")
    seen.add(id)
    inp = json.loads((D / f"{id}.input.json").read_text(encoding="utf-8"))
    outpath = D / f"{id}.output.json"
    out = json.loads(outpath.read_text(encoding="utf-8")) if outpath.exists() else {"placements": []}
    cases.append({**meta, "input": inp, "output": out})
(ROOT / "fixtures.js").write_text(
    "globalThis.FIXTURES=" + json.dumps(cases, ensure_ascii=False) + ";\n",
    encoding="utf-8",
)
