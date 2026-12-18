# IT Hackathon IU 2026 — Irregular Packing

Nghiên cứu thuật toán xếp các mảnh rập bất quy tắc lên một tấm vải nhằm tối đa hóa số **bộ sản phẩm hoàn chỉnh** trong giới hạn thời gian. Repo hiện có baseline thực nghiệm Two-phase Hierarchical Packing: [Periodic Packing + Adaptive Boundary Search](experiments/periodic-boundary/README.md). Chưa chốt solver, ngôn ngữ hay chiến lược tối ưu cuối cùng.

## Quick start

**Chạy trực tiếp offline:** mở [`nesting-lab/index.html`](nesting-lab/index.html) bằng trình duyệt, chọn một trong 7 dataset hoặc nhập input JSON, sau đó bấm **Chạy solver**. Chọn **Pha 1 / Pha 2** để so sánh. Có thể kéo, xoay tự do đa giác bằng tay nắm, nhấn chuột phải để đổi Set ID hoặc xóa mảnh. Xuất output đang hiển thị và metrics của lần chạy gốc riêng biệt.

Chọn `baseline` (mặc định), `baseline-global`, `nfp` hoặc `nfp-global` trong Lab hoặc qua `--mode`. Xem [thiết kế và kết quả so sánh](experiments/periodic-boundary/NFP.md).

**CLI & benchmark** (Node.js ≥ 18, không cần npm install, chạy từ root):

```bash
node experiments/periodic-boundary/run.js nesting-lab/datasets/03-u-pockets.input.json result.json --phase1 periodic.json --metrics metrics.json
node nesting-lab/check.js nesting-lab/datasets/03-u-pockets.input.json result.json
node experiments/periodic-boundary/benchmark.js
```

| Tài liệu | Nội dung |
|---|---|
| [Nesting Lab](nesting-lab/README.md) | Cách dùng web, thao tác trực tiếp, kiểm thử, JSON contract |
| [Experiment 01](experiments/periodic-boundary/README.md) | Thuật toán, tham số, giới hạn, kết quả thực nghiệm và bằng chứng 8 bộ |
| [Algorithm references](experiments/periodic-boundary/REFERENCES.md) | Mapping thuật toán hiện tại ↔ mã nguồn ↔ công trình tham khảo; phân biệt heuristic riêng và phương pháp chưa triển khai |
| [Dataset suite v1](nesting-lab/datasets/README.md) | 6 input synthetic, số bộ tham chiếu ở các bước xoay 90° và 15° |

## 1. Problem definition

- Tấm vải: 6000 × 1500 mm.
- Một bộ: tối đa 30 loại mảnh, tổng tối đa 40 mảnh; mỗi loại có số lượng cố định.
- Mảnh: đa giác đơn (có thể lõm, 3–256 đỉnh, không lỗ) hoặc hình tròn.
- Xoay và tịnh tiến tự do, không lật hay thay đổi kích thước.
- Khe cắt giữa mọi cặp mảnh ≥ 1 mm; được chạm mép vải.
- Checker dùng double với sai số 10⁻⁶ mm; tối đa 120 giây/test.
- Input/output theo JSON của đề; chỉ tính các bộ đầy đủ và hợp lệ. Cần đối chiếu checker chính thức về cách xử lý test có bộ vi phạm.

Với diện tích một bộ là $A$ và số bộ hợp lệ là $n$, hàm mục tiêu là tối đa hóa $n$, tương đương tối thiểu hóa $WA = LW - nA$. Thời gian chạy là tiêu chí phân hạng khi WA bằng nhau.

### Phạm vi ứng dụng

Bổ sung nghiên cứu mở rộng: [Semiconductor / EDA và hai phương án pha 2](docs/PHASE2_AND_SEMICONDUCTOR.md). Reticle floorplanning/MPW là ứng dụng lân cận gần nhất; macro placement, chiplet và photonic IC cần mục tiêu và ràng buộc riêng. Chưa triển khai, không thay đổi trọng tâm may/CNC/da thuộc.

Tập trung vào **2D irregular nesting** cho may mặc, CNC/gia công tấm và da thuộc; composite, nội thất là các ứng dụng lân cận. Bài toán mở rộng có thể gồm nhiều bộ sản phẩm, vùng lỗi/vật liệu bất quy tắc, giới hạn hướng sợi/góc xoay và chi phí gia công.

