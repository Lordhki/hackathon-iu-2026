# Experiment 01 — Single-set Periodic Packing + Adaptive Boundary Search

Baseline Two-phase Hierarchical Packing, **không phải solver cuối cùng**. Node.js >= 18, không cần npm install.
Dùng chung geometry engine với Nesting Lab; JSON là data contract, chưa cần server.
    
Xem [NFP và chèn toàn tấm](NFP.md) để chạy và so sánh bốn chế độ. Các kết quả lịch sử dưới đây mô tả baseline.

## Chạy từ root repo

```bash
node experiments/periodic-boundary/run.js \
  experiments/periodic-boundary/evidence/02-concave.input.json result.json \
  --phase1 periodic.json --metrics metrics.json
node nesting-lab/check.js experiments/periodic-boundary/evidence/02-concave.input.json result.json
node experiments/periodic-boundary/test.js
node nesting-lab/test.js
node experiments/periodic-boundary/benchmark.js
```

Ngoài CLI, mở `nesting-lab/index.html` bằng trình duyệt, nhập input JSON,
hoặc chọn dataset trong dropdown, bấm **Chạy solver**, rồi chọn **Pha 1** hoặc **Pha 2**. Giao diện chạy cùng
mã solver trong Web Worker, không cần server hoặc nhập output thủ công. Vẫn
có thể nạp `periodic.json` và `result.json` từ CLI để so sánh. Metrics
được xuất riêng khỏi JSON chấm điểm. Benchmark chấp nhận thư mục có các file `*.input.json` và ngân sách
tính toán (ms) làm hai đối số tùy chọn.

## Thuật toán

Xem [Algorithm references & implementation traceability](REFERENCES.md) để đối chiếu các bước hiện tại với mã nguồn, tài liệu tham khảo và heuristic riêng của dự án; không đồng nhất boundary repair với LNS/VNS đầy đủ.

1. Tính cận trên diện tích. Tiền xử lý các hướng xoay rời rạc và sắp xếp
   mảnh theo diện tích giảm dần.
2. Pha 1 — Single-set Periodic Packing: thử một số chiều dài cho cell chứa đúng một bộ. Greedy theo
   AABB/vertex contact + sparse grid, dùng kiểm tra khoảng cách hình thực;
   chọn cell cho nhiều bộ nhất khi lặp theo lưới chữ nhật. Lưu riêng bố cục pha 1.
3. Pha 2 — Individual Piece Packing / Boundary Repair: thử vùng chữ L ngoài hình chữ nhật bao pha 1 (layer 0).
   Mở rộng bằng tháo các cell bên phải và/hoặc trên, nhưng giữ lõi cố định.
   Mỗi layer bắt đầu từ bố cục pha 1, repack các mảnh theo từng bộ hoàn chỉnh;
   cả lần thử có thể thất bại, nhưng nghiệm tốt nhất luôn được giữ riêng.
   Chỉ dùng AABB để giới hạn miền tìm kiếm, collision dùng đa giác/hình tròn thực.
4. Ghi metrics và kiểm tra lại toàn bộ nghiệm. Không xuất bộ thiếu.

## Tham số (mặc định)

| Flag | Giá trị | Ý nghĩa |
|---|---:|---|
| `--mode` | baseline | baseline, baseline-global, nfp, nfp-global, nfp-portfolio, nfp-beam, nfp-portfolio-beam |
| `--beam-width` | 4 (beam), 8 (portfolio-beam) | 1–8; K của beam hoặc K tối đa của portfolio-beam |
| `--time-ms` | 5000 | Ngân sách tổng, pha 1 dùng tối đa 40% thời gian tìm kiếm |
| `--angle-step` | 90 | Bước lấy mẫu góc tính theo độ, từ 0 đến <360 |
| `--max-layers` | 2 | Số lần mở rộng sau layer 0 |
| `--max-release-fraction` | 0.5 | Tối đa tỷ lệ cell pha 1 được tháo; làm tròn xuống |
| `--candidates` | 256 | Số ứng viên vị trí tối đa thử mỗi hướng |
| `--roi-patience` | 0 | Tắt dừng ROI; >0 bật experimental stopping |
| `--min-roi` | 0 | Ngưỡng ROI (mm²/ms) khi không tăng incumbent |

Khi không có nghiệm pha 1, layer 0 có thể thử toàn tấm. Mặc định không mở
rộng quá 50% số cell; `--max-layers 0` chỉ thử vùng dư cố định. Có chặn
20.000 mảnh trong API để tránh dữ liệu cực nhỏ làm tràn bộ nhớ. Không phải
cận toán học. API đồng bộ kiểm tra giờ giữa các bước. CLI và Lab có thêm bộ giám sát Worker.

## ROI / residual space

R là hình chữ nhật cố định bao pha 1, không thay đổi khi mở rộng.
S = diện tích R trừ diện tích các mảnh thực giao với R. Polygon dùng clipping,
circle dùng tích phân đoạn tròn; không xấp xỉ tròn thành đa giác.
Mỗi layer log vùng lõi, số bộ bị tháo, số bộ thử được, incumbent, S,
deltaS = S trước - S hiện tại và ROI = deltaS / thời gian layer (mm²/ms).
S đo trên kết quả **lần thử**, có thể tăng do repack thất bại; incumbentS đo
riêng trên nghiệm tốt nhất. Các vòng restart từ pha 1, không phải quỹ đạo
dịch chuyển liên tục. ROI mặc định chỉ được quan sát; thử ngưỡng dừng riêng.
    
