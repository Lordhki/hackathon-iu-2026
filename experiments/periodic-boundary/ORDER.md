# Failure analysis & Piece Ordering — IU checker samples

Baseline thuật toán PR4 `f445e2b19fa41ecc86383407d5a76c531fd43902`,
nhánh dữ liệu `e064181c8b7dd02694183150e242b90531bc389a` (cùng solver,
có 5 mẫu chính thức). Main tham chiếu `e73a2fd78e37bbedf466f030eb0434b8f4f2bb58`.
Không đưa Pair Packing hoặc Rotation Refinement vào nhánh này.

## Phân tích thất bại

`cellTrials[].failure`, `phase2.iterations[].failedSet` và
`insertion.failedSet` lưu ID mảnh, độ sâu (số mảnh đã đặt trong bộ thử),
tổng số mảnh trong bộ, nguyên nhân và counters. `trace` gồm số
orientation đã xem vừa bounds, số candidate xếp hàng, đã đánh giá và
còn chưa thăm. Phân biệt `deadline`, `no_orientation_fits`,
`candidate_budget`, `no_candidate`. Candidate chưa thăm không có nghĩa
là khả thi; đây chỉ là dấu hiệu cắt tỉa, không phải chứng minh bất khả thi.
Beam gộp counters qua các state ở depth thất bại. Portfolio lưu cả
`phase2Failures` và các thứ tự đặt từng lượt, kể cả lượt không thắng.

## Thay đổi

`--piece-order area|span|bbox|minor|void|interleave` dùng được với mode
baseline, nfp và beam; thay thứ tự trong cả Phase 1 lẫn Phase 2. Default
`area` không đổi, legacy `nfp-span-order` vẫn chỉ thay Phase 1 như cũ.
Các phương pháp dùng hình học gốc, không có ID hoặc kết quả hard-code:

- area: diện tích thật giảm dần.
- span: chiều dài lớn nhất của AABB giảm dần.
- bbox: diện tích AABB giảm dần.
- minor: cạnh ngắn AABB giảm dần (mảnh dày khó đặt trước).
- void: AABB trừ diện tích thật giảm dần (mảnh chiếm vùng bao lớn nhưng lõm).
- interleave: round-robin giữa các loại đã sắp theo diện tích; không đặt hết
  mọi bản sao của một loại trước loại khác.

Tie-break theo diện tích thật, stable sort. Không thay NFP, khoảng cách,
vertex order, score, giới hạn candidates hoặc periodic architecture.
`nfp-portfolio-order` thử baseline rồi các thứ tự Greedy khác biệt (bỏ qua
chuỗi ID trùng), mỗi lượt bổ sung được cấp tối đa 12% ngân sách; tiếp tục
các phương pháp cũ nếu còn thời gian. Chỉ giữ nghiệm đầy đủ đã validate,
không đảm bảo thắng portfolio cũ chạy riêng toàn ngân sách.
Default vẫn baseline. Lab thêm một option mode; CLI hỗ trợ chọn thứ tự riêng.

## Tái tạo

```bash
node experiments/periodic-boundary/run.js nesting-lab/datasets/11-IU-test05.json out.json \
  --mode baseline --piece-order span --time-ms 5000 --metrics m.json
python3 experiments/periodic-boundary/diagnose-orders.py --time-ms 5000
python3 experiments/periodic-boundary/compare-iu.py \
  --solver main /path/to/main default \
  --solver pr4 /path/to/pr4 nfp-portfolio-beam \
  --solver order /path/to/experiment nfp-portfolio-order --time-ms 5000 --repeats 3
```

## Pilot, 5 giây (90°, 256 candidates/orientation)

Mỗi cấu hình chạy 1 lần, Greedy không NFP, trên 3 mẫu khó.

| Checker | area | span | bbox | minor | void | interleave |
|---|---:|---:|---:|---:|---:|---:|
| set_0001 | 0 | 0 | 0 | 0 | 0 | 0 |
| set_0003 | 1 | 1 | 1 | 1 | 1 | 1 |
| set_0004 | 0 | 0 | 0 | 0 | 0 | **1** |

Tất cả output qua independent geometry validator nội bộ. Trong 118 lượt
dựng cell thất bại: 89 còn candidate chưa thăm, 22 hết candidates, 7
hết thời gian. Với set_0001, failure ở lần thử chèn bộ vào toàn tấm
xảy ra sau khi đặt 13–15/32 mảnh; còn 2,022–3,172 candidates chưa thăm
trên mảnh thất bại (gộp các orientation). Không kết luận các candidate
đó hợp lệ; nên kiểm tra bằng ablation thay cutoff/ranking hoặc lấy mẫu
không gian có độ đa dạng cao hơn, thay vì chỉ tăng số lần thử heuristics.

Evidence: [pilot JSONL](evidence/iu-order-pilot-5s.jsonl) và
[controls 120s](evidence/iu-order-controls-120s.jsonl).

## So sánh có kiểm soát 5 giây

