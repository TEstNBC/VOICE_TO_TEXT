# T29 bước 2c: bổ sung test orchestrator (sau soát PR #37)

Đọc `AGENTS.md`, `lib/agents/orchestrator.js`, `lib/agents/contracts.js`, `lib/agents/mock-agents.js` và `test/orchestrator.test.js` hiện có.

## Mục tiêu
Thêm ca test còn thiếu vào `test/orchestrator.test.js` và làm chắc các assert yếu. Chỉ sửa đúng file test này. Không sửa `lib/`. Không gọi mạng. File phải dưới 200 dòng (nếu vượt, tách phần mới sang `test/orchestrator-edge.test.js`).

## Hành vi mới của orchestrator cần test
- Nếu truyền `agents` mà thiếu agent nào thì bước đó có `status: "error"` và `error: "AGENT_UNAVAILABLE"`, **không** rơi về mock. Khi không truyền `agents` thì dùng mock.
- Khi A2 hoặc A3 lỗi nhưng A4 vẫn chạy, kết quả `status: "ok"` kèm `degraded: true`. Khi cả hai đều tốt thì `degraded: false`.

## Ca test cần thêm
1. Lỗi `status: 429` ở lần đầu rồi thành công: retry đúng 1 lần, `attempts: 2`.
2. Lỗi `status: 503` hai lần liên tiếp: `attempts: 2`, bước `error`, kết quả `error` (không treo).
3. Agent ném `Error` không có `status`: không retry, `attempts: 1`, `error: "AGENT_ERROR"`.
4. Đầu ra sai hợp đồng: không retry, bước `error`.
5. A2 lỗi (hoặc A3 lỗi): A4 vẫn được gọi, kết quả `ok` với `degraded: true`. Cả A2 và A3 tốt: `degraded: false`.
6. A4 lỗi: A5 **không** được gọi (dùng bộ đếm số lần gọi).
7. A1 lỗi: A2, A3, A4, A5 **không** được gọi (assert bộ đếm bằng 0).
8. Thiếu agent khi có truyền `agents`: `AGENT_UNAVAILABLE`, không dùng mock.
9. Rò rỉ nội dung: cho một agent ném `new Error("CHUOI-NHAY-CAM-XYZ")`; assert chuỗi đó **không** có trong `JSON.stringify(result)`.

## Sửa assert yếu
- Test cũ số 9 (steps không chứa nội dung khám): thay bằng ca số 9 ở trên, hoặc làm cho nó thật sự có thể thất bại (agent echo lại input trong output, rồi assert `steps` không chứa chuỗi đó).
- Test cũ về trần tổng: agent phải lắng nghe `signal` và dừng khi bị hủy, để không để timer treo sau test.

## Nghiệm thu
`npm run lint`, `npm test`, `npm run build` đều đạt. Báo cáo cuối bằng tiếng Việt, ngắn: số ca đã thêm, kết quả lint/test/build, ca nào chưa kiểm chứng được.
