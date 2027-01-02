# Mục lục Tài liệu Dự án (`docs/`)

Mở một tệp này là thấy toàn bộ tài liệu và sơ đồ/prototype trong `docs/` theo quy tắc `.claude/rules/docs/docs-placement.md`. Tạo, chuyển hoặc xóa tệp nào trong `docs/`, AI bắt buộc cập nhật đúng 1 dòng vào bảng dưới đây.

## 1. Các ngăn phân loại (`01` → `99`)

| Ngăn | Chứa loại tài liệu nào? |
| --- | --- |
| `01-tong-quan/` | Overview: mục tiêu, phạm vi dự án, bối cảnh phòng khám. |
| `02-ky-thuat/` | API, DB, kiến trúc, bảo mật, pháp lý và báo cáo phân tích kỹ thuật. |
| `03-san-pham/` | PRD, spec, user story, lộ trình giai đoạn và phân chia công việc. |
| `04-van-hanh/` | Cài đặt máy phát triển, deploy VPS, runbook, sao lưu & khôi phục. |
| `05-mau/` | Template, checklist nghiệm thu, mẫu câu nhắc (prompt) tái sử dụng. |
| `06-design/` | UI/UX, design system, bảng màu `@theme`, sơ đồ & prototype `.html` cho người xem. |
| `99-ghi-chu/` | Bản nháp, ghi chú tạm, biên bản họp hoặc tài liệu chờ phân loại. |

## 2. Index toàn bộ tệp trong `docs/` (1 dòng / tệp)

