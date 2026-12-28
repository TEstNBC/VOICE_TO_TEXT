# T94: tách `lib/merge/viet-y-draft-composer.js` cho dưới 200 dòng (không đổi hành vi)

## Vấn đề
`lib/merge/viet-y-draft-composer.js` dài 191 dòng, sát luật dưới 200 dòng, và là lõi dựng bản nháp Việt Y nên mỗi lần thêm mục sẽ vượt giới hạn.

## Việc cần làm
1. Tạo `lib/merge/viet-y-draft-sections.js` chứa các hàm dựng từng mục: `buildSection1Lines`, `buildSection3Lines`, `buildSection4Lines` cùng các hàm phụ chỉ chúng dùng (`formatThermalLine`, `formatPiSide`, `formatGlucose`...). Di chuyển NGUYÊN VĂN, `export` những hàm cần dùng lại; mỗi hàm phụ ở lại cùng tệp với nơi dùng nó.
2. Trong `lib/merge/viet-y-draft-composer.js` giữ `composeVietYDraft` (và `splitValidatedBullets` nếu chỉ nó dùng), import các hàm dựng mục từ tệp mới. GIỮ NGUYÊN export hiện có của `viet-y-draft-composer.js`: các nơi đang import (`hooks/use-auto-draft.js`, `lib/agents/agent-run-service.js`, `lib/auto-draft/compose-local-draft.js`, `lib/claude-draft/accept-plan.js`, `lib/claude-draft/draft-format.js`, `lib/merge/merge-service.js`) KHÔNG được sửa.
3. Không đổi logic, thứ tự dòng đầu ra, hay các chuỗi tiêu đề.

Chỉ được đổi/tạo đúng 2 tệp: `lib/merge/viet-y-draft-composer.js` và `lib/merge/viet-y-draft-sections.js`.

Test liên quan phải đạt nguyên vẹn: mọi test có nhắc `viet-y-draft-composer` hoặc `composeVietYDraft` (tìm bằng `git grep -l "composeVietYDraft\|viet-y-draft-composer" -- test`), và thêm `node --test test/viet-y-*.test.js`.

## Ràng buộc (AGENTS.md)
Chỉ dữ liệu giả. KHÔNG đổi hành vi: chỉ di chuyển mã, giữ nguyên từng ký tự của hằng số, regex, thông báo lỗi, truy vấn và thứ tự thực hiện. Không thêm thư viện, không `console.*`, không ghi log nội dung khám. Mỗi tệp sau khi tách phải dưới 170 dòng (đếm bằng `awk 'END{print NR}'`). Comment tiếng Việt, đầu tệp mới có 1-2 dòng comment nói tệp làm gì. Không sửa tệp test nào, không sửa tài liệu (docs/), không đổi tệp nào ngoài danh sách trong brief. Không có import vòng.

## Tiêu chí nghiệm thu
Chạy và báo kết quả: `npm run lint` đạt; `node --test` trên các tệp test liên quan đạt, KHÔNG sửa test để cho đạt. Báo danh sách tệp, số dòng trước/sau của từng tệp, và các export giữ nguyên.
