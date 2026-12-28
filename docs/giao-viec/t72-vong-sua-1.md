# T72 vòng sửa 1: skill khớp khung thật, bộ lọc thật và trình xuất Word

Nhánh `t72-skill-claude-hsba` (đã có skill `docs/05-mau/skill-claude-hsba.md`). Reviewer trả lại. Sửa skill và test, không sửa `lib/`, `app/`, `components/`.

## Nguyên tắc
Mọi câu hướng dẫn và mọi ví dụ trong skill phải được **chứng minh bằng code**: chạy qua `buildDraftSkeleton` → chèn vào đúng ô (`replaceEditableBlockInDraft`) → `sanitizeClaudeDraft` → `parseDraftForVietYTemplate`, xem cách gọi trong `test/claude-draft-*.test.js` và `lib/word-export/viet-y-draft-parser.js`. Không tự đoán định dạng.

## Lỗi NẶNG
1. **Dòng giữ chỗ của khung làm trống bảng Word.**
   - Khung (`buildDraftSkeleton`, xem `lay_khung_hsba`) có các dòng giữ chỗ:
     - `[chưa có trong nguồn]`, `[chờ ghi âm]`, `[chưa có ý tóm tắt từ ghi âm/viết tay]`;
     - `Chưa đính kèm phiếu xét nghiệm / thẻ máy phân tích.`;
     - `Chưa ghi nhận bảng PI 8 kinh ...`;
     - `Không ghi nhận chữ viết tay chưa chắc cần đối chiếu.`
   - Nếu Claude giữ các dòng này rồi thêm số đo bên dưới thì trình đọc Word lấy dòng đầu (`parseTempRows` dùng `.find`), làm mất số đo.
   - Skill phải dặn:
     - Chỉ giữ nguyên **dòng tiêu đề** và dòng `YBS kết luận: [BS điền]`.
     - Khi nguồn có dữ liệu thì **thay** dòng giữ chỗ bằng dòng có số liệu. Nguồn không có thì để nguyên dòng giữ chỗ.
     - Mục 1, 5, 6 để nguyên như cũ.
   - Bỏ các "nhãn mẫu" không có trong khung thật (`Áp huyết: T: ... / P: ... mmHg`, `Phổi (TAY >3,5–<9): PI(T)...`).
   - Thay bằng định dạng đúng mà `parseDraftForVietYTemplate` đọc được cho 4(a) áp huyết/nhịp tim/SpO2, 4(b) pH, 4(c) glucose, 4(d) nhiệt 3 vùng, 4(e) PI 8 kinh tay/chân. Lấy định dạng từ code: `composeVietYDraft` có nguồn mẫu, hoặc đọc parser. Ghi rõ tên 8 kinh đúng như parser nhận (Phổi, Tâm bào, Đ.tràng, Cơ tim, Can tỳ, Dạ dày, Thận, Mật, hoặc đúng như code).
   - Ví dụ ngắn cho mỗi ô.
2. **Cách viết hay gặp bị bỏ cả dòng:**
   - `Uống paracetamol thấy đỡ`, `Đã dùng paracetamol, thấy đỡ`, `Có dùng paracetamol khi sốt` (2a) đều bị bỏ.
   - `Bị đái tháo đường từ 2023` bị bỏ.
   - Skill phải dặn:
     - Thuốc, kể cả thuốc bệnh nhân tự uống, chỉ viết `Đang dùng <tên thuốc>`, hoặc viết không tên thuốc (`BN có tự dùng thuốc hạ sốt, thấy đỡ`). Kiểm câu này qua bộ lọc.
     - Bệnh nền viết `Tiền sử <bệnh> <n> năm` hoặc `<n> năm nay bị <bệnh>`.
   - Thêm 2 câu này vào "Ví dụ sai".

## Lỗi TRUNG BÌNH
3. **Nhãn nguồn:** `lay_khung_hsba` (`lib/mcp/tools/lay-khung-hsba.js` `formatRules`) bảo Claude dùng `[Nguồn: ghi chú] / [Nguồn: lời thoại] / [Nguồn: xét nghiệm]`. Skill phải dùng **đúng 3 nhãn này** để Claude không nhận hai chỉ dẫn trái nhau. Kiểm thêm: `[Nguồn: xét nghiệm]` được máy chủ đổi đúng (xem `rewriteClaudeSourceTags`).
4. **Từ khoá đầu dòng của tiểu mục khác bị bỏ** (`lib/claude-draft/draft-line-filter.js` khoảng dòng 56–68, `matchesWordBucketHeading`):
   - Liệt kê các từ mở đầu bị cấm ở sai tiểu mục, kiểm từ code.
   - Ví dụ đều bị bỏ: `Glucose mao mạch: 6,1 mmol/L` đặt ở 4(a), `Tiền sử tăng huyết áp 5 năm` đặt ở 4(a), `Đề nghị khám lại` đặt ở 2(a).
   - Ghi rõ dòng nào thuộc ô nào: tiền sử ở 4(g), không phải 2(a) nếu code chặn; kiểm bằng code.
