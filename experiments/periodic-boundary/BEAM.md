# Thử nghiệm Beam Search cho periodic cell

Branch dựa trên PR #4 sau portfolio (2dfb0c9e832e87b5dd3b51d94ce596dd7d877c5c). Giữ nguyên mặc định baseline, các mode và geometry engine của PR #4. Chỉ thêm hai mode opt-in:

- `nfp-beam`: NFP-assisted Beam Search ở pha 1, pha 2 giữ greedy repair. K=4 mặc định.
- `nfp-portfolio-beam`: portfolio có thêm các lượt beam K=2,4,8 (K tối đa mặc định 8); dùng chung ngân sách tổng. Thứ tự: greedy, NFP gốc, các lượt beam tăng dần K, rồi các lượt repeat score/span order/greedy-heavy đã có. Kết quả thắng vẫn chỉ được thay thế khi tăng số bộ hợp lệ.

`--beam-width` nhận 1–8. Với portfolio-beam thử các K trong tập {2,4,K} không lớn hơn K, loại trùng. K=1 là đối chứng một nhánh. UI giữ đơn giản, chỉ thêm mode.

## Thuật toán

- Mỗi trạng thái là một chuỗi placement hợp lệ của một bộ đang xây. Mỗi mảnh theo thứ tự diện tích như cũ; không thay thứ tự, góc hoặc cách tính NFP.
- Mỗi trạng thái mở rộng tối đa K placement hợp lệ từ hai nguồn candidate NFP/Greedy cùng scoring diện tích hộp bao hiện tại. Ngân sách 256 lượt đánh giá/góc áp dụng cho mỗi trạng thái, không phải cho cả tầng.
- Xếp hạng các trạng thái con bằng diện tích hộp bao và tie-break gốc; loại trùng theo các ID, góc và neo (7 chữ số lẻ), giữ tối đa K trạng thái. Ở tầng cuối ưu tiên số lần nhân bản cụm trên tấm vải rồi score.
- Chỉ commit cụm hoàn chỉnh. Các bề rộng thử vẫn như PR #4; chia đều phần thời gian pha 1 còn lại cho các bề rộng còn lại để hạn chế một beam chiếm hết thời gian. K=1 dùng lựa chọn placement gốc, nhưng lịch ngân sách bề rộng khác.
- Giới hạn K<=8: tối đa K^2 trạng thái con mỗi tầng, sau đó chỉ giữ K. Dùng lại cache NFP và validator độc lập. Các metrics từng bề rộng: expanded, children, duplicates, pruned, deadEnds, maxFrontier, depth, failure.
- Pha 2 và output schema không đổi. Các checkpoint hợp lệ của portfolio trước đó được giữ khi chạy beam. Chế độ beam độc lập còn hạn chế checkpoint pha 1 như PR gốc (gửi sau vòng thử bề rộng), không bảo đảm nghiệm tốt nhất ở deadline cực ngắn.

Beam Search không bảo đảm tối ưu. K lớn có thể cắt mất các nhánh thích hợp ở các tầng tiếp theo hoặc hết giờ. Điểm chọn trạng thái chưa nhìn trước mảnh còn lại; chưa thử backtracking, pair packing, rotation refinement hay ML.

## Tái hiện benchmark

Node v24.24.0, AMD EPYC 9V74, 90°, 256 ứng viên/góc/trạng thái, 2 lớp, release fraction 0.5. Main e73a2fd78e37bbedf466f030eb0434b8f4f2bb58; PR #4 2dfb0c9e832e87b5dd3b51d94ce596dd7d877c5c. Chạy tuần tự, luân phiên cấu hình mỗi lần lặp; đo CLI wall-clock gồm startup/ghi file, validate ngoài phần đo. Tất cả dataset đã được nghiên cứu nên không phải holdout độc lập.

```bash
python experiments/periodic-boundary/compare-beam.py /path/to/main /path/to/pr4 --time-ms 5000 --repeats 3
python experiments/periodic-boundary/compare-beam.py /path/to/main /path/to/pr4 --time-ms 120000 --repeats 1
node experiments/periodic-boundary/test-beam.js
```

