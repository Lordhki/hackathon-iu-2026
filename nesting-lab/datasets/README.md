# Experiment datasets — synthetic diversity set (v1)

Six deterministic input JSON files, each 6000 × 1500 mm. These are synthetic
shapes, not official contest datasets or real garment CAD. Use Nesting Lab →
choose a dataset from the dropdown → Chạy solver, or run the CLI. No output JSON required.
All inputs and solutions below pass the local validator.

| Input | Pieces/set | Purpose | Area upper bound | Phase 1 → final (90°) | Phase 1 → final (15°) |
|---|---:|---|---:|---:|---:|
| 01-complementary-triangles | 3 | Complementary convex triangles, regular cell packing | 21 | 18 → 18 | 18 → 18 |
| 02-oblique-pieces | 3 | Skewed edges and angular sensitivity | 11 | 6 → 7 | 6 → 7 |
| 03-u-pockets | 4 | Large U-shaped pockets, two circles and a thin bar | 12 | 5 → 6 | 5 → 5 |
| 04-hooks-crosses | 4 | Deep concavities, interlocking hooks and cross | 9 | 4 → 4 | 4 → 4 |
| 05-garment-inspired | 8 | Five types with unequal quantities, apparel-inspired shapes | 7 | 5 → 5 | 4 → 4 |
| 06-small-many-pieces | 8 | Four types, small repeated pieces, many placements | 58 | 30 → 30 | 30 → 30 |

One observed run per configuration (5000 ms, 2 layers, release fraction 0.5,
remaining defaults; timings are machine-dependent). Counts are **observations,
not optimal targets**. The area upper bound is not a feasible packing count.
A smaller angular step need not improve a greedy heuristic. Keep this set
fixed when comparing future strategy changes; add unseen inputs for validation.

The dropdown also includes the supplied IU Test 1 file, `07-IU-test01.json` (four types, five pieces per set). Its manifest entry overrides the default `<id>.input.json` filename with `file`. Keep the input IDs unchanged when exporting. Files 05 and 06 are the holdout subset for the [four-mode comparison](../../experiments/periodic-boundary/NFP.md).

From repo root:

```bash
node experiments/periodic-boundary/benchmark.js nesting-lab/datasets 5000
```

To add or edit a dataset, change the input JSON and manifest, then regenerate the offline dropdown from repository root:

```bash
python3 nesting-lab/make_fixtures.py
```

Recommended manual analysis: compare phase 1 and phase 2, identify usable
pockets in locked core, try to insert one additional complete set without
moving existing pieces, and export output and metrics separately.
