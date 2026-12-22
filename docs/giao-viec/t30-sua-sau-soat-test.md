# T30 (test sau soát): số tham chiếu không lọt thành số đo

Đọc `AGENTS.md`, `lib/merge/viet-y-reference-guard.js`, `lib/merge/viet-y-phieu-parser.js`, `lib/merge/viet-y-extractor.js`, `lib/merge/pii-and-rx-guard.js`, `docs/giao-viec/t30-sua-sau-soat.md`, và hai test hiện có `test/viet-y-phieu-parser.test.js`, `test/viet-y-phieu-bo-tu-chuan.test.js` (không sửa chúng). Chỉ tạo `test/viet-y-tham-chieu.test.js` (dưới 200 dòng, tách `...-edge.test.js` nếu cần). Dữ liệu giả, không mạng, không sửa code nguồn.

Lưu ý: `test/viet-y-reference-guard.test.js` (Neon đã viết) đã phủ một phần. **Không sửa file đó**; đọc nó trước và chỉ viết các ca CHƯA phủ vào `test/viet-y-tham-chieu.test.js`.

Mọi ca dùng `extractVietYClinicalData({ handwritingText, doctorNote })` rồi **khẳng định đúng giá trị mong đợi bằng `assert.equal`** (không chỉ `!includes("126/78")`). Mỗi mẫu dưới đây là một `test()` riêng:

1. `- Tay trái: (Normal 126/78) 115/74` → `bpLeft "115/74"`.
2. `- Tay trái: (chuẩn 126/78)` → `bpLeft ""`; và `Huyết áp chuẩn 126/78` → `bpGeneral ""`; và tiêu đề `1. Chuẩn I - Huyết áp & Nhịp tim - nữ 40-49 chuẩn 126/78, mạch 70-75` (không có dòng đo) → `bpLeft`, `bpRight`, `bpGeneral` đều `""`, `hrLeft`, `hrRight`, `hrGeneral` đều `""`.
3. `- Glucose huyết: Tham chiếu: 6 - 8 mmol/L` → `glucose === null`; `- Glucose huyết (mục tiêu 6 - 8 mmol/L): 6.4` → `value "6.4"`; `- Glucose huyết: (trống) chuẩn 6 - 8 mmol/L` → `null`.
4. `pH nước tiểu: 7.00 - 7.45` → `phUrine ""`; `pH nước bọt: 6.9 | pH nước tiểu: 6.8` vẫn đọc đúng.
5. `- Tay trái: 115/74 | Nhịp tim: 70-75` → `hrLeft ""` và `bpLeft "115/74"`.
6. `Ưu tiên xử lý: Điều hòa tiêu hóa, kê Amoxicillin 500mg` (đặt trong khối "5. Tóm lược bệnh chứng") → `riskPriority.text ""`. Ca đối chứng: `Ưu tiên xử lý: ổn định huyết áp, cải thiện giấc ngủ và tập thở` vẫn được giữ nguyên.
7. `- Tay trái: đo 10/12 115/74` → `bpLeft "115/74"`; và `- Tay trái: 10/12` → `bpLeft ""`.
8. Trộn nguồn: `handwritingText` có `- Tay trái: 115/74 mmHg` (không có tay phải), `doctorNote` có `Huyết áp Tay phải: 150/95` → `bpRight ""`.
9. `* Phổi (Ngón cái): PI Trái 6.2 / Phải 5.8 | PR Trái / Phải 82` → `piMeridians` phoi có `prLeft ""` (khác `"rái"`), `prRight "82"`.
10. `- Tay trái: BT 115/74 | Nhịp tim: 82` không làm sai/lệch `hrLeft` (chấp nhận `bpLeft` là `"115/74"` hoặc `""`, nhưng không được thành số khác); `Ref 126/78 | Nhịp tim: 84` → `hrRight` hoặc nhịp tim đọc được là `"84"` và không có `126/78` ở bất kỳ trường nào.
11. Dòng bắt đầu bằng số thập phân `6.2 ...` giữa danh sách PI không làm các kinh sau mất nhóm; tiêu đề Chuẩn II không có số đầu dòng vẫn tắt chế độ Chuẩn I (các dòng `- P: 112/72` sau đó không bị đọc là huyết áp).
12. Hồi quy hai guard: các câu "ổn định huyết áp", "cải thiện giấc ngủ và tập thở", "uống đủ nước" KHÔNG bị chặn; "dùng thuốc Omeprazole 20mg" và "kê Amoxicillin 500mg" bị chặn bởi `containsUnauthorisedDiagnosisOrRx`.
13. Tĩnh: `viet-y-reference-guard.js`, `viet-y-phieu-parser.js`, `viet-y-extractor.js` dưới 200 dòng, không `console.`, không `process.env`.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đạt. Báo cáo cuối tiếng Việt, ngắn.
