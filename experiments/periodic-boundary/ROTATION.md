# Edge-directed Rotation Refinement — thử nghiệm trên Beam Search

Nhánh từ PR4 `f445e2b19fa41ecc86383407d5a76c531fd43902`.
Main tham chiếu `e73a2fd78e37bbedf466f030eb0434b8f4f2bb58`.
Không lấy nhánh Pair Packing làm nền.

## Thiết kế

- `nfp-beam-rotation`: Beam Search K=2 mặc định (1–8), thêm orientation có ý nghĩa hình học ở **Phase 1**. Giữ toàn bộ góc đều từ `angleStep` (mặc định 90°).
- Với mỗi polygon, chọn tối đa 4 hướng cạnh dài (chiều dài >=25% cạnh dài nhất, khác nhau ít nhất 2° modulo 180°). Bỏ qua circle và polygon có toàn bộ hướng cạnh được chọn gần trục tọa độ (trong 2° modulo 90°).
- Hướng đích gồm trục tọa độ và tối đa 4 hướng cạnh dài đại diện của dataset, gom modulo 90°; khi xét một loại, bỏ hướng chỉ lấy từ chính nó. Tạo góc bằng hiệu hướng đích và hướng cạnh, cộng các bội 90°, làm tròn góc đến 6 chữ số thập phân, loại góc gần góc đều hoặc ngoài bounds. Không hard-code ID, góc hay kết quả dataset.
- Xếp hạng theo độ dài cạnh tương đối nhân trọng số hướng đích (1 cho trục, .65 cho cạnh mảnh khác), cộng .8 * log(AABB nhỏ nhất trong các góc đều / AABB ở góc mới). Giữ tối đa `rotationLimit` (mặc định 4, range 1–8), cách nhau ít nhất 2°. Đây là heuristic chọn orientation, không đảm bảo mọi contact hay min-area rectangle.
- Giới hạn thời gian sinh orientation bằng 5% ngân sách search; không tăng candidate cap 256/orientation, beam width, hay deadline. Tăng số orientation vẫn có thể tăng tổng chi phí và thu hẹp số state được duyệt trong thời hạn. Cache NFP sử dụng góc thực và ID như trước.
- Xoay vertex gốc bằng phép biến đổi cứng, chuẩn hóa bằng bounding box, không đổi thứ tự vertex, không đổi output schema hoặc clearance. Phase 2 chỉ thêm mảnh ở các góc đều như trước để cô lập ảnh hưởng Phase 1; vẫn kiểm tra va chạm với polygon ở góc bất kỳ đã đặt.
- `nfp-portfolio-rotation`: portfolio-beam với thêm lượt rotation K=min(2,beamWidth) ở cuối và 20% ngân sách dành cho lượt này. Nghiệm được kiểm tra và giữ incumbent tốt nhất. Không bảo đảm bằng portfolio-beam chạy riêng với toàn bộ ngân sách.
- Metrics: `rotation.types` chứa các góc mới theo loại, `rotation.extraInCell` đếm số mảnh dùng góc mới trong cell thắng, `cellTrials[].extraAngles` và `portfolio.attempts[].rotation` lưu thông tin dù lượt rotation không thắng.

Hai mode có trên CLI và Offline Lab. Không thêm dependency, mode mặc định vẫn baseline, không đổi Pair Packing.

## Chạy thử

```bash
node experiments/periodic-boundary/run.js nesting-lab/datasets/07-IU-test01.json output.json \
  --mode nfp-portfolio-rotation --time-ms 120000 --angle-step 90 --rotation-limit 4 --metrics metrics.json
node experiments/periodic-boundary/test-rotation.js
python experiments/periodic-boundary/compare-rotation.py /path/to/main /path/to/pr4 --repeats 3 --time-ms 5000
python experiments/periodic-boundary/compare-rotation.py /path/to/main /path/to/pr4 --repeats 1 --time-ms 120000
python experiments/periodic-boundary/rotation-fixtures.py /tmp/rotated-fixtures
python experiments/periodic-boundary/compare-rotation.py /path/to/main /path/to/pr4 --repeats 1 --time-ms 120000 --dataset-dir /tmp/rotated-fixtures
```

## Kiểm tra hình học và giới hạn

Regression test mảnh 100×10 ở góc atan2(3,4) trên tấm 105×25: mode beam 90° không đặt được; cả hai mode rotation đạt 2 bộ hợp lệ. Test không phải dataset chính thức. Cùng test kiểm tra polygon vuông góc/circle không thêm góc, giới hạn cấu hình và watchdog.

Pilot với K=2/4, limit=4/8 ở 10s: tăng góc lên 8 không đem lại cải thiện trên 02, 04, 05, 07; 05 có thể giảm từ 4 xuống 2 bộ so với limit 4. Giữ K=2, limit=4 cho thí nghiệm chính. Đây là tuning trên các mẫu đã biết, không phải holdout.

Benchmark phụ xoay cứng toàn bộ polygon trong 05 và 07 theo phép quay (cos,sin)=(4/5,3/5), tịnh tiến về gốc AABB; không đổi hình, số lượng, kích thước tấm. Dữ liệu được tạo để kiểm tra độ nhạy với orientation đầu vào, do đó ưu ái phương pháp căn cạnh và không đại diện cho dữ liệu IU mới. Không gộp với benchmark 7 mẫu gốc.

