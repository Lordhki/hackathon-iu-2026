# Pair Packing — thử nghiệm trên NFP + Beam

Baseline của nhánh này: PR #4 tại `f445e2b19fa41ecc86383407d5a76c531fd43902`.
Main tham chiếu: `e73a2fd78e37bbedf466f030eb0434b8f4f2bb58`.

## Thiết kế

- `nfp-pair`: tìm mẫu cặp từ NFP của từng cặp loại/góc quay (bao gồm hai bản sao cùng loại nếu quantity cho phép). Cho phép dịch chuyển âm trước khi chuẩn hóa cả cặp về gốc. Xét vertex và giao với các đường căn AABB, hoặc 64 mẫu trên NFP tròn.
- Chỉ giữ contact làm diện tích AABB chung nhỏ hơn tổng AABB từng mảnh; xếp hạng theo tỷ lệ tiết kiệm AABB có trọng số diện tích cặp trong bộ. Kiểm tra lại khoảng cách thật >= 1.00001 mm (tolerance solver 1e-9), không sử dụng polygon gộp hay bao chữ nhật làm hình va chạm.
- Thử tối đa 12 cặp loại theo tổng diện tích, 256 cặp orientation, 48 ứng viên/orientation, hai template hợp lệ/orientation. Tối đa 16% thời gian search cho template generation. Với mỗi width, thử tối đa 4 seed; thử lấp bằng NFP/Greedy, một số lượt tiếp tục chèn cặp cứng. Mỗi cặp dùng tối đa 4 template phù hợp và tối đa 4 anchor hợp lệ mỗi thành viên, theo bộ sinh candidate cũ.
- Mỗi template tiêu thụ đúng hai instance từ cùng bộ. Hai mảnh luôn kiểm tra riêng với spatial index; output giữ id, set_id, vertices/center và độ chính xác ban đầu. Các mảnh còn lại dùng thuật toán đặt một mảnh nếu không tìm được cặp. Chỉ cell đủ bộ mới được lặp. Phase 2 vẫn dùng NFP repair cũ, không có compaction hoặc di chuyển mảnh.
- `nfp-portfolio-pair`: portfolio-beam với thêm lượt pair cuối, giữ 15% ngân sách cho lượt thử này; không giả định kết quả tốt hơn portfolio-beam chạy riêng với toàn bộ ngân sách. Mode cũ không đổi; baseline vẫn mặc định.
- Metrics: `pairPacking` thống kê orientation, generated, checked, valid, templates, truncated; `cellTrials[].pair` ghi eligible, attempted, completed, winner (ID loại), groups (số cặp cứng của cell thắng). Portfolio lưu metrics của từng lượt pair ngay cả khi không thắng.

## Chạy

```bash
node experiments/periodic-boundary/run.js nesting-lab/datasets/07-IU-test01.json result.json \
  --mode nfp-portfolio-pair --time-ms 120000 --angle-step 90 --metrics metrics.json
node experiments/periodic-boundary/test-pair.js
python experiments/periodic-boundary/compare-pair.py /path/to/main /path/to/pr4 --repeats 3 --time-ms 5000
python experiments/periodic-boundary/compare-pair.py /path/to/main /path/to/pr4 --repeats 1 --time-ms 120000
```

Offline Lab có hai option mới cùng solver. Không thêm dependency. Cả CLI lẫn Worker dùng validator độc lập, supervisor và schema output cũ.

## Giới hạn

Đây là heuristic ghép cặp trong một set, không ghép qua các set, không giải bài toán matching tối ưu, không tối ưu đồng thời mọi template và không bảo đảm tìm được mọi vị trí contact. Nếu không có cặp phù hợp hoặc không hoàn thành cell, mode độc lập có thể rơi về Phase 2 không có cell; portfolio giữ incumbent đã được validate. Các dataset đều từng dùng ở thí nghiệm trước, không còn holdout mới. Chưa kiểm tra lại bằng checker IU chính thức hoặc browser thật.

## Benchmark

