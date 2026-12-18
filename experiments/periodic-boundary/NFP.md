# So sánh Greedy, NFP và chèn toàn tấm

## Chạy lại

Từ thư mục gốc, dùng Node.js 18 trở lên. Không cần tải thư viện khi chạy.

```bash
node experiments/periodic-boundary/run.js nesting-lab/datasets/07-IU-test01.json result.json --mode nfp-global --time-ms 120000 --angle-step 90 --metrics metrics.json
node nesting-lab/check.js nesting-lab/datasets/07-IU-test01.json result.json
node experiments/periodic-boundary/compare.js 5000 3 > runs-5s.jsonl
node experiments/periodic-boundary/compare.js 120000 1 > runs-120s.jsonl
```

Trong Lab, dùng **Chế độ solver**. CLI và Lab truyền cùng cấu hình cho cùng hàm `solve`. Mặc định vẫn là `baseline`.

| Chế độ | Sinh ứng viên | Sau sửa biên |
|---|---|---|
| baseline | Greedy | Dừng |
| baseline-global | Greedy | Chèn toàn tấm |
| nfp | Greedy + NFP | Dừng |
| nfp-global | Greedy + NFP | Chèn toàn tấm |

Cả bốn chế độ giữ thứ tự diện tích giảm dần, lấy mẫu góc (mặc định 90°), chấm điểm theo diện tích hộp bao khi xây cụm và ưu tiên dưới rồi trái khi sửa biên. Pha 1 thử nhiều bề rộng để tạo cụm một bộ và lặp theo lưới. Pha 2 giữ cơ chế mở khóa từng lớp cũ. Bước chèn tiếp theo cố định **tất cả** mảnh của nghiệm tốt nhất sau sửa biên, bỏ giới hạn hình chữ nhật lõi, dùng lại chỉ mục không gian và hoàn tác toàn bộ bộ đang thử nếu thiếu dù chỉ một mảnh. Tìm trên toàn tấm vẫn là heuristic lấy mẫu.

## Kiểm tra ban đầu

Bản gốc lấy ứng viên từ hộp bao, tối đa 16 đỉnh mẫu mỗi vật cản và lưới thưa. Vùng lõi khóa kín loại cả khe trống. Bộ kiểm tra đã có phép khớp quay và tịnh tiến, kiểm tra số lượng, khoảng cách hình học và mép vải. Đã bổ sung kích thước mặc định độc lập cho L và W, đồng bộ mẫu 07 với manifest và giữ nguyên tên file.

[Bản gốc](evidence/07-original.json) lưu revision, cấu hình, mã băm input và 95 placement trước khi sửa. Test hồi quy so sánh từng placement sau vòng JSON. Test 1 dùng ID A–D trong file được cung cấp. Không đổi tên theo demo. Kết quả checker chính thức của baseline do người dùng báo. Các phép đo dưới đây dùng validator nội bộ.

[Thí nghiệm riêng trước khi thêm NFP](evidence/independent-global.jsonl) chạy một lần ở 5 giây trên 01–04 và 07. Hai chế độ Greedy cùng đạt 18, 7, 6, 4, 19 bộ. Trên fixture riêng `02-concave` (khác dataset 02), chèn toàn tấm tăng 7 lên 8, giữ nguyên các placement cũ. Thí nghiệm sơ bộ chạy trực tiếp trong Node trước khi có bộ giám sát. Chỉ dùng các lượt có cùng cơ chế giám sát bên dưới để so thời gian.

## Hình học và sai số

