# IT Hackathon IU 2026 — Irregular Packing

Nghiên cứu thuật toán xếp các mảnh rập bất quy tắc lên một tấm vải nhằm tối đa hóa số **bộ sản phẩm hoàn chỉnh** trong giới hạn thời gian. Repo hiện có baseline thực nghiệm Strategy II: [Periodic Packing + Adaptive Boundary Search](experiments/periodic-boundary/README.md). Chưa chốt solver, ngôn ngữ hay chiến lược tối ưu cuối cùng.

## 1. Problem definition

- Tấm vải: 6000 × 1500 mm.
- Một bộ: tối đa 30 loại mảnh, tổng tối đa 40 mảnh; mỗi loại có số lượng cố định.
- Mảnh: đa giác đơn (có thể lõm, 3–256 đỉnh, không lỗ) hoặc hình tròn.
- Xoay và tịnh tiến tự do, không lật hay thay đổi kích thước.
- Khe cắt giữa mọi cặp mảnh ≥ 1 mm; được chạm mép vải.
- Checker dùng double với sai số 10⁻⁶ mm; tối đa 120 giây/test.
- Input/output theo JSON của đề; chỉ tính các bộ đầy đủ và hợp lệ. Cần đối chiếu checker chính thức về cách xử lý test có bộ vi phạm.

Với diện tích một bộ là $A$ và số bộ hợp lệ là $n$, hàm mục tiêu là tối đa hóa $n$, tương đương tối thiểu hóa $WA = LW - nA$. Thời gian chạy là tiêu chí phân hạng khi WA bằng nhau.

## 2. Research directions

| Hướng | Ý tưởng | Giả thuyết / giới hạn |
|---|---|---|
| **A — Strip Packing / Target Estimation** | Ước lượng số bộ mục tiêu; với mỗi $n$, tìm chiều dài tối thiểu $f(n)$ ở chiều rộng cố định. | Tận dụng solver strip packing, cận trên và warm start. Heuristic thất bại không chứng minh bất khả thi. |
| **B — Individual Piece Packing** | Tối ưu các mảnh độc lập, không ràng buộc chúng theo vị trí của bộ; ghép bộ khi xuất kết quả. | Linh hoạt, tận dụng phần lõm và khe hở; phải ưu tiên đúng loại mảnh còn thiếu, không chỉ tối đa số mảnh. |
| **C — Periodic Packing** | Tạo cụm hình bổ trợ nhau rồi lặp lại, khai thác sự lặp của các loại mảnh trong dữ liệu. | Có thể giảm chi phí tìm kiếm nếu nhiều bản sao vừa tấm vải; mật độ cụm cao chưa chắc cho bố cục hữu hạn tốt. |

**A:** cận trên đơn giản $\lfloor LW/A\rfloor$; mục tiêu là giá trị $n$ lớn nhất với $f(n)\le L$. Nghiên cứu thêm cận hình học, nén bố cục, tìm kiếm mục tiêu tăng dần.

**B:** nếu loại $i$ cần $q_i$ mảnh/bộ và đã đặt $c_i$ mảnh, số bộ hoàn chỉnh là $\min_i\lfloor c_i/q_i\rfloor$. Với mục tiêu $n_t$, thiếu $d_i=\max(0,n_tq_i-c_i)$ mảnh loại $i$. Chỉ xuất các bộ hoàn chỉnh, bỏ mảnh dư.

**C — Pattern generation:**
- C1: một bộ hoàn chỉnh làm một cụm.
- C2: nhiều bộ tạo thành một cụm để tăng cơ hội ghép hình bổ trợ.
- C3: nhiều loại cụm, có thể chứa các mảnh của những loại khác nhau mà không cần đủ một bộ.
- Nghiên cứu pairwise/multi-piece clustering, lựa chọn góc xoay, lattice packing, interlocking/tessellation và khả năng lặp thực tế (kiểm tra cả va chạm giữa cụm).

## 3. Candidate strategies

### Strategy I — Multi-pattern Packing (A + C3 + B)

1. Xác định số bộ mục tiêu.
2. Tạo nhiều mẫu cụm có khả năng bổ trợ.
3. Tối ưu số lượng, vị trí, góc xoay và cách phối hợp các cụm để đáp ứng nhu cầu từng loại mảnh.
4. Ghép và kiểm tra bộ hoàn chỉnh.

**Trade-off:** linh hoạt hơn cụm cố định, chủ yếu một pha tối ưu tổng thể; không gian tìm kiếm và chi phí tạo/tổ hợp mẫu có thể lớn. Cần kiểm chứng riêng, không mặc định tốt hơn Strategy II.

### Strategy II — Two-phase Hierarchical Packing (A + C1/C2 + B)

1. **Phase 1:** tạo một/vài cấu hình tuần hoàn, bố trí nhanh và lưu nghiệm hợp lệ tốt nhất.
2. **Phase 2:** bổ sung các mảnh còn thiếu vào khoảng trống, điều chỉnh vùng lân cận hoặc tách cụm nếu cần.

**Trade-off:** có thể tạo nghiệm ban đầu nhanh và kiểm soát ngân sách thời gian; boundary effect, phân mảnh khoảng trống, local optimum và phụ thuộc chất lượng pha 1.

#### Optional refinements for Phase 2

