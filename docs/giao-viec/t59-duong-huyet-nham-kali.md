# T59: đường huyết không nhận nhầm chất khác và nhãn của số cũ

Mọi câu bắt đầu bằng "Đường huyết ". Cột "nay" đã chạy thật trên main.

| Câu | nay | đúng |
|---|---|---|
| `đích 6,0, đo lại 4,1 mmol/L kali` | 4,1 | trống |
| `đích 6,0, tái khám 4,1 mmol/L (kali)` | 4,1 | trống |
| `lần trước buổi sáng 9,0, buổi chiều 11,0 mmol/L` | 11,0 | trống (mơ hồ) |
| `sáng qua 9,0, buổi chiều 11,0 mmol/L` | 11,0 | trống (mơ hồ) |
| `hôm qua 9,0, đói 11,0 mmol/L` | 11,0 | giữ 11,0, nhãn "đói" |
| `lần trước 12,0 sau ăn: đói 8,4 mmol/L` | 8,4 nhãn "sau ăn" | 8,4 nhãn "đói", isPostprandial=false |
| `sau ăn (lần trước 12,0) 11,0 mmol/L` | nhãn "lần trước 12,0" | 11,0 nhãn "sau ăn", isPostprandial=true |
| `hôm qua 9,0, hôm nay 10h sáng 8,4 mmol/L` | trống | 8,4 |

## Cần làm
- Chất khác đứng SAU số (kali, natri, clo, canxi, magie, ceton, lactat, ure, creatinin, cholesterol, triglycerid, HbA1c...; có hoặc không có ngoặc) thì số đó không phải đường huyết. Áp dụng cả khi không có số cũ: `Đường huyết: 4,1 mmol/L kali` để trống. Nhưng `Đường huyết 8,4 mmol/L, kali 4,1 mmol/L` vẫn là 8,4 (có dấu ngăn cách trước tên chất).
- Sửa các dòng còn lại trong bảng.
- Mơ hồ thì để TRỐNG, không đoán.

## Phạm vi
`lib/merge/viet-y-glucose-parser.js` (đang gần 190 dòng: tách tệp mới `lib/merge/viet-y-glucose-gap.js` cho phần GAP_WORD nếu cần), test mới `test/viet-y-duong-huyet-chat-khac.test.js`. Được sửa kỳ vọng của đúng câu `sau ăn (lần trước 12,0) ...` trong `test/viet-y-so-cu-dau-che.test.js`.

## Bẫy đã gặp
- Một chuỗi khớp được hai cách trong `(...)*` làm regex treo vô hạn. Mỗi cụm chỉ khớp một cách. Thêm test chuỗi lặp dài dưới 1 giây.
- So `value`, `context` và `isPostprandial` trong test, không chỉ `value`.

## Luật chung cho agy
- Chỉ sửa các tệp nêu ở "Phạm vi". Không định dạng lại code cũ, không xoá tệp.
- KHÔNG gọi codex_delegate. KHÔNG đọc `.env*`. Chỉ dùng dữ liệu giả.
- Comment tiếng Việt ở chỗ quan trọng, tệp dưới 200 dòng, không thêm thư viện, không `console.*`. Giữ kiểu xuống dòng sẵn có.
- Đang chạy trong git worktree: `npm run build` không chạy được (bỏ qua), và test "Thư mục gốc chỉ chứa tệp cấu hình khung bắt buộc" luôn trượt. Mọi test khác phải đạt.
- Báo cáo thật: test nào trượt thì ghi rõ, không sửa test cũ cho đạt nếu brief không cho phép.

## Lượt 2 (sửa tiếp phần đang dở, giữ code lượt 1)
Đạt gần hết. Còn 3 test trượt, sửa ở `viet-y-glucose-gap.js` và `viet-y-glucose-parser.js`:
1. `lần trước buổi sáng 9,0, buổi chiều 11,0` và `sáng qua 9,0, buổi chiều 11,0` vẫn ra 11,0. Nguyên nhân: tầng che số cũ KHÔNG che số 9,0 trong hai câu này, nên `mark === -1`, `gap` rỗng và `isValidGlucoseGap` trả true. Khi không có dấu che, hãy xét luật mơ hồ (`PAST_DAY_RE` + `BARE_PART_RE`, không có "nay") trên chính phần chữ đứng trước số. Không sửa `viet-y-old-metric.js`.
2. `Đường huyết 8,4 mmol/L đói (đích 6,0)` phải giữ context `đích 6,0` như cũ (đừng sửa test). Chỉ ưu tiên nhãn ngoài ngoặc khi ngoặc chứa số cũ đứng TRƯỚC giá trị đang đọc, như `sau ăn (lần trước 12,0) 11,0`.
3. KHÔNG đọc `node_modules`.