Một hướng mở rộng là tối ưu tuần tự các bộ A, B, C trên vùng dư của bước trước. Cách này có thể tái sử dụng pipeline hiện tại nhưng phụ thuộc thứ tự ưu tiên và có nguy cơ bỏ lỡ cách ghép giữa các bộ. Đây là giả thuyết nghiên cứu, chưa triển khai. Không mở rộng scope hiện tại sang 3D hoặc resource scheduling.

## 2. Research directions

| Hướng | Ý tưởng | Giả thuyết / giới hạn |
|---|---|---|
| **Strip Packing / Target Estimation** | Ước lượng số bộ mục tiêu; với mỗi $n$, tìm chiều dài tối thiểu $f(n)$ ở chiều rộng cố định. | Tận dụng solver strip packing, cận trên và warm start. Heuristic thất bại không chứng minh bất khả thi. |
| **Individual Piece Packing** | Tối ưu các mảnh độc lập, không ràng buộc chúng theo vị trí của bộ; ghép bộ khi xuất kết quả. | Linh hoạt, tận dụng phần lõm và khe hở; phải ưu tiên đúng loại mảnh còn thiếu, không chỉ tối đa số mảnh. |
| **Periodic Packing** | Tạo cụm hình bổ trợ nhau rồi lặp lại, khai thác sự lặp của các loại mảnh trong dữ liệu. | Có thể giảm chi phí tìm kiếm nếu nhiều bản sao vừa tấm vải; mật độ cụm cao chưa chắc cho bố cục hữu hạn tốt. |

**Target Estimation:** cận trên đơn giản $\lfloor LW/A\rfloor$; mục tiêu là giá trị $n$ lớn nhất với $f(n)\le L$. Nghiên cứu thêm cận hình học, nén bố cục, tìm kiếm mục tiêu tăng dần.

**Individual Piece Packing:** nếu loại $i$ cần $q_i$ mảnh/bộ và đã đặt $c_i$ mảnh, số bộ hoàn chỉnh là $\min_i\lfloor c_i/q_i\rfloor$. Với mục tiêu $n_t$, thiếu $d_i=\max(0,n_tq_i-c_i)$ mảnh loại $i$. Chỉ xuất các bộ hoàn chỉnh, bỏ mảnh dư.

**Periodic Pattern Generation:**

Các tên dưới đây mô tả vai trò của từng phương pháp trong nghiên cứu này; không phải hệ thống phân loại chuẩn hóa của ngành.

- **Single-set Periodic Packing:** một bộ hoàn chỉnh làm một cụm.
- **Multi-set Periodic Packing:** nhiều bộ tạo thành một cụm để tăng cơ hội ghép hình bổ trợ.
- **Multi-pattern Packing:** nhiều loại cụm, có thể chứa các mảnh của những loại khác nhau mà không cần đủ một bộ.
- Nghiên cứu pairwise/multi-piece clustering, lựa chọn góc xoay, lattice packing, interlocking/tessellation và khả năng lặp thực tế (kiểm tra cả va chạm giữa cụm).

## 3. Candidate strategies

### Multi-pattern Packing

1. Xác định số bộ mục tiêu.
2. Tạo nhiều mẫu cụm có khả năng bổ trợ.
3. Tối ưu số lượng, vị trí, góc xoay và cách phối hợp các cụm để đáp ứng nhu cầu từng loại mảnh.
4. Ghép và kiểm tra bộ hoàn chỉnh.

**Trade-off:** linh hoạt hơn cụm cố định, chủ yếu một pha tối ưu tổng thể; không gian tìm kiếm và chi phí tạo/tổ hợp mẫu có thể lớn. Cần kiểm chứng riêng, không mặc định tốt hơn Two-phase Hierarchical Packing.

### Two-phase Hierarchical Packing

1. **Phase 1:** tạo một/vài cấu hình tuần hoàn, bố trí nhanh và lưu nghiệm hợp lệ tốt nhất.
2. **Phase 2:** bổ sung các mảnh còn thiếu vào khoảng trống, điều chỉnh vùng lân cận hoặc tách cụm nếu cần.

