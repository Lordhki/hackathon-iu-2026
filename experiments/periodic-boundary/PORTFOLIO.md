# Thử nghiệm NFP portfolio

Nhánh này giữ nguyên bốn mode của PR #4 và thêm mode opt-in `nfp-portfolio`; baseline vẫn mặc định. Không thay geometry NFP hay checker.

## Chiến lược

Các lượt tìm kiếm tuần tự có ngân sách chung; mỗi lượt giữ giới hạn 256 candidate/góc và dùng cùng vector validator. Kết quả chỉ thay thế incumbent nếu số bộ hoàn chỉnh tăng; hòa điểm giữ phương án trước. Checkpoint được công bố khi incumbent tăng và watchdog vẫn giữ nghiệm hợp lệ gần nhất. Với ngân sách quá ngắn, không đảm bảo tái hiện baseline chạy riêng trọn ngân sách.

| Thử nghiệm | Cách xây cụm | Giới hạn phần ngân sách tổng |
|---|---|---:|
| greedy | Baseline, diện tích hộp bao | 35% |
| nfp | NFP gốc, 128:128 | 45% |
| nfp-repeat-score | Điểm ưu tiên số lần lặp cụm ước tính trên toàn tấm, rồi diện tích | 35% |
| nfp-span-order | Xếp theo cạnh AABB lớn nhất ở góc đầu tiên trước trong pha 1 | 35% |
| nfp-greedy-heavy | NFP fraction bằng một nửa giá trị cấu hình (192:64 mặc định) | Thời gian còn lại |

Giới hạn mỗi lượt còn bị chặn bởi thời gian còn lại của portfolio (95% tổng). Lượt kết thúc sớm nhường thời gian cho lượt tiếp theo; watchdog của PR vẫn bảo vệ thời hạn. Điểm lặp là heuristic cho cụm chưa hoàn chỉnh, không phải cận chứng minh tối ưu. Mỗi thử nghiệm bắt đầu độc lập, không thực hiện beam search hay backtracking. Metrics mới: winner, số bộ/Phase 1, thời gian, ngân sách và lỗi mảnh đầu tiên ở từng bề rộng. Profile cấp trên thuộc nghiệm thắng; thời gian final là toàn portfolio.

## Benchmark độc lập

Main: e73a2fd78e37bbedf466f030eb0434b8f4f2bb58; PR #4: a1c65e21987ad5237a80058dcfa65eb907ee2235. Node v24.24.0, AMD EPYC 9V74, tuần tự, 90°, 256 ứng viên/góc, 2 lớp, release fraction .5. 84 lượt (5 giây, 3 lần/cấu hình) và 28 lượt (120 giây, 1 lần/cấu hình) đều qua validator chung. Chưa kiểm chứng checker IU hay trình duyệt thật. Các mẫu 05–06 đã được quan sát trong benchmark PR #4, nên không còn là holdout mù.

| Mẫu | Main | PR baseline | PR NFP | Portfolio | Nghiệm thắng |
|---|---:|---:|---:|---:|---|
| 01 | 18 | 18 | 18 | 18 | greedy |
| 02 | 7 | 7 | 8 | 8 | nfp |
| 03 | 6 | 6 | 6 | 6 | greedy |
| 04 | 4 | 4 | 4 | 4 | greedy |
| 05 | 5 | 5 | 2 | 5 | greedy |
| 06 | 30 | 30 | 5 | 31 | nfp-greedy-heavy |
| 07 | 19 | 19 | 19 | 19 | greedy |

Kết quả số bộ giống nhau ở cả hai ngân sách. Tổng WA Main 25,906,922.87; NFP 32,743,992.96; portfolio 24,993,316.23 mm² (-3.53% so với Main, -23.67% so với NFP). Mẫu 05 repeat-score xây được 4 bộ, mẫu 06 repeat-score xây được 30 bộ (NFP gốc không xây được cụm). Mẫu 06 greedy-heavy đạt 30 bộ pha 1 và thêm 1 bộ sửa biên. Mẫu 07 có cùng 19 bộ; median CLI 448/628/2149/4761 ms cho Main/PR baseline/NFP/portfolio. Tổng median CLI tương ứng 1395/2124/4752/11405 ms. Chi phí tìm kiếm tăng đáng kể, chưa khuyến nghị đổi mặc định.

Chạy lại (các checkout đã ở đúng revision):

```bash
python experiments/periodic-boundary/compare-portfolio.py /path/to/main /path/to/pr4 --time-ms 5000 --repeats 3
python experiments/periodic-boundary/compare-portfolio.py /path/to/main /path/to/pr4 --time-ms 120000 --repeats 1
node experiments/periodic-boundary/test-portfolio.js
```

Dữ liệu thô: [5s](evidence/portfolio-5s.jsonl), [120s](evidence/portfolio-120s.jsonl). CLI timing bao gồm khởi tạo và ghi file; validator chung chạy ngoài phần đo. Benchmarks là kết quả thử nghiệm không phải bảo đảm cải thiện trên dữ liệu ẩn.
