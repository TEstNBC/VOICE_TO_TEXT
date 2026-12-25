# T61: bộ lọc chặn câu dùng thuốc không ghi liều

## Lỗi (đã chạy thật trên main)
`containsUnauthorisedDiagnosisOrRx` chỉ chặn khi câu có liều. "tiêm insulin 10 UI" bị chặn, nhưng "tiêm insulin", "tiêm insulin mỗi tối", "uống metformin", "dùng amlodipin", "bắt đầu insulin" lọt qua. AI có thể tự kê thuốc vào bản nháp.

## Cần làm
Tệp mới `lib/merge/bare-drug-order.js`, xuất một hàm, gọi từ `containsUnauthorisedDiagnosisOrRx`. Chạy trên chữ đã bỏ dấu, chữ thường, xét từng mệnh đề.
1. Mẫu: động từ (uống, tiêm, dùng, truyền, ngậm, xịt, bôi, nhỏ, bắt đầu, thêm, đổi sang, chuyển sang) + tối đa 2 từ đệm CỐ ĐỊNH (thuốc, thêm, viên) + TÊN THUỐC.
2. Tên thuốc theo danh sách cho phép nhận diện: tên thường gặp (insulin, metformin, amlodipin, paracetamol, aspirin, losartan, bisoprolol, atorvastatin, omeprazol, prednisolon, amoxicillin, gliclazid...) và đuôi nhóm thuốc (-pril, -sartan, -statin, -olol, -dipin(e), -prazol(e), -cillin, -mycin, -floxacin, -gliptin, -gliflozin), từ dài tối thiểu 6 chữ.
3. Được miễn khi:
   - tên thuốc đó CÓ trong dữ liệu nguồn (`rawCombinedInput` hoặc `doctorNote`), khớp trọn từ (lời bác sĩ ghi hoặc bệnh nhân kể); hoặc
   - KHÔNG có dữ liệu nguồn (đường A5) và mệnh đề là tiền sử / tự khai (`HISTORY_CONTEXT_PATTERN`, `SELF_REPORT_PATTERN` hoặc "đang tiêm", "đang dùng", "có uống", "đã uống", "vẫn uống") và không có ý kê thêm (`NEW_ORDER_PATTERN`); hoặc
   - mệnh đề phủ định ("không uống aspirin").
4. Có dữ liệu nguồn mà tên thuốc KHÔNG có trong nguồn thì chặn, kể cả viết kiểu tiền sử ("đang tiêm insulin" do AI bịa).

## Phải giữ
- Không chặn: "uống nước", "uống sữa", "dùng gậy", "truyền dịch", "uống thuốc đều" (không có tên thuốc), "tiêm chủng đầy đủ", "dị ứng aspirin", "xét nghiệm insulin", "Hệ số tăng insulin máu".
- Mọi hành vi cũ của bộ lọc không đổi; không sửa test cũ. Nếu test cũ trượt vì luật mới thì DỪNG sửa test, ghi rõ trong báo cáo.

## Phạm vi
`lib/merge/bare-drug-order.js` (mới), `lib/merge/pii-and-rx-guard.js` (chỉ thêm import và chỗ gọi, dưới 200 dòng), test mới `test/chan-thuoc-khong-lieu.test.js` (đủ: có nguồn, không nguồn, nguồn bác sĩ, phủ định, hai mệnh đề, danh sách không chặn, chuỗi dài 20.000 ký tự dưới 1 giây).
Tránh vòng import: `bare-drug-order.js` không import `pii-and-rx-guard.js`.

## Luật chung cho agy
- Chỉ sửa các tệp nêu ở "Phạm vi". Không định dạng lại code cũ, không xoá tệp.
- KHÔNG gọi codex_delegate. KHÔNG đọc `.env*`. KHÔNG đọc `node_modules` hay ngoài thư mục đang làm. Chỉ dùng dữ liệu giả.
- Comment tiếng Việt ở chỗ quan trọng, tệp dưới 200 dòng, không thêm thư viện, không `console.*`. Giữ kiểu xuống dòng sẵn có.
- Đang chạy trong git worktree: bỏ qua `npm run build`; test "Thư mục gốc chỉ chứa tệp cấu hình khung bắt buộc" luôn trượt. Mọi test khác phải đạt.
- Báo cáo thật: test nào trượt thì ghi rõ.

## Lượt 2 (sửa tiếp phần đang dở, giữ code lượt 1)
1. Còn lọt, phải chặn (không có nguồn): "Uống kháng sinh amoxicillin", "Dùng thuốc hạ áp amlodipin", "Insulin tiêm mỗi tối", "Uống Panadol khi đau".
   - Cho phép tối đa 4 từ bất kỳ giữa động từ và TÊN THUỐC trong cùng mệnh đề, nhưng không chặn khi phần chen có "xet nghiem", "di ung", "chi so", "he so", "nong do".
   - Nhận cả thứ tự tên thuốc đứng ngay trước "tiem / uong / dung" (tối đa 1 từ chen giữa).
   - Thêm tên biệt dược thường gặp: panadol, efferalgan, hapacol, decolgen, tiffy, glucophage, diamicron, januvia, concor, coversyl, lipitor, crestor, nexium, voltaren, plavix, lantus, mixtard, ventolin, medrol. Biệt dược dưới 6 chữ (tiffy) vẫn phải nhận: chỉ áp ngưỡng 6 chữ cho luật ĐUÔI thuốc.
2. Chặn nhầm: nguồn ghi "amlodipine" mà câu ghi "amlodipin" (và ngược lại) phải coi là một thuốc: bỏ chữ "e" cuối ở cả hai bên trước khi so. Thêm test hai chiều.
3. Một câu có hai thuốc, một có trong nguồn, một không: phải chặn ("uống metformin, insulin mỗi tối" khi nguồn chỉ có metformin; "uống metformin với gliclazid").
4. Tệp test đang 208 dòng: tách thành hai tệp dưới 200 dòng (`test/chan-thuoc-khong-lieu.test.js` và `test/chan-thuoc-khong-lieu-2.test.js`).
5. Thêm vào danh sách không chặn: "Hẹn xét nghiệm insulin", "Dùng bữa sáng rồi xét nghiệm insulin", "Dị ứng aspirin", "Uống nhiều nước khi đau đầu".
6. Vẫn giữ: chuỗi 20.000 ký tự dưới 1 giây.
