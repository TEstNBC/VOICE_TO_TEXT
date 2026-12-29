# Định dạng chuẩn bản nháp HSBA từ Claude (`banNhap`)

Tài liệu này chốt định dạng văn bản mà connector (T71) và skill Claude (T72) phải tuân thủ khi gọi `saveClaudeDraft`, để máy chủ lọc an toàn không bị từ chối (`400`) và trình duyệt/Word đọc đúng mọi mục.

## 1. Khung mẫu bắt buộc và Mục 1 cố định từ máy chủ
- Lấy khung trực tiếp từ `buildDraftSkeleton(caseRecord)` trong `lib/claude-draft/draft-format.js` (gọi `composeVietYDraft({ caseRecord })` không nguồn).
- **Giữ đủ tiêu đề của 15 ô mẫu** để `extractEditableBlocksFromDraft` và `parseDraftForVietYTemplate` nhận diện được:
  - `1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)`
  - `2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN` kèm `(a)`, `(b)`, `(c)`
  - `3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & THẺ MÁY PHÂN TÍCH`
  - `4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE (BỘ TỨ CHUẨN VIỆT Y)` kèm `(a)` đến `(g)`
  - `5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)`
  - `6/ ĐỊNH HƯỚNG ĐIỀU TRỊ (MỤC 6 -> 12)`
  - `PHỤ LỤC A — CHỖ CHỮ VIẾT TAY CHƯA CHẮC (BS XEM LẠI)`
- Thiếu bất kỳ tiêu đề mục nào sẽ bị trả `400` kèm tên mục thiếu. Chữ viết ngoài 15 ô mẫu sẽ bị bỏ và tính vào cảnh báo.
- **Mục 1 luôn lấy nguyên văn từ khung máy chủ**: toàn bộ thông tin hành chính (mã ca, mã hồ sơ, phiên khám, giới tính, tuổi...) được ghi đè bằng `buildDraftSkeleton(caseRecord)`. Mọi dòng `Mã ca khám:` ở bất kỳ vị trí nào trong `banNhap` ghi khác `caseId` đang lưu sẽ bị trả `400`.
- **Chỗ dành riêng cho bác sĩ điền**: toàn bộ **Mục 5**, **Mục 6** (gồm `(0) Ưu tiên cắt nguy cơ`, `(1)–(10)`) và mọi dòng `YBS kết luận:` / `YBS nhận định:` chỉ giữ dòng trùng nguyên văn khung mẫu; mọi dòng khác bị bỏ và đếm vào `removed` của mục đó.

## 2. Giới hạn độ dài và trường đi kèm
- `banNhap`: đầu vào tối đa **60.000** ký tự; sau khi lọc tối đa **11.000** ký tự (dưới mức `WORD_MAX_DRAFT_LEN = 12.000` để xuất Word không cắt mất chữ).
- `choChuaChac` và `canhBao`: mảng chuỗi, mỗi mảng tối đa **50** mục, mỗi mục tối đa **500** ký tự.

## 3. Quy tắc nhãn nguồn, số đo và chữ mũ y khoa
- **Nhãn nguồn của Claude**: mọi nhãn `[Nguồn: X]` trong chữ do Claude điền (trừ dòng trùng khung) được máy chủ đổi thành `[Nguồn: X, Claude đọc]`. Riêng `[Nguồn: xét nghiệm]` đổi thành `[Nguồn: phiếu xét nghiệm, Claude đọc]` để trình xuất Word không bỏ qua và giữ lại trong `sec3Notes` kể cả sau khi tải lại trang.
- **Số đo Bộ tứ chuẩn** (Mục 4): giữ đúng nhãn của khung (`Áp huyết: T: ... / P: ... mmHg`, `Trán (36,50–36,90°C): ...`, `Phổi (TAY >3,5–<9): PI(T): ... | PI(P): ...`) để `parseDraftForVietYTemplate(text.split("\n"))` đọc chính xác.
- **Chữ mũ và đơn vị y khoa**: máy chủ chuẩn hóa NFC khi lưu nên `10⁹/L`, `m²`, `°C`, `µmol/L`, `µg` được giữ nguyên; chỉ soát an toàn trên bản sao NFKC.