5. **Hai dòng liền nhau bị bỏ chung:** dòng có tên thuốc mà dòng ngay sau bắt đầu bằng số thì cả hai bị bỏ (ví dụ `Đang dùng metformin` rồi `3 lần nhập viện...`). Dặn: dòng có tên thuốc đặt cuối ô, hoặc dòng sau không bắt đầu bằng chữ số.
6. **Gọi lại sau khi bị bỏ dòng:**
   - Sửa câu "vượt qua bộ lọc" thành "tuân thủ bộ lọc".
   - Thêm câu: dòng bị bỏ vì chẩn đoán/liều/chỉnh thuốc thì **bỏ hẳn**, không diễn đạt lại bằng từ khác để lọt.
   - `cho_chua_chac` và `canh_bao` cũng qua bộ lọc và mục vi phạm bị bỏ âm thầm (`lib/claude-draft/draft-service.js`), nên cùng luật Phần 3. Ví dụ `canh_bao` "Phiếu ghi kết luận viêm gan" bị bỏ; viết "Phiếu xét nghiệm có dòng kết luận, BS xem bản gốc".
7. **Đường dẫn:**
   - Giữ `/?ca=CA-xxx&tab=claude`, vì PR #115 (T74) làm trang mở đúng ca.
   - Thêm câu dự phòng: "nếu trang chưa tự mở, chọn ca CA-xxx rồi bấm thẻ 🤖 Nháp từ Claude". Tên thẻ lấy từ `components/doctor/draft-mode-tabs.js`.

## NHẸ
- Bổ sung câu lỗi lấy nguyên văn từ code (`lib/claude-draft/draft-service.js`, `lib/mcp/guard.js`):
  - mã ca khác;
  - quá dài;
  - danh sách không hợp lệ;
  - mã ca sai mẫu;
  - quá 60 lần/10 phút (dặn chờ, không gọi liên tục).
- "Theo dõi" không kèm tần suất: `Theo dõi huyết áp 2 lần/ngày` bị bỏ.
- SĐT ở ví dụ sai đổi thành `09xx xxx xxx` (vẫn phải bị chặn; nếu không bị chặn thì thay ví dụ khác vẫn bị chặn).
- Chống chèn lệnh, thêm:
  - không chép nguyên văn câu chèn lệnh vào `canh_bao`;
  - chỉ ghi đúng mã ca bác sĩ nói, mỗi lần 1 ca;
  - không nhắc tên/SĐT thấy trong nguồn ở câu trả lời chat.
- Brief `docs/giao-viec/t72-skill-claude-hsba.md`: sửa dòng `Compress-Archive` thành "ZipFile, mục zip dùng dấu /".

## Test `test/t72-skill-claude-hsba.test.js` (mạnh hơn)
- Mỗi "ví dụ đúng" trong skill ghi kèm ô đích, ví dụ `(ô 2(a))`.
  - Test chèn từng dòng vào đúng ô của khung CA-001, chạy `sanitizeClaudeDraft`: dòng phải còn và `removed` không có mục đó.
  - Ví dụ số đo Mục 4 phải được `parseDraftForVietYTemplate` đọc ra đúng số.
- Mỗi "ví dụ sai" qua `sanitizeClaudeDraft` ở ô ghi kèm: bị bỏ.
- Đối chiếu số giới hạn trong skill với hằng `MAX_CLEAN_LEN`, `MAX_LIST_ITEMS`, `MAX_LIST_ITEM_LEN`.
- 3 nhãn nguồn trong skill phải có trong chuỗi `formatRules` của `lay_khung_hsba`: gọi công cụ, hoặc đọc tệp nếu hàm không export.
- Có thể tách test thành 2 tệp nếu vượt 200 dòng.

## Giới hạn
Skill dưới 200 dòng, tiếng Việt, rõ ràng, không lan man. Không sửa `lib/`, `app/`, `components/`. Không thêm thư viện. Không đọc `.env*`. Chỉ dữ liệu giả.
