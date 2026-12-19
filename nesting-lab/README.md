# Nesting Lab — IT Hackathon 2026

Bản thử nghiệm 0.2: visualizer, validator và giao diện chạy baseline Two-phase Hierarchical Packing.

## Chạy offline

Mở `index.html` bằng Brave/Firefox/Chromium sau khi giải nén. Không cần server,
npm install hay Internet. Giữ nguyên cấu trúc repo vì trang dùng chung solver
trong `experiments/periodic-boundary/`. Bản HTML độc lập v0.1 trước đó không
có solver mới. Dữ liệu được xử lý trong trình duyệt, không được gửi đi.

1. Chọn một trong [7 dataset](datasets/README.md) hoặc **Nhập input JSON** (chỉ input là đủ). Mẫu mới bắt đầu với bố cục rỗng.
2. Chọn chế độ `baseline` (mặc định), `baseline-global`, `nfp` `nfp-global` hoặc `nfp-portfolio` (thử nghiệm). Có thêm `nfp-beam` (pha 1, mặc định K=4) và `nfp-portfolio-beam` (portfolio thêm các lượt beam K=2,4,8 mặc định). Có thêm `nfp-beam-rotation` và `nfp-portfolio-rotation` (thử nghiệm, xem [ROTATION.md](../experiments/periodic-boundary/ROTATION.md)). Mode portfolio giữ nghiệm tốt nhất qua nhiều chiến lược trong cùng ngân sách; mặc định vẫn là baseline. Hai chế độ có hậu tố `-global` thử chèn thêm bộ vào mọi khoảng trống sau sửa biên, giữ nguyên các mảnh đã xếp. Xem [kết quả so sánh](../experiments/periodic-boundary/NFP.md). Đặt ngân sách tìm kiếm, bước xoay, số lớp mở rộng và tỷ lệ mở khóa (mặc định
   5 giây, 90°, 2 lớp, 50%).
3. Bấm **Chạy solver**. Web Worker chạy chính solver của CLI ở background.
   **Dừng** hủy lần chạy và giữ bố cục trước đó.
4. Chọn **Pha 1** hoặc **Pha 2** để chuyển giữa hai snapshot. Mặc định hiển
   thị pha 2. Xuất output JSON theo bố cục đang hiển thị, hoặc metrics JSON
   của lần chạy gốc riêng.
5. Xem log từng lớp và ROI ở dưới canvas. Chỉnh sửa thủ công không thay đổi
   snapshot solver đã lưu; chọn lại pha để phục hồi snapshot.
6. Hai đường chấm đỏ đi qua X/Y lớn nhất của pha 1 (từ metrics) cho thấy vùng lõi
   và phần chữ L ban đầu. Đường giữ nguyên ở cả hai snapshot và khi chỉnh sửa
   thủ công để đối chiếu; không biểu diễn lõi đã mở khóa theo từng layer.
   Đường chỉ xuất hiện khi pha 1 có nghiệm, tự ẩn khi nạp input mới.

Nếu trình duyệt chặn Blob Worker khi mở file cục bộ, chạy tùy chọn
`python3 -m http.server 8000` từ root repo rồi mở
`http://localhost:8000/nesting-lab/`. Không cần API backend.

## Tương tác trên canvas

- Nạp output JSON tùy chọn sau khi nhập đúng input; đổi input sẽ xóa bố cục hiện tại.
- Bấm chọn mảnh và kéo trực tiếp để di chuyển. Với đa giác, kéo tay nắm ↻
  để xoay quanh trung bình các đỉnh; hình tròn không cần xoay. Không còn
  panel chỉnh tọa độ/góc bằng số. Kéo/xoay chỉ chấp nhận vị trí nằm trong vải,
  đủ khe 1 mm; nếu vị trí thử không hợp lệ, giữ vị trí hợp lệ gần nhất đã nhận.
  Validator vẫn báo lỗi cho output JSON nhập từ bên ngoài; không tự sửa hình sai.
- Chuột phải trực tiếp trên đa giác hoặc hình tròn để mở menu đổi Set ID/xóa mảnh.
  Menu tự đóng khi bấm ngoài, Escape hoặc chuyển bố cục. Dùng chuột phải để
  đổi Set ID; thanh canvas hoặc phím Delete để xóa mảnh đã chọn.
- Thêm mảnh tự động vào bộ có Set ID lớn nhất nếu còn thiếu loại mảnh;
  nếu bộ đã đủ số lượng, tạo ID tiếp theo. Chặn thêm loại đã đủ trong bộ
  đang xây dựng. Tìm vị trí trống hợp lệ bằng heuristic có giới hạn thời gian;
  nếu không tìm được thì không thêm (không chứng minh không còn vị trí hợp lệ).
- Zoom bằng con lăn, bật Pan rồi kéo canvas, Fit để trở lại toàn tấm.
- Xuất input, placements và report JSON.

## Cấu trúc

