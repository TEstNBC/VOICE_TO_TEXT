# T74: trang chính mở đúng ca và tab Claude từ đường dẫn `/?ca=CA-001&tab=claude`

Nhánh `t74-mo-ca-tu-duong-dan`. Chỉ sửa file, không chạy lệnh terminal. Không đọc `.env*`.

## Bối cảnh
Công cụ `ghi_nhap_hsba` (T71) trả "Mở: /?ca=CA-001&tab=claude". Hiện trang `/` bỏ qua tham số này, luôn mở ca đầu tiên ở chế độ auto.

Next.js 16: `searchParams` của page là **Promise**. KHÔNG đọc gì trong `node_modules` (bị chặn quyền). Trích tài liệu Next.js 16 (`file-conventions/page.md`):

```js
export default async function Page({ searchParams }) {
  const filters = (await searchParams).filters // giá trị: string | string[] | undefined
}
```

Trang hiện có `export default function Home(...)` bọc `HomeContent` trong `<Suspense>`: nhận `searchParams` ở `Home`, truyền nguyên Promise xuống `HomeContent` rồi `await` bên trong `HomeContent`.

## Việc
1. `app/page.js`:
   - `HomeContent` nhận `searchParams` từ page và `await` nó, giữ `<Suspense>` như hiện có.
   - Lấy `ca` và `tab`; nếu là mảng thì lấy phần tử đầu.
   - Chỉ chấp nhận `ca` khớp `^CA-\d{3,6}$` VÀ có trong `visibleCases` (danh sách đã lọc quyền). Ngược lại bỏ qua, không báo lỗi, không lộ là ca có tồn tại.
   - Chỉ chấp nhận `tab === "claude"`.
   - Truyền `initialCaseId` và `initialTab` xuống `DoctorWorkspace`.
   - Viết phần kiểm tra thành hàm thuần `pickInitialView({ ca, tab }, visibleCases)` trong tệp mới `lib/doctor-initial-view.js`. Hàm trả `{ caseId: string|"", tab: "claude"|"" }`.
2. `components/doctor/doctor-workspace.js`:
   - Nhận `initialCaseId`, `initialTab`.
   - Truyền `initialCaseId` vào `useCaseDrafts`.
   - Truyền `initialTab` và `initialCaseId` xuống `MergePanel`.
3. `hooks/use-case-drafts.js`: `useState(() => ...)` cho `activeCaseId` dùng `initialCaseId` nếu có trong `cases`, không thì giữ `cases[0]?.id`.
4. `components/doctor/merge-panel.js`:
   - Chế độ ban đầu là `"claude"` khi `initialTab === "claude"` và `caseId === initialCaseId`, ngược lại `"auto"`.
   - Chỉ ảnh hưởng lần mở đầu. Đổi ca vẫn về `"auto"` như `nextModeState` đang làm.
   - Bản nháp Claude chưa tải xong hoặc không có thì logic `effectivePreferred` hiện có tự xử lý, không cần thêm.
5. Test `test/t74-mo-ca-tu-duong-dan.test.js` cho `pickInitialView`:
   - Ca hợp lệ có trong danh sách: nhận.
   - Ca của bác sĩ khác (không có trong danh sách): bỏ.
   - Sai mẫu (`CA-1`, `ca-001`, `CA-001x`, `../`, chuỗi dài): bỏ.
   - Mảng `["CA-002","CA-001"]`: lấy phần tử đầu.
   - `tab` khác `claude`: bỏ. Thiếu tham số: `{ caseId: "", tab: "" }`.
6. Thêm 1 dòng cho brief này vào `docs/README.md`. Sửa mục 6 của `docs/02-ky-thuat/connector-mcp-cong-cu.md`: bỏ dòng "Trang `/` chưa đọc `?ca=...&tab=claude`", thay bằng "T74: trang `/` mở đúng ca và tab Claude từ đường dẫn (chỉ ca bác sĩ được xem)."

## Giới hạn
- `doctor-workspace.js` (189 dòng), `merge-panel.js` (193), `use-case-drafts.js` (196) phải giữ **dưới 200 dòng**. Viết gọn; nếu cần thì đưa phần tính toán vào `lib/doctor-initial-view.js`.
- Không đổi hành vi khi không có tham số. Không `process.env` trong components/hooks. Không `console.*`. Không thêm thư viện. Comment tiếng Việt ở chỗ quan trọng.
- Đăng nhập: nếu chưa đăng nhập vẫn `redirect("/login")` như cũ (không cần giữ tham số).
