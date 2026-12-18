# Experiment 01 — Algorithm references & implementation traceability

Phạm vi: baseline Single-set Periodic Packing + Bounded Adaptive Boundary Repair, ngày 2026-12-18.
Các nguồn dưới đây giải thích nền tảng thuật toán và công trình liên quan;
không có nghĩa solver sao chép hoặc tái hiện đầy đủ thuật toán của các bài báo.
Đối chiếu theo tên hàm để dễ cập nhật sau mỗi experiment.

## 1. Phương pháp thực sự có trong baseline

| Thành phần | Triển khai hiện tại | Cơ sở / tài liệu tham khảo |
|---|---|---|
| Problem formulation & area upper bound | `solve`: $U=\lfloor LW/A\rfloor$, với $A$ là tổng diện tích một bộ; không tính khe cắt hay hiệu ứng hình học. | Cận suy ra trực tiếp từ bảo toàn diện tích. [1] là nền tảng phân loại cutting & packing, không phải nguồn của riêng công thức này. |
| Discrete rotation & greedy construction | `orientations`, `appendSet`, `placeOne`: lấy mẫu góc đều (90° mặc định), xét mảnh lớn trước; đặt lần lượt, rollback cả bộ nếu thiếu một mảnh. | Constructive heuristics / limited rotations; [2], [3], [4]. Không chứng minh tối ưu theo góc hoặc thứ tự. |
| Contact-inspired candidate generation | `placeOne`: các điểm ứng viên từ mép vải, AABB của vật cản, một số đỉnh đa giác và lưới thưa dự phòng; chọn vị trí hợp lệ có điểm tốt nhất trong mẫu. | Liên hệ với constructive placement và bottom-left-fill [3]. Công thức sinh ứng viên, giới hạn số anchor và candidate là heuristic của dự án, không phải NFP. |
| Compact cell construction | `placeOne(compact=true)`: ưu tiên diện tích bounding rectangle sau khi đặt, cộng tie-break theo kích thước và vị trí. | Heuristic mục tiêu phụ của dự án; động cơ là giảm diện tích cụm để lặp [2], nhưng mật độ không phải tiêu chí duy nhất. |
| Single-set Periodic Packing (pha 1) | `solve`: thử một số chiều rộng để xây cell chứa một bộ hoàn chỉnh; chọn cell có số bản sao khả thi lớn nhất trên lưới tịnh tiến chữ nhật, hòa điểm thì ưu tiên diện tích cell nhỏ hơn. | Periodic/lattice packing [2]. Bài báo xét các bản sao của một hình bằng nhau; baseline lặp một cell nhiều loại mảnh. Chưa tối ưu hai vector lattice tổng quát, double lattice hoặc liên kết giữa cell. |
| Bottom-left-inspired repair (pha 2) | `placeOne(compact=false)`: xếp ứng viên theo $y(L+1)+x$, không phải thứ tự lexicographic bottom-left chính xác; đặt từng bộ trong vùng chữ L ngoài lõi. | [3] là tiền lệ về bottom-left-fill cho irregular packing. Baseline không tái hiện thuật toán hình học hay local search của bài báo. |
| Bounded adaptive boundary search | `solve` vòng layer: giữ lõi, tháo cell ở hàng/cột biên, repack từ cùng bố cục pha 1; lần thử không cải thiện không thay incumbent. | Block/residual-space/partial repack [4]; tương đồng destroy-and-repair / LNS [5] và tăng neighborhood của VNS [6]. Là heuristic restart theo lớp do dự án thiết kế, không phải LNS/VNS/ALNS chuẩn. |
| Spatial indexing & collision detection | `SpatialIndex`, `separation`, `G.distance`: hash grid đồng đều theo AABB, mở rộng truy vấn theo clearance, lọc bằng khoảng cách AABB rồi kiểm tra hình thực. | Broad phase / narrow phase, uniform grids và distance queries [7]; hình học trực tiếp trong nesting [8]. Không dùng raster collision, NFP hay Jagua. |
| Metrics diện tích dư / ROI | `insideArea`, `clipPolygon`, `circleInRectangle`: cắt đa giác bởi bốn nửa mặt phẳng, đo diện tích bằng shoelace; hình tròn dùng tích phân giải tích. | Sutherland–Hodgman clipping [9], shoelace [10], tích phân hình tròn chuẩn (công thức ở dưới). |
| Validator | `nesting-lab/geometry.js`: `inside` ray crossing parity, `intersects` cross product, `pointSegment` hình chiếu lên đoạn, `distance` khoảng cách cặp hình; `fit` khớp phép quay/tịnh tiến 2D từ các cặp đỉnh tương ứng. | Hình học vector [7, 8], shoelace [10], khớp phép quay least-squares [11]. `fit` dùng nghiệm đóng 2D qua atan2, không phải triển khai SVD Kabsch tổng quát. |

Mã nguồn: [solver.js](solver.js), [geometry.js](../../nesting-lab/geometry.js).
Các công thức địa phương và ngưỡng do nhóm chọn là implementation decisions,
không phải tham số tối ưu đã được xác lập trong các công trình trên.

## 2. Heuristic và giả thuyết riêng của dự án

