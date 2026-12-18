# Chia việc theo agent (GĐ1: 15/12/2026 – 14/1/2027)

Chuẩn giao diện: `assets/prototypes/ban-bac-si.html` (bác sĩ), `assets/prototypes/phong-kham-demo.html` (admin).
Mỗi việc dưới đây chạy một lần `/giao-viec`, theo vòng: planner → ok → agy code → tester → reviewer.

## Vai trò
| Vai | Ai làm | Ghi chú |
|---|---|---|
| Lập kế hoạch | agent `planner` (Claude) | Không sửa file |
| Viết code | `agy` (chọn model theo bảng dưới) | Thêm `--model "<tên>"` vào lệnh trong SKILL.md khi cần |
| Test | agent `tester` (Claude) | Chỉ sửa file test |
| Soát | agent `reviewer` (Claude) | Việc T1, T3, T4 bắt buộc; còn lại soát nhẹ |
| Điều phối, git, nhật ký | phiên Claude chính | Mỗi việc một nhánh + một Pull Request; bạn tự merge vào main |

## Model trong Antigravity
- **Claude Opus 5.5**: việc dính bảo mật (đăng nhập, phân quyền, giữ key).
- **Gemini 4 Neon (Medium)**: giao diện và việc thường, mặc định.
- **Gemini 4 Carbon / Hydrogen**: chưa rõ điểm mạnh. Thử một lần và ghi kết quả vào `docs/nhat-ky.md`.
- **Orchestrator**: không dùng, vì `/giao-viec` đã là bộ điều phối.
- **Claude Sonnet 5.5**: dự phòng khi Gemini làm sai hai vòng liền.

## Danh sách việc (làm theo thứ tự)
| # | Việc | Model agy | Soát | Xong khi |
|---|---|---|---|---|
| T0 | Nền: font Be Vietnam Pro, màu trong `@theme` lấy từ prototype, `.env.example`, khung README | Neon | nhẹ | build đạt, màu và font đúng prototype |
| T1 | Đăng nhập Better Auth, 2 vai Bác sĩ/Admin, hàm dùng chung `canViewCase`, test, tài khoản demo | **Opus 5.5** | **bắt buộc** | Bác sĩ mở ca người khác bị 403 ở backend, có test |
| T2 | Màn bác sĩ theo `assets/prototypes/ban-bac-si.html`: 4 khối nguồn, bản nháp, trạng thái; dữ liệu mẫu; chạy tốt 360px | Neon | nhẹ | So khớp prototype, không có thanh cuộn ngang |
| T3 | Ghi âm Soniox: `/api/soniox-key` (cần đăng nhập), hook ghi âm, chế độ demo transcript | **Opus 5.5** | **bắt buộc** | Không có key ở trình duyệt, không lưu âm thanh, không log nội dung |
| T4 | Đọc chữ viết tay: `/api/doc-chu`, module nhà cung cấp (Claude/Gemini/FPT.AI), kiểm tra loại và dung lượng file, demo mode | Neon | **bắt buộc** | Đổi nhà cung cấp bằng `.env`, file sai bị từ chối |
| T5 | Phiếu xét nghiệm: đọc ảnh/PDF, hàm so khoảng tham chiếu (thuần JS), đánh dấu cao/thấp | Neon | nhẹ | Test phủ biên và đơn vị, không có chữ chẩn đoán |
| T6 | Gộp thông tin `/api/gop-ho-so`: mỗi ý giữ nguồn, prompt cấm chẩn đoán và kê thuốc | Opus 5.5 | nhẹ | Mỗi gạch đầu dòng có nguồn, test bằng dữ liệu giả |
| T7 | Duyệt + 5 trạng thái + xuất Word từ mẫu | Neon | nhẹ | File .docx mở được trong Word (**cần thêm thư viện, hỏi bạn trước**) |
| T8 | Khu Admin riêng: tài khoản, ma trận quyền, nhật ký truy cập | Neon | **bắt buộc** | Bác sĩ vào `/admin` bị chặn ở backend |
| T9 | Soát cả dự án, soát chéo bằng agy, README, chạy cả luồng | agy chỉ đọc | **bắt buộc** | Báo rõ cái gì chạy thật, cái gì mô phỏng |

Tuần 1: T0–T3. Tuần 2: T4–T6. Tuần 3: T7–T9. T8 có thể lùi sang GĐ2 nếu thiếu thời gian.

## Cách dùng AI (chốt 16/12/2026: phương án E)
- Giọng nói: Soniox qua key tạm. Đọc chữ viết tay, đọc phiếu xét nghiệm, gộp hồ sơ: gọi API từ backend qua lớp provider (T4, T6), chọn nhà cung cấp bằng `.env`.
- Ảnh phải được che họ tên và SĐT trước khi gửi đi. Chưa che thì không cho gửi.
- GĐ1 chỉ dùng dữ liệu giả. Trước khi dùng ca thật (GĐ2), xem lại: chuyển phần nhạy cảm sang nhà cung cấp trong nước hoặc tự host, và hỏi người am hiểu pháp lý về việc chuyển dữ liệu ra nước ngoài.

## Chỗ prototype / yêu cầu lệch với luật dự án
**Đã chốt ngày 16/12/2026: chấp nhận cả 4 mặc định (1, 2, 3, 5). Mục 4 (thư viện Word) vẫn phải hỏi trước khi cài.**
1. **Tên bệnh nhân.** Prototype có "Trần Thị Mai". AGENTS.md cấm tên, chỉ dùng mã ca. Mặc định: hiển thị mã hồ sơ + tuổi + giới.
2. **Lưu vào database.** Tháng đầu chưa lưu ca khám. Mặc định: DB chỉ chứa tài khoản và phân quyền; "Lưu bản nháp" chỉ giữ trong phiên, hồ sơ khám lưu từ GĐ2.
3. **Gọi API từ trình duyệt.** Soniox realtime phải nối WebSocket thẳng từ trình duyệt bằng key tạm. Mặc định: giữ `/api/soniox-key` như AGENTS.md. OCR và gộp hồ sơ đi qua backend hoàn toàn.
4. **Thư viện Word.** Xuất .docx cần một thư viện mới. Cần bạn đồng ý trước khi cài ở T7.
5. **Node.js thuần hay Next.js.** Dự án đã là Next.js (đã chốt), nên giữ.