## 4. Quy tắc lọc an toàn khi lưu
- Mọi PII tồn dư (SĐT, CCCD, email, nhãn họ tên/địa chỉ) bị che theo từng dòng ở cả `banNhap`, `choChuaChac` và `canhBao`. Nếu bản NFKC vẫn còn PII thì dòng bị bỏ.
- Bỏ dòng chứa tên thuốc (`COMMON_DRUG_NAMES`, `DRUG_SUFFIXES` từ `lib/merge/bare-drug-order.js`) đi kèm liều (`mg`, `mcg`, `g`, `ml`, `viên`, `ống`, `gói`, `UI`/`IU`, `U`, `đơn vị`, kể cả viết liền `Amlodipine5mg`) hoặc tần suất có số (`ngày 2 lần`, `2 lần/ngày`, `sáng 1 lần`). Đơn vị xét nghiệm (`mg/dL`, `g/L`, `U/L`) không tính là liều.
- **Claude KHÔNG ghi liều hay tần suất cho bất kỳ thuốc nào**, kể cả thuốc bệnh nhân đang dùng ở tiền sử (ô 2(a), 4(g)): chỉ ghi tên thuốc (ví dụ `Đang dùng amlodipin`), hoặc bỏ hẳn. Dòng có liều/tần suất sẽ bị bỏ cả dòng.
- Bỏ dòng chẩn đoán/chỉ định: nhãn `Thuốc:`, `Điều trị:`, `Bệnh:`, `Rx`, `Dx`, `Diagnosis:`, `Impression:`, `Assessment:`, `Ấn tượng:`, `Chẩn đoán`; cụm `Gợi ý / Có thể / Khả năng / Nghĩ tới / Phù hợp với / Hướng tới <tên bệnh>`; `Bệnh nhân bị/mắc <tên bệnh>` không có mốc tiền sử. Bộ mẫu riêng này ở `lib/claude-draft/claude-rx-patterns.js`, không đổi bộ chặn dùng chung của AI gộp.
- **Chặn thêm (T88, `lib/claude-draft/claude-extra-block.js`)**: chạy SAU mọi luật trên, chỉ có thể bỏ thêm dòng, không giữ lại dòng nào luật cũ đã bỏ. Soát cặp 2 dòng chạy trên kết quả của luật cũ như trước T88, rồi mới bỏ thêm dòng khớp mẫu T88; sau đó soát cặp thêm một lần trên các dòng còn lại, nên hai dòng vốn cách nhau bởi dòng T88 cũng có thể bị bỏ. Áp dụng cho từng dòng và bản ghép 2 dòng liền nhau:
  - Nhãn kết luận/chẩn đoán/xử trí kể cả viết tắt, có hoặc không dấu `:`/`.`: `KL`, `K.L`, `Kết luận`, `CĐ`, `C.Đ`, `Chẩn đoán`, `TD`, `T/d`, `Xử trí`, `Δ` + nội dung (`KL viêm phổi`, `Kl.viêm phổi`, `Xử trí: theo dõi`).
  - Suy đoán + tên bệnh: `Phù hợp`, `Có lẽ`, `Hướng đến/tới`, `Nghi (ngờ)`, `Chẩn đoán` + tên bệnh.
  - `Nay / Hiện (nay/tại) / Giờ / Đợt này / Lần này / Hôm nay` + `bị/mắc/chẩn đoán` + tên bệnh, kể cả trong dòng Tiền sử (`Tiền sử: hiện mắc viêm phổi`). Mốc thời gian `5 năm nay bị ...` không thuộc mẫu này.
  - Chỉnh thuốc: `tăng/giảm/đổi/ngưng/dừng hẳn/chuyển/thêm` (+ `liều`, `sang`, `thuốc`...) + tên thuốc (`Điều trị: không thay đổi, tăng amlodipin`).
  - Liều dạng khác ngay sau tên thuốc (≤ 4 từ), dấu câu `: ( ) - = * [ ] " ; .` ở giữa coi như dấu cách: `x 2 lần`, `3 lần (trong ngày)`, `1 v`/`1v`, `x 2`, số trần ngay sau tên thuốc (`Amoxicillin 500`). Không tính `2 lần hôm nay`, `2 năm nay`, `120/80`, `38,5 độ`.
  - Dòng thuốc đã dùng có động từ chỉnh thuốc (`Tự ngưng amlodipin`) và nhãn `TD`/`T/d` (kể cả nghĩa theo dõi) cũng bị bỏ: Claude chỉ ghi tên thuốc đang dùng, ghi `Theo dõi` đầy đủ.
  - T103 (`claude-extra-block-more.js`, chạy ở bước riêng SAU bước T88 để kết quả luôn là tập con của trước đó): kê/chỉnh thuốc kiểu mới (`Kê/Cho/Bỏ/Thay/Nâng liều/Hạ liều/Duy trì/Tiếp tục/Khởi động` + tên thuốc, `Amlodipin tăng lên`, `Kháng sinh amoxicillin`); liều dạng chữ/viết tắt (`năm trăm`, `q8h`, `bid`, `cách 8 giờ`, `×2`, `viên 500`, `hàm lượng 500`, `xịt 2 nhát`, `3 gói`, thuốc `khi sốt`); nhãn chẩn đoán (`Kết quả: <bệnh>`, `Đánh giá:`, `Nhận định:`, `CĐSB`, `CĐXĐ`, `Tdõi`, `=>`/`→` + bệnh, `Không loại trừ`, `Bệnh cảnh`). Vẫn giữ `Đang dùng amlodipin`, `Theo dõi huyết áp tại nhà`, số đo hợp lệ, và mốc thời gian `sau ăn cách 2 giờ`, `sau ăn cách 3 giờ`, `Đánh giá sau 5, 10 phút` (T153).
