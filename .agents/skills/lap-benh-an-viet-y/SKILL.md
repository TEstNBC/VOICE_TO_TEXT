---
name: "lap-benh-an-viet-y"
description: "Lập, cập nhật, rà soát hoặc nhận xét bệnh án và đơn thuốc Việt Y (YHCT): phiếu Bộ Tứ Chuẩn, bệnh án cũ, phiếu tái khám, bệnh án BS đã sửa gửi lại, check sai sót, ở bất kỳ chat nào."
---

<!-- AUTO-GENERATED từ .claude/ bởi scripts/sync-ai-config.mjs — KHÔNG SỬA TAY (nguồn: .claude/skills/lap-benh-an-viet-y/SKILL.md) -->

> **Dùng trong dự án Trợ lý bác sĩ (thêm ngày 2/1/2027).** Phần dưới là bản v3 của phòng khám, giữ nguyên văn. Khi làm việc trong repo này hoặc qua connector MCP, ba luật sau đứng trên:
> 1. Chỉ dùng dữ liệu giả và mã ca (`CA-001`). Không đưa bệnh án thật, tên, SĐT, địa chỉ vào repo, test, brief hay prompt.
> 2. Không tự chẩn đoán, không tự kê toa. Các mục này chỉ bác sĩ điền.
> 3. Web và connector **không** tự ghi "Chưa ghi nhận bất thường" cho mục không có nguồn: để trống cho bác sĩ. Câu đó chỉ dùng khi bác sĩ tự lập bệnh án trong chat theo quy trình dưới đây.
>
> Form trống: `assets/templates/viet-y-badt-chuan.docx`. Bảng ánh xạ bản nháp web sang form: `docs/02-ky-thuat/anh-xa-form-badt.md`. Nháp qua connector: `docs/05-mau/skill-claude-hsba.md`.

# Lập bệnh án & đơn thuốc Việt Y

Luôn trả lời bằng tiếng Việt. Skill này TỰ CHỨA toàn bộ quy tắc (mục "Quy trình chi tiết" bên dưới) nên dùng được ở mọi chat, kể cả ngoài dự án. Nếu chat có file `QuyTrinh_LapBenhAn_VietY.md` (hoặc `QuyTac_BangTuChuan_VietY.md`) thì đọc bản đó, và khi khác nhau thì file thắng.

Lấy form gốc theo thứ tự: file đính kèm trong chat → Project knowledge / Project files (Form_BADT_Viet_Y_CHUAN, Form_DonThuoc_Viet_Y, thường dạng .zip) → không có thì YÊU CẦU BS tải form lên (ưu tiên .zip để giữ định dạng). KHÔNG tự dựng form.

## Các bước
1. Xác định loại việc: lập mới từ phiếu Bộ Tứ Chuẩn, chuyển từ bệnh án mẫu cũ, cập nhật tái khám, hay nhận xét bệnh án BS đã tải về cập nhật rồi gửi lại (xem mục "Nhận xét bệnh án BS đã cập nhật"). Nhiều BN thì hỏi BS tách file hay gộp.
2. Lấy form gốc (xem trên), giải nén, bỏ __MACOSX. Kiểm tra dấu hiệu bản chuẩn 04/12/2026; sai thì báo BS trước. Không dựng lại form.
3. Đọc kỹ ảnh viết tay, phóng to vùng số dễ nhầm (3/8, 1/7). Chữ chưa chắc tô vàng.
4. Điền theo bảng ánh xạ trong file quy trình: chữ đen, chỉ số BN tô đậm, không thêm "BS ghi", mục khám trống ghi "Chưa ghi nhận bất thường" (trừ các mục BS tự quyết), huyết áp ghi gọn, toa thuốc giữ màu gốc.
5. Đặt tên: "YYYY MM DD Tên BN.docx" và "... - Đơn thuốc.docx".
6. Đơn thuốc chỉ xuất khi BS đã kê toa; nguồn duy nhất là toa/bệnh án BS hoàn chỉnh; phải khớp Lịch trình, vẫn 1 trang.
7. Xuất PDF xem lại bố cục, header, hình, bảng.
8. Báo cáo BS: số mục đã điền, mục trống, mục "Chưa ghi nhận bất thường", chữ tô vàng, tình trạng đơn thuốc, tiên lượng và tên BS chăm sóc, cảnh báo mâu thuẫn (chỉ cảnh báo, không tự sửa).
9. Tình huống mới thì hỏi BS, thống nhất xong đề xuất bổ sung vào skill này.

