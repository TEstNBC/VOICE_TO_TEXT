# T140: "Lý do vào viện" trong file Word phải là lời bệnh nhân

Nhánh `t140-ly-do-vao-vien`, cắt từ `main` mới nhất. Tìm ra khi chạy thử trọn một ca giả ngày 2/1/2027.

## Lỗi

1. **Lý do vào viện sai.** `lib/word-export/badt-history.js` lấy `sec2a[0]` (dòng đầu Mục 2a) làm A.I "Lý do vào viện" (`38393A1B`). Khi ghi âm thật, dòng đầu là lời chào hoặc câu hỏi của bác sĩ, nên Word in `[Người nói 1]: Chào anh.` hoặc `Bác sĩ: Chào anh, hôm nay anh đến khám vì sao?`.
2. **Năm in sẵn đã cũ.** Form có dòng `Ngày: ……/……/2026` dưới "Hình ảnh bệnh nhân" (đoạn `4A360197`), trong khi đã sang 2027.

## Yêu cầu 1: chọn dòng làm Lý do vào viện

Viết hàm thuần `pickVisitReason(lines)` ở tệp mới `lib/word-export/badt-visit-reason.js`, trả `{ reason, rest }`. `fillBadtHistory` dùng `reason` cho A.I, `rest` cho A.II.

Chọn dòng đầu tiên **không** thuộc các loại sau:
- Dòng có nhãn `Bác sĩ:` hoặc `BS:` ở đầu, và các dòng không nhãn nối tiếp ngay sau nó, cho tới dòng có nhãn khác. Lý do: bước gộp tách mỗi câu một dòng, chỉ câu đầu còn nhãn.
- Câu hỏi: kết thúc bằng `?`.
- Câu chỉ gồm lời chào hoặc lời mời, sau khi bỏ nhãn người nói: `Chào anh.`, `Xin chào bác sĩ.`, `Mời chị ngồi.`, `Dạ chào bác sĩ ạ.`. Câu có lời chào kèm triệu chứng (`Chào bác sĩ, tôi đau đầu 3 ngày nay.`) thì vẫn được chọn.

Quy định:
- Nhãn `[Người nói N]:` không cho biết ai là bác sĩ. Không đoán vai theo số; chỉ áp dụng luật câu hỏi và lời chào.
- Dòng viết tay hoặc lời kể không nhãn (`Ho khan 3 ngày.`, `Người bệnh cho biết ho khan…`) đứng đầu Mục 2a thì được chọn như hiện nay.
- Khi in vào A.I, bỏ nhãn đầu dòng `Bệnh nhân:`, `BN:`, `[Người nói N]:`. Không sửa chữ nào khác, không tóm tắt, không suy ra triệu chứng. Không đụng vào "Bệnh nhân" khi nó là một phần của câu (`Bệnh nhân đau đầu 3 ngày.`).
- Không có dòng nào phù hợp: A.I giữ nguyên như form trống (trừ "BN đề nghị:" của 2b), mọi dòng vào A.II.
- **Không mất chữ:** mọi dòng của 2a không được chọn phải nằm ở A.II, đúng thứ tự, đúng nguyên văn kể cả nhãn. Không in dòng nào hai lần.
- 2b và 2c giữ cách in hiện nay.

| Mục 2a | A.I phải là |
| --- | --- |
| `[Người nói 1]: Chào anh.` / `Hôm nay anh đến khám vì sao?` / `[Người nói 2]: Dạ tôi đau đầu 3 ngày nay.` / `Ngủ kém.` | `Dạ tôi đau đầu 3 ngày nay.` |
| `Bác sĩ: Chào chị, mời chị ngồi.` / `Chị bị sao ạ` / `Bệnh nhân: Tôi ho.` | `Tôi ho.` |
| `Bác sĩ: Huyết áp tay trái 128 trên 82.` / `Mạch 78.` / `Bệnh nhân: Tôi chóng mặt.` | `Tôi chóng mặt.` |
| `Chào bác sĩ, tôi đau đầu 3 ngày nay.` | nguyên câu |
| `Người bệnh cho biết ho khan khoảng 3 ngày nay.` | nguyên câu |
| Chỉ có lời bác sĩ hoặc câu hỏi | để trống, mọi dòng ở A.II |

## Yêu cầu 2: dòng ngày dưới ảnh

Khi xuất Word và khi dựng tờ xem trước, đổi `Ngày: ……/……/2026` thành `Ngày: ……/……/……` trong `lib/word-export/badt-admin.js`. Giữ font, cỡ chữ và căn lề của đoạn. **Không** sửa tệp mẫu `assets/templates/viet-y-badt-chuan.docx`. Không tự điền năm hiện tại.

## Không làm trong việc này

- Tiền sử in ở cả A.III và B.V.3: giữ nguyên, đúng bảng ánh xạ.
- Không đưa "mẹ bị THA" sang dòng "2. Gia đình", không bỏ số đo khỏi Bệnh sử.
- Không sửa bản nháp trong web, `lib/merge/`, che tên, hay thành phần giao diện.

## Phạm vi

- Được sửa: `lib/word-export/badt-history.js`, `lib/word-export/badt-admin.js`, tệp mới `lib/word-export/badt-visit-reason.js`, test mới `test/t140-ly-do-vao-vien.test.js`, dòng 2a trong `docs/02-ky-thuat/anh-xa-form-badt.md`, mục lục `docs/README.md` (dưới 200 dòng).
- Test cũ đang mong dòng đầu 2a ở A.I hoặc mong năm `2026`: chỉ sửa khi trái đúng hai yêu cầu trên, và nêu từng chỗ trong báo cáo. Không xóa test.
- Mỗi tệp dưới 200 dòng, comment tiếng Việt, không thêm thư viện, chỉ dữ liệu giả. Không đọc `.env`, không commit, không push.

## Xong khi

- Test phủ mọi dòng của bảng, kiểm qua `exportApprovedCaseDocx`; có test "không mất chữ, không in hai lần" cho 2a nhiều dòng; test đỏ trước khi sửa.
- Tờ xem trước và file Word đều không còn `……/2026`.
- `npm run lint`, `npm test`, `npm run build` đạt, chạy lần lượt.
