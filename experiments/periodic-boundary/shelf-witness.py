"""Diagnostic only: a first-fit decreasing-height AABB shelf witness.
No NFP, no periodic repetition, no integration with solve(). Fails if
a full polygon-only set cannot be placed by this conservative method.
"""
import argparse
import json
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("input", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
data = json.loads(args.input.read_text())
L, W = data.get("L", 6000), data.get("W", 1500)
gap = 1.00001
pieces = []
for p in data["pieces"]:
    v = p["vertices"]
    xs, ys = zip(*v)
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    if h > w:  # rigid 90-degree rotation; never reflect or reorder vertices
        v = [[-y, x] for x, y in v]
        w, h = h, w
    if w > L or h > W:
        raise SystemExit("A normalized bounding box exceeds sheet bounds")
    xs, ys = zip(*v)
    v = [[x - min(xs), y - min(ys)] for x, y in v]
    pieces.extend([(w, h, p["id"], v)] * p["quantity"])
pieces.sort(key=lambda t: (-t[1], -t[0]))
shelves, placements = [], []
for w, h, pid, v in pieces:
    for j, (y, height, x) in enumerate(shelves):
        if h <= height and x + w <= L:
            shelves[j] = (y, height, x + w + gap)
            break
    else:
        y = sum(height + gap for _, height, _ in shelves)
        x = 0
        if y + h > W:
            raise SystemExit("No complete shelf witness with this ordering")
        shelves.append((y, h, w + gap))
    placements.append(dict(set_id=1, piece_id=pid,
                           vertices=[[a + x, b + y] for a, b in v]))
args.output.write_text(json.dumps(dict(placements=placements), separators=(",", ":")) + "\n")
print(json.dumps(dict(pieces=len(placements), rows=len(shelves),
                      height=max(y+h for y,h,_ in shelves))))