Node v24.24.0, AMD EPYC 9V74, 90°, candidate cap 256/orientation/state, maxLayers=2, maxReleaseFraction=.5. Dùng 7 dataset từ cùng manifest, tuần tự trên cùng host, xoay thứ tự mode theo trial. So với Main mặc định và PR4 `nfp-portfolio-beam` (K tối đa 8). Mỗi output được kiểm tra lại bằng cùng validator ngoài tiến trình solver. Thời gian CLI là wall-clock tính cả khởi động process và ghi file, không dùng thời gian của checker IU. WA = waste area (diện tích vật liệu thừa), thấp hơn tốt hơn. Không so ngang thời gian từ các thí nghiệm cũ do môi trường chạy có thể khác.

### 5 giây — 3 lần/mode/dataset (84 lượt)

| Dataset | Main | PR4 beam portfolio | Pair | Pair portfolio |
|---|---:|---:|---:|---:|
| 01 | 18 | 18 | 18 | 18 |
| 02 | 7 | 8 | 8 | 8 |
| 03 | 6 | 6 | 6 | 6 |
| 04 | 4 | 6 | 6 | 6 |
| 05 | 5 | 5 | 4 | 5 |
| 06 | 30 | 36 | 36 | 36 |
| 07 | 19 | 19 | 3–19 | 19 |

Median CLI ms:

| Dataset | Main | PR4 beam portfolio | Pair | Pair portfolio |
|---|---:|---:|---:|---:|
| 01 | 164 | 766 | 265 | 916 |
| 02 | 115 | 616 | 265 | 721 |
| 03 | 114 | 1321 | 468 | 1519 |
| 04 | 164 | 2092 | 567 | 2271 |
| 05 | 274 | 3833 | 917 | 4080 |
| 06 | 315 | 4226 | 1017 | 4628 |
| 07 | 465 | 4879 | 2772 | 4435 |
| Tổng median | 1612 | 17732 | 6270 | 18571 |

Tổng median WA (mm²): Main 25,906,922.87; PR4 beam portfolio 22,393,756.51; Pair độc lập 23,645,191.25; Pair portfolio 22,393,756.51. Pair portfolio giảm WA 13.56% so với Main nhưng không đổi WA so với PR4; tổng median CLI tăng 4.73% so với PR4. Mode độc lập tái tạo 6 bộ ở Hooks và 36 bộ ở Small pieces nhanh hơn portfolio (so sánh một heuristic với một danh mục nhiều heuristic, không phải tốc độ riêng của Beam Search). 06 có cell 4 cặp và 36 bộ từ Phase 1. Trên Test 1 mode độc lập có một lần chỉ đạt 3 bộ, hai lần đạt 19; deadline trong dựng cell là nguyên nhân quan sát được. Không đổi default. Dữ liệu: [pair-5s.jsonl](evidence/pair-5s.jsonl).

### 120 giây — 1 lượt/mode/dataset (28 lượt)

Số bộ như bảng 5s, ngoại trừ Pair độc lập đạt 19 ở Test 1 (Phase 1 = 18). WA tổng lần lượt: 25,906,922.87; 22,393,756.51; 23,645,191.25; 22,393,756.51 mm². Test 1 CLI lần lượt 465, 16463, 3173, 19778 ms. Không có mẫu nào tăng số bộ so với PR4 beam portfolio. Dữ liệu: [pair-120s.jsonl](evidence/pair-120s.jsonl).

112/112 lượt hợp lệ theo validator chung. 9 bộ test tự động pass gồm test solver (13), geometry (26), NFP (10,559 distance comparisons), portfolio, beam, pair, deadline, offline Worker, app. Các test kiểm tra cả output Phase 1, quantity lặp, circle/polygon, nhiều cặp cùng cell, rollback và watchdog. Kết quả Test 1 baseline được tái tạo placement-for-placement.

## Kết luận

Giữ Pair Packing trên nhánh thử nghiệm; chưa chọn làm mặc định hoặc thay portfolio-beam. Lợi ích rõ nhất là dựng cell tốt nhanh với nhiều mảnh lõm nhỏ, không phải tăng số bộ so với PR4 mới. Cần cải thiện chọn cặp bổ sung (ví dụ đa dạng loại và aspect ratio, matching theo lượng mảnh còn lại), đánh giá khả năng lặp của cả cell thay vì chỉ tính `AABB gain` và dùng bộ test IU mới trước khi khẳng định khái quát hóa. Có thể thử pair trước beam trong một lightweight portfolio, nhưng đó là thí nghiệm scheduling khác, chưa thực hiện.