Giới hạn: chỉ sinh angle từ cạnh, không tìm góc tối ưu liên tục, không refinement quanh nghiệm sau khi dựng cell; chưa có holdout IU mới, checker IU và browser thật chưa kiểm tra.

## Benchmark so sánh

Node v24.24.0; AMD EPYC 9V74; angleStep=90, candidates=256/orientation/state, maxLayers=2, maxReleaseFraction=.5. Xoay thứ tự các mode theo lần lặp, chạy tuần tự cùng host; validator chung kiểm lại mọi output. CLI wall-clock gồm thời gian khởi động và ghi file, không phải thời gian checker IU. Các số dưới đây là từ lượt chạy hiện tại, không so timing qua các phiên benchmark khác.

### 5 giây, 3 lượt/mode/dataset (84 lượt)

| Dataset | Main | PR4 beam portfolio | Beam rotation | Rotation portfolio |
|---|---:|---:|---:|---:|
| 01 | 18 | 18 | 18 | 18 |
| 02 | 7 | 8 | 8 | 8 |
| 03 | 6 | 6 | 6 | 6 |
| 04 | 4 | 6 | 4 | 6 |
| 05 | 5 | 5 | 4 | 5 |
| 06 | 30 | 36 | 36 | 36 |
| 07 | 19 | 19 | 19 | 19 |

Median CLI ms:

| Dataset | Main | PR4 beam portfolio | Beam rotation | Rotation portfolio |
|---|---:|---:|---:|---:|
| 01 | 165 | 922 | 365 | 1070 |
| 02 | 115 | 666 | 316 | 816 |
| 03 | 114 | 1371 | 418 | 1475 |
| 04 | 165 | 2181 | 516 | 2471 |
| 05 | 265 | 3930 | 1177 | 4177 |
| 06 | 264 | 4338 | 919 | 4385 |
| 07 | 516 | 4887 | 3223 | 4479 |
| Tổng median | 1604 | 18294 | 6932 | 18873 |

Tổng median WA (mm²): Main 25,906,922.87; PR4 beam portfolio 22,393,756.51; Beam rotation 25,476,217.79; Rotation portfolio 22,393,756.51. So với Main giảm 13.56% WA ở portfolio; so với PR4 không đổi WA, tổng median CLI tăng 3.17%. Mode độc lập giữ 19 set IU Test 1 trong cả 3 lượt, cell sử dụng 2 mảnh ở góc mới. Dataset 05 sử dụng 5 mảnh ở góc mới và cho 4 set (beam K2 cũ thường 2; không thay baseline 5 set). 04 vẫn cần nhánh Beam K8 cũ để đạt 6 set. Không suy diễn lợi ích runtime riêng của Rotation từ việc so một lượt Beam K2 với portfolio nhiều lượt. Dữ liệu: [rotation-5s.jsonl](evidence/rotation-5s.jsonl).

### 120 giây, 1 lượt/mode/dataset (28 lượt)

Cùng số bộ như bảng 5 giây cho cả bốn mode. Tổng WA không đổi. IU Test 1 CLI: Main 465 ms; PR4 18122 ms; Beam rotation 3784 ms; Rotation portfolio 21235 ms. Không có tăng số bộ so với PR4 trên các dataset gốc. 112/112 lượt gốc hợp lệ. Dữ liệu: [rotation-120s.jsonl](evidence/rotation-120s.jsonl).

### Stress test orientation đầu vào (120 giây)

Hai mẫu phụ tạo bằng phép quay cứng 36.8698976458° như mô tả ở trên; không gộp với WA của bộ 7 mẫu. Đây là phép thử robustness có chủ đích chứ không phải holdout mới.

| Mẫu xoay | Main | PR4 beam portfolio | Beam rotation | Rotation portfolio |
|---|---:|---:|---:|---:|
| Garment | 4 | 5 | 4 | 5 |
| IU Test 1 | 10 | 12 | 18 | 18 |

IU Test 1 sau xoay: WA lần lượt 6,243,850; 5,692,620; 4,038,930; 4,038,930 mm². Rotation portfolio thêm 6 set (+50%) và giảm 29.05% WA so với PR4. Cả 18 set có từ Phase 1; 3 mảnh trong cell sử dụng góc mới. CLI lần lượt 1067, 33785, 6085, 38430 ms. Garment sau xoay không cải thiện so với PR4. Dữ liệu: [rotation-stress-120s.jsonl](evidence/rotation-stress-120s.jsonl).

120/120 lượt benchmark (112 gốc + 8 stress) hợp lệ. Cả 9 bộ test tự động pass: solver (13), geometry (26), NFP (10,559 phép so khoảng cách), portfolio, beam, rotation, deadline, offline worker, app. Baseline IU Test 1 placement-for-placement vẫn qua regression.

## Kết luận

Không có lợi ích WA trên 7 mẫu gốc, nhưng orientation đầu vào có thể ảnh hưởng lớn và refinement theo cạnh giúp phục hồi chất lượng trên IU Test 1 xoay cứng. Khác với Pair Packing, refinement có bằng chứng bổ sung khả năng tìm kiếm khi góc 90° không phù hợp, không chỉ tạo nghiệm tương đương nhanh hơn. Giữ nhánh thử nghiệm chờ quyết định; có cơ sở xem xét merge dưới mode tùy chọn, không đổi default. Chưa có bằng chứng lợi ích trên test IU chính thức mới; không gộp stress test với bộ benchmark gốc. Hướng tiếp theo: concavity-aware scoring hoặc compaction của cell, độc lập với rotation.
