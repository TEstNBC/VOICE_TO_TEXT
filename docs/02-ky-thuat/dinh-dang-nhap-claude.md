# Định dạng chuẩn bản nháp HSBA từ Claude (`banNhap`)

Tài liệu này chốt định dạng văn bản mà connector (T71) và skill Claude (T72) phải tuân thủ khi gọi `saveClaudeDraft`, để máy chủ lọc an toàn không bị từ chối (400) và trình duyệt/Word đọc đúng mọi mục.

## 1. Khung mẫu bắt buộc
- Lấy khung trực tiếp từ `buildDraftSkeleton(caseRecord)` trong `lib/claude-draft/draft-format.js` (gọi `composeVietYDraft({ caseRecord })` không nguồn).
- **Giữ đủ 15 tiêu đề mục** để `extractEditableBlocksFromDraft` và `parseDraftForVietYTemplate` nhận diện được:
  - `1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)`
  - `2/ HIỆN TRẠNG BỆNH CHỨNG VÀ XÉT CHẨN` kèm `(a)`, `(b)`, `(c)`
  - `3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & THẺ MÁY PHÂN TÍCH`
  - `4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE (BỘ TỨ CHUẨN VIỆT Y)` kèm `(a)` đến `(g)`
  - `5/ NỘI NĂNG SINH HỌC — MẠCH LÝ (BS ĐIỀU TRỊ)`
  - `6/ ĐỊNH HƯỚNG ĐIỀU TRỊ (MỤC 6 -> 12)`
  - `PHỤ LỤC A — CHỖ CHỮ VIẾT TAY CHƯA CHẮC (BS XEM LẠI)`
- Thiếu bất kỳ tiêu đề mục nào sẽ bị trả `400` kèm tên mục thiếu. Chữ viết ngoài 15 ô mẫu sẽ bị bỏ và tính vào cảnh báo.
- Dòng `Mã ca khám:` ở Mục 1 phải khớp đúng `caseId` đang lưu; khác mã ca sẽ bị trả `400`.

## 2. Giới hạn độ dài và trường đi kèm
- `banNhap`: đầu vào tối đa **60.000** ký tự; sau khi lọc tối đa **11.000** ký tự (dưới mức `WORD_MAX_DRAFT_LEN = 12.000` để xuất Word không cắt mất chữ).
- `choChuaChac` và `canhBao`: mảng chuỗi, mỗi mảng tối đa **50** mục, mỗi mục tối đa **500** ký tự.

## 3. Quy tắc nhãn nguồn, số đo và chữ mũ y khoa
- **Xét nghiệm ở Mục 3**: dòng kết thúc đúng `[Nguồn: xét nghiệm]` sẽ bị trình xuất Word bỏ qua (vì Word đọc bảng từ `labItems` trên trình duyệt). Khi lưu, máy chủ tự đổi thành `[Nguồn: phiếu xét nghiệm, Claude đọc]` để giữ nguyên số liệu trong `sec3Notes` kể cả sau khi tải lại trang.
- **Số đo Bộ tứ chuẩn** (Mục 4): giữ đúng nhãn của khung (`Áp huyết: T: ... / P: ... mmHg`, `Trán (36,50–36,90°C): ...`, `Phổi (TAY >3,5–<9): PI(T): ... | PI(P): ...`) để `parseDraftForVietYTemplate(text.split("\n"))` đọc chính xác.
- **Chữ mũ y khoa**: máy chủ chuẩn hóa NFC khi lưu nên `10⁹/L`, `m²`, `°C` được giữ nguyên; chỉ soát an toàn trên bản sao NFKC.

## 4. Quy tắc an toàn khi lưu
- Mọi PII tồn dư (SĐT, CCCD, email, nhãn họ tên/địa chỉ) bị che theo từng dòng ở cả `banNhap`, `choChuaChac` và `canhBao`. Nếu bản NFKC vẫn còn PII thì dòng bị bỏ.
- Dòng chứa chẩn đoán/kê đơn trái phép hoặc tiêu đề IN HOA lạ ngoài danh sách cho phép sẽ bị bỏ (trừ dòng trùng nguyên văn khung mẫu).
- Các dòng bị bỏ được gộp thành cảnh báo theo mục dạng `"Đã bỏ X dòng không an toàn ở Mục ..."` và không lặp lại nội dung dòng bị chặn.