- Neo tại góc có tọa độ nhỏ nhất của hộp bao sau quay. Với vật cản A và mảnh B đã chuẩn hóa, tính tổng Minkowski A + (−B), sau đó dịch theo neo A. Phép đổi dấu chỉ dùng trong không gian tịnh tiến. Output giữ số lượng, thứ tự đỉnh và hình gốc. Tâm hình tròn được xuất bằng `center`.
- Dùng [Clipper JS 6.4.2](vendor/LICENSE.txt). Hợp các tứ giác quét giữa cạnh với cạnh cùng hai bản đa giác dịch theo đỉnh của nhau để bao gồm trường hợp chứa trọn. Giữ chiều contour của lỗ và mọi thành phần khi offset. Cache riêng mỗi lần chạy theo cặp ID có thứ tự, góc và khe, tối đa 512 mục hoặc 100.000 đỉnh.
- Tỷ lệ 10⁶ đơn vị/mm, làm tròn gần nhất, sai số mỗi tọa độ đầu vào tối đa 0,5 × 10⁻⁶ mm. Từ chối tọa độ nội bộ vượt 10¹² đơn vị. Cạnh cực ngắn có thể mất sau lượng tử hóa. Lỗi phép toán được ghi nhận và cho phép Greedy tiếp tục.
- Khe tìm kiếm 1,00001 mm, dung sai so sánh 10⁻⁹ mm. Offset tròn thêm 0,000005 mm để bù làm tròn. Dây cung xấp xỉ với tham số 0,002 mm có thể đi vào miền cấm, đặc biệt ở giao điểm. Không dùng contour để chứng nhận hợp lệ. Thử nghiệm lấy mẫu loại dải ±0,004 mm quanh ngưỡng khi so phân loại. Kiểm tra riêng khe đúng 1 mm mà validator chấp nhận nhưng solver bảo thủ có thể bỏ qua.
- Hai hình tròn dùng tiếp xúc giải tích. Cặp hỗn hợp dùng offset đa giác theo bán kính cộng khe, dịch theo tâm tương đối. Miền đặt trong tấm là [0,L−w] × [0,W−h], cho chạm mép. Sinh ứng viên từ đỉnh contour, cực trị tròn, giao với biên tấm, lõi và contour khác. Mọi ứng viên được chọn đều qua kiểm tra khoảng cách gốc. Validator kiểm tra lại bộ hoàn chỉnh với dung sai 10⁻⁶ mm.

## Ngân sách và số đo

Hai tham số nội bộ trong đối số options của `solve` hoặc `run` nhận số thực trong (0,1).

- `globalFraction=0.2` dành 20% thời gian tìm kiếm cho chèn toàn tấm, có thể bắt đầu sớm nếu sửa biên đã xong.
- `nfpFraction=0.5` chia 256 lượt đánh giá mỗi góc thành 128 Greedy và 128 NFP. Mỗi bên ít nhất một lượt khi bật NFP. Chuyển phần dư khi hàng đợi hết ứng viên có thể cải thiện. Thứ tự hòa ưu tiên Greedy. Đếm một lần mỗi vị trí đánh giá, khóa tọa độ làm tròn 7 số lẻ.

Giữ giới hạn 80 vật cản làm neo như baseline. Giới hạn số cạnh dùng khi quét giao điểm ở max(512, 32 × số lượt), số cặp xét tối đa 16 lần giới hạn cạnh. Giới hạn sinh NFP bằng nửa thời gian còn lại của lượt tìm kiếm. Một phép Clipper đồng bộ vẫn có thể vượt mốc này.

`profile` ghi số ứng viên sinh ra, số duy nhất sau lọc, số đã thử, hợp lệ và được chọn cùng thời gian sinh và đánh giá theo nguồn. Thời gian sắp xếp và điều phối nằm trong tổng thời gian. `shared` đếm vị trí trùng giữa hai nguồn. `selected` tính cả lượt xây cụm và thử bộ sau đó bị bỏ. `geometry` ghi cache, thời gian tính, lỗi, lần dùng dự phòng và lần cắt ngắn. `insertion` ghi số bộ trước và sau bước chèn.