## Rà soát sai sót bệnh án ("check và tô màu sai sót")
- Làm trên file BS gửi, KHÔNG sửa nội dung, chỉ tô màu + comment Word đánh số [n].
- Vàng = chính tả, viết tắt, câu khung chưa điền, thiếu mục, form cũ. Xanh ngọc = mâu thuẫn số liệu, liều thuốc, an toàn, logic lâm sàng.
- Đối chiếu: Lịch trình với Phương dược (mã toa, giờ, liều), tổng vị thuốc với "x lạng/thang", số ngày đợt, phù hợp tuổi (trẻ em: ngâm chân nóng, trích huyết, liều viên), dấu hiệu form cũ.
- Tên file: "YYYY MM DD Tên BN - Kiểm tra sai sót.docx".

## Nhận xét bệnh án BS đã cập nhật (BS tải về, sửa, gửi lại)
- Nhận biết: BS gửi lại file bệnh án Claude đã xuất (thường cùng tên file) sau khi tự cập nhật, hoặc nói "đã cập nhật", "nhận xét giúp". Mặc định nhận xét, không cần BS yêu cầu thêm.
- Rà TOÀN BỘ file theo thứ tự form: header, I. Hành chính, A, B, C (toa, lịch trình, bài tập), Dự hậu, liên hệ, chữ ký. Không bỏ mục nào.
- Làm trên bản sao file BS gửi; KHÔNG sửa, xoá hay viết lại nội dung BS. Chỉ thêm comment Word đánh số [n] gắn đúng đoạn liên quan, kèm tô màu theo quy ước rà soát (vàng = trình bày; xanh ngọc = số liệu, liều, an toàn, logic lâm sàng).
- Nếu bản Claude xuất trước còn trong chat: đối chiếu, nêu các chỗ BS đã thay đổi hoặc bổ sung; chữ tô vàng BS đã xác nhận hay chưa.
- Nội dung nhận xét:
  (1) Đầy đủ: mục còn dòng chấm cần BS điền (chẩn đoán, tiên lượng, ngày tái khám, tên BS, pháp/phương dược).
  (2) Nhất quán: chẩn đoán với biện chứng và tóm tắt tứ chuẩn; Lịch trình với Phương dược (mã toa, giờ, liều); tổng vị với "x lạng/thang"; số ngày đợt; số đo giữa các mục.
  (3) An toàn: liều theo tuổi, cân nặng; bệnh nền, thuốc tây đang dùng; chống chỉ định (trẻ em, thai kỳ, AH thấp/cao, glucose).
  (4) Trình bày: chính tả, viết tắt, font TNR 12, chữ đen/đậm theo quy ước, dấu hiệu form cũ.
  (5) Gợi ý lâm sàng ngắn khi thấy cần: ghi rõ "Gợi ý, BS quyết định".
- Tên file: "YYYY MM DD Tên BN - Nhận xét.docx"; giữ nguyên file BS gửi.
- BS đã kê toa mới mà chưa có đơn thuốc: hỏi BS có xuất đơn thuốc không (theo mục Đơn thuốc).
- Xuất PDF kiểm tra comment và bố cục còn nguyên.
- Báo cáo BS: tổng số nhận xét theo 5 nhóm, các điểm xanh ngọc cần xử lý trước, mục còn trống, thay đổi so với bản trước.

# Quy trình chi tiết (cập nhật 09/12/2026)