**Trade-off:** có thể tạo nghiệm ban đầu nhanh và kiểm soát ngân sách thời gian; boundary effect, phân mảnh khoảng trống, local optimum và phụ thuộc chất lượng pha 1.

#### Optional refinements for Phase 2

Hai phương án nghiên cứu tiếp theo đã ghi chi tiết trong [Phase 2 alternatives](docs/PHASE2_AND_SEMICONDUCTOR.md#1-hai-phương-án-pha-2): **Independent X–Y Adaptive L-region Search** (ROI diện tích, patience, bounded search), **Selective Boundary Imprint** (trace theo độ hữu ích, giữ geometry gốc). Benchmark độc lập với baseline và global insertion trước khi kết hợp.

- **Rectangular residual space:** lấy bounding rectangle của pha 1, tạo vùng chữ L ngoài nó (hai hình chữ nhật); nhanh nhưng bỏ sót phần lõm.
- **Implicit free space:** kiểm tra vật cản lân cận bằng spatial index thay vì trace toàn bộ đa giác không gian trống.
- **Bounded adaptive boundary search:** mở rộng vùng tìm kiếm theo kích thước mảnh hoặc lớp cụm, với giới hạn cứng về phạm vi và ngân sách tìm kiếm. CLI và Lab giám sát Worker bằng bộ đếm thời gian.
- **Incremental search / symmetry reduction:** chỉ xét ứng viên mới hoặc bị ảnh hưởng; tái sử dụng kết quả khi hình học lân cận và điều kiện biên thật sự tương đương.
- **Local refinement / cluster dissolution:** điều chỉnh hoặc tháo một phần cụm, repack vùng nhỏ; giữ nghiệm tốt nhất riêng.
- **Marginal benefit / ROI:** trong bounding rectangle cố định $R$ của pha 1, $S_0=|R|-nA$ nếu mọi mảnh nằm trong R và chỉ có n bộ đầy đủ. Sau mỗi vòng, đo $S_k$ theo diện tích hình thực nằm trong R, $\Delta S_k=S_{k-1}-S_k$, và $\Delta S_k/\Delta t_k$. So sánh với tiến độ hoàn thành bộ và diện tích các mảnh còn thiếu.

**ROI chỉ là metric thử nghiệm trước khi dùng để dừng:** thay đổi diện tích không phản ánh khả năng chứa, có thể do dịch chuyển mảnh, và lợi ích không nhất thiết giảm dần. Không dừng chỉ vì $\Delta S_k < A$; plateau không chứng minh tối ưu. Đo tác động của ngưỡng dừng trên tập kiểm chứng trước khi sử dụng.

### Experiment 01 — Baseline thực tế (2026-12-18)

Đã triển khai Single-set Periodic Packing: thử cụm một bộ bằng constructive search, lặp trên lưới chữ nhật, sau đó thử vùng chữ L và mở khóa các lớp biên theo giới hạn. Góc xoay lấy mẫu rời rạc; mặc định 90°, 5 giây, 2 lớp, mở khóa tối đa 50% cell. Pha 2 không làm giảm số bộ của incumbent.

**Kết quả trên fixture L + circle:** 5 bộ ở pha 1 → 7 bộ ở pha 2. Bổ sung thủ công được 8 bộ mà không di chuyển 7 bộ cũ (49,45% utilization). [Input và output kiểm chứng](experiments/periodic-boundary/evidence/) được lưu riêng. Thử nghiệm cục bộ cho phép tìm vị trí toàn tấm trong khi giữ nguyên các mảnh cũng đạt 8 bộ với bước 90°; chưa tích hợp vào baseline.

Phát hiện chính: khóa bounding rectangle của lõi loại bỏ cả vùng trống giữa các mảnh; layer 1 thêm bộ dù ΔS gần 0. Vì vậy ưu tiên kiểm chứng **Global Residual Insertion** (giữ cố định mảnh đã đặt, không khóa toàn bộ vùng lõi) trước/sau boundary repair thay vì xây dựng ngay phân tích lồi–lõm phức tạp.

Kết quả 6 dataset mới được ghi trong [dataset suite](nesting-lab/datasets/README.md). Mọi nghiệm đã kiểm tra bằng validator nội bộ; không phải nghiệm tối ưu hay kết quả checker chính thức.

## 4. Other approaches worth investigating

| Approach | Research focus |
|---|---|
| Constructive heuristics | Bottom-left, best fit, contact-point placement, thứ tự đặt mảnh; baseline đơn giản. |
| Overlap minimization | Cho phép chồng lấn tạm thời; tối ưu hàm phạt và khôi phục tính khả thi. |
| Compaction | Nén hoặc tái sắp xếp bố cục để tạo vùng trống liền mạch. |
| VNS / LNS / destroy-and-repair | Thay đổi mức độ lân cận, tháo và sắp xếp lại nhóm mảnh để thoát local optimum. |
| Metaheuristics | Simulated annealing, evolutionary/permutation search, tabu search; tối ưu thứ tự, góc và vị trí. |
| Exact / mathematical models | MILP, CP, branch-and-bound và mô hình rời rạc; cận & kiểm chứng các instance nhỏ, lưu ý góc xoay liên tục. |
| Computational geometry | No-fit polygon (NFP), inner-fit polygon, Minkowski sum, collision detection, spatial indexing; so sánh vector và raster kết hợp kiểm tra chính xác. |

Có thể tham khảo các biến thể liên quan như irregular knapsack, identical item packing, cutting stock, UV atlas packing, circle/polygon packing và packing dựa trên mô phỏng vật lý.

## 5. Tooling & architecture

```mermaid
flowchart TD
    A[Contest Input JSON] --> B[Solver / Input Adapter]
    B --> C[Optimization Strategy]
    C <--> D[Geometry Engine]
    C --> E[Output Adapter]
    E --> F[Contest Output JSON]
    F --> G[Nesting Lab]
    F --> H[Official Checker]
    H --> I[Benchmark]
```

JSON là data contract chung; solver CLI và Web Worker trên Nesting Lab dùng cùng mã nguồn. Không cần HTTP API/server. Validator đọc lại toàn bộ bố cục, dùng chung geometry primitives với solver; checker chính thức vẫn là nguồn quyết định điểm.

| Công cụ | Vai trò / trạng thái |
|---|---|
| **Nesting Lab v0.2** | [Prototype HTML/JS](nesting-lab/index.html): visualizer, chỉnh mảnh, validator vector, 7 dataset trong dropdown, 11 fixture hồi quy riêng, tương tác kéo/xoay/chuột phải. Chưa đối chiếu checker chính thức. |
| **[Jagua-rs](https://github.com/JeroenGar/jagua-rs)** | Ứng viên Geometry Engine Rust: truy vấn va chạm, biến đổi và spatial index. Cần POC với format đề, khe giữa mảnh vs mép, hình tròn, phép lật, độ chính xác f32/f64 và tái tạo đỉnh gốc bằng f64. |
| **[Sparrow](https://github.com/JeroenGar/sparrow)** | Ứng viên baseline mạnh dựa trên overlap minimization/strip packing. Cần adapter và kiểm tra tương thích. |
| **Official checker** | Nguồn quyết định tính hợp lệ và điểm cuối cùng. |

Ưu tiên tái sử dụng thư viện nếu đủ điều kiện kỹ thuật và được quy định cuộc thi cho phép. Giữ validator độc lập phục vụ debug, không thay checker chính thức. Không chốt Rust/C++/Go/Python trước POC.

## 6. Research roadmap

- [x] Tổng quát hóa bài toán và ghi nhận các hướng nghiên cứu.
- [x] Prototype Nesting Lab, validator hình học và thao tác chỉnh sửa trực tiếp.
- [x] Baseline thực nghiệm Single-set Periodic Packing + Bounded Adaptive Boundary Search, CLI JSON, Web Worker, metrics ROI và benchmark synthetic; xem [Experiment 01](experiments/periodic-boundary/README.md).
- [x] 6 dataset synthetic mới, 11 fixture hồi quy và lưu bằng chứng 8 bộ trên trường hợp 02-concave.
- [x] Đo riêng chèn toàn tấm sau sửa biên và so sánh bốn chế độ Greedy/NFP.
- [ ] Kiểm tra ngân sách tính toán, hard timeout và độ ổn định trên dataset lớn.
- [ ] Đọc checker chính thức; đối chiếu fixture hợp lệ/không hợp lệ.
- [ ] Phân tích 1.000 file huấn luyện: số bộ tiềm năng, kích thước, tỉ lệ hình, số loại/đỉnh, mức độ lặp và khả năng ghép cụm.
- [ ] POC Jagua-rs / Sparrow và adapter JSON; xác minh độ chính xác và điều kiện sử dụng.
- [ ] Xây dựng constructive Individual Piece Packing baseline và benchmark độc lập.
- [ ] Nghiên cứu pattern generation, so sánh Single-set Periodic Packing, Multi-set Periodic Packing và Multi-pattern Packing.
- [ ] Thử Multi-pattern Packing và cải tiến Two-phase Hierarchical Packing; so sánh với nesting trực tiếp và Sparrow.
- [ ] Ablation study: so sánh tác động riêng của adaptive search, ROI stopping, góc xoay, cache, symmetry; chỉ giữ cải tiến hữu ích.

**Evaluation:** cùng dataset, checker, phần cứng, ngân sách 120 giây/test và nhiều seed nếu ngẫu nhiên; tách tập tuning và tập kiểm chứng. Đo số bộ/WA trước, sau đó thời gian, time-to-first-valid, time-to-best, chi phí tạo cụm, bộ nhớ và lợi ích riêng của từng pha. So sánh chất lượng tại cùng ngân sách tính toán. Giữ phương pháp đơn giản nếu phương pháp phức tạp không cải thiện đáng kể.

## 7. Risks & open questions

- Periodic packing có thật sự giảm tổng chi phí tạo cụm + bố trí + refinement so với nesting trực tiếp?
- Khi chỉ xếp được vài bộ, chi phí tạo cụm có đáng không?
- Cấu hình mật độ cao có tương thích kích thước tấm vải hữu hạn và phần dư không?
- Phase 1 có vô tình tạo khoảng trống khó khai thác cho phase 2?
- Tránh technical debt: dùng từng mảnh làm nguồn trạng thái chính; cụm chỉ là metadata. Trì hoãn cache phức tạp, dynamic dissolution và tuning nhiều tham số đến khi có benchmark.
- Các kỹ thuật có tiền lệ nghiên cứu; chưa khẳng định tính mới hoặc ưu thế hiệu năng của tổ hợp.

## 8. References

**Solver hiện tại:** xem [Algorithm references & implementation traceability](experiments/periodic-boundary/REFERENCES.md) để biết từng thuật toán thực sự được sử dụng, vị trí mã nguồn, tài liệu nền tảng và khác biệt so với công trình gốc. Phân biệt phần triển khai hiện tại với danh mục đọc mở rộng bên dưới.

### Nguồn đề và tài liệu nghiên cứu mở rộng

- [Đề demo / checker](https://it-hackathon-2026.vercel.app/)
- [Dataset cuộc thi](https://github.com/miqua2308/ITHackathon)
- [Wäscher et al. — Cutting & Packing typology (2007)](https://doi.org/10.1016/j.ejor.2005.12.047)
- [Costa et al. — Periodic packing (2009)](https://doi.org/10.1016/j.ejor.2007.09.012)
- [Elkeran — Pairwise clustering (2013)](https://doi.org/10.1016/j.ejor.2013.06.020)
- [Irregular packing: mathematical models review (2020)](https://doi.org/10.1016/j.ejor.2019.04.045)
- [Cai et al. — Blocks, residual spaces and repacking (2023)](https://doi.org/10.1016/j.cor.2023.106398)
- [Variable neighborhood search: basics and variants](https://doi.org/10.1007/s13675-016-0075-x)
- [Sparrow — An open-source heuristic to reboot 2D nesting research (2025)](https://arxiv.org/abs/2509.13329)
- [Jagua-rs paper](https://doi.org/10.1287/ijoc.2024.1025) · [API documentation](https://docs.rs/jagua-rs/)
- [Large neighborhood search for irregular bin packing](https://doi.org/10.1016/j.ejor.2026.06.039)
- [ESICUP irregular packing benchmarks](https://github.com/ESICUP/datasets/tree/main/2d_irregular)
