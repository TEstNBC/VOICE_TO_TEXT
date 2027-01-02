# T136: huyết áp nghe được không tự vào bệnh án

Làm tiếp trên nhánh `t135-xac-nhan-so-nghe` (T135 và T136 phải vào `main` cùng lúc: thiếu T136 thì dòng "chờ bác sĩ xác nhận" của T135 sai sự thật; thiếu T135 thì huyết áp nói ra không còn đường vào bệnh án).

## Lỗi
Kế hoạch Việc 6: "Số nghe được chỉ là đề xuất, bác sĩ bấm xác nhận mới vào bệnh án" và "Chỉ nhận số khi câu có nói rõ vị trí đo". Nhưng `readMeasured` trong `lib/merge/viet-y-extractor.js` gộp cả lời nói vào văn bản để đọc 4a, nên:

| Lời nói (chưa xác nhận) | 4a hiện nay | Mong đợi |
|---|---|---|
| huyết áp tay trái 128/82 | T 128/82 | trống, chỉ hiện đề xuất |
| huyết áp 128/82 | 128/82 | trống, không đề xuất (không rõ tay) |
| tay trái 130/85, huyết áp tay trái 128/82 | 130/85 (số đã nói lại) | trống, đề xuất 128/82 |

## Cần làm
1. Huyết áp (`bpLeft`, `bpRight`, `bpGeneral` và mọi trường huyết áp khác của `boTuChuan`) chỉ đọc từ chữ viết tay và ghi chú bác sĩ, không đọc từ lời nói, kể cả qua `parseVietYPhieu` (`entries` nguồn "ghi âm").
2. Nhịp tim và SpO2 nghe được: GIỮ NGUYÊN như hiện nay (chưa có nút xác nhận cho hai số này, bỏ đi là mất số). Chú ý: câu "huyết áp tay trái 128/82, nhịp tim 76" vẫn phải ra nhịp tim 76 và không đổi bên.
3. Câu chữ gốc của lời nói ở các mục khác (lý do khám, bệnh sử...) không đổi.
4. Kết quả khi KHÔNG có huyết áp trong lời nói phải giống hệt trước khi sửa.
5. `findMeasureConflicts` không cảnh báo "ghi chú ghi ..." với huyết áp chỉ có trong lời nói.
6. Test:
   - Bỏ `todo` ở ca 2b của `test/t135-xac-nhan-so-nghe.test.js`, ca này phải xanh.
   - Test mới `test/t136-huyet-ap-nghe-duoc.test.js`: ba câu trong bảng; viết tay hoặc ghi chú có "HA tay trái 128/82" vẫn vào 4a; lời nói 150/90 cùng ghi chú 128/82 thì 4a là 128/82; nhịp tim, SpO2 từ lời nói còn nguyên; xác nhận bằng `setMeasure` thì 4a có đúng số; nhận riêng tay phải thì 4a không thêm dòng "không ghi tay nào".
   - Test cũ nào đỏ vì từng dựa vào huyết áp từ lời nói (đã biết: `test/t64-symptom-service-and-merge.test.js`) thì chỉ đổi đúng phép kiểm về huyết áp đó và ghi rõ trong báo cáo đổi dòng nào, vì sao. Không nới lỏng phép kiểm khác.

## Được sửa
`lib/merge/viet-y-extractor.js`, `lib/merge/viet-y-phieu-*.js` hoặc `lib/measures/conflicts.js` nếu thật cần, tệp mới nhỏ trong `lib/merge/` nếu `viet-y-extractor.js` quá dài, và các test nêu trên. KHÔNG sửa `viet-y-spoken-*.js` (T130), `lib/word-export/` (việc khác), giao diện. Tệp mới dưới 200 dòng.

## Không được
Commit, push, đọc `.env*`, thêm thư viện, log nội dung khám, dùng dữ liệu thật.

## Xong khi
`npm run lint`, `npm test`, `npm run build` đạt; báo đúng kết quả thật.