- **Rectangular residual space:** lấy bounding rectangle của pha 1, tạo vùng chữ L ngoài nó (hai hình chữ nhật); nhanh nhưng bỏ sót phần lõm.
- **Implicit free space:** kiểm tra vật cản lân cận bằng spatial index thay vì trace toàn bộ đa giác không gian trống.
- **Bounded adaptive boundary search:** mở rộng vùng tìm kiếm theo kích thước mảnh hoặc lớp cụm, với giới hạn cứng về phạm vi và thời gian.
- **Incremental search / symmetry reduction:** chỉ xét ứng viên mới hoặc bị ảnh hưởng; tái sử dụng kết quả khi hình học lân cận và điều kiện biên thật sự tương đương.
- **Local refinement / cluster dissolution:** điều chỉnh hoặc tháo một phần cụm, repack vùng nhỏ; giữ nghiệm tốt nhất riêng.
- **Marginal benefit / ROI:** trong bounding rectangle cố định $R$ của pha 1, $S_0=|R|-nA$ nếu mọi mảnh nằm trong R và chỉ có n bộ đầy đủ. Sau mỗi vòng, đo $S_k$ theo diện tích hình thực nằm trong R, $\Delta S_k=S_{k-1}-S_k$, và $\Delta S_k/\Delta t_k$. So sánh với tiến độ hoàn thành bộ và diện tích các mảnh còn thiếu.

**ROI chỉ là metric thử nghiệm trước khi dùng để dừng:** thay đổi diện tích không phản ánh khả năng chứa, có thể do dịch chuyển mảnh, và lợi ích không nhất thiết giảm dần. Không dừng chỉ vì $\Delta S_k < A$; plateau không chứng minh tối ưu. Đo tác động của ngưỡng dừng trên tập kiểm chứng trước khi sử dụng.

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

JSON là data contract chung; chưa cần HTTP API/server. Solver có thể chạy CLI độc lập hoặc trực tiếp bằng Web Worker trong Nesting Lab. Mở `nesting-lab/index.html`, nhập input JSON rồi bấm **Chạy solver** và chuyển giữa kết quả hai pha. Không cần HTTP server; JSON vẫn là data contract chung.

| Công cụ | Vai trò / trạng thái |
|---|---|
| **Nesting Lab v0.1** | [Prototype HTML/JS](nesting-lab/index.html): visualizer, chỉnh mảnh, validator vector, 6 dataset thực nghiệm trong dropdown, 11 fixture hồi quy riêng, 25 test geometry/fixture đạt. Đã nhập vào repo; chưa đối chiếu checker chính thức. |
| **[Jagua-rs](https://github.com/JeroenGar/jagua-rs)** | Ứng viên Geometry Engine Rust: truy vấn va chạm, biến đổi và spatial index. Cần POC với format đề, khe giữa mảnh vs mép, hình tròn, phép lật, độ chính xác f32/f64 và tái tạo đỉnh gốc bằng f64. |
| **[Sparrow](https://github.com/JeroenGar/sparrow)** | Ứng viên baseline mạnh dựa trên overlap minimization/strip packing. Cần adapter và kiểm tra tương thích. |
| **Official checker** | Nguồn quyết định tính hợp lệ và điểm cuối cùng. |

Ưu tiên tái sử dụng thư viện nếu đủ điều kiện kỹ thuật và được quy định cuộc thi cho phép. Giữ validator độc lập phục vụ debug, không thay checker chính thức. Không chốt Rust/C++/Go/Python trước POC.

## 6. Research roadmap

- [x] Baseline thực nghiệm C1 + bounded adaptive boundary search, CLI JSON, metrics ROI và benchmark synthetic; xem [Experiment 01](experiments/periodic-boundary/README.md).

- [x] Tổng quát hóa bài toán và ghi nhận các hướng nghiên cứu.
- [x] Prototype công cụ trực quan hóa và kiểm thử hình học.
- [ ] Đọc checker chính thức; đối chiếu fixture hợp lệ/không hợp lệ.
- [ ] Phân tích 1.000 file huấn luyện: số bộ tiềm năng, kích thước, tỉ lệ hình, số loại/đỉnh, mức độ lặp và khả năng ghép cụm.
- [ ] POC Jagua-rs / Sparrow và adapter JSON; xác minh độ chính xác và điều kiện sử dụng.
- [ ] Xây dựng constructive baseline (B) và benchmark độc lập.
- [ ] Nghiên cứu pattern generation, so sánh C1/C2/C3.
- [ ] Thử Strategy I và II; so sánh với nesting trực tiếp và Sparrow.
- [ ] Ablation study: chỉ thêm adaptive search, ROI, cache, symmetry khi dữ liệu cho thấy cần thiết.

**Evaluation:** cùng dataset, checker, phần cứng, ngân sách 120 giây/test và nhiều seed nếu ngẫu nhiên; tách tập tuning và tập kiểm chứng. Đo số bộ/WA trước, sau đó thời gian, time-to-first-valid, time-to-best, chi phí tạo cụm, bộ nhớ và lợi ích riêng của từng pha. So sánh chất lượng tại cùng ngân sách tính toán. Giữ phương pháp đơn giản nếu phương pháp phức tạp không cải thiện đáng kể.

## 7. Risks & open questions

- Periodic packing có thật sự giảm tổng chi phí tạo cụm + bố trí + refinement so với nesting trực tiếp?
- Khi chỉ xếp được vài bộ, chi phí tạo cụm có đáng không?
- Cấu hình mật độ cao có tương thích kích thước tấm vải hữu hạn và phần dư không?
- Phase 1 có vô tình tạo khoảng trống khó khai thác cho phase 2?
- Tránh technical debt: dùng từng mảnh làm nguồn trạng thái chính; cụm chỉ là metadata. Trì hoãn cache phức tạp, dynamic dissolution và tuning nhiều tham số đến khi có benchmark.
- Các kỹ thuật có tiền lệ nghiên cứu; chưa khẳng định tính mới hoặc ưu thế hiệu năng của tổ hợp.

## 8. References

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
