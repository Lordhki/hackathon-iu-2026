# Research notes — Phase 2 alternatives & semiconductor applications

2026-12-18. Những hướng sau chưa triển khai; không sửa baseline Experiment 01.

## 1. Hai phương án pha 2

### Independent X–Y Adaptive L-region Search

Giữ vùng chữ L ngoài lõi. Thử mở rộng **một trục mỗi lần**, X rồi Y (hoặc Y rồi X); không mặc định tháo nhiều cell nhất như baseline. Có thể quay lại trục trước trong một số lượt giới hạn. Bước mở rộng ban đầu theo cell để tái sử dụng solver; bước theo mm (ví dụ 100 mm) cần định nghĩa những cell/mảnh nào được mở khóa khi biên cắt qua chúng.

- Cố định hình chữ nhật tham chiếu R từ pha 1. Đo S_k là diện tích chưa sử dụng trong R trên từng layout thử, deltaS = S_(k-1) - S_k; G = deltaS / A_set; ROI = G / deltaT. Đo tiến triển liên tục thay vì đợi thêm nguyên bộ.
- Ngưỡng G < 0.2 (1/5 diện tích bộ) chỉ là ví dụ tuning; cho phép patience vài vòng dưới ngưỡng trước khi chuyển trục, reset khi lợi ích phục hồi. Ưu tiên tìm dư một ít hơn bỏ sót vùng tốt. Giới hạn thời gian, phạm vi và lượng cell mở khóa.
- Không đồng nhất diện tích vừa mở khóa với lợi ích thực; log riêng số bộ, diện tích giao trong R, tiến triển đặt thử của bộ chưa hoàn chỉnh trước rollback (nếu bổ sung) và thời gian. DeltaS có thể thay đổi do dịch chuyển, không chứng minh thêm bộ có thể đặt được. Giữ incumbent hợp lệ riêng; không xuất bộ thiếu.
- Thử X→Y và Y→X, sau đó thử quay lại trục trước hoặc lookahead ngắn nếu cả hai bão hòa. Hai trục có tương tác; plateau không chứng minh tối ưu. Tiến triển có thể không đơn điệu.

### Selective Boundary Imprint / Adaptive Geometric Resolution

Trace biên thực của các mảnh/cell ở vùng ngoài pha 1, giữ các góc lõm có khả năng hỗ trợ ghép hình, bỏ qua hoặc giảm ưu tiên chi tiết ít triển vọng (ví dụ khe nhỏ giữa cánh sao không tương thích với phần lồi của mảnh tiếp theo). Đây là hướng thay thế vùng chữ L cứng bằng miền tìm kiếm giàu thông tin hình học hơn.

