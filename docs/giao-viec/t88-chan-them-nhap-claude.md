# T88 (thu gọn): bộ lọc nháp Claude chỉ CHẶN THÊM, không nới

Bản T88 đầu (nới để giữ tiền sử/dị ứng/triệu chứng) qua 3 vòng soát vẫn lọt kê đơn, đã dừng. Người dùng chọn (28/12/2026): chỉ chặn thêm, giữ nguyên mọi luật hiện có.

## Cần làm
- `lib/claude-draft/draft-line-filter.js`: `filterSingleLine` giữ nguyên toàn bộ luật hiện tại; chỉ thêm 1 bước cuối: nếu dòng khớp mẫu chặn mới thì trả `null`. `isJoinedPairBlocked` giữ nguyên, chỉ thêm: bản ghép khớp mẫu chặn mới thì `true`. Không xoá, không nới điều kiện nào.
- Mẫu chặn mới đặt ở tệp riêng `lib/claude-draft/claude-extra-block.js` (hàm `isClaudeExtraBlocked(normText)`, nhận văn bản đã bỏ dấu, chữ thường):
  - Nhãn kết luận/chẩn đoán/xử trí có hoặc không dấu `:`/`.`: `kl`, `k.l`, `ket luan`, `cd`, `c.d`, `chan doan`, `td`, `t/d`, `xu tri` + nội dung (ví dụ "KL: viêm phổi", "CĐ viêm phổi", "Kl.viêm phổi", "T/d viêm phổi", "Xử trí: theo dõi").
  - Cụm suy đoán + tên bệnh: `phu hop`, `co le`, `huong den`, `huong toi`, `nghi`, `chan doan` + tên bệnh.
  - "nay/hiện nay/giờ/đợt này/lần này + bị/mắc/chẩn đoán + tên bệnh" (kể cả trong dòng Tiền sử).
  - Chỉnh thuốc: `tang|giam|doi|ngung|dung han|chuyen|them` (+ `lieu|sang`) + tên thuốc ("Điều trị: không thay đổi, tăng amlodipin").
  - Tên thuốc + liều dạng khác mà luật cũ có thể bỏ sót: "x 2 lần", "N lần (trong ngày)", số trần ngay sau tên thuốc ("Amoxicillin 500"), "1 v"/"1v", và tên thuốc với liều cách nhau bởi dấu câu bất kỳ (`: ( ) - = * [ ] " ; .`) trong cùng dòng.
  - Có thể dùng lại `COMMON_DRUG_NAMES`, `DRUG_SUFFIXES` từ `lib/merge/bare-drug-order.js` và `DISEASE_NAMES` trong `claude-rx-patterns.js` (export nếu cần, không đổi hành vi).
- KHÔNG sửa `lib/merge/pii-guard-patterns.js`, `lib/merge/pii-and-rx-guard.js`.
- Chấp nhận: "Bệnh: đau đầu", "Đã từng bị viêm phổi năm 2020", cặp "Dị ứng thuốc: penicillin" + "Hút thuốc: 1 gói/ngày" vẫn bị bỏ như hiện nay.
- Cập nhật `docs/02-ky-thuat/dinh-dang-nhap-claude.md` mục luật chặn.

## Test (`test/claude-draft-chan-them.test.js`, < 200 dòng)
- Mọi câu trong danh sách MAIN_BLOCKED (lấy các câu/cặp của bản T88 cũ: nhánh `t88-loc-nhap-claude-chat-hon`, tệp `test/claude-draft-t88-vong-2.test.js`) vẫn bị bỏ.
- Mọi câu mẫu chặn mới ở trên bị bỏ (qua `filterSingleLine`, `isJoinedPairBlocked`, `sanitizeClaudeDraft`).
- Không chặn nhầm dòng bình thường đang được giữ ở main: một bộ ≥ 15 dòng triệu chứng/số đo/xét nghiệm thông thường (ví dụ "Ho khan 3 ngày, sốt nhẹ về chiều", "Áp huyết 120/80 mmHg", "Glucose 5.6 mmol/L", "ALT 40 U/L") vẫn giữ.
- Thời gian: dòng 60 000 ký tự < 300 ms.