## Kết quả 5 giây (126 lượt)

Ba lần lặp trên mỗi dataset/mode; tất cả output hợp lệ. K=8 có dao động do giới hạn thời gian của từng lượt dựng cụm.

| Dataset | Main | PR4 portfolio | K2 | K4 | K8 | Portfolio-beam |
|---|---:|---:|---:|---:|---:|---:|
| 01 | 18 | 18 | 18 | 18 | 18 | 18 |
| 02 | 7 | 8 | 8 | 8 | 8 | 8 |
| 03 | 6 | 6 | 6 | 6 | 6 | 6 |
| 04 | 4 | 4 | 4 | 4 | 6 | 6 |
| 05 | 5 | 5 | 2 | 2 | 2 | 5 |
| 06 | 30 | 31 | 36 | 35 | 5–35 | 36 |
| 07 | 19 | 19 | 19 | 19 | 3–19 | 19 |

Median CLI ms:

| Dataset | Main | PR4 portfolio | K2 | K4 | K8 | Portfolio-beam |
|---|---:|---:|---:|---:|---:|---:|
| 01 | 136 | 596 | 282 | 311 | 388 | 919 |
| 02 | 103 | 429 | 251 | 278 | 331 | 637 |
| 03 | 95 | 789 | 390 | 455 | 435 | 1299 |
| 04 | 143 | 1074 | 454 | 553 | 818 | 2004 |
| 05 | 221 | 1493 | 709 | 1061 | 1564 | 3746 |
| 06 | 236 | 2145 | 714 | 826 | 1477 | 4300 |
| 07 | 415 | 4748 | 2485 | 3002 | 2887 | 4887 |
| Tổng median | 1349 | 11275 | 5286 | 6485 | 7901 | 17791 |

Tổng WA portfolio-beam 22,393,756.51 mm² ở cả 3 lần lặp, giảm 13.56% so với Main (25,906,922.87) và 10.40% so với portfolio PR4 (24,993,316.23). Hooks thắng bằng K8, Small pieces bằng K2. Mẫu garment vẫn thất bại dựng cụm ở beam độc lập; greedy giữ 5 bộ. Không đổi mode mặc định.

Dữ liệu thô rút gọn: [beam-5s.jsonl](evidence/beam-5s.jsonl), giữ timing, số bộ, WA, hash output, thống kê beam từng width của mode độc lập và tóm tắt các lượt portfolio.

## Kết quả 120 giây (42 lượt)

Một lượt mỗi dataset/mode, 42/42 hợp lệ. Portfolio-beam giữ nguyên số bộ của cả 7 mẫu. Mode K8 độc lập ổn định hơn với ngân sách lớn: 36 bộ ở mẫu 06 và 19 ở Test 1. Các mode còn lại đạt cùng số bộ như 5 giây.

| Dataset | Main | PR4 portfolio | K2 | K4 | K8 | Portfolio-beam |
|---|---:|---:|---:|---:|---:|---:|
| 01 | 18 | 18 | 18 | 18 | 18 | 18 |
| 02 | 7 | 8 | 8 | 8 | 8 | 8 |
| 03 | 6 | 6 | 6 | 6 | 6 | 6 |
| 04 | 4 | 4 | 4 | 4 | 6 | 6 |
| 05 | 5 | 5 | 2 | 2 | 2 | 5 |
| 06 | 30 | 31 | 36 | 35 | 36 | 36 |
| 07 | 19 | 19 | 19 | 19 | 19 | 19 |

Test 1 CLI: Main 434 ms, PR4 portfolio 8048 ms, portfolio-beam 16863 ms. Không có cải thiện số bộ; chi phí thử nhiều chiến lược tăng rõ rệt. Chưa test checker IU chính thức hoặc browser thật. Tổng 168/168 lượt qua validator nội bộ. Dữ liệu: [beam-120s.jsonl](evidence/beam-120s.jsonl).