Node v24.24.0, AMD EPYC 9V74, cùng môi trường thực thi. 5 mẫu chính thức
có hash input cố định, 3 lần/mode, chạy tuần tự và luân phiên thứ tự
mode mỗi repetition. 90°, 256 candidates/orientation, max layers=2,
max release fraction=.5. Tất cả 45 lượt hợp lệ ở cả Phase 1 và kết quả cuối.

| Checker | Main | PR4 portfolio beam | Portfolio order | Upper bound theo diện tích |
|---|---:|---:|---:|---:|
| set_0000 | 19 | 19 | **20** | 32 |
| set_0001 | 0 | 0 | 0 | 3 |
| set_0002 | 11 | 12 | 12 | 16 |
| set_0003 | 1 | 1 | 1 | 4 |
| set_0004 | 0 | 0 | **1** | 4 |

Số bộ không thay đổi giữa ba repetition. Winning variant: minor cho
set_0000 và set_0002, interleave cho set_0004, greedy gốc cho set_0003.
Không có nghiệm dương cho set_0001. Waste set_0000 từ 3,763,315 xuống
3,487,700 mm²; set_0004 từ 9,000,000 xuống 6,919,319.5 mm².
Đây là cải thiện trên 5 mẫu công khai, không phải benchmark holdout.

Median CLI runtime (ms):

| Checker | Main | PR4 | Order |
|---|---:|---:|---:|
| set_0000 | 465 | 4880 | 4878 |
| set_0001 | 766 | 4878 | 4935 |
| set_0002 | 164 | 2122 | 2431 |
| set_0003 | 1820 | 4883 | 4880 |
| set_0004 | 265 | 4732 | 4792 |

[Raw 45 runs](evidence/iu-order-comparison-5s.jsonl).

## So sánh 120 giây

Một repetition/mode, cùng cấu hình hình học và inputs với bảng 5s.
Chạy tuần tự; main/PR4 là phiên bản pin ở đầu tài liệu, sau đó nhánh
order. Cả 15 lượt valid và số bộ giống hệt bảng 5s. CLI elapsed (giây):

| Checker | Main | PR4 | Order |
|---|---:|---:|---:|
| set_0000 | 0.515 | 15.966 | 18.223 |
| set_0001 | 0.767 | 111.593 | 112.541 |
| set_0002 | 0.164 | 2.020 | 2.572 |
| set_0003 | 1.770 | 111.005 | 112.207 |
| set_0004 | 0.265 | 6.135 | 6.943 |

[Raw 5 order runs](evidence/iu-order-experiment-120s.jsonl).
Kết luận: order portfolio tốt hơn PR4 trên 2/5 mẫu, ngang bằng 3/5,
không giảm số bộ trên 5 mẫu công khai. Không có cơ sở suy rộng sang
dataset ẩn; runtime thực tế tăng nhẹ ở một số mẫu và rất lớn so với
Main. Giữ default baseline. Các so sánh chạy trên cùng môi trường,
không phải runtime máy của checker.

## Nghiệm đối chứng Test 2 (ngoài benchmark solver)

Set_0001 có 32 mảnh, tổng diện tích AABB 3,921,175 mm² (43.6% tấm vải).
Một first-fit decreasing-height shelf đơn giản đặt được đủ 32 mảnh
trong 3 hàng, chiều cao 1005.00002 mm, WA 6,165,265 mm², valid.
Chỉ xoay 0°/90°, không tận dụng concavity, không thay thứ tự đỉnh.
Vì vậy zero sets không phải chứng minh một bộ không khả thi.
Đây là script chẩn đoán polygon-only, không tích hợp vào solver,
không tính 1 bộ này vào bảng benchmark 5s/120s.

```bash
python3 experiments/periodic-boundary/shelf-witness.py nesting-lab/datasets/08-IU-test02.json witness.json
node nesting-lab/check.js nesting-lab/datasets/08-IU-test02.json witness.json
```

[Witness placement JSON](evidence/08-IU-test02-shelf-witness.output.json).
Cân nhắc bước tiếp theo: feasibility-first AABB shelf/MaxRects fallback
để đảm bảo có incumbent khi có thể, rồi diversified candidate ranking
trong Greedy/NFP/Beam. Không coi AABB packing là mục tiêu tối ưu cuối.

## Kiểm thử và placement

10 test suites chạy thành công, gồm 13 solver tests (baseline Test 1
đúng từng placement), 10,559 geometry NFP comparisons, tests portfolio,
beam, piece ordering, deadline supervision, 26 geometry/Lab tests,
fixture sync, offline Worker và UI simulation.
Hai placement mới được tái chạy 5s, validate và khớp SHA-256 với
benchmark: [Test 1 (20 sets)](evidence/07-IU-test01-piece-order.output.json),
[Test 5 (1 set)](evidence/11-IU-test05-piece-order.output.json).
Chưa kiểm tra lại trên IU checker thật; không chạy live browser UI.