## Biểu mẫu chuẩn
- BỆNH ÁN: Form_BADT_Viet_Y_CHUAN.docx (9 trang A4, Times New Roman 12). I.Hành chính trong bảng 2 cột, cột phải là ô "Hình ảnh bệnh nhân – Ngày: ……/……/2026".
- ĐƠN THUỐC: Form_DonThuoc_Viet_Y.docx (1 trang A4, có mã QR Zalo).
- Dấu hiệu bản chuẩn: không còn dòng "➤ Nguồn Việt Y"; header mọi trang (đen, cỡ 9) "Y LỆNH cho BN: 2 ngày trước khi hết thuốc, vui lòng liên hệ báo tình hình cho các bác sĩ Việt Y để điều chỉnh toa thuốc – Hotline/Zalo: 0969 00 25 00"; KHÔNG có khung viền đỏ nền vàng. Header cố định.
- Dấu hiệu form từ 04/12/2026: Dự hậu chia "1. Tiên lượng: ……" và "2. Lời dặn của bác sĩ:" (2.1 Sau khi nhận toa thuốc (1)–(6); 2.2 Trước khi hết 01 đợt thuốc, ngày tái khám là dòng chấm); liên hệ "2/ Hotline (gọi trực tiếp hay qua Zalo): 0969 00 25 00 (… y bác sĩ trực trả lời…)" không còn tên người; email phongkhamviety61@gmail.com (không còn viety.doctor.vqk@gmail.com); chữ ký 2 cột "Bác sĩ chăm sóc trực tiếp" / "Thầy thuốc khám bệnh, chữa bệnh", mỗi cột "(Ký, ghi rõ họ tên)" và "BS. …………"; đơn thuốc dòng Hotline ghi "(y bác sĩ trực trả lời)".
- Form không đúng dấu hiệu hoặc có nhiều bản → báo BS trước khi điền.

## Đầu vào
- Ảnh/PDF phiếu Bộ Tứ Chuẩn (2 trang); phiếu XN / CĐHA nếu có; toa, bài tập, ngày tái khám, chẩn đoán, tiên lượng, tên BS nếu có.
- Hoặc bệnh án mẫu cũ ("Bệnh án và hướng dẫn điều trị") → chuyển sang form chuẩn.
- Hoặc bệnh án lần trước + phiếu tái khám → mục Tái khám.

## Đặt tên file
- "YYYY MM DD Tên bệnh nhân.docx" (ngày khám: góc trên phiếu hoặc ô "Ngày" bệnh án cũ); đơn thuốc "… - Đơn thuốc.docx".
- Chuyển bệnh án cũ: ô "Ngày" khác ngày trên tên file BS gửi → lấy ngày theo tên file (cả mục Vào viện).
- Tái khám: ngày = ngày tái khám.

## Trình bày
- Dữ liệu điền chữ ĐEN; CHỈ SỐ BN (HA, nhịp tim, SpO₂, cân nặng, chiều cao, glucose, nhiệt độ, PI/PR…) TÔ ĐẬM; giá trị chuẩn chữ thường.
- KHÔNG thêm "BS ghi", "BS:", "BS nhận định", "BS khoanh".
- GIỮ MÀU GỐC (chỉ chuẩn font TNR 12): toa thuốc ở C.I (tiêu đề, công dụng, "+ gia…", bảng vị, cách dùng, giai đoạn nấu); B.VI khi chuyển bệnh án cũ (chép nguyên "6/ Định hướng điều trị", bỏ nhãn). Ảnh ẩn trong toa cũ: bỏ.
- Tô vàng = chữ/số chưa chắc.
- Mục khám không có thông tin → "Chưa ghi nhận bất thường" (A.IV 4.2 từng cơ quan, B.I–B.IV, bệnh sử/tiền sử/triệu chứng). KHÔNG áp dụng (giữ dòng chấm): Hành chính I.1–8, ô Hình ảnh BN, Chẩn đoán (I.III, A.VI, B.VII), Kết quả điều trị, Tham cứu RMA, Pháp/Phương dược, Lịch trình thuốc, Dự hậu, tên BS, chữ ký – thời gian ký. Sinh hiệu không đo → dòng chấm.
- Khung lựa chọn: giữ lựa chọn đúng, xoá lựa chọn sai. Chữ ký / thời gian ký: trống.

