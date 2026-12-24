# T46: chia đôi màn hình bác sĩ, tự ghép nháp mẫu Word

Người dùng duyệt thiết kế ngày 24/12/2026, kèm ngoại lệ cho sửa riêng `lib/merge/viet-y-editor-sync.js`.

## Mục tiêu
- Chữ to, rõ hơn: nội dung và ô nhập 16px, nhãn và bảng tối thiểu 14px.
- Từ 1024px chia đôi: trái là 4 nguồn xếp dọc, phải là bản nháp tờ Word (đứng yên, cuộn riêng). Dưới 1024px, kể cả 360px, xếp một cột.
- Nháp tự ghép khi bác sĩ nhập mục 1–4 và sửa trực tiếp được.

## Luật tự ghép (theo từng ô)
| Tình huống | Xử lý |
|---|---|
| Ô chưa sửa, nguồn đổi | Tự cập nhật sau khoảng 0,6 giây; ghi âm liên tục thì tối đa 3 giây |
| Ô đã sửa, nguồn đổi | Giữ chữ bác sĩ, hiện bản mới với nút "Dùng bản mới" / "Giữ bản của tôi" |
| Bấm "Gộp bằng AI" | AI chỉ thay ô chưa sửa; ô đã sửa thì đưa bản AI để chọn |
| Nháp mất tiêu đề mục | Dừng tự ghép, có nút "Ghép lại từ đầu" (hỏi xác nhận) |
| Chờ duyệt hoặc đã ký | Không chạy |

Tự ghép chạy trong trình duyệt bằng code, không gọi mạng và không gọi AI. Khi chưa gộp AI, mục 2(a) là nguyên văn từng câu có nhãn nguồn.

## Đã cân nhắc
- So sánh cả bản nháp thay vì từng ô: đơn giản hơn, nhưng sửa một ô là cả nháp ngừng cập nhật.
- Gọi `/api/gop-ho-so` mỗi khi nguồn đổi: tốn phí AI, nên không dùng.

## Phạm vi code
- Mới: `lib/auto-draft/`, `hooks/use-auto-draft.js`, `hooks/use-source-actions.js`, `lib/labs/computed-flags.js`, `components/doctor/draft-offer.js`, `components/doctor/draft-mode-tabs.js`.
- Sửa lỗi có sẵn: ô 4(a), 4(b), 4(c) không hiện số đo và không sửa được, do dòng "Áp huyết: ..." bị nhận nhầm thành tiêu đề.
- Không sửa `lib/word-export` và các file khác của `lib/merge`.
