# T128: gợi ý từ y khoa cho ghi âm Soniox

Việc độc lập, không phụ thuộc T127. Kế hoạch chung: `docs/03-san-pham/ke-hoach-giai-doan-moi.md`.

## Vấn đề
Ghi âm hay sai từ y khoa. `buildSonioxStartConfig()` chưa gửi từ vựng nào cho Soniox.

## Thiết kế đã chốt
- Tệp mới `lib/soniox/medical-terms.js`: `export const MEDICAL_TERMS = [...]`, chia nhóm bằng comment tiếng Việt để người phụ trách thêm từ dễ dàng.
- `buildSonioxStartConfig()` thêm:
  ```js
  context: {
    general: [
      { key: "domain", value: "Khám bệnh" },
      { key: "topic", value: "Bác sĩ hỏi bệnh nhân tại phòng khám y học cổ truyền" },
    ],
    terms: MEDICAL_TERMS,
  }
  ```
- Tài liệu: https://soniox.com/docs/stt/concepts/context. Đây là gợi ý cho mỗi phiên, không phải huấn luyện model.
- Giữ nguyên `model`, `language_hints`, `enable_speaker_diarization`. Không bật dịch.
- Không tự sửa chữ sau khi nhận dạng. Không đánh dấu hay thay từ.
- Không ghi tên người, tên thuốc kèm liều. Không đưa tài liệu bệnh nhân vào tệp này.

## Danh sách ban đầu
Lấy từ bệnh án mẫu của phòng khám. Phòng khám sẽ duyệt và bổ sung.

- Số đo: áp huyết, huyết áp, tâm thu, tâm trương, nhịp tim, SpO2, pH nước tiểu, pH nước bọt, glucose huyết, đường huyết, mmol/l, mg/dl, nhiệt lưu chuẩn, thoái nhiệt, bốc hỏa, lòng bàn tay, lòng bàn chân, thể trọng
- Kinh và vị trí đo PI: lưu lượng thẩm thấu máu, PI, PR, phổi, tâm bào, đại tràng, cơ tim, can tỳ, dạ dày, thận, mật, ngón trỏ, ngón áp út
- Mạch lý: lục bộ, tam chẩn, tả thốn, tả quan, tả xích, hữu thốn, hữu quan, hữu xích, phù án, trung án, trầm án, phù sác, phù đoản, trầm
- Lưỡi: chất lưỡi, rêu lưỡi, rêu dày, rêu mỏng, nhợt nhạt, bệu, nhuận, nhầy nhớt, vết răng rìa lưỡi
- Triệu chứng: khô khát, tiểu tiện, đại tiện, tiểu đêm, tiểu gắt, tiểu són, táo bón, tiêu chảy, đầy bụng, ợ hơi, ợ chua, trào ngược dạ dày, buồn nôn, tức ngực, khó thở, hụt hơi, tim đập dồn dập, đau thượng vị, đau mỏi vai gáy, đau thắt lưng, tê tay chân, ra mồ hôi trộm, mất ngủ, chóng mặt, ù tai, nám sạm, rong kinh, hành kinh, trầm buồn
- Bệnh và tiền sử: tăng huyết áp, tiểu đường, đái tháo đường, đạm niệu, rối loạn chuyển hóa, mỡ máu, cholesterol, gan nhiễm mỡ, viêm gan, xơ gan, suy thận, viêm khớp, tai biến mạch máu não, u nang, u xơ tử cung, polyp, ung thư
- Xét nghiệm và hình ảnh: xét nghiệm máu, bạch cầu, hồng cầu, men gan, eGFR, LDL-C, siêu âm Doppler, nội soi, sinh thiết, X-quang, MRI, CT, PET-CT, giấy xuất viện
- Cách gọi của phòng khám: Việt Y, bảng stick, y sĩ, cắt nguy cơ, cao thuốc, thuốc thang, châm cứu, day ấn huyệt, ngâm chân

## Được sửa
`lib/soniox/constants.js`, tệp mới ở trên, test Soniox liên quan (`test/soniox-transcript.test.js`), test mới `test/t128-tu-vung-y-khoa.test.js`, `docs/nhat-ky.md`.

## Test bắt buộc
1. Cấu hình có `context.terms`, các trường cũ không đổi.
2. Từ không trùng nhau (không phân biệt hoa thường), không rỗng, mỗi từ dưới 60 ký tự.
3. Tổng độ dài `JSON.stringify(context)` dưới 8.000 ký tự.
4. Không từ nào có dạng số điện thoại hoặc liều thuốc.

## Xong khi
Lint, test, build đạt. Người dùng đọc cùng một đoạn mẫu trước và sau, đếm số từ y khoa sai và ghi vào nhật ký. Chưa đo thì không được viết là "đã chính xác hơn".

Không commit, không push.