CLI và Lab dành 95% ngân sách cho tìm kiếm, tính cả khởi tạo. Ở 120 giây, kết thúc tìm kiếm dự kiến ở giây 114. Mỗi nghiệm cải thiện được kiểm tra rồi sao chép sang luồng giám sát. Đến giây 118 luồng này trả bản hợp lệ đã nhận gần nhất, ban đầu là nghiệm rỗng, và dừng Worker. Còn 2 giây dự phòng cho trả kết quả và ghi file. Bộ hẹn giờ phụ thuộc lịch chạy hệ điều hành, trình duyệt và I/O. Gọi trực tiếp `solve` chỉ kiểm tra thời gian giữa các bước, dùng `supervised.run` cho Node khi cần ngắt phép tính đồng bộ.

## Kiểm thử

```bash
node nesting-lab/test.js
node nesting-lab/test-app.js
node nesting-lab/test-worker.js
node experiments/periodic-boundary/test.js
node experiments/periodic-boundary/test-nfp.js
node experiments/periodic-boundary/test-deadline.js
```

Kiểm thử giao diện dùng DOM giả và worker_threads với mã Blob của Lab. Chưa kiểm chứng hiển thị trên trình duyệt thật.

## Kết quả so sánh

Node.js 18.19.1 trên Intel Core i3-1005G1, chạy tuần tự từng Worker mới, đổi chế độ bắt đầu mỗi vòng. Giữ góc 90°, hai lớp, mở khóa tối đa 50%, tham số mặc định. Hai mẫu 05 và 06 dành cho kiểm chứng, không dùng chỉnh tham số. [84 lượt ở 5 giây](evidence/comparison-5s.jsonl) và [28 lượt ở 120 giây](evidence/comparison-120s.jsonl) đều hợp lệ khi đọc lại JSON. Không lượt nào cần bộ giám sát ngắt Worker. Số bộ không đổi qua ba lần lặp ở 5 giây và một lần ở 120 giây.

Thời gian tính bằng ms từ lúc gọi bộ giám sát tới lúc nhận kết quả, gồm khởi tạo Worker, không gồm ghi file hoặc kiểm tra lại trong benchmark. Cột 5 giây ghi trung vị và khoảng nhỏ nhất–lớn nhất. Cột 120 giây là một lần đo. RSS trong JSONL là mức đỉnh tích lũy của tiến trình, không dùng để so bộ nhớ riêng từng chế độ.

| Mẫu | Chế độ | Bộ | WA (mm²) | Sử dụng | 5 giây (ms) | 120 giây (ms) |
|---|---|---:|---:|---:|---:|---:|
| 01 | baseline | 18 | 1404000.00 | 84.40% | 265 (260–331) | 332 |
| 01 | baseline-global | 18 | 1404000.00 | 84.40% | 307 (265–317) | 373 |
| 01 | nfp | 18 | 1404000.00 | 84.40% | 414 (407–440) | 494 |
| 01 | nfp-global | 18 | 1404000.00 | 84.40% | 539 (516–750) | 617 |
| 02 | baseline | 7 | 3680700.00 | 59.10% | 202 (189–223) | 234 |
| 02 | baseline-global | 7 | 3680700.00 | 59.10% | 230 (217–231) | 253 |
| 02 | nfp | 8 | 2920800.00 | 67.55% | 387 (380–393) | 447 |
| 02 | nfp-global | 8 | 2920800.00 | 67.55% | 417 (408–454) | 542 |
| 03 | baseline | 6 | 4589333.69 | 49.01% | 230 (196–252) | 276 |
| 03 | baseline-global | 6 | 4589333.69 | 49.01% | 234 (232–239) | 300 |
| 03 | nfp | 6 | 4589333.69 | 49.01% | 615 (614–680) | 709 |
| 03 | nfp-global | 6 | 4589333.69 | 49.01% | 689 (683–697) | 853 |
| 04 | baseline | 4 | 5337946.92 | 40.69% | 324 (320–340) | 376 |
| 04 | baseline-global | 4 | 5337946.92 | 40.69% | 391 (362–409) | 498 |
| 04 | nfp | 4 | 5337946.92 | 40.69% | 795 (742–799) | 931 |
| 04 | nfp-global | 4 | 5337946.92 | 40.69% | 778 (751–827) | 962 |
| 05 | baseline | 5 | 2742826.33 | 69.52% | 542 (533–550) | 705 |
| 05 | baseline-global | 5 | 2742826.33 | 69.52% | 590 (588–597) | 674 |
| 05 | nfp | 2 | 6497130.53 | 27.81% | 936 (935–993) | 1108 |
| 05 | nfp-global | 2 | 6497130.53 | 27.81% | 973 (930–973) | 1108 |
| 06 | baseline | 30 | 4388800.93 | 51.24% | 666 (610–719) | 759 |
| 06 | baseline-global | 30 | 4388800.93 | 51.24% | 686 (674–768) | 772 |
| 06 | nfp | 5 | 8231466.82 | 8.54% | 1316 (1274–1376) | 1492 |
| 06 | nfp-global | 5 | 8231466.82 | 8.54% | 1485 (1478–1499) | 1719 |
| 07 | baseline | 19 | 3763315.00 | 58.19% | 1181 (1138–1242) | 1118 |
| 07 | baseline-global | 19 | 3763315.00 | 58.19% | 1316 (1280–1543) | 1429 |
| 07 | nfp | 19 | 3763315.00 | 58.19% | 3572 (3406–3714) | 3542 |
| 07 | nfp-global | 19 | 3763315.00 | 58.19% | 3516 (3464–3787) | 4030 |