- **Two-phase Hierarchical Packing: single-set periodic packing + boundary repair:** kết hợp tạo layout tuần hoàn nhanh với
  repack biên có giới hạn. Mặc định 2 lần mở rộng, tháo tối đa 50% cell;
  đây là lựa chọn baseline, chưa qua tuning trên dữ liệu cuộc thi.
- **ROI dựa trên diện tích dư:** lấy hình chữ nhật cố định $R$ bao pha 1,
  $S_k=|R|-\sum_i|P_{i,k}\cap R|$. Do các nghiệm hợp lệ không chồng lấn,
  có thể cộng diện tích giao của từng mảnh. $\Delta S_k=S_{k-1}-S_k$,
  $ROI_k=\Delta S_k/\Delta t_k$ (mm²/ms).
  Khi bật `roiPatience`, dừng thử nghiệm nếu đủ số vòng liên tiếp
  không tăng incumbent và ROI không vượt ngưỡng `minRoi`; mặc định **tắt**.
  Đây là metric/stopping heuristic của dự án, không gán cho LNS hoặc VNS.
  Cả $S_k$ lẫn ROI có thể không đơn điệu do các lần thử restart; khoảng trống
  có diện tích lớn chưa chắc chứa được bộ mới. Không dùng $\Delta S<A$
  làm bằng chứng hết khả năng cải thiện.
- **Đo diện tích giao đường tròn và R:** tích phân theo trục x, chia tại
  giao điểm với biên ngang; nguyên hàm của $\sqrt{r^2-x^2}$ là
  $\tfrac12(x\sqrt{r^2-x^2}+r^2\arcsin(x/r))$.
  Không polygon hóa đường tròn; kết quả vẫn chịu sai số floating point.

Chưa có bằng chứng rằng tổ hợp trên là mới trong văn liệu hoặc tốt hơn
state of the art. Cần literature review sâu hơn, ablation và benchmark công bằng
trước khi đưa ra tuyên bố nghiên cứu.

## 3. References

1. Wäscher, G., Haußner, H., & Schumann, H. (2007). *An improved typology of cutting and packing problems*. European Journal of Operational Research, 183(3), 1109–1130. [DOI](https://doi.org/10.1016/j.ejor.2005.12.047)
2. Costa, M. T., Gomes, A. M., & Oliveira, J. F. (2009). *Heuristic approaches to large-scale periodic packing of irregular shapes on a rectangular sheet*. European Journal of Operational Research, 192(1), 29–40. [DOI](https://doi.org/10.1016/j.ejor.2007.09.012)
3. Burke, E., Hellier, R. S. R., Kendall, G., & Whitwell, G. (2006). *A new bottom-left-fill heuristic algorithm for the two-dimensional irregular packing problem*. Operations Research, 54(3), 587–601. [DOI](https://doi.org/10.1287/opre.1060.0293)
4. Cai, S., Deng, J., Lee, L. H., Chew, E. P., & Li, H. (2023). *Heuristics for the two-dimensional irregular bin packing problem with limited rotations*. Computers & Operations Research, 160, 106398. [DOI](https://doi.org/10.1016/j.cor.2023.106398)
5. Shaw, P. (1998). *Using Constraint Programming and Local Search Methods to Solve Vehicle Routing Problems*. CP98, LNCS 1520, 417–431. [DOI](https://doi.org/10.1007/3-540-49481-2_30)
6. Hansen, P., & Mladenović, N. (2001). *Variable neighborhood search: Principles and applications*. European Journal of Operational Research, 130(3), 449–467. [DOI](https://doi.org/10.1016/S0377-2217(00)00100-4)
7. Ericson, C. (2005). *Real-Time Collision Detection*. Đặc biệt chương 5 (geometric tests) và chương 7 (spatial partitioning/uniform grids). [Publisher](https://www.routledge.com/Real-Time-Collision-Detection/Ericson/p/book/9780429099892)
8. Bennell, J. A., & Oliveira, J. F. (2008). *The geometry of nesting problems: A tutorial*. European Journal of Operational Research, 184(2), 397–415. [DOI](https://doi.org/10.1016/j.ejor.2006.11.038)
9. Sutherland, I. E., & Hodgman, G. W. (1974). *Reentrant polygon clipping*. Communications of the ACM. [DOI](https://doi.org/10.1145/360767.360802)
10. Wolfram MathWorld. *Shoelace Formula*. [Reference](https://mathworld.wolfram.com/ShoelaceFormula.html)
11. Kabsch, W. (1976). *A solution for the best rotation to relate two sets of vectors*. Acta Crystallographica A, 32, 922–923. [DOI](https://doi.org/10.1107/S0567739476001873)

## 4. Không thuộc baseline hiện tại

Các chế độ mở rộng dùng [Clipper JS](https://github.com/junmer/clipper-lib) cho tổng Minkowski, hợp và offset đa giác. Xem [NFP.md](NFP.md) về miền đặt và chèn toàn tấm.

Jagua, Sparrow, pairwise clustering,
Multi-set Periodic Packing, Multi-pattern Packing, tối ưu lattice nghiêng, tối ưu góc liên tục, ALNS/VNS đầy đủ, MILP/CP là hướng nghiên cứu/thử nghiệm tiếp theo.
Không trích dẫn chúng như phương pháp đã được áp dụng trong solver.
Xem danh mục nghiên cứu mở rộng ở [README chính](../../README.md#8-references).
