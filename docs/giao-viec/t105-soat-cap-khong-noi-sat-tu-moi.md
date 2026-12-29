# T105: soát cặp dòng không nối sát khi dòng sau mở đầu "Đang dùng/uống"

Nhánh `t105-soat-cap-khong-noi-sat-tu-moi`. Người dùng đồng ý sửa lỗi bỏ nhầm hai dòng hợp lệ. Đây là việc **nới có kiểm soát**: chỉ bỏ đúng lỗi do nối sát, không được lọt thêm chẩn đoán, liều, chỉnh thuốc hay PII.

## Lỗi
- `lib/claude-draft/draft-line-filter.js` hàm `isJoinedPairBlockedBase` soát 2 bản ghép: `${bodyA} ${bodyB}` (có dấu cách) và `${bodyA}${bodyB}` (nối sát).
- Bản nối sát làm mất ranh giới từ. Ví dụ `- Ho khan` + `- Đang dùng metformin` thành "ho khan**dang** dung metformin".
- Vì thế `SELF_REPORT_PATTERN` (`lib/merge/pii-guard-patterns.js`, cần `\bdang\s*dung`) không còn miễn trừ, và `bare-drug-order` coi câu là kê thuốc, nên cả hai dòng bị bỏ.
- Cùng cơ chế, cũng bị bỏ cả hai dòng:
  - `Tiền sử tăng huyết áp 5 năm` + `Đang dùng amlodipin`
  - `Dị ứng thuốc: penicillin` + `Đang dùng amlodipin, metformin`
- Có dấu chấm cuối dòng A thì không bị (ví dụ `- Ho khan.`).
- Bản nối sát vẫn cần, để bắt từ hoặc số bị cắt qua 2 dòng: `amlo` / `dipin 5mg`, `0912` / `345678`, `Chẩn` / `đoán`.

## Cách sửa (đã chốt, phương án hẹp được duyệt 28/12/2026)
- Trong `isJoinedPairBlockedBase`, **chỉ** bỏ soát bản nối sát khi `bodyB` (đã bỏ gạch đầu dòng và nhãn nguồn, chuẩn hoá NFC) khớp `/^Đang\s+(?:dùng|uống)(?![\p{L}\p{M}])/u`.
- Bản có dấu cách vẫn soát như cũ. Mọi trường hợp khác vẫn soát cả bản nối sát.
- Sau soát: nếu `bodyA` (bỏ dấu) kết thúc bằng động từ chỉnh thuốc (`ngưng`, `dừng`, `bỏ`, `giảm`, `tăng`, `thay`, `đổi`, `thêm`, có thể kèm `tự`/`tạm` phía trước, `liều` phía sau) thì vẫn soát bản nối sát, vì `Tự ngưng` / `Đang dùng amlodipin` là chỉnh thuốc.
- Soát lần 2: danh sách động từ liệt kê tay còn sót (`Hạ liều`, `Cắt`, `Thôi`, `Chuyển`...). Đã mở rộng danh sách và thêm điều kiện: câu `A + phần sau "Đang dùng"` phải qua `isUnsafeClinicalBody` và mẫu T88 (`isClaudeExtraBlocked`) thì mới bỏ bản nối sát. Test dùng danh sách động từ viết độc lập với regex.
- Soát lần 3 → vòng 4 (người dùng đồng ý): khi dựng câu soát, bỏ cả dấu câu/ký hiệu/ký tự ẩn ngay sau `Đang dùng/uống` (`[\s\p{P}\p{S}\p{Cf}]*`).
- Lý do không dùng quy tắc "mọi từ mới viết hoa": cắt giữa từ rồi viết hoa phần sau (`Phác đ` / `Ồ lao`, `Họ tê` / `N: Nguyễn Văn An`) sẽ lọt.
- Không đổi `isJoinedPairBlocked` của T88. Không sửa `lib/merge/**`.

## Test bắt buộc (`test/t105-soat-cap-khong-noi-sat.test.js`), qua `sanitizeClaudeDraft` (xem cách gọi trong `test/claude-draft-chan-them-cap.test.js`)
1. **Giữ cả hai dòng** (A không có dấu chấm): `Ho khan` / `Đang dùng metformin`, `Dị ứng thuốc: penicillin` / `Đang dùng amlodipin, metformin`, thêm 2–3 cặp `Đang dùng`/`Đang uống`.
   - Không kỳ vọng "giữ" cho `Tiền sử tăng huyết áp 5 năm` / `Đang dùng amlodipin`: bản có dấu cách cũng bị chặn vì `NEW_ORDER_PATTERN` trong `lib/merge` khớp chữ "tăng", ngoài phạm vi việc này.
2. **Vẫn bỏ:** `amlo` / `dipin 5mg`, `Paracetamol 5` / `00mg`, `SĐT 0912` / `345678`, `CCCD 001203` / `004567`, `Chẩn` / `đoán viêm phổi`, `Amlo` / `DIPIN 5MG`, 29 cặp cắt giữa từ viết hoa (liệt kê trong test). Không đổi kỳ vọng của test cặp dòng hiện có.
3. **Vẫn bỏ khi bản có dấu cách bị chặn:** `KL` / `Viêm phổi`, `Bệnh nhân Nguyễn` / `Văn An`, `Amoxicillin` / `500mg`, `Bệnh nhân Nguyễn` / `Đang dùng ...`. Dòng `Đang dùng amoxicillin 500mg` phải bị bỏ.
4. **Chỉ nới đúng chỗ:** so với logic cũ (chép vào test) trên khoảng 2000 cặp ngẫu nhiên. Cặp được nới phải có B mở đầu `Đang dùng`/`Đang uống`, bản có dấu cách an toàn, từng dòng đơn an toàn.

## Cập nhật kèm
- `test/t72-skill-claude-hsba-loc.test.js`: khoảng dòng 126–128 đang khoá lỗi cũ (`count(["- Ho khan", drug.slice(0, -1)]) === 2`). Đổi kỳ vọng thành 0, sửa comment.
- `docs/05-mau/skill-claude-hsba.md`: giữ câu dặn đặt dấu chấm (cặp "tăng huyết áp" vẫn cần), sửa lý do cho đúng. Chạy test T72.
- `docs/02-ky-thuat/dinh-dang-nhap-claude.md`: thêm 1 câu về quy tắc nối sát.
- `docs/README.md`: thêm 1 dòng cho brief này.

## Giới hạn
- Mọi tệp dưới 200 dòng.
- Không `console.*`. Không thêm thư viện. Không đọc `.env*`. Chỉ dữ liệu giả.