- So sánh bounding rectangle → full contour tracing → selective tracing. Xét độ rộng, độ sâu, hướng cạnh, khả năng tương thích với hình dạng và góc quay được phép của mảnh. Không loại bỏ chỉ vì diện tích lõm nhỏ hơn diện tích mảnh: một phần mảnh có thể vươn vào lõm.
- Imprint chỉ hướng dẫn candidate generation và thứ tự tìm kiếm; geometry gốc vẫn quyết định collision/clearance. Khi đơn giản hóa, ưu tiên giữ dư ứng viên hơn loại nhầm vị trí tốt; có fallback tăng độ chi tiết.
- Đo lợi ích tăng thêm của độ chi tiết so với thời gian tracing, index và collision. Tái sử dụng hình học cell lặp nếu điều kiện lân cận tương đương. Trace chỉ biên ngoài có thể bỏ sót lỗ/vùng dư trong lõi.
- Liên hệ với [morphological opening](https://homepages.inf.ed.ac.uk/rbf/HIPR2/open.htm) và [NFP / nesting geometry](https://doi.org/10.1016/j.ejor.2006.11.038); không khẳng định đã triển khai hay tính mới.

### Kiểm chứng chung

Baseline và global residual insertion (giữ mảnh cố định, không khóa cả khung) là đối chứng. Benchmark độc lập Independent X–Y Adaptive L-region Search và Selective Boundary Imprint ở cùng ngân sách; tracing có thể không tốt hơn tìm kiếm implicit với spatial index. Chỉ thử tổ hợp dual-adaptive X–Y + geometric resolution sau khi đo lợi ích riêng. Pha 1 có thể giữ nhiều single-set periodic pattern, log residual X/Y và thử pha 2 nhanh để chọn theo kết quả cuối; số bộ ban đầu không đủ để đánh giá chất lượng vùng dư. Không thay mục tiêu chính maximize complete sets.

## 2. Mở rộng ngành bán dẫn / vi mạch (EDA)

Đây là hướng ứng dụng nghiên cứu, không phải tính năng solver hoặc cam kết hiệu quả thương mại. Ứng dụng gần nhất là reticle/wafer layout, không phải tối ưu transistor trực tiếp.

| Bài toán | Liên hệ với nghiên cứu | Ràng buộc mới |
|---|---|---|
| Multi-project wafer (MPW) reticle planning / wafer dicing | Nhiều die thuộc các dự án khác nhau được bố trí trong một reticle; pattern in lặp lại trên wafer. Liên quan đến Single-set Periodic Packing, Multi-set Periodic Packing, Multi-pattern Packing và tối ưu vùng dư, đặc biệt khi có nhu cầu số die theo loại. | Giới hạn field, alignment, scribe lanes, dicing plan, công nghệ/chế độ sản xuất; mục tiêu là die cắt được đáp ứng nhu cầu và chi phí, không chỉ mật độ. Không thể tùy ý repack từng die ở biên wafer. |
| Gross dies per wafer / field-grid optimization | Lặp die/field trên nền tròn, chịu boundary effect. Có thể tối ưu offset X–Y và đánh giá các pattern. | Wafer edge exclusion, field step, scribe/registration, dicing; gross die count khác electrical yield. Các die thường chữ nhật nên lợi thế polygon concavity có thể thấp. |
| IC macro floorplanning | Đặt khối IP/memory vào outline, không chồng lấn; tái sử dụng geometry, hierarchy, local refinement, whitespace/keep-out. | Netlist, pin alignment, routing congestion, timing/power, legal orientations. Không phải bài toán nhiều bộ giống nhau; cần giữ khoảng trống cho routing. |
| 2.5D chiplet placement | Xếp các die trên interposer; hierarchical placement và adaptive local refinement có thể là ý tưởng chuyển giao. | Nhiệt, ứng suất, kết nối die-to-die, latency, giao tiếp I/O, khoảng cách; mật độ lớn có thể làm nhiệt xấu đi. |
| Photonic IC (PIC) layout | Các footprint và keep-out có thể bất quy tắc, hình học chính xác hữu ích; cần tìm các khoảng trống thật sự dùng được. | Waveguide bend radius, spacing, crossing/loss, kết nối và PDK/DRC; placement phải đi cùng routing. |

### Tài liệu nghiên cứu / đối chứng

- Fang, Han & Wang (2023), *Deep reinforcement learning assisted reticle floorplanning with rectilinear polygon modules for multiple-project wafer*. [DOI](https://doi.org/10.1016/j.vlsi.2023.03.012). Đặc biệt gần đề tài polygon nesting: nghiên cứu cả module đa giác trực giao và aspect ratio reticle.
- Wu & Lin (2005), *Reticle Floorplanning and Wafer Dicing for Multiple Project Wafers*. [DOI](https://doi.org/10.1109/ISQED.2005.106). Có replication, nhu cầu và floorplanning/dicing đồng thời.
- Kahng et al., *Multi-Project Reticle Floorplanning and Wafer Dicing*. [Paper](https://dna.engr.uconn.edu/bibtexmngr/upload/Kal.04a.pdf). Ràng buộc dicing và tối đa yield dicing.
- *Offset field grid for efficient wafer layout*, US8148239B2. [Patent](https://patents.google.com/patent/US8148239B2/en) (tra cứu theo số bằng nếu đường dẫn thay đổi). Tiền lệ về offset field; không xem kết quả trong patent là benchmark độc lập.
- OpenROAD: [Hierarchical Macro Placement](https://openroad.readthedocs.io/en/latest/main/openroad/mpl/README.html), [Global Placement](https://openroad.readthedocs.io/en/latest/main/openroad/gpl/README.html), [Detailed Placement](https://openroad.readthedocs.io/en/latest/main/openroad/dpl/README.html). Đối chứng về EDA, timing/routability/legality.
- Ma et al. (2021), *TAP-2.5D: A Thermally-Aware Chiplet Placement Methodology for 2.5D Systems*. [DOI](https://doi.org/10.23919/DATE51398.2021.9474011).
- Chen et al. (2024), *Floorplet: Performance-Aware Floorplan Framework for Chiplet Integration*. [Paper](https://www.cse.cuhk.edu.hk/~byu/papers/J107-TCAD2024-Floorplet.pdf).
- *Silicon Photonics Circuit Design: Methods, Tools and Challenges*. [DOI](https://doi.org/10.1002/lpor.201700237).

### Hướng POC sau vòng loại

Ưu tiên MPW đơn giản: reticle hình chữ nhật, các loại die chữ nhật/đa giác trực giao mô phỏng, nhu cầu theo loại; lặp field trên wafer tròn với edge exclusion, kiểm tra dicing plan và đếm die cắt được. So sánh với grid packing / slicing floorplan / MILP nhỏ và heuristic không periodic. Nếu không thể thay đổi hình học cell sau lithography, pha 2 chỉ được cải tiến reticle hoặc field grid khi thiết kế lại, không tự do đặt thêm die ở wafer đã in. Không dùng diện tích dư làm chỉ tiêu thay thế yield điện hay chi phí thật. Các ngành may/CNC/da thuộc vẫn là mục tiêu ứng dụng trực tiếp chính của hackathon.
