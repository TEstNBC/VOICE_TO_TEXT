# T133: ô nháp cho vọng, văn, vấn, xúc chẩn và khám bộ phận (MỚI CHỈ LÀ BRIEF, CHƯA CODE)

Chờ: T131 và T132 vào `main`, người dùng đã xem form mới, phòng khám trả lời các câu ở cuối.

## Vì sao

Form BADT mới có các mục mà bản nháp 1/ đến 6/ chưa có ô riêng. Hiện chữ bác sĩ nói về lưỡi, da, giấc ngủ nằm lẫn trong 2a hoặc 4g, nên vào Bệnh sử hay Tiền sử thay vì đúng mục.

## Ô mới trong bản nháp

Thêm **Mục 7/ KHÁM THEO FORM BADT**, đứng sau Mục 6/, không đổi tên hay thứ tự mục cũ. Nháp cũ không có Mục 7/ vẫn đọc và in như hiện nay.

| Khóa | Tiêu đề | Vào form | Nguồn được phép |
| --- | --- | --- | --- |
| sec7a | (a) Vọng chẩn: da mặt, lưỡi | B.I | Lời bác sĩ nói, chữ viết tay |
| sec7b | (b) Văn chẩn: phát âm, hơi thở | B.II | như trên |
| sec7c | (c) Vấn chẩn | B.III | Lời bệnh nhân, chữ viết tay |
| sec7d | (d) Xúc chẩn: da tay, lòng bàn tay, chân | B.IV.1 | Lời bác sĩ nói, chữ viết tay |
| sec7e | (e) Khám bộ phận, mỗi cơ quan một dòng | A.IV 4.2 | Lời bác sĩ nói, chữ viết tay |

## Luật

- Chỉ chép điều nguồn có nói, kèm `[Nguồn: ...]`. Không có nguồn: `[BS điền khi thăm khám]`, file Word giữ dòng trống của form.
- Không tự ghi "Chưa ghi nhận bất thường", "bình thường", trừ khi bác sĩ nói hoặc viết đúng ý đó.
- Không suy từ số đo ra nhận định (chân 35,1 °C không tự thành "chân lạnh").
- B.III trong form là một câu dài có nhiều ngoặc `( )`. Chỉ điền ngoặc có nguồn, không xoá ngoặc trống, không tự chọn giữa các lựa chọn in sẵn.
- Dòng mới đi qua đúng bộ lọc chẩn đoán, thuốc và PII hiện có. Không nới bộ lọc.

## Chia việc cho agy, mỗi phần một lượt

1. **T133a, bộ đọc và khung nháp:** `viet-y-draft-composer.js`, `viet-y-draft-parser*.js`, `viet-y-editor-sync.js`. Test: nháp cũ ra kết quả giống hệt; đọc và ghi lại năm ô mới không mất chữ.
2. **T133b, in Word và màn hình:** `lib/word-export/badt-*.js`, `lib/word-preview/badt-edit-regions.js`. Test: từng ô vào đúng đoạn; ô trống giữ nguyên đoạn của form.
3. **T133c, connector và skill:** `lib/claude-draft/draft-format.js`, `lib/mcp/tools/lay-khung-hsba.js`, bảng "đầu dòng đặt sai ô" trong bộ lọc, `docs/05-mau/skill-claude-hsba.md`. Test: bộ lọc cũ không lọt thêm dòng nào; nháp Claude theo khung cũ có lời báo rõ ràng.
4. **T133d, gộp từ ghi âm và chữ viết tay:** chỉ xếp dòng có từ khoá rõ (lưỡi, rêu, da mặt, hơi thở...). Không chắc thì để nguyên chỗ cũ.

T133c đổi khung connector, nên phải cập nhật skill trên Claude cùng lúc; khung cũ và mới không dùng lẫn được.

## Xong khi

Ca giả có đủ năm loại thông tin in ra đúng năm chỗ; ca giả không có thông tin thì năm chỗ đó trống như form; dùng được ở 360px; giới hạn 11.000 ký tự của nháp Claude vẫn đủ chỗ.

## Câu hỏi cho phòng khám

1. Mục không có thông tin để trống, hay ghi "Chưa ghi nhận bất thường"? Nếu ghi thì ai bấm xác nhận?
2. Triệu chứng bệnh nhân kể (ví dụ tê chân) ghi ở B.III, A.IV 4.2 (Thần kinh) hay cả hai?
3. Da niêm và nhịp thở ở 4.1 ai ghi, có cần ô riêng không?
