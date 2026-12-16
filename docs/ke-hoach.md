# Kế hoạch T2b: sắp xếp lại component + chú thích tiếng Việt (đã duyệt 16/12/2026)

## Mục tiêu
Tách `app/doctor-workspace.js` (884 dòng) thành các component nhỏ theo thư mục để dễ kiểm soát và rà lỗi. **Chỉ di chuyển/tách code, KHÔNG đổi giao diện, chức năng, chữ hiển thị hay class CSS.** Thêm chú thích tiếng Việt vừa đủ.

## Ràng buộc bắt buộc
- **KHI CHẠY QUA CLI (`-p`)**: tự đọc và sửa file trực tiếp. **KHÔNG gọi `invoke_subagent` hay `run_workflow`**, KHÔNG đọc `.env`, KHÔNG chạy lệnh terminal.
- JavaScript thuần, không thêm thư viện, không tạo `tailwind.config.js`. Alias `@/` trỏ về thư mục gốc (`jsconfig.json`).
- Không đổi `lib/permissions.js`, `lib/cases.js`, `lib/auth.js`, `lib/session.js`, `lib/db/**`, `app/api/**`, `proxy.js`, các test cũ.
- Giữ nguyên `<Suspense>` trong `app/page.js` (Next.js 16 `cacheComponents: true`).
- Component nào có state/sự kiện thì đầu file có `"use client"`.

## Cấu trúc đích
```
app/                       ← chỉ trang và API
  page.js                  (sửa import)
  login/page.js            (sửa import nếu cần)
components/
  auth/logout-button.js    ← chuyển từ app/logout-button.js (xóa file cũ)
  doctor/
    doctor-workspace.js    ← chuyển từ app/doctor-workspace.js; chỉ giữ state, timer, handler, và ghép các khối
    case-card.js           ← thẻ ca khám + chọn/đổi ca
    workspace-header.js    ← thanh đầu trang (tên phòng khám, bác sĩ, nút đăng xuất) + khối giới thiệu
    speech-source.js       ← khối 01 Lời trao đổi (ghi âm mô phỏng, sóng âm)
    handwriting-source.js  ← khối 02 Ghi chú viết tay
    lab-source.js          ← khối 03 Phiếu xét nghiệm (gồm danh sách mobile + bảng sm:)
    doctor-note-source.js  ← khối 04 Ghi chú bác sĩ
    merge-panel.js         ← khối gộp bản nháp + lưu nháp + gửi duyệt
  ui/
    toast.js               ← toast role="status"
    status-badge.js        ← badge trạng thái dùng chung (nếu có ≥ 2 chỗ dùng cùng kiểu)
    source-card.js         ← khung thẻ chung của 4 khối nguồn (tiêu đề, mô tả, trạng thái góc phải) nếu giúp giảm lặp
lib/
  doctor-workspace-helpers.js ← các hàm thuần đang nằm trong doctor-workspace.js: createEmptyCaseDraft, formatFileSize, formatCurrentTimeHHMM, getShortCaseCode, getLabFlagBadgeClass, getDraftStatusMeta
test/
  doctor-workspace-helpers.test.js ← test cho các hàm thuần trên (≥ 6 test)
```
- State vẫn nằm tập trung ở `components/doctor/doctor-workspace.js`; các khối con nhận dữ liệu và hàm xử lý qua props (không tự giữ bản sao state ca khám).
- Mỗi file component mục tiêu dưới ~200 dòng.

## Chú thích tiếng Việt (vừa đủ, không quá dày)
- Đầu mỗi file: 1–3 dòng `//` nói file làm gì, nhận props gì, việc sau nào sẽ sửa file này (ví dụ: "T3 sẽ nối Soniox thật ở đây").
- Mỗi hàm xử lý/hàm thuần: 1 dòng nói nó làm gì.
- Chỗ quan trọng: lý do phân quyền ở server, dọn timer, lưu nháp chỉ trong phiên, không lưu ảnh/âm thanh, reset input file.
- KHÔNG chú thích từng dòng JSX hay những dòng hiển nhiên.
- Thêm chú thích tương tự (vừa đủ) cho các file đã có nhưng còn thiếu: `app/page.js`, `app/login/page.js`, `lib/cases.js`, `lib/permissions.js`, `lib/sample-cases.js`, `lib/draft-merger.js`, `proxy.js` — chỉ thêm comment, không đổi code.

## Tiêu chí nghiệm thu
- Cây thư mục đúng như trên; `app/doctor-workspace.js` và `app/logout-button.js` không còn.
- Giao diện và hành vi giống hệt trước: HTML trang `/` của bacsi1 vẫn có "Ghi nhận buổi khám", CA-001..CA-003, không có CA-004/CA-005; bacsi2 chỉ CA-004/CA-005; admin chỉ thấy thông báo quản trị; chưa đăng nhập `/` → 307 `/login`; `/api/cases/CA-004` với bacsi1 → 403.
- Không file component nào > ~250 dòng; mỗi file có chú thích đầu file tiếng Việt.
- `npm run lint`, `npm test` (25 test cũ + test helper mới), `npm run build` đều đạt.
- Không thêm thư viện, không màu hex cứng ngoài `@theme`, không `console.log` nội dung khám.

## Lỗi cần sửa
(không có; đã nghiệm thu)
