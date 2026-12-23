# T35: sửa sau soát (reviewer trả lại)

## Nhóm A — glucose (file: `lib/merge/viet-y-glucose-parser.js`, `test/viet-y-glucose-hai-gia-tri.test.js`)
1. Số tham chiếu lọt vào `glucoseExtra`: đọc giá trị phụ trên dòng GỐC (trước `stripReferenceParens`); bỏ giá trị nào theo sau (tới dấu ngăn kế `,;|`) có ngoặc hoặc khớp `hasReferenceKeyword`, hay có "bình thường/WHO/BT". Ví dụ phải KHÔNG ra 7.8: `Glucose: 6.4 mmol/L, sau ăn: 7.8 mmol/L (tham chiếu)`, `Glucose: 6.4 mmol/L | 7.8 mmol/L (WHO)`, `…, sau ăn: 7.8 mmol/L là bình thường`.
2. Lấy nhầm số: từ chối khi ngay sau số là `/\d` hoặc `:\d` (ngày, huyết áp, giờ). Giá trị phụ sau dấu `|` bắt buộc có đơn vị. Ví dụ không được ra giá trị phụ: `đói: 12/12/2026`, `sau ăn: 12/12`, `đói: 120/80`, `6.4 mmol/L | 5.2`.
3. Nhãn: luôn lấy nhãn từ chữ sát mỗi giá trị; nhận `(đói):`, `(sau ăn):`, `sau ăn sáng`, ngăn ` - `. `Glucose (đói): 6.4 mmol/L, (sau ăn): 8.9 mmol/L` → 6.4 (đói, KHÔNG cảnh báo sau ăn) + 8.9 (sau ăn). `Glucose đói: 6.4 mmol/L, sau ăn sáng: 8.9 mmol/L` → 6.4 (đói) + 8.9 (sau ăn sáng).
4. Chậm: gộp `[ \t]+` thành một dấu cách trước khi match. `"Glucose" + " ".repeat(10000)` qua `extractVietYClinicalData` phải < 1 giây.

## Nhóm B — che tên và liều (file: `honorific-name-mask.js`, `dosage-rx-patterns.js`, `pii-and-rx-guard.js`, `test/viet-y-che-ten-va-lieu.test.js`)
1. Che tên lọt: cho phép `:`, `(`, và một từ `nam|nữ|tên` giữa xưng hô và tên; nhận từ IN HOA toàn bộ (≥2 chữ cái, nhưng không che viết tắt y khoa phổ biến THA, ĐTĐ, HA, COPD, BMI khi đứng một mình), chữ cái đơn đứng cuối (`Nguyễn Văn A`), tên viết tắt `Đ.V.Hùng`; tối đa 6 từ. Phải che hết: `cho chị NGUYỄN THỊ LAN`, `BN: Trần Thị Lan`, `BN nữ Trần Thị Lan`, `chị (Lan)`, `anh Đ.V.Hùng`, `cho chị Nguyễn Văn A`, `chị Lê Thị Thu Hà Trang`.
2. Che nhầm: danh sách loại trừ từ đầu không phải tên (Đái, Giảm, Tăng, Huyết, Ăn, Cần, Nên, Ngủ, Uống, Theo, Đau, Sốt, Ho, Khó, Mệt, Tập, Hạn, Bỏ, Không, Có, Đang, Đã, Được, Bị). Không che: `cho BN Đái tháo đường`, `bệnh nhân Giảm muối`, `anh Huyết áp cao`, `em Ăn kiêng`, `bác Cần theo dõi`, `BN THA`.
3. Liều lọt (BARE_VERB_DOSE_PATTERN): chặn thêm `uống 2-3 viên`, `uống 1/2 viên`, `uống nửa viên`, `uống hai viên` (một|hai|ba|bốn|năm|nửa), `uống paracetamol 2 viên` (1–2 từ giữa động từ và số), `uống mỗi ngày 2 viên`, `uống 2v`.
4. Chặn nhầm: đơn vị `ml` chỉ chặn khi động từ là `tiêm|truyền`. Không chặn: `uống 2000 ml/ngày`, `nên uống 300 ml nước ép`, `uống 500ml trà gừng`, `uống 200 ml mật ong`, `uống 500 ml oresol`.
5. Tiền sử/tự khai: mẫu liều trần phải qua CÙNG kiểm tra miễn phủ định/tiền sử như các mẫu liều cũ. Khi gọi guard KHÔNG có nguồn (như A5): `bệnh nhân khai đang uống 2 viên`, `tiền sử uống 2 viên/ngày` → không chặn; `uống 2 viên` → vẫn chặn. Không sửa `lib/agents/*`.
6. RegExp động ở `dosageQuantitiesPresentInInput`: thêm biên phải `(?![a-z])`, chuẩn hoá khoảng trắng giữa số và đơn vị (cả `2viên` lẫn `2 viên`) ở cả hai phía.
- `pii-and-rx-guard.js` phải < 200 dòng.

## Chung
Mỗi nhóm thêm test cho mọi ví dụ ở trên. Không thêm thư viện, không `console.*`. Comment tiếng Việt chỗ quan trọng.