- NFP so với baseline, ở cả hai cấu hình chèn, thay đổi số bộ theo thứ tự 01–07 là **0, +1, 0, 0, −3, −25, 0**. Ở 02, cụm NFP lặp 2 × 4 ngay pha 1, còn baseline lặp 3 × 2 rồi sửa biên thêm một bộ.
- Ở 05 và 06, NFP thử cả bảy bề rộng nhưng không hoàn thành cụm pha 1. Pha 2 bắt đầu từ tấm trống và chỉ đạt 2 và 5 bộ. Baseline đạt 5 và 30 ngay pha 1. Dữ liệu xác định giai đoạn mất điểm, chưa tách riêng tác động của thứ tự chọn vị trí và giới hạn ứng viên.
- Chèn toàn tấm so với không chèn đều chênh 0 bộ trên bảy mẫu với từng nguồn ứng viên. Hiệu số giữa hai mức cải thiện bằng 0. Bước này vẫn có ích với fixture chữ L riêng.
- Test 1 đạt 19 bộ ở cả bốn chế độ. Ở 5 giây, riêng `nfp` mất trung vị 2.559 ms tính contour, 128 lần cache miss và 735–738 lần hit. Tổng thời gian trung vị 3.572 ms so với 1.181 ms của baseline. Giữ baseline làm mặc định.

## Hướng tiếp theo

Ưu tiên ghi lại mảnh đầu tiên không đặt được trong từng lần xây cụm và đo riêng ảnh hưởng của giới hạn ứng viên. Đánh giá giữ thêm phương án cụm Greedy trong cùng ngân sách trước khi cân nhắc đổi mặc định. Chưa triển khai các chiến lược sắp xếp khác, tinh chỉnh góc, điểm tiếp xúc, đa khởi tạo, tìm kiếm cục bộ, simulated annealing, giải thuật di truyền, ghép cặp, phá và sửa, nén bố cục hoặc học máy.

Hai output Test 1 chạy CLI với ngân sách 120 giây có thể tải lại vào Lab để đối chiếu [baseline](evidence/07-baseline.output.json) và [NFP](evidence/07-nfp.output.json). Cả hai qua `check.js`. Trên mẫu này, mỗi chế độ toàn tấm xuất cùng kết quả với chế độ tương ứng không chèn.
