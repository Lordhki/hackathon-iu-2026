# Experiment datasets — 6 synthetic + 5 IU checker samples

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

## IU checker samples — primary competition benchmark

All five public examples from the [IU checker](https://it-hackathon-2026.vercel.app/)
are included. The numbers in the repository filenames follow the order in
which the samples were introduced; the original checker filenames are
recorded explicitly in the manifest. Source piece IDs, quantity, coordinates,
and vertex order match the checker input displayed on 2026-12-19. Only the
material dimensions `L=6000` and `W=1500` were added to the four new files;
the existing IU Test 1 is byte-for-byte unchanged.

| Checker filename | Repository input | Types | Pieces/set | Vertices (unique types) | Area/set (mm²) | Area upper bound (sets) |
|---|---|---:|---:|---:|---:|---:|
| set_0000.json | 07-IU-test01.json | 4 | 5 | 104 | 275615 | 32 |
| set_0001.json | 08-IU-test02.json | 20 | 32 | 653 | 2834735 | 3 |
| set_0002.json | 09-IU-test03.json | 4 | 6 | 20 | 542263 | 16 |
| set_0003.json | 10-IU-test04.json | 13 | 19 | 455 | 1845383.5 | 4 |
| set_0004.json | 11-IU-test05.json | 14 | 21 | 74 | 2080680.5 | 4 |

All inputs passed the repository validator. Area bounds ignore geometry and
clearance, so they are not known optimal packing counts. These are public
examples, not secret/holdout challenge tests. No reference placement answers
are supplied. The six synthetic fixtures remain regression coverage; the
five checker samples are now the primary competition benchmark and should
be reported separately, not averaged with synthetic cases.

Use the same five files from this checkout for every solver version. The
general manifest-driven scripts automatically see all eleven inputs, and
the offline dropdown includes them. The dedicated comparison script runs
only the five fixed checker examples; it validates both Phase 1 and final
outputs on the same independent validator, and records counts, WA,
utilization, CLI runtime and input SHA-256. Keep historical benchmark
results unchanged.

```bash
python3 experiments/periodic-boundary/compare-iu.py \
  --solver main /path/to/main default \
  --solver pr4 /path/to/pr4 nfp-portfolio-beam \
  --solver candidate /path/to/new-branch nfp-portfolio-rotation \
  --time-ms 5000 --repeats 3
```

For the competition-budget comparison use `--time-ms 120000 --repeats 1`
(or more repeats if variability warrants it). Compare complete sets/WA first,
then actual elapsed time. The first six fixtures include files 05 and 06,
which were the holdout for the historical [four-mode comparison](../../experiments/periodic-boundary/NFP.md)
but have subsequently been used in development.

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

### Initial comparison (5 s, one repetition, not a tuned/final benchmark)

Main `e73a2fd78e37bbedf466f030eb0434b8f4f2bb58`, PR4 `f445e2b19fa41ecc86383407d5a76c531fd43902` (portfolio-beam), Rotation branch `1224a204434278ae385ae39ee7ece03f00d04c32` (portfolio-rotation). Node v24.24.0, AMD EPYC 9V74; 90° base step, 256 candidates/orientation, 2 repair layers, .5 release cap. One sequential run per combination.

| Checker sample | Main | PR4 | Rotation | Area bound |
|---|---:|---:|---:|---:|
| set_0000 | 19 | 19 | 19 | 32 |
| set_0001 | 0 | 0 | 0 | 3 |
| set_0002 | 11 | 12 | 12 | 16 |
| set_0003 | 1 | 1 | 1 | 4 |
| set_0004 | 0 | 0 | 0 | 4 |

All 15 final and Phase 1 outputs pass the independent validator. Empty layouts
are valid structurally but not useful contest solutions. Especially sets
0001 and 0004 require investigation of **complete-set feasibility first**.
Set 0003 reached one set via Phase 2, not a complete periodic cell. These
observations do not establish performance under the 120-second budget or
optimal counts. No official checker submission was performed. Raw data:
[initial 5s comparison](../../experiments/periodic-boundary/evidence/iu-checker-initial-5s.jsonl).
