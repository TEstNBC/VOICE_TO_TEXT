# T71: MCP route `/api/mcp` và 6 công cụ cho Claude

## Vấn đề
Đây là phần Claude gọi vào (bước ④ đến ⑦ trong sơ đồ). Cần T67 (kho tạm), T69 (bản nháp) và T70 (OAuth) đã xong.

## Cần làm
1. `app/api/mcp/route.js`: dựng handler bằng `createMcpHandler` của `@modelcontextprotocol/server` (`legacy: "reject"`), bọc bằng `requireMcpAuth(auth, handler, { resource })` của plugin MCP. Chỉ xuất `POST`. Phản hồi `no-store`.
2. `lib/mcp/tools/*.js`: mỗi công cụ 1 file nhỏ, schema đầu vào bằng `zod`. Mọi công cụ chạy chung `lib/mcp/guard.js`:
   lấy user từ token → vai `doctor` → `getCaseForUser` (canViewCase) nếu có `ma_ca` → giới hạn số lần gọi (60 lần / 10 phút / bác sĩ, kiểu `create-rate-limit.js`) → sau khi chạy ghi nhật ký metadata (bảng mới `mcp_call`: id, user_id, tool, case_ref, status, duration_ms, created_at; KHÔNG lưu nội dung, giữ 30 ngày như nhật ký quản trị).

| Công cụ | Scope | Đầu vào | Trả về |
| --- | --- | --- | --- |
| `danh_sach_ca` | `hsba:doc` | không | Mã ca của bác sĩ (`listCasesForUser`), mỗi ca: có ảnh ghi chú / phiếu XN / lời thoại chưa (từ `listSources`), hạn xoá |
| `lay_anh_ghi_chu` | `hsba:doc` | `ma_ca` | Tối đa 5 khối `image` (base64 + mimeType). PDF: xem mục 3 |
| `lay_phieu_xet_nghiem` | `hsba:doc` | `ma_ca` | Ảnh hoặc PDF của phiếu, như trên |
| `lay_loi_thoai` | `hsba:doc` | `ma_ca` | Văn bản lời thoại (đã che PII ở T68), thoát `< >` bằng `escapeAngles` |
| `lay_khung_hsba` | `hsba:doc` | không | Danh sách mục của form Việt Y và định dạng bản nháp chuẩn (theo ghi chú định dạng ở T69), lấy từ code template, không viết tay lại |
| `ghi_nhap_hsba` | `hsba:ghi-nhap` | `ma_ca`, `ban_nhap`, `cho_chua_chac[]`, `canh_bao[]` | Gọi `saveClaudeDraft` (T69); trả "Đã lưu bản nháp, chờ bác sĩ duyệt" + đường dẫn `/<trang ca>?ca=<ma_ca>&tab=claude` + các dòng bị bỏ |

   - Thiếu nguồn: trả văn bản "Ca CA-001 chưa có phiếu xét nghiệm trong kho tạm (hoặc đã quá 72 giờ)", không phải lỗi hệ thống.
   - Gắn annotations: 5 công cụ đọc `readOnlyHint: true`; `ghi_nhap_hsba` `readOnlyHint: false, destructiveHint: false, idempotentHint: true`.
   - Mô tả công cụ bằng tiếng Việt, ngắn, nói rõ "Không duyệt, không xoá hồ sơ".
3. PDF: thử trả khối `resource` kiểu `application/pdf` (base64). Nếu Claude không đọc được khi thử ở T73, phương án dự phòng là báo cho người dùng chọn: đổi PDF sang ảnh (cần thêm thư viện, phải hỏi) hoặc yêu cầu bác sĩ chụp ảnh phiếu thay vì PDF.
4. Không có công cụ duyệt, xoá, đổi trạng thái ca, hay đọc ca của người khác. Không trả nội dung qua thông điệp lỗi.

## Cấm
Không log nội dung, ảnh, token. Không thêm thư viện ngoài 4 thư viện đã duyệt ở T70. Mỗi file dưới 200 dòng. Không commit, push, tạo PR.

## Test (`test/mcp-tools.test.js`, dưới 200 dòng; gọi hàm công cụ trực tiếp với user giả và store giả, không qua mạng)
- `bacsi1` gọi `danh_sach_ca` chỉ thấy CA-001..CA-003; `lay_anh_ghi_chu` CA-004 bị từ chối và ghi `mcp_call` status `forbidden`.
- Token không có `hsba:ghi-nhap` gọi `ghi_nhap_hsba` bị từ chối.
- `ghi_nhap_hsba` với dòng kê thuốc không liều: dòng bị bỏ, kết quả liệt kê dòng đã bỏ.
- Quá 60 lần / 10 phút bị chặn.
- Tĩnh: route chỉ xuất `POST`, có `requireMcpAuth`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. MCP Inspector với token `bacsi1`: gọi đủ 6 công cụ trên CA-001 dữ liệu giả, thấy ảnh, lời thoại và bản nháp xuất hiện ở tab Nháp từ Claude.

## Quyết định khi làm (26/12/2026)
- Giữ `legacy: "reject"`; nếu MCP Inspector/Claude bị từ chối vì phiên bản giao thức thì đổi `"stateless"` (vẫn chỉ POST, bảo mật không đổi) và ghi lý do vào tài liệu.
- Trần dữ liệu một lần trả ảnh/phiếu: `MCP_MAX_RESULT_BYTES` = 8 MB dữ liệu gốc; vượt thì trả các tệp đầu + câu "Còn N tệp chưa gửi do quá dung lượng".
- Mỗi request đọc lại user theo `claims.sub` trong DB, chỉ vai `doctor` mới chạy; không tin vai trong token.
- Bảng `mcp_call` chỉ metadata, giữ 30 ngày (hằng riêng, không dùng `AUDIT_RETENTION_DAYS`).