## Cách ghi HUYẾT ÁP
- "T **xxx/xx** – P **xxx/xx** mmHg; chuẩn (Nữ/Nam, nhóm tuổi): xxx/xx mmHg; vùng AH thấp phải s/d thuốc: < xxx; vùng AH cao phải s/d thuốc: > xxx → nhận định." Không ghi "±5", "+13", vùng tốt, "113+1". B.VI (1) ghi gọn cùng cách.

## Ghi chú điều trị viết tay
- Bút đỏ cạnh bệnh ở "BS Việt-Y ưu tiên cắt nguy cơ" = chỉ định điều trị bệnh đó → ghi kèm ở B.V.4 bản nháp.
- "Sinh tố" bút đỏ cạnh triệu chứng → ghi ở B.V.4 và thêm 1 dòng C.II 2.2 Dinh dưỡng; không chép như triệu chứng.
- Phiếu tay chỉ là thông tin ban đầu; khi BS đã ra toa / bệnh án hoàn chỉnh thì bản BS là chuẩn.

## Ánh xạ form BỆNH ÁN
- I. Hành chính: từ phiếu + XN; Giới/Đối tượng chỉ chọn khi ghi rõ. Ô Hình ảnh BN: trống. II.1 Vào viện: ngày giờ góc phiếu. I.III Chẩn đoán, IV. Kết quả: chỉ khi BS ghi.
- A.I–A.III: BN khai / BS ghi (Tóm lược bệnh chứng, Quý BN quan tâm).
- A.IV 4.1 Sinh hiệu: HA T/P (ghi gọn); nhịp tim T/P so chuẩn; nhịp thở; SpO₂; thể trọng … kg (thừa/thiếu … kg) – chiều cao; glucose (Việt Y test); nhiệt lưu (trán – lòng bàn tay – lòng bàn chân, so chuẩn); PI (đủ bảng PI/PR, nêu bất thường). Giữ câu "Bệnh nhân tỉnh, tiếp xúc tốt". KHÔNG thêm dòng pH.
- A.IV 4.2 Khám bộ phận: chỉ triệu chứng theo cơ quan (Tim mạch, Hô hấp, Tiêu hóa, Tiết niệu – sinh dục, Thần kinh, Cơ xương khớp, TMH/RHM/Mắt, Nội tiết – dinh dưỡng); không chia PI vào đây.
- A.V CLS: XN theo nhóm, nêu cao/thấp kèm tham chiếu (phiếu tứ chuẩn có kết quả như anti-CCP (+) thì ghi); hình ảnh; Tham cứu RMA để trống. A.VI: chỉ khi BS ghi.
- B.I Vọng (da mặt, lưỡi/rêu theo khung); B.II Văn (phát âm, hơi thở); B.III Vấn (điền ô ( ) câu khung); B.IV.1 Xúc (da tay, lòng bàn tay/chân, ấm/lạnh/ẩm); B.IV.2 Mạch (định danh; Thốn – Quan – Xích từng tay; bộ xích hữu/vô lực, "nhược" = vô lực; "=>" = mạch T lớn hơn P).
- B.V.1 Tóm tắt Tứ chuẩn: (a) AH T/P, nhịp tim, SpO₂; (b) pH nước tiểu, pH nước bọt, kết luận kiềm/acid (khi có); (c) Glucose đúng thời điểm đo; (d) vị trí nhiệt lưu không chuẩn. B.V.2 CLS bất thường từ A.V. B.V.3 từ tiền sử. B.V.4 theo bút đỏ BS + chỉ định bên cạnh.
- B.VI Biện chứng: chuyển bệnh án cũ → chép nguyên "6/ Định hướng điều trị". Lập từ phiếu → giữ câu khung "(0) BN nam, xx tuổi, ăn uống được, tiêu tiểu thông - (?), (1) Việt Y quan tâm = Áp Huyết, - (2) pH, - (3) Glucose huyết, - (4) , - (5) , - (6) , - (7) , - (8) , - (9) Nhiệt Lưu chuẩn / không chuẩn / thoái nhiệt toàn thân / bốc hỏa đầu nóng chân lạnh / chân rất lạnh, - (10) Lưu lượng thẩm thấu máu nuôi tế bào (PI)." Chèn: (0) giới, tuổi, ăn uống, tiêu tiểu, (?) triệu chứng nổi bật; (1)–(3) số đo + so chuẩn ("trong chuẩn" nếu bình thường); (4)–(8) gom bất thường XN rồi triệu chứng quan trọng, quá 5 thì gộp nhóm; (9) giữ lựa chọn đúng; (10) cơ quan PI bất thường. B.VII: chỉ khi BS ghi.
- C.I Pháp, Phương dược: theo BS, chép đủ từng toa, giữ màu gốc; toa nằm sau chữ ký bệnh án cũ vẫn chép nhưng không điền Lịch trình nếu lịch cũ không có. PP không dùng thuốc (1/–6/): giữ mục BS chọn, không ghi gì thì giữ nguyên.
- C.II.1 Lịch trình: theo toa, khung giờ trống để trống. C.II.2 Y lệnh bài tập in sẵn: giữ khối BS chọn, không ghi thì giữ nguyên (báo BS); "sinh tố" thêm 1 dòng 2.2.
- C.III 1. Tiên lượng: theo BS; không có → dòng chấm, KHÔNG tự đưa. 2. Lời dặn: in sẵn, ngày tái khám theo BS. Liên hệ cuối: giữ nguyên. Chữ ký: tên BS chỉ khi BS cho biết.

