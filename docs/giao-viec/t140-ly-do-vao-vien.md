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

## Vòng 2 (sau soát)

Mã vòng 1 đã commit. Mọi câu ở trên giữ nguyên kết quả. Chỉ sửa `lib/word-export/badt-visit-reason.js` và `test/t140-ly-do-vao-vien.test.js`.

1. **Nặng: câu chỉ có từ đệm bị chọn.** Câu mà mọi vế đều là từ đệm thì bỏ qua: `Dạ.`, `Vâng ạ.`, `Dạ vâng ạ.`, `Ừ.`, `Ờ.`, `Rồi.`, `Dạ rồi ạ.`, `Alo.`. Từ đệm kèm nội dung (`Dạ đau đầu.`, `Rồi tôi bị ngã.`) vẫn được chọn.
   - `Bác sĩ: Anh đau đâu?` / `Bệnh nhân: Dạ.` / `Tôi đau đầu.` ra A.I `Tôi đau đầu.`
   - `[Người nói 1]: Dạ.` / `[Người nói 2]: Tôi đau đầu 3 ngày nay.` ra A.I `Tôi đau đầu 3 ngày nay.`
2. **Nhãn người khác kết thúc lượt bác sĩ.** Nhận thêm: `NB:`, `Bệnh nhân nữ:`, `Bệnh nhân nam:`, `Người nhà (vợ):`, `Mẹ bệnh nhân:`, và các từ quan hệ đứng làm nhãn (`Mẹ:`, `Bố:`, `Ba:`, `Vợ:`, `Chồng:`, `Con:`, `Con trai:`, `Con gái:`). Không nhận mọi "chữ + dấu hai chấm": `Mạch: 78`, `Huyết áp: 128/82` không phải nhãn người.
   - `Bác sĩ: Cháu sao rồi.` / `Mẹ: Cháu sốt 3 ngày.` ra A.I `Mẹ: Cháu sốt 3 ngày.` (giữ nhãn người nhà để biết ai kể; chỉ bỏ nhãn của chính bệnh nhân, gồm `NB:`, `Bệnh nhân nam:`, `Bệnh nhân nữ:`).
3. **Nhãn nhân viên y tế.** Coi như `Bác sĩ:`: `Bác sỹ:`, `BS.:`, `Bác sĩ Giả:`, `BS Giả:` (nhãn kèm tối đa 4 từ tên trước dấu hai chấm), `Điều dưỡng:`, `Y sĩ:`, `Y tá:`. Không nhầm câu kể: `Bác sĩ cũ nói tôi bị viêm gan.`, `Bác sĩ cũ dặn: uống nhiều nước.` không phải nhãn.
4. **Lời chào, lời mời còn lọt** khi không có nhãn bác sĩ: `Mời bác ngồi ghế này.`, `Mời chị ngồi xuống đây ạ.`, `Anh ngồi đây.`, `Chào hai bác.`, `Chào anh Ba.`, `Bác sĩ chào chị.`, `Ừ chào em.`, `Rồi, mời anh.`, `Hello bác sĩ.`. Câu kể triệu chứng có từ "ngồi", "nằm" vẫn được chọn: `Ngồi lâu là đau lưng.`, `Anh ngồi lâu bị tê chân.`, `Nằm xuống là chóng mặt.`

Giữ là giới hạn đã biết, không sửa: câu bác sĩ không có dấu `?` dưới nhãn `[Người nói N]:`; triệu chứng nằm trong câu hỏi; chữ viết tay đứng ngay sau lượt cuối của bác sĩ khi bệnh nhân chưa nói gì.

Xong khi: test phủ mọi câu ở 4 điểm trên, test "không mất chữ, không in hai lần" vẫn đạt, dòng 60.000 ký tự chạy dưới 1 giây; `npm run lint`, `npm test`, `npm run build` đạt.
