"""Generate orientation-invariance stress fixtures from existing garment and IU samples.
Not official datasets or an independent holdout; exact 3-4-5 rotation, no shape changes.
"""
import json
from pathlib import Path
import sys
root = Path(__file__).resolve().parents[2]
dest = Path(sys.argv[1])
dest.mkdir(parents=True, exist_ok=True)
entries = []
for name in ("05-garment-inspired.input.json", "07-IU-test01.json"):
    data = json.loads((root / "nesting-lab/datasets" / name).read_text())
    data.setdefault("L", 6000)
    data.setdefault("W", 1500)
    for p in data["pieces"]:
        if "vertices" not in p:
            continue
        points = [(4*x-3*y,3*x+4*y) for x,y in p["vertices"]]
        lo_x, lo_y = min(x for x,y in points), min(y for x,y in points)
        p["vertices"] = [[(x-lo_x)/5,(y-lo_y)/5] for x,y in points]
    file = "rotated-" + name
    (dest / file).write_text(json.dumps(data, indent=2)+"\n")
    entries.append({"id": file.removesuffix(".json"), "file": file})
(dest / "manifest.json").write_text(json.dumps(entries, indent=2)+"\n")
