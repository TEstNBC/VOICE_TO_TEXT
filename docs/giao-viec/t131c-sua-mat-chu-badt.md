# T131c: vòng sửa 1, form BADT không được mất chữ, không in sai đơn vị

Code T131 đã có trên nhánh (chưa commit). Tester và reviewer chạy thử, thấy các lỗi dưới đây. Chỉ sửa `lib/word-export/badt-*.js` và `test/t131-form-badt-moi.test.js` (đúng một chỗ ở lỗi 4). Không đọc `node_modules`, không thêm thư viện, không sửa bộ đọc nháp `viet-y-draft-parser*.js`, không sửa `docs/README.md`.

Test đã viết sẵn: `test/t131b-ca-bien-badt.test.js`, `test/t131c-khong-mat-chu-badt.test.js`, `test/t131d-lop-bao-ve-t126-tren-badt.test.js`. KHÔNG sửa ba tệp này.

## Luật chung

Một dòng nháp chỉ được coi là "đã in" khi **mọi mảnh** của chính dòng đó đã nằm trên form. Thiếu bất kỳ mảnh nào thì in **nguyên văn cả dòng** ngay dưới mục đó. Trùng một con số thì chấp nhận; mất chữ thì không.

## Lỗi

1. **Nhiệt lưu** (`badt-vitals.js`): đang bỏ mọi dòng có tên vùng. Sửa: chỉ bỏ dòng khi nó là nguồn của `tempRow` và cả dòng chỉ gồm nhãn vùng (kèm khoảng chuẩn trong ngoặc nếu có), một giá trị, ghi chú đã in. Dòng thứ hai cùng vùng, dòng có "trái/phải", dòng không có ":" hay dòng chữ: in nguyên văn dưới dòng nhiệt lưu.
   - Chỉ đặt vào chỗ số (4.1 và B.V.1 d) khi giá trị là MỘT số nhiệt, có thể kèm `?`, ngoặc vuông hoặc `°C`. Có chữ, có `°F`, có nhiều vùng trên một dòng: chỗ số để "……", in nguyên văn dòng đó.
2. **PI** (`badt-vitals.js`, `piExtras`): như luật chung, không lọc theo tên kinh. Dòng không có `PI(T)`..., dòng thứ hai cùng kinh, phần đuôi `| đo lại sau ăn`: còn thì in nguyên văn cả dòng. Dòng trống toàn `[trống]` thì bỏ như cũ.
3. **Đơn vị**: chỉ thêm `kg`, `°C` khi giá trị là số thuần. `7800 g`, `114 lb` in nguyên văn, không quy đổi.
4. **"khi đói"** ở B.V.1 (c): chỉ dùng nhãn `Việt Y test khi đói` khi MỌI giá trị đều ghi khi/lúc đói và không có phủ định (không, chưa, không phải). Còn lại nhãn là `Việt Y test`, ngữ cảnh đi cạnh từng số. Test 1 trong `t131-form-badt-moi.test.js` có một số khi đói và một số sau ăn: sửa đúng chỗ đó thành `Việt Y test =`.
5. **Mục 1** (`badt-admin.js`, `isAlreadyFilledInSec1`): đang so bằng `includes` nên `Tuổi: 5 tuổi` bị coi là đã in khi form ghi 58. Sửa: so **bằng nhau** với đúng giá trị vừa điền cho từng nhãn (đã bỏ nhãn `[Nguồn]`, đơn vị kg, chữ "tuổi").
6. **Ghi chú nhiệt**: chỉ bỏ chữ máy sinh đúng dạng `trong chuẩn`, `ngoài chuẩn (< số)`, `ngoài chuẩn (> số)`. Chữ khác trong ngoặc là của bác sĩ, phải còn. Vùng không có số mà có ghi chú (`[trống] | máy hỏng`): in nguyên văn dòng đó, bỏ chữ `[trống]`.
7. **Ghi chú xét nghiệm** (`badt-history.js`): chỉ bỏ dòng `Tổng quan: ...` khi khớp TRỌN câu do máy sinh (xem `buildSection3Lines`). Có chữ thêm thì giữ cả dòng.
8. `132 mg/dL / 7,3 mmol/l` trên một dòng: B.V.1 (c) không được vừa ghi "…… mmol/l" vừa có số 7,3. Tách được hai số thì điền hai chỗ, không tách được thì in nguyên văn một lần.
9. `(b) Đề nghị: ngủ ngon` ở 2b: bỏ nhãn mục trước khi thêm "BN đề nghị: ".

## Không đổi

Chẩn đoán, phần C, chữ ký giống form trống. Không tự ghi nhận định. Mỗi tệp dưới 200 dòng, comment tiếng Việt.

Xong khi `npm run lint` và `npm test` đạt hết. Không chạy `npm run build` (worktree này không build được bằng lệnh đó, Claude tự build).