- geometry.js: kiểm tra hình học độc lập, dùng trong browser hoặc Node.js (CommonJS).
- app.js / index.html: giao diện offline.
- solver-worker.js: tạo Blob Web Worker từ cùng factory hình học và solver.
- test-worker.js / test-app.js: kiểm tra worker protocol và wiring giao diện (Node).
- datasets/: 7 input JSON và manifest danh sách mẫu.
- fixtures.js: dữ liệu nhúng từ manifest cho giao diện offline.
- test-fixtures.js: 11 fixture kiểm thử hồi quy cũ, không xuất hiện trong dropdown.
- make_fixtures.py: đọc manifest và input JSON, sinh lại fixtures.js (không thay đổi dataset).
- test.js: kiểm thử hồi quy geometry và toàn bộ fixture.
- check.js: CLI kiểm tra input/output tùy ý.

```bash
node test.js
node test-worker.js
node test-app.js
node check.js ../experiments/periodic-boundary/evidence/02-concave.input.json ../experiments/periodic-boundary/evidence/02-concave.manual-8.output.json
python3 make_fixtures.py
```

CLI exit code: 0 hợp lệ, 1 vi phạm ràng buộc, 2 lỗi đọc/JSON/cách gọi.

## Kiểm tra ràng buộc

- Kiểm tra cấu trúc input, số loại/mảnh, đa giác đơn CCW, bán kính nguyên dương.
- Tìm phép quay + dời khớp nhất bằng trung bình đỉnh và phép quay số phức.
  Kiểm tra sai lệch Euclid của từng đỉnh <= 1e-6 mm; không cho lật hay scale.
- Kiểm tra hình đã khớp nằm trong biên (eps = 1e-6); không áp khe cắt tới mép vải.
- Tính khoảng cách Euclid hình học vector: polygon-polygon, circle-polygon,
  circle-circle. Hình tròn không xấp xỉ bằng đa giác.
- Sweep theo bounding box trước khi tính khoảng cách chính xác.
- Kiểm tra đúng số lượng theo piece_id / set_id; ghi nhận mỗi bộ lỗi một lần.
- WA = L*W - n*A_set; utilization = n*A_set/(L*W); diện tích bộ tính từ input gốc.
- Cận trên diện tích chỉ là cận trên, không dự đoán tính khả thi.
- Output rỗng hợp lệ, n=0.

## Phạm vi và giới hạn

Đây là validator kiểm tra lại bố cục theo mô tả đề, dùng chung primitive hình học với solver, KHÔNG phải checker chính thức
của ban tổ chức. Chưa đối chiếu kết quả với checker chính thức. Số thực IEEE 754
double được dùng; không phải thư viện robust/exact arithmetic. Các trường
hợp suy biến, cực lớn hoặc sát ngưỡng cần đối chiếu thêm. Độ chính xác tối đa
6 chữ số thập phân của input được xem là cam kết dữ liệu, không kiểm tra
số chữ số trên văn bản JSON. Công cụ chấp nhận L/W tùy chỉnh để thử nghiệm
và cảnh báo nếu không phải 6000 × 1500.

Đề mô tả cả việc loại các bộ lỗi và việc tính toàn test là không hợp lệ.
Công cụ hiển thị n/WA sau khi loại bộ lỗi và strictWaste = L*W nếu có lỗi,
không giả định đây là cách chấm chính thức. Với cặp mảnh vi phạm khe,
hai bộ liên quan đều bị đánh dấu. Một placement không có set_id hợp lệ
không thể gắn vào bộ cụ thể và làm toàn output invalid.

Trình hiển thị vẽ bản sao khớp chính xác khi có thể, nếu không dùng tọa độ
đã nộp để quan sát lỗi. Tọa độ xoay quanh trung bình đỉnh, hợp lệ theo đề.
Chế độ mặc định dùng Single-set Periodic Packing + Bounded Adaptive Boundary Repair.
CLI và Lab giữ bản hợp lệ gần nhất trong khi Worker tìm kiếm. Khi hết giờ, bộ giám sát trả bản đã nhận. Nút Dừng vẫn giữ bố cục trước khi chạy.

## Fixture

7 dataset được chọn trực tiếp trong dropdown, mỗi mẫu mở với bố cục rỗng.
Khi thay đổi manifest hoặc input JSON, chạy `python3 make_fixtures.py` trong
thư mục này để đồng bộ giao diện offline.

11 fixture hồi quy cũ được lưu riêng trong test-fixtures.js:

- Hai bộ hợp lệ, xoay 90°, chạm biên, khe đúng 1 mm.
- Hình tròn trong hõm chữ L, khe đúng 1 mm.
- Khe thiếu 0.5 mm.
- Lật đa giác.
- Vượt biên.
- Thiếu mảnh.
- Thiếu đỉnh.
- Hai hình tròn cách đúng 1 mm.
- Output rỗng.
- Một bộ lỗi, một bộ hợp lệ.
- Va chạm giữa hai bộ.

Kiểm thử worker dùng Node worker_threads; kiểm thử UI dùng DOM stub.
Chưa kiểm tra trực tiếp trên Chromium/Brave vì không có browser binary hoạt động
trong môi trường xây dựng.