## Tái khám
- Sửa trực tiếp bệnh án lần trước, chỉ đổi mục có dữ liệu mới. Form trước 04/12 → chuyển sang form chuẩn (thay khối "III. DỰ HẬU" đến chữ ký, giữ QR; Hành chính vào bảng 2 cột; thêm TableGrid nếu thiếu; tên BS cũ → cột "Thầy thuốc khám bệnh, chữa bệnh").
- Vào viện = ngày giờ phiếu tái khám. THAY số đo & khám (sinh hiệu, glucose, nhiệt lưu, PI, lưỡi, mạch kèm "(dd/mm/yyyy)", xúc chẩn, Tóm tắt tứ chuẩn, Biện chứng (1), (3), nhiệt lưu, PI). THÊM khối "Tái khám dd/mm/yyyy:" cho Lý do, Bệnh sử, Vấn chẩn, Biện chứng (4)–(8). THAY Quý BN quan tâm, Bệnh ưu tiên. Chỉ số không đo: giữ cũ, báo cáo. Điều trị, Chẩn đoán, Kết quả: giữ đến khi BS gửi mới. Ngày tái khám/ký cũ → dòng chấm. Đơn thuốc chỉ khi có toa mới.

## Đơn thuốc
- Chỉ xuất khi BS đã kê toa; nguồn duy nhất là toa / bệnh án BS hoàn chỉnh, không tự bổ sung ghi chú phiếu tay. Mâu thuẫn: chỉ cảnh báo.
- Họ tên (in hoa), năm sinh/tuổi, giới từ bệnh án; ngày khám = ngày vào viện; "Đợt thuốc … ngày (đến ngày …)" chỉ khi BS cho số ngày (các toa khác ngày → để trống, ghi ở cột Cách dùng); chẩn đoán theo BS; 1. Lịch dùng thuốc chép từ C.II.1, phải khớp; 2. Thuốc dùng ngoài theo BS; 3. Lưu ý chỉ từ bệnh án BS, ngắn gọn; 4–5 in sẵn; 6. Ngày tái khám theo BS. Kiểm tra vẫn 1 trang, QR & bảng nguyên.
