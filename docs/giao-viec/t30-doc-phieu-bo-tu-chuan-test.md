# T30 (test): hàm đọc phiếu Bộ tứ chuẩn KCB Việt Y

Đọc `AGENTS.md`, `lib/merge/viet-y-phieu-parser.js`, `lib/merge/viet-y-extractor.js`, `lib/merge/viet-y-draft-composer.js`, và `test/viet-y-guard-regression.test.js` (theo cùng phong cách). Chỉ tạo `test/viet-y-phieu-bo-tu-chuan.test.js` (dưới 200 dòng; tách `...-edge.test.js` nếu cần). Không sửa code nguồn. Dữ liệu giả, không mạng.

Dùng đúng phiếu mẫu giả trong `docs/giao-viec/t30-doc-phieu-bo-tu-chuan.md` (copy khối mẫu làm hằng số trong test).

Lưu ý: `test/viet-y-phieu-parser.test.js` (Neon đã viết) đã có một số ca. **Không sửa file đó**; đọc nó trước và chỉ viết vào `test/viet-y-phieu-bo-tu-chuan.test.js` các ca CHƯA phủ, ưu tiên ca 2 (hồi quy an toàn số tham chiếu), 7, 8 và 9.

## Ca test
1. `extractVietYClinicalData({ handwritingText: PHIEU })`: `boTuChuan.bpLeft === "115/74"`, `bpRight === "112/72"`, `bpGeneral === ""`; `hrLeft "82"`, `hrRight "84"`; `spo2 "98%"`.
2. **Hồi quy an toàn:** không có giá trị `126/78` hay `70-75` ở bất kỳ trường áp huyết/nhịp tim nào (số tham chiếu WHO không được thành kết quả đo). Thử thêm biến thể chỉ có dòng tiêu đề "(Tham chiếu WHO ...: 126/78)" và KHÔNG có dòng đo: kết quả phải rỗng (`bpLeft`, `bpRight`, `bpGeneral` đều `""`).
3. pH: `phUrine "6.8"`, `phSaliva "6.9"`. Glucose: `value "6.4"`, `unit "mmol/L"`, `isPostprandial false`, `context` không chứa "Tham chiếu".
4. Nhiệt: `thermals.forehead.display "36.4°C"` và `status "low"`; `palm` 36.1 `normal`; `sole` 35.9 `normal`.
5. PI: `piMeridians` có đúng 6 khóa `phoi, tamBao, daiTrang, canTy, daDay, than`; ví dụ `phoi.left.display "6.2"`, `phoi.right.display "5.8"`, `phoi.prLeft "82"`; `than.left.display "3.5"`; không có `coTim`, `mat`.
6. `pulseSummary === "Phù hoạt sác nhẹ"`; `riskPriority.text` bằng "Điều hòa tiêu hóa (dạ dày), ổn định huyết áp, cải thiện giấc ngủ và tập thở" và `source === "viết tay"`.
7. `composeVietYDraft` với phiếu này (kèm `caseRecord { id: "CA-001" }`) cho mục 4(a) chứa `T: 115/74 / P: 112/72 mmHg`, mục 4(c) chứa `6.4 mmol/L`, mục 4(d) có `36.4°C` và "ngoài chuẩn (< min)", mục 4(e) liệt kê PI(T)/PI(P) đúng cho Phổi và Thận, mục 5 chứa "phù hoạt sác nhẹ" (không phân biệt hoa thường), và KHÔNG chứa `126/78`.
8. Định dạng cũ vẫn chạy: các chuỗi kiểu cũ như `Áp huyết T: 118/76 P: 120/78`, `Glucose huyết: 5,6 mmol/L`, `Trán: 36,7°C` cho kết quả như trước (đối chiếu bằng cách đọc hai test viet-y hiện có, chọn 2 ca nhỏ để lặp lại).
9. Biên: phiếu thiếu từng mục (chỉ có Chuẩn I; chỉ có PI) không ném lỗi và các trường vắng là rỗng; chuỗi rỗng không ném lỗi.
10. Tĩnh: `viet-y-phieu-parser.js` và `viet-y-extractor.js` dưới 200 dòng, không `console.`, không `process.env`, không `fetch(`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