| Đường dẫn tệp | Mô tả ngắn (1 dòng) |
| --- | --- |
| `01-tong-quan/README.md` | Tóm tắt mục tiêu, phạm vi Giai đoạn 1 và hướng dẫn đặt tài liệu tổng quan. |
| `02-ky-thuat/README.md` | Chỉ dẫn ngăn tài liệu kiến trúc, API, cơ sở dữ liệu, bảo mật và báo cáo kỹ thuật. |
| `02-ky-thuat/quy-trinh.md` | Luồng dữ liệu đầu–cuối từ micro/camera qua Soniox, API OCR, gộp hồ sơ tới xuất Word. |
| `02-ky-thuat/bao-mat-va-rui-ro.md` | Quyết định công nghệ đã chốt, chốt chặn bảo mật, Luật BVDLCN 91/2025/QH15 và quản trị rủi ro. |
| `02-ky-thuat/dinh-dang-nhap-claude.md` | Định dạng chuẩn `banNhap`, giới hạn độ dài, nhãn xét nghiệm và quy tắc lọc an toàn cho bản nháp HSBA từ Claude (T69/T71/T72). |
| `02-ky-thuat/2026-12-21-he-thong-agent-nhieu-model.md` | Phương án (bản nháp, chưa triển khai) hệ thống agent nhiều model phía server, kèm ERD metadata và quy trình chạy. |
| `02-ky-thuat/2026-12-21-buoc-5-noi-giao-dien-chuoi-agent.md` | Thiết kế chi tiết T29 bước 5: nối nút Gộp với chuỗi agent (quyết định, định dạng đầu ra A4, chia nhóm 5a-5d). |
| `02-ky-thuat/2026-12-25-connector-oauth.md` | T70: máy chủ OAuth cho connector Claude (luồng cấp quyền, 3 scope, thu hồi, thử local với MCP Inspector). |
| `02-ky-thuat/connector-mcp-cong-cu.md` | T71: route `/api/mcp`, chốt chặn chung, bảng `mcp_call` và 6 công cụ của connector Claude. |
| `02-ky-thuat/anh-xa-form-badt.md` | Ánh xạ bản nháp web sang form BADT mới (2/1/2027), chữ in sẵn cần bác sĩ xác nhận, câu hỏi cho phòng khám. |
| `02-ky-thuat/2026-12-17-graph-report.md` | Báo cáo phân tích đồ thị kết nối các module, nút trung tâm và kiểm tra vòng lặp import. |
| `03-san-pham/README.md` | Chỉ dẫn ngăn tài liệu PRD, đặc tả sản phẩm, lộ trình và phân công hạng mục. |
| `03-san-pham/chia-viec.md` | Lộ trình công việc Giai đoạn 1 (`T0..T9`), quy tắc chọn model AI và quyết định sản phẩm. |
| `03-san-pham/ai-hoi-benh-de-xuat-thiet-ke.md` | Đề xuất thiết kế AI hỏi bệnh khi bệnh nhân ngồi chờ (T122): giao diện, lưu câu trả lời bằng chữ, cách làm không trễ, các quyết định cần duyệt. |
| `03-san-pham/ke-hoach-giai-doan-moi.md` | Kế hoạch giai đoạn mới (1/1/2027): AI hỏi bệnh, máy đo PI và huyết áp, từ y khoa, Word chữ thật; thứ tự giao việc T126–T129. |
| `04-van-hanh/README.md` | Chỉ dẫn ngăn tài liệu cài đặt, triển khai VPS Việt Nam, giám sát và sao lưu. |
| `04-van-hanh/huong-dan-khoi-tao.md` | Hướng dẫn thiết lập ban đầu cho máy phát triển (Node.js, Git, Claude Code, Antigravity CLI). |
| `04-van-hanh/trien-khai-vps.md` | Sổ tay triển khai VPS Việt Nam, biến môi trường, PostgreSQL `127.0.0.1`, reverse proxy HTTPS và quay lui. |
| `04-van-hanh/sao-luu-va-khoi-phuc.md` | Sổ tay sao lưu/khôi phục PostgreSQL (`pg_dump`/`pg_restore`), tách riêng `.env` và ràng buộc pháp lý thời hạn tự xóa. |
| `04-van-hanh/2026-12-29-nghiem-thu-t73-buoc-1.md` | Nghiệm thu T73 bước 1: connector MCP với MCP Inspector (OAuth, 6 công cụ, ghi nháp); khối PDF/ảnh để bước 2. |
| `05-mau/README.md` | Chỉ dẫn ngăn chứa mẫu tài liệu, checklist và prompt tái sử dụng. |
| `05-mau/soat-cheo-antigravity.md` | Mẫu prompt chỉ đọc dán vào Antigravity để soát chéo độc lập sau mỗi hạng mục code. |
| `05-mau/skill-claude-hsba.md` | Skill hướng dẫn Claude dùng connector MCP "Trợ lý bác sĩ" để nháp HSBA Việt Y đúng khung và bộ lọc an toàn (T72). |
| `05-mau/phieu-khao-sat-may-do-phong-kham.md` | Phiếu khảo sát máy đo huyết áp và máy đo chỉ số tại phòng khám (cổng, Bluetooth, giao thức), chỉ ghi thông tin máy. |
| `06-design/README.md` | Quy chuẩn giao diện Tailwind v4 (`@theme`), font `Be Vietnam Pro` và tương thích `360px`. |
| `06-design/ban-bac-si.html` | Prototype HTML gốc của màn hình bàn làm việc bác sĩ (4 nguồn thông tin & duyệt 5 bước). |
| `06-design/phong-kham-demo.html` | Prototype HTML gốc của màn hình khu quản trị `/admin` (tài khoản, ma trận quyền, nhật ký). |
| `06-design/so-sanh-truoc-sau-t98.html` | Trang so sánh trước/sau T98: giao diện bác sĩ (nút 44px, màu token, hộp xác nhận) và các thay đổi logic/bảo mật trước khi duyệt PR. |
| `06-design/ai-hoi-benh-mau-giao-dien.html` | Mẫu giao diện AI hỏi bệnh (T122): 3 màn, bấm thử được, dữ liệu giả, không ghi âm thật. |
| `06-design/quy-trinh-tro-ly-bac-si.html` | Sơ đồ quy trình một ca khám giai đoạn mới (hỏi bệnh, máy đo, ghi âm, gộp nháp, duyệt, xuất Word) để xem và duyệt. |
| `06-design/thu-may-pi-cms70a.html` | Trang thử máy đo PI Contec CMS70A qua Web Serial (giải mã SpO2, PR, PI, sóng), chỉ dữ liệu đo thử. |
| `06-design/thu-may-huyet-ap-bp3gy1.html` | Trang thử máy huyết áp Microlife BP3GY1-2N qua Web Bluetooth (dịch vụ `0xFFF0`), chỉ dữ liệu đo thử. |
| `99-ghi-chu/README.md` | Ngăn lưu nháp, ghi chú họp và tài liệu chưa chắc nhóm phân loại. |
| `99-ghi-chu/2026-12-24-soat-tong-the.md` | Báo cáo soát tổng thể dự án T50c đối chiếu `AGENTS.md` (chỉ đọc, không sửa mã). |
| `ke-hoach.md` | *(Cố định cho `/giao-viec`)* Kế hoạch chi tiết và tiêu chí nghiệm thu của việc đang thực hiện. |
| `nhat-ky.md` | *(Cố định cho `/giao-viec`)* Nhật ký lịch sử hoàn thành lũy kế các hạng mục `T0..` đã xong. |
| `giao-viec/README.md` | *(Cố định cho `agy-giao-viec.ps1`)* Quy trình viết brief và giao việc tự động cho Antigravity CLI. |
| `giao-viec/t14-nhat-ky-admin-vao-db.md` | Brief giao việc T14: lưu bền nhật ký khu quản trị vào bảng PostgreSQL `admin_audit_log`. |
| `giao-viec/t15-het-ghi-doi-access-denied.md` | Brief giao việc T15: chống ghi đôi sự kiện từ chối truy cập `access_denied` trong 3 giây. |
| `giao-viec/t24-xn-muc-lech-an-binh-thuong.md` | Brief giao việc T24: xếp chỉ số xét nghiệm bất thường theo `% mức lệch` và nút ẩn/hiện chỉ số bình thường. |
| `giao-viec/t25-ocr-bo-tu-chuan-viet-y.md` | Brief giao việc T25: đọc chữ viết tay phiếu Bộ tứ chuẩn KCB Việt Y và rà soát chữ chưa chắc `[... ?]`. |
| `giao-viec/t26-gop-nhap-xuat-word-viet-y.md` | Brief giao việc T26: gộp bản nháp và xuất `.docx` đúng mẫu Bệnh án Phòng khám Việt Y (Mục 1–12 + Phụ lục A/B). |
| `giao-viec/t27-form-word-goc-va-chinh-sua-duyet.md` | Brief giao việc T27: bơm trực tiếp vào file `.docx` mẫu gốc Việt Y trên RAM và sửa trực quan tờ mẫu Word trước khi duyệt tải xuống. |
| `giao-viec/t29-bang-agent-run-step.md` | Brief giao việc T29 bước 4a: bảng `agent_run`, `agent_step` (chỉ metadata) và bộ ghi `run-recorder.js`. |
| `giao-viec/t29-bang-agent-run-step-test.md` | Brief giao việc T29 bước 4b: test schema chỉ metadata, danh sách trắng và ghi DB giả. |
| `giao-viec/t29-bang-agent-run-step-test-bo-sung.md` | Brief giao việc T29 bước 4c: cập nhật và bổ sung test run-recorder sau soát PR #39 (caseRef, blocked/timeout, mã lỗi DB, ràng buộc schema). |
| `giao-viec/t29-a4-claude-that.md` | Brief giao việc T29 bước 3a: agent A4 gọi Claude Messages API thật ở server và script thử cho người dùng. |
| `giao-viec/t29-a4-claude-test.md` | Brief giao việc T29 bước 3b: test agent A4 bằng fetch giả (request, lỗi, rò rỉ, prompt injection). |
| `giao-viec/t29-a4-claude-test-bo-sung.md` | Brief giao việc T29 bước 3c: bổ sung test A4 sau soát PR #38 (thẻ giả, nhãn nguồn giả, max_tokens, lỗi mạng, hủy giữa chừng). |
| `giao-viec/t29-5a-agent-a1-a5.md` | Brief giao việc T29 bước 5a: client Claude dùng chung, agent A1, agent A5 (code trước, Claude sau) và sửa prompt A4 cho khớp bộ hậu kiểm. |
| `giao-viec/t29-5a-agent-a1-a5-test.md` | Brief giao việc T29 bước 5a (test): test client Claude, A1, A5 và cập nhật test A4. |
| `giao-viec/t29-5b-route-agent-runs.md` | Brief giao việc T29 bước 5b: route `/api/agent-runs`, bộ agent theo từng yêu cầu và dịch vụ chạy chuỗi (cờ, kiểm quyền, hậu kiểm, ghi metadata). |
| `giao-viec/t29-5b-route-agent-runs-test.md` | Brief giao việc T29 bước 5b (test): test dịch vụ chạy chuỗi, bộ agent và route. |
| `giao-viec/t29-5c-giao-dien-chuoi-agent.md` | Brief giao việc T29 bước 5c: nút "Gộp bằng chuỗi agent (thử nghiệm)", hook, bảng trạng thái từng bước và truyền cờ từ server. |
| `giao-viec/t29-5c-giao-dien-chuoi-agent-test.md` | Brief giao việc T29 bước 5c (test): test hàm mô tả bước và kiểm tĩnh hook/component/trang. |
| `giao-viec/t29-5-test-bo-sung-sau-soat.md` | Brief giao việc T29 bước 5 (test bổ sung sau soát): PII fullwidth, nhãn nguồn trong lời khám, lọc error ở hook. |
| `giao-viec/t29-6-giam-sat-agent.md` | Brief giao việc T29 bước 6: tab "Giám sát agent" trong /admin (tỉ lệ lỗi, thời lượng, thử lại theo agent). |
| `giao-viec/t29-6-giam-sat-agent-test.md` | Brief giao việc T29 bước 6 (test): hàm tóm tắt, quyền admin, truy vấn, route và panel. |
| `giao-viec/t29-6-test-bo-sung-sau-soat.md` | Brief giao việc T29 bước 6 (test bổ sung sau soát): bước mồ côi, route 503, panel. |
| `giao-viec/t29-7-che-do-gia-chuoi-agent.md` | Brief giao việc T29 bước 7: chế độ giả cho chuỗi agent (cờ AGENT_CHAIN_MOCK), thử giao diện không cần khóa Claude. |
| `giao-viec/t29-7-che-do-gia-chuoi-agent-test.md` | Brief giao việc T29 bước 7 (test): chế độ giả, quyền ca, chặn PII và kiểm tĩnh. |
| `giao-viec/t29-7-test-sau-soat.md` | Brief giao việc T29 bước 7 (test sau soát): chế độ giả không ghi metadata, chặn ở production, nhãn giả lập. |
| `giao-viec/t28-sao-chep-tai-txt-nguoi-noi.md` | Brief giao việc T28: test cho nút sao chép, tải `.txt` và tóm tắt người nói ở khối Lời trao đổi. |
| `giao-viec/t29-orchestrator-mock.md` | Brief giao việc T29 bước 2: bộ điều phối chạy chuỗi A1..A5 với model giả (mock). |
| `giao-viec/t29-orchestrator-test.md` | Brief giao việc T29 bước 2b: kiểm thử bộ điều phối (thứ tự agent, retry, timeout, không lộ nội dung khám). |
| `giao-viec/t29-orchestrator-test-bo-sung.md` | Brief giao việc T29 bước 2c: bổ sung test orchestrator sau soát PR #37 (retry, thiếu agent, degraded, rò rỉ nội dung). |
| `giao-viec/t33-ly-do-a5-chan.md` | Brief giao việc T33: hiện lý do A5 chặn bản nháp. |
| `giao-viec/t34-chuoi-mac-dinh-chi-claude.md` | Brief giao việc T34: chuỗi tự chuyển mặc định chỉ dùng Claude. |
| `giao-viec/t35a-glucose-hai-gia-tri.md` | Brief giao việc T35a: glucose hai giá trị, giữ đơn vị mg/dL. |
| `giao-viec/t35b-che-ten-va-chan-lieu.md` | Brief giao việc T35b: che tên sau từ xưng hô, chặn liều không có động từ kê. |
| `giao-viec/t35-sua-sau-soat.md` | Brief giao việc T35: sửa glucose, che tên, liều sau soát. |
| `giao-viec/t35-sua-sau-soat-2.md` | Brief giao việc T35: sửa sau soát lần 2 (tự khai, che tên, glucose). |
| `giao-viec/t35-sua-sau-soat-3.md` | Brief giao việc T35: sửa sau soát lần 3 (không lỏng hơn main). |
| `giao-viec/t36-a2-a3-doc-anh-doi-chieu.md` | Brief giao việc T36 (T29 nhóm 5d): A2/A3 đọc lại ảnh để đối chiếu, không ghi đè. |
| `giao-viec/t44-doc-nhieu-chi-so-mot-dong.md` | Brief T44: đọc đúng khi nhiều chỉ số nằm chung một dòng. |
| `giao-viec/t36-sua-sau-soat.md` | Brief giao việc T36: tách đối chiếu khỏi ngân sách chuỗi, sửa nhiều tệp. |
| `giao-viec/t47-doc-hai-tay-va-ngay-kham.md` | Brief T47: đọc huyết áp hai tay viết gọn, chặn số đích, tự điền ngày khám. |
| `giao-viec/t48-tham-khao-va-so-cu.md` | Brief T48: "(tham khảo)" là tham chiếu, chặn nốt số đích và số cũ. |
| `giao-viec/t59-duong-huyet-nham-kali.md` | Brief T59: đường huyết không nhận nhầm kali và nhãn của số cũ. |
| `giao-viec/t37-ly-do-a5-va-don-t36.md` | Brief giao việc T37: hiện lý do A5 chặn, dọn 4 mục nhẹ T36. |
| `giao-viec/t52b-trinh-bay-word.md` | Brief T52b: bảng PI chen giữa câu, trang trắng, ô thiếu trong file Word. |
| `giao-viec/t39-phieu-xn-doi-chieu-tep-cu.md` | Brief T39: phiếu xét nghiệm không so ảnh mới với chỉ số cũ. |
| `giao-viec/t50-o-song-sai-cot.md` | Brief T50a: chữ "Sóng" không in nhầm sang cột PR(T). |
| `giao-viec/t40-bao-chua-doi-chieu.md` | Brief T40: báo "chưa đối chiếu" khi tệp đã đổi mà chưa đọc lại. |
| `giao-viec/t41-doi-chieu-anh-viet-tay.md` | Brief T41: đối chiếu đúng ảnh viết tay đã đọc, báo khi chưa tick "đã che". |
| `giao-viec/t42-giu-so-tham-chieu.md` | Brief T42: giữ số có nhãn "(tham chiếu)" để so sánh, không lấy làm số đo. |
| `giao-viec/t50b-ha-can-dat-va-lan-truoc.md` | Brief T50b: số đích, số cũ còn bị ghi thành số đo. |
| `giao-viec/t50c-soat-tong-the.md` | Brief T50c: soát lại T50b và soát tổng thể dự án. |
| `giao-viec/t51-admin-360px-va-chay-thu.md` | Brief T51: trang admin ở 360px, chạy thử một ca giả tới file Word. |
| `giao-viec/t58-eslint-no-undef.md` | Brief T58: bật ESLint no-undef, tách hook ghi âm quá 200 dòng. |
| `giao-viec/t52a-doc-so-ca-gia.md` | Brief T52a: đường huyết, PI, nhiệt đọc sai khi chạy thử ca giả. |
| `giao-viec/t53-nhan-khong-ten-nguoi.md` | Brief T53: phụ lục "chưa chắc" không hiện tên người. |
| `giao-viec/t54-duong-huyet-cach-viet.md` | Brief T54: đọc thêm các cách viết đường huyết sau số cũ. |
| `giao-viec/t60-cau-theo-doi-dinh-ky.md` | Brief T60: bộ lọc cho qua câu theo dõi chỉ số kèm tần suất. |
| `giao-viec/t61-chan-thuoc-khong-lieu.md` | Brief T61: bộ lọc chặn câu dùng thuốc không ghi liều. |
| `giao-viec/t61-o-so-do-rong-hon.md` | Brief T61: mở rộng vùng chạm ngang của ô số đo (nhiệt, PI) trên tờ Word khi dùng điện thoại. |
| `giao-viec/t64-van-hanh-trien-khai-sao-luu.md` | Brief T64: viết sổ tay triển khai VPS và sao lưu/khôi phục PostgreSQL (chỉ tài liệu). |
| `giao-viec/t65-test-live-client.md` | Brief T65: thêm test cho phiên ghi âm Soniox Live (`lib/soniox/live-client.js`) bằng đồ giả. |
| `giao-viec/t65b-test-live-client-bien.md` | Brief T65b: bổ sung test các nhánh biên của phiên ghi âm Soniox Live (abort sớm, micro bị rút, hết thời gian chờ...). |
| `giao-viec/t75-test-soniox-recorder-helpers.md` | Brief T75: test cho `hooks/soniox-recorder-helpers.js` (xin khóa tạm, hẹn giờ Demo, chốt chặn phiên Live). |
| `giao-viec/t82a-so-trong-loi-ke-khong-vao-o-huyet-ap-code.md` | Brief T82A: số sau lời kể triệu chứng không lọt vào ô huyết áp (sửa code unclearArmAt). |
| `giao-viec/t82b-so-trong-loi-ke-khong-vao-o-huyet-ap-test.md` | Brief T82B: test cho lỗi số trong lời kể lọt vào ô huyết áp. |
| `giao-viec/t77-csrf-same-origin.md` | Brief T77: siết kiểm nguồn yêu cầu về same-origin, bỏ tên tệp khỏi thông báo lỗi chọn tệp. |
| `giao-viec/t78-admin-360px.md` | Brief T78: khu quản trị dùng được ở 360px (vùng chạm 40px, chữ tối thiểu 12px). |
| `giao-viec/t79-dong-bo-tai-lieu.md` | Brief T79: sửa tài liệu lệch mã (số bảng, route, script, biến môi trường, ngoại lệ lưu trữ). |
| `giao-viec/t80-test-mau-pii-va-lieu-thuoc.md` | Brief T80: test trực tiếp cho các mẫu chặn PII và liều thuốc. |
| `giao-viec/t81-test-bo-doc-chi-so-sinh-ton.md` | Brief T81: test trực tiếp cho bộ đọc chỉ số sinh tồn, đường huyết, số PI. |
| `giao-viec/t84-test-helper-doc-so-do-tham-chieu.md` | Brief T84: test trực tiếp cho các hàm đọc số đo, nhãn tham chiếu và nhiệt độ. |
| `giao-viec/t84b-bo-sung-test-con-lot.md` | Brief T84b: bổ sung test cho các ca còn lọt của T84. |
| `giao-viec/t85-test-helper-xet-nghiem-trieu-chung.md` | Brief T85: test trực tiếp cho cờ xét nghiệm, câu triệu chứng và hàm phụ của bộ đọc nháp. |
| `giao-viec/t86-test-docx-run-style-safe-href.md` | Brief T86: test trực tiếp cho kiểu chữ trong xem trước Word và bộ lọc đường dẫn. |
| `giao-viec/t87-test-docx-paragraph-drawing.md` | Brief T87: test trực tiếp cho dựng đoạn văn và hình vẽ trong xem trước Word. |
| `giao-viec/t87b-bo-sung-test-con-lot.md` | Brief T87b: bổ sung test cho các ca còn lọt của xem trước Word. |
| `giao-viec/t88-chan-them-nhap-claude.md` | Brief T88 (thu gọn): bộ lọc nháp Claude chỉ chặn thêm (nhãn KL/CĐ/TD, suy đoán, chỉnh thuốc, liều dạng khác), không nới. |
| `giao-viec/t88-vong-sua-1.md` | Brief T88 vòng sửa 1: soát cặp như main rồi mới chặn thêm, chống treo với dòng số dài. |
| `giao-viec/t92-tach-bare-drug-order.md` | Brief T92: tách `lib/merge/bare-drug-order.js` cho dưới 200 dòng. |
| `giao-viec/t93-tach-merge-providers.md` | Brief T93: tách `lib/merge/providers.js` cho dưới 200 dòng. |
| `giao-viec/t91c-nut-44px-khoi-nhap-duyet.md` | Brief T91c: nút bấm cao 44px ở khối nháp và duyệt (xuất Word, ghi chú bác sĩ, gợi ý nháp, khung duyệt). |
| `giao-viec/t91b-nut-44px-khoi-nguon.md` | Brief T91b: nút bấm cao 44px ở khối nguồn (chữ viết tay, phiếu xét nghiệm, bảng kết quả XN). |
| `giao-viec/t89-an-ten-tep-va-trang-thai.md` | Brief T89: ẩn tên tệp, giữ trạng thái "Cần chỉnh sửa", tải Word ổn định, route bền hơn, giới hạn giải nén. |
| `giao-viec/t94-tach-viet-y-draft-composer.md` | Brief T94: tách `lib/merge/viet-y-draft-composer.js` cho dưới 200 dòng. |
| `giao-viec/t95-tach-admin-queries.md` | Brief T95: tách `lib/admin/admin-queries.js` cho dưới 200 dòng. |
| `giao-viec/t96-tach-orchestrator.md` | Brief T96: tách `lib/agents/orchestrator.js` cho dưới 200 dòng. |
| `giao-viec/t97-tach-viet-y-pi-segments.md` | Brief T97: tách `lib/word-export/viet-y-pi-segments.js` cho dưới 200 dòng. |
| `giao-viec/t76-test-admin-ocr-helpers.md` | Brief T76: test cho helper admin (DTO, nhật ký) và helper đọc chữ (khóa API, nhãn chưa chắc). |
| `giao-viec/t43-tham-chieu-con-lai.md` | Brief T43: các dạng nhãn tham chiếu còn lại và hiện tham chiếu nhiệt lưu trong bảng, Word. |
| `giao-viec/t45-sua-file-word.md` | Brief T45: sửa file Word (mạch lý, khung tham chiếu nhiệt, ghi chú nhiệt, ngày, chiều cao, cảnh báo Mục 7). |
| `giao-viec/t46-chia-doi-man-hinh.md` | Thiết kế T46: chia đôi màn hình bác sĩ, tự ghép nháp mẫu Word và luật giữ chữ bác sĩ đã sửa. |
| `giao-viec/t49-to-word-dung-mau.md` | Thiết kế T49: tờ Word trên màn hình dựng từ đúng file mẫu của phòng khám, sửa ngay trên tờ giấy. |
| `giao-viec/t50d-pi-thap-phan-nhieu-kinh.md` | Brief T50d: số PI giữ đủ thập phân và không bị gán nhầm giữa các kinh khi ra file Word. |
| `giao-viec/t50d-sua-doc-duoc.md` | Brief T50d vòng 2: dọn parsePiRows cho dễ đọc, không đổi kết quả. |
| `giao-viec/t63-bao-loi-ai-ro.md` | Brief T63: báo rõ lý do khi AI đọc ảnh, đọc phiếu, gộp hồ sơ bị lỗi. |
| `giao-viec/t32-gioi-han-agent-run.md` | Brief giao việc T32: giới hạn mỗi bác sĩ 1 lượt chuỗi agent. |
| `giao-viec/t31-chuoi-agent-tu-chuyen.md` | Brief giao việc T31: hai chuỗi agent (Claude, agy) tự chuyển qua lại khi hết token. |
| `giao-viec/t64-loc-trieu-chung.md` | Brief T64: nút Tìm triệu chứng từ lời ghi âm, bác sĩ chọn dòng nào vào hồ sơ. |
| `giao-viec/t30-doc-phieu-bo-tu-chuan.md` | Brief giao việc T30: sửa hàm đọc phiếu Bộ tứ chuẩn KCB Việt Y (áp huyết không lấy số tham chiếu, glucose thập phân, nhiệt, PI, mạch). |
| `giao-viec/t30-doc-phieu-bo-tu-chuan-test.md` | Brief giao việc T30 (test): hồi quy an toàn áp huyết và đọc đúng phiếu Bộ tứ chuẩn. |
| `giao-viec/t66-claude-in-chrome.md` | Brief T66: khu vực cho Claude in Chrome đọc trang và điền kết quả, mặc định không gọi API. |
| `giao-viec/t30-sua-sau-soat.md` | Brief giao việc T30 (sửa sau soát): chặn các đường để số tham chiếu hiện thành số đo, kê đơn lọt guard, không trộn nguồn. |
| `giao-viec/t30-sua-sau-soat-test.md` | Brief giao việc T30 (test sau soát): từng chuỗi nguy hiểm phải ra đúng giá trị hoặc rỗng. |
| `giao-viec/t30-sua-sau-soat-2.md` | Brief giao việc T30 (sửa sau soát lần 2): bộ chặn kê đơn chặn nhầm `cho`, regex ngoặc chậm bậc hai. |
| `giao-viec/t30-sua-sau-soat-2-test.md` | Brief giao việc T30 (test sau soát lần 2): ca kê đơn có/không bị chặn và hiệu năng regex ngoặc. |
| `giao-viec/t67-kho-tam-72-gio.md` | Brief T67: kho lưu tạm 72 giờ (mã hoá) cho nguồn ca khám. |
| `giao-viec/t68-gui-nguon-vao-kho-tam.md` | Brief T68: route và nút gửi ảnh, phiếu XN, lời thoại vào kho tạm. |
| `giao-viec/t69-nhap-tu-claude-va-an-nut-cu.md` | Brief T69: bản nháp HSBA từ Claude, tab duyệt, ẩn nút AI cũ. |
| `giao-viec/t69-sua-vong-1.md` | Brief T69 vòng 1: sửa 10 lỗi từ reviewer cho bản nháp HSBA từ Claude. |
| `giao-viec/t70-dang-nhap-oauth-connector.md` | Brief T70: đăng nhập OAuth cho connector Claude. |
| `giao-viec/t70a-phan-a.md` | Brief T70 phần A: lõi OAuth server, bảng DB, test. |
| `giao-viec/t70b1-proxy-dang-nhap.md` | Brief T70 B1: proxy cho qua `/.well-known`, trang đăng nhập nhận `oauth_query`. |
| `giao-viec/t70b2-trang-dong-y.md` | Brief T70 B2: trang đồng ý cấp quyền, bộ lọc admin, tài liệu connector. |
| `giao-viec/t71-mcp-route-6-cong-cu.md` | Brief T71: route `/api/mcp` và 6 công cụ cho Claude. |
| `giao-viec/t74-mo-ca-tu-duong-dan.md` | Brief T74: trang chính mở đúng ca và tab Claude từ đường dẫn `/?ca=CA-001&tab=claude`. |
| `giao-viec/t72-skill-claude-hsba.md` | Brief T72: skill hướng dẫn Claude dùng connector "Trợ lý bác sĩ" để nháp HSBA và script đóng gói `.zip`. |
| `giao-viec/t72-vong-sua-1.md` | Brief T72 vòng sửa 1: skill khớp khung thật, bộ lọc thật và trình xuất Word. |
| `giao-viec/t90-ghi-am-khong-treo.md` | Brief T90: ghi âm Live có hạn 15 giây chờ micro/WebSocket và nút "Huỷ kết nối". |
| `giao-viec/t105-soat-cap-khong-noi-sat-tu-moi.md` | Brief T105: không soát bản nối sát khi dòng sau mở đầu `Đang dùng`/`Đang uống` (hết bỏ nhầm hai dòng hợp lệ). |
| `giao-viec/t91a-xac-nhan-tai-cho-va-reset-che-do.md` | Brief T91a: hỏi xác nhận ngay trên trang thay `window.confirm`, chế độ nháp về auto khi đổi ca, build sạch cảnh báo đọc mẫu Word. |
| `giao-viec/t106-thu-fpt-llm.md` | T106: thử API FPT token-api cho mục 2 (chữ viết tay) và mục 3 (phiếu xét nghiệm); bước 0 script thử với ảnh giả, bước 1 nhà cung cấp `fpt-llm`. |
| `giao-viec/t107-chan-them-lieu-chan-doan-con-lot.md` | Brief T107: bổ sung mẫu chặn thêm còn lọt ở bộ lọc nháp Claude (chỉ chặn thêm). |
| `giao-viec/t110-test-docx-styles-docx-table.md`, `giao-viec/t111-test-measure-line-cell-map-preconditions.md`, `giao-viec/t112-test-draft-sections-mcp-tools.md`, `giao-viec/t113-test-measure-rows-para-style-xml.md` | Brief T110: test trực tiếp cho lib/word-preview/docx-styles.js và docx-table.js. Brief T111: test trực tiếp cho measure-line, measure-cell-map và agent-run-preconditions. Brief T112: test trực tiếp cho viet-y-draft-sections và hai công cụ MCP ghi-nhap-hsba, danh-sach-ca. Brief T113: test trực tiếp cho measure-rows, docx-para-style và các hàm phụ của docx-xml. |
| `giao-viec/t114-soan-nhap-bang-fpt.md` | Brief T114: nút 'Soạn nháp bằng FPT' trong Khu vực cho Claude (thử FPT thay Claude, bác sĩ vẫn duyệt). |
| `giao-viec/t150-tang-truoc-ten-benh.md` | Brief T150: chữ `tăng` trước tên bệnh (ví dụ tăng huyết áp) không còn bị hiểu là kê thêm thuốc. |
| `giao-viec/t116-nhieu-nha-cung-cap-soan-nhap.md`, `giao-viec/t119-openai-compatible-ocr-merge.md` | Brief T116: Khu vực soạn nháp chọn được nhiều nhà cung cấp AI (FPT, tương thích OpenAI, Gemini, Claude API tùy chọn). Brief T119: đọc chữ viết tay, đọc phiếu xét nghiệm và gộp hồ sơ dùng được model bất kỳ chuẩn OpenAI (openai-compatible). |
| `giao-viec/t151-bo-ba-dong-va-chu-dinh.md` | Brief T151: phần nới T150 không làm mất dòng mà bản cũ giữ; chữ ra lệnh dính tên thuốc (`stoplosartan`) vẫn bị chặn. |
| `giao-viec/t120-test-bo-loc-nhap-va-nguon-soan-nhap.md` | Brief T120: test trực tiếp cho bộ lọc nháp Claude (underscore-guard, drop-blocked-pairs), nguồn soạn nháp và lớp gọi OpenAI. |
| `giao-viec/t124-trang-hoi-benh-p1.md`, `giao-viec/t125-test-quyet-dinh-hoi-benh.md` | Brief T124: trang Hỏi bệnh bước P1 (3 màn, một phiên Soniox cả buổi, chọn đáp án + nói, dữ liệu giả, chưa lưu server). Brief T125: tách logic quyết định khi im lặng của trang Hỏi bệnh ra hàm thuần và thêm test ca biên. |
| `giao-viec/t126-word-chu-that-dung-form.md`, `giao-viec/t126-sua-mat-chu-word.md`, `giao-viec/t126-sua-loi-cu-file-word.md`, `giao-viec/t126d-bo-doc-nhap-khong-mat-chu.md`, `giao-viec/t126e-ngay-thang-khong-doi-muc.md`, `giao-viec/t126f-nhiet-va-nguoi-nha.md`, `giao-viec/t126g-man-hinh-khop-word.md`, `giao-viec/t126h-ghi-chu-co-so.md`, `giao-viec/t126i-sua-o-khong-mat-chu.md`, `giao-viec/t126j-ghi-o-tu-nhap-luc-mo.md`, `giao-viec/t126k-ba-loi-nhe-o-nhiet.md` | Brief T126: file Word tải về điền chữ thật vào đúng chỗ trong form (chế độ `final`), màn hình vẫn giữ khung nháp; tệp thứ hai là vòng sửa để không mất chữ bác sĩ đã ghi; tám tệp cuối sửa bộ đọc nháp. |
| `giao-viec/t131-word-form-badt-moi.md`, `giao-viec/t131b-dien-form-badt.md`, `giao-viec/t131c-sua-mat-chu-badt.md`, `giao-viec/t131d-so-nhiet-dung-vung.md` | Brief T131: file Word tải về dùng form BADT mới; tệp hai viết hàm điền form; tệp ba và bốn là hai vòng sửa. |
| `giao-viec/t132-man-hinh-form-badt-moi.md`, `giao-viec/t132b-canh-bao-dong-an.md`, `giao-viec/t132c-nhap-qua-dai-va-khoa-khoi.md`, `giao-viec/t132d-go-form-cu.md`, `giao-viec/t132d2-don-code-thua.md` | Brief T132: tờ Word trên màn hình dùng form BADT mới; tệp t132d, t132d2 gỡ hẳn form cũ; tệp hai và ba là vòng sửa. |
| `giao-viec/t133-o-kham-yhct-va-bo-phan.md` | Brief T133 (chưa code): ô nháp cho vọng, văn, vấn, xúc chẩn và khám bộ phận của form BADT. |
| `giao-viec/t127-khoi-so-do-nhap-tay.md`, `giao-viec/t127-sua-mat-so-do.md`, `giao-viec/t128-tu-vung-y-khoa-soniox.md`, `giao-viec/t129-may-pi-cms70a.md`, `giao-viec/t130-sua-doc-nham-so.md`, `giao-viec/t135-xac-nhan-so-nghe-duoc.md`, `giao-viec/t136-huyet-ap-nghe-duoc-khong-tu-vao-nhap.md`, `giao-viec/t137-doi-ca-con-khoi-so-do-cu.md`, `giao-viec/t138-huong-dan-khung-xanh.md` | Brief T127: khối "Số đo" nhập tay, nền cho các máy đo. Brief T128: gửi từ vựng y khoa (`context.terms`) cho Soniox khi ghi âm và hỏi bệnh. Brief T129: nối máy PI Contec CMS70A vào khối "Số đo" (sau T127 và sau khi thử máy thật). T135, T136: số nghe được chỉ vào nháp khi bác sĩ xác nhận. T137: đổi ca xoá khối số đo ca cũ. Brief T130 vòng sửa: số đo nghe từ lời nói không đọc nhầm. T138: tờ Word trống có nút điền mẫu, không bảo bấm khung xanh. |
| `giao-viec/t139-so-do-va-ten-nguoi-nha.md` | Brief T139: ba lỗi nhỏ còn lại của số đo nghe từ mic (mạch chen giữa, tiền sử người nhà) và che tên sau "Người nhà". |
| `giao-viec/t140-ly-do-vao-vien.md`, `giao-viec/t141-so-do-cho-xac-nhan.md` | Brief T140: ô "Lý do vào viện" trong file Word lấy lời bệnh nhân, không lấy lời chào hay câu hỏi của bác sĩ; bỏ năm in sẵn đã cũ. T141: khối Số đo tự mở trên màn nhỏ khi có số chờ xác nhận. |
| `giao-viec/t152-va-lo-bo-loc-nhap.md` | Brief T152: vá chạy chậm bậc hai, y lệnh tách 3 dòng và chữ dính tên thuốc trong bộ lọc nháp Claude, bộ gộp A5. |
| `giao-viec/t154-manh-y-lenh-va-chan-oan.md` | Brief T154: chặn thêm cách viết y lệnh tách 3 dòng và thôi bỏ nhầm câu triệu chứng đứng cạnh câu được cứu. |

> **Mẹo mở nhanh trong 10 giây:** Nhấn `Ctrl + P` (Windows) / `Cmd + P` (Mac), gõ tên tệp rồi nhấn `Enter`; nhấn `Ctrl + Shift + V` để xem bản preview Markdown.