## Kiểm chứng ban đầu

Node 24, fixtures tổng hợp ban đầu (11 fixture nhưng **chỉ 3 hình học khác nhau**,
các fixture còn lại dùng để kiểm chứng lỗi output của visualizer).
Kết quả đại diện, ngân sách 5 giây, mặc định:

| Input | Area upper bound | Single-set Periodic Packing | Periodic + fixed L-region | Periodic + adaptive boundary repair |
|---|---:|---:|---:|---:|
| 01-rectangles | 7 | 4 | 5 | 5 |
| 02-concave | 16 | 5 | 5 | 7 |
| 08-circles | 15 | 9 | 9 | 9 |

Kết quả ban đầu trên nhóm fixture hồi quy. Fixture lõm chứng minh có instance
mà mở vùng biên có ích; không chứng minh cải thiện chung trên dataset thực.
Số đo runtime từ synthetic fixture nhỏ không đại diện cho giới hạn 120 giây.

Bộ 6 dataset mới hiện nằm trong `nesting-lab/datasets/`. Benchmark mặc định
đọc thư mục này; dữ liệu hồi quy cũ được giữ trong `nesting-lab/test-fixtures.js`. Xem [bảng benchmark 90° và 15°](../../nesting-lab/datasets/README.md). Toàn bộ 49 kiểm thử hiện tại đã pass (25 geometry/fixture, 11 solver, 3 worker, 10 UI wiring).

## Giới hạn / nghiên cứu sau

- Cell chứa một bộ, lưới chữ nhật, không interlock giữa các cell; chưa Multi-set Periodic Packing, Multi-pattern Packing hoặc lattice nghiêng.
- Riêng baseline không dùng NFP, không matching lồi-lõm chuyên sâu, không search góc liên tục.
- Đặt từng bộ bằng greedy; không tìm kiếm toàn cục khi một bộ không đặt hết.
- Giới hạn vùng theo AABB, bỏ sót hình gài vào các lõm ở lõi bị khóa.
- Thử lại từ pha 1, chưa incremental caching hoặc LNS nâng cao.
- Solver và validator dùng chung geometry.js (kiểm tra riêng bố cục nhưng
  không độc lập về primitive); chưa đối chiếu checker chính thức.
- Không chốt JS cho phiên bản cuối; Jagua/Sparrow vẫn là hướng POC riêng.

## 2026-12-18 — Phát hiện bỏ sót vùng lõi trên 02-concave

Thực nghiệm manual bằng Nesting Lab: dữ liệu `experiments/periodic-boundary/evidence/02-concave.input.json`,
ngân sách 5000 ms, bước xoay 90°, tối đa 2 lớp và mở khóa 50%.

| Kết quả | Số bộ | Utilization |
|---|---:|---:|
| Pha 1 | 5 | 30,91% |
| Pha 2, layer 1 | 6 | 37,09% |
| Pha 2, layer 2 | 7 | 43,27% |
| Bổ sung thủ công vào nghiệm pha 2 (không dịch chuyển 7 bộ cũ) | 8 | 49,45% |

Người dùng cung cấp một bộ thứ 8 (L quay -160°, C) đặt trong vùng dư.
Tệp [evidence/02-concave.manual-8.output.json](evidence/02-concave.manual-8.output.json)
ghép 7 bộ baseline tái lập với đúng hai mảnh người dùng cung cấp.
Kiểm tra từ root:

```bash
node nesting-lab/check.js experiments/periodic-boundary/evidence/02-concave.input.json experiments/periodic-boundary/evidence/02-concave.manual-8.output.json
```

Validator xác nhận 8 bộ hợp lệ; khe nhỏ nhất từ L mới đến các mảnh khác
khoảng 6,99 mm. Không phải checker chính thức hay chứng minh tối ưu.

Metrics của hai lần chạy do người dùng gửi: 21,6 ms và 25,9 ms tổng,
`stopReason: max_layers`, chứ không hết ngân sách. Layer 1 có thêm một bộ
dù deltaS ≈ 0; layer 2 deltaS ≈ 282.864 mm² (giảm diện tích dư trong R).
Điều này minh họa nhược điểm của việc lấy deltaS riêng lẻ làm tiêu chí dừng.

Nguyên nhân: `placeOne` loại vị trí có x < rx và y < ry trong hình chữ nhật
lõi, dù các mảnh ở lõi chỉ chiếm một phần. Khóa mảnh không cần đồng nghĩa
với khóa toàn bộ không gian bên trong lõi.

Thí nghiệm cục bộ (không thay đổi solver đã commit): giữ nguyên 7 bộ,
cho phép existing candidate search đặt thêm mảnh trên toàn tấm
(core = [0,0]), vẫn bước 90°. Thu được 8 bộ hợp lệ với cách đặt khác
(L quay 180°); một lượt đo tăng thêm khoảng 24,8 ms. Đây là kết quả
single-fixture, không phải benchmark thống kê.

Đã tích hợp phép chèn sau sửa biên trong hai chế độ có hậu tố `-global`.

### Pair Packing (thử nghiệm)

Hai mode mới `nfp-pair` và `nfp-portfolio-pair` thử ghép các mảnh trong cùng bộ thành cặp cứng trước khi xây cell tuần hoàn. Xem [PAIR.md](PAIR.md) để biết giới hạn, benchmark và lệnh chạy. Không đổi chế độ mặc định.