- **Ký tự tàng hình (T109, `invisible-chars.js`, `underscore-guard.js`)**: trước khi lọc, bỏ ký tự điều khiển C0/C1 (trừ xuống dòng/tab), U+034F, U+115F/1160, U+17B4/5, U+3164, U+FFA0, U+180B–D, U+FE00–FE0F, U+FFFC, U+E0100–E01EF, U+180F, U+2065, U+FFF0–F8, vùng riêng U+E000–F8FF, U+E0000–E00FF, U+E01F0–E01FF (nhóm Cf như U+200B, U+00AD, U+202A–E đã bỏ ở `normalizeForStore`) và đổi dấu cách đặc biệt (U+00A0, U+2000–200A, U+202F, U+205F, U+3000, U+1680, U+2800) thành dấu cách thường. Dấu `_` được soát như dấu cách ở bước cuối (dòng và cặp dòng), nội dung giữ lại không đổi. Chỉ chặn thêm; `°C`, `µ`, `⁹`, `²`, dấu tiếng Việt giữ nguyên.
- Vẫn giữ tiền sử cần thiết: `Tiền sử tăng huyết áp 5 năm`, `Mẹ bị đái tháo đường`, `Dị ứng thuốc: penicillin`, `Điều trị: chưa`.
- Bỏ (và đếm) mọi dòng không trùng khung nhưng giống tiêu đề mục lớn/tiểu mục (`MAJOR_SECTION_RULES`, `SUB_BUCKET_RULES`, `PHỤ LỤC ...`) để Word không xếp nhầm mục.
- T150 (`lib/merge/new-order-intent.js`, dùng chung cho gộp hồ sơ và nháp Claude): chữ `tăng` đứng ngay trước tên bệnh trong danh sách đóng (huyết áp, men gan, đường huyết, mỡ máu, lipid máu, cholesterol, triglycerid, acid/axit uric, nhãn áp, tiểu cầu, bạch cầu, men tim, áp lực động mạch phổi; có thể kèm `vô căn`) không còn bị coi là ý kê thêm; `tăng` khác vẫn tính là kê thêm. Chỉ nới theo **danh sách cho phép**: cả dòng (mọi vế) chỉ được gồm cụm tên bệnh trên; `tiền sử`, `đang dùng`, `đang uống`, `tự mua`, `có`, `và`, `kèm theo`; tên thuốc mà `isRecognizedDrugName` nhận ra (T151: token phải toàn chữ cái; tên khớp theo đuôi không được mở đầu bằng `them, ngung, dung, stop, gap, bid, tang, giam, doi, thoi, cat, bo, add, x`); mốc `<chữ số> năm/tháng/tuần/tuổi/ngày tuổi`; dấu câu và khoảng trắng. Chữ có dấu phải đúng dấu của các cụm này (`đang dừng`, `đáng dùng` không được nới). Còn sót bất kỳ chữ hay số nào thì xử lý đúng như trước T150. T151 (`filter-block-lines.js`): bản nháp Claude lọc theo luật trước T150 trước, dòng nào giữ được thì luôn còn; phần nới chỉ **cứu thêm** dòng. Dòng được cứu ghép với hàng xóm mà bị chặn thì chỉ bỏ dòng được cứu (vì vậy dòng được nới đứng cạnh một dòng có chữ ngoài danh sách vẫn có thể bị bỏ). Rủi ro đã chấp nhận: ở bộ gộp hồ sơ (A5), câu `Đang dùng metformin tăng men gan` nay được giữ.
- Soát thêm từng cặp dòng liền nhau đã ghép (bỏ cả hai dòng nếu bản ghép bị chặn, trừ dòng trùng khung) (T105: bản ghép gồm bản có dấu cách và bản nối sát để bắt từ bị cắt; riêng khi dòng sau mở đầu `Đang dùng`/`Đang uống` thì chỉ soát bản có dấu cách, trừ khi dòng trước kết thúc bằng động từ chỉnh thuốc như `Tự ngưng`, `Hạ liều`, `Cắt`, `Thay bằng`, hoặc câu "dòng trước + tên thuốc" bị bộ chặn chẩn đoán/thuốc bắt; chỉ xét cặp 2 dòng) và bỏ dòng có chữ Kirin hoặc Hy Lạp cài lẫn trong từ Latin (ví dụ `"Kе đơn"`); chữ Hy Lạp đứng đầu mã xét nghiệm viết hoa (`γGT`, `αFP`) được giữ.
- Các dòng bị bỏ được gộp thành cảnh báo theo mục dạng `"Đã bỏ X dòng không an toàn ở Mục ..."` và không lặp lại nội dung dòng bị chặn.
