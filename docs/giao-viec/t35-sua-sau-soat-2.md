# T35: sửa sau soát lần 2

C1 (liều thuốc nước) người duyệt đã tự sửa: `DOSAGE_RX_PATTERN` trả về đúng như `main`, `INLINE_DIAGNOSIS_RX_PATTERN` chỉ miễn "nên uống ≥100 ml + đồ uống" không kèm thuốc/siro/magie. KHÔNG đổi hai mẫu đó. Thêm test (nhóm B) cho: chặn `uống 10 ml/ngày`, `uống 5ml mỗi ngày`, `ngày uống 10 ml`, `nên uống 10 ml/ngày thuốc ho`, `nên uống 5 ml nước thuốc ho`, `nên uống 10 ml sữa magie`, `nên uống 300 ml nước thuốc bắc`; không chặn `nên uống 300 ml nước ép`, `uống 500ml trà gừng`. (`uống 2000 ml/ngày` giờ BỊ chặn — chấp nhận, sửa test cũ cho khớp.)

## Nhóm B (honorific-name-mask.js, dosage-rx-patterns.js trừ DOSAGE_RX_PATTERN, pii-and-rx-guard.js trừ 2 mẫu trên, test/viet-y-che-ten-va-lieu.test.js)
1. Miễn tự khai bị lách: chỉ miễn khi mệnh đề có ĐÚNG MỘT cụm liều và từ tự khai đứng TRƯỚC cụm đó; thêm vào `NEW_ORDER_PATTERN`: `cho|doi|hay|phai|can|thi|bac si|bs|tu nay|tu mai`. Phải chặn: `đang uống 1 viên đổi sang uống 2 viên`, `đang uống 1 viên hãy uống 2 viên`, `đang uống 2 viên thì uống 4 viên`, `đang dùng amlodipin cho uống 2 viên`, `hồ sơ cũ ghi vậy bs cho uống 2 viên`. Vẫn không chặn: `bệnh nhân khai đang uống 2 viên`, `tiền sử uống 2 viên/ngày`.
2. Che nhầm: thêm loại trừ `viêm suy rối thiếu mất cao thấp tiền béo nhồi loét thoái đột hen`. Không che: `BN Suy thận`, `BN Viêm dạ dày`, `BN Rối loạn lipid`, `BN Thiếu máu`, `BN Mất ngủ`, `BN Cao tuổi`, `BN Tiền đái tháo đường`.
3. Loại trừ chỉ áp khi từ KẾ TIẾP viết thường (hoặc hết câu): `anh Tăng Văn Bình`, `chị Cao Thị Hà` phải che; `BN Tăng huyết áp` không che.
4. Che thêm: `BN - Trần Thị Lan`, `BN, Trần Thị Lan`, `chị Lan-Anh` (che cả `-Anh`).
5. Liều lọt: thêm số chữ `sáu bảy tám chín mười`, `hai-ba viên`, `1 đến 2 viên`; GAP cho phép tới 4 từ (`uống thuốc hạ sốt paracetamol 2 viên`). Không chặn `uống 2 gói trà`.

## Nhóm A (viet-y-glucose-parser.js, test/viet-y-glucose-hai-gia-tri.test.js)
1. Giá trị phụ theo sau bởi tên chất khác (Cholesterol, Triglycerid, HbA1c, LDL, HDL, Ure, Creatinin, Acid uric) thì bỏ: `Glucose: 6.4 mmol/L, 5.2 mmol/L Cholesterol` → không có giá trị phụ.
2. Coi `ADA`, `IDF`, `chuẩn` là từ tham chiếu: `..., sau ăn: 7.8 mmol/L theo ADA` → bỏ.
3. Ngoặc chỉ ghi `cao|thấp|tăng|giảm|bất thường` thì GIỮ giá trị: `sau ăn: 11.2 mmol/L (cao)` → giữ 11.2 (nhãn sau ăn). `sau ăn 2 giờ là 8.9 mmol/L` → giữ 8.9.
4. `NEXT_VALUE_CUT_RE`: bỏ chậm bậc hai với ` - ` lặp (90000 ký tự < 0,2 giây).

## Chung
Thêm test cho mọi ví dụ. Mỗi file < 200 dòng. Không console.*, comment tiếng Việt.
