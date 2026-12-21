# Phương án: hệ thống agent nhiều model chạy phía sau giao diện Trợ lý bác sĩ

> Trạng thái: **BẢN NHÁP ĐỀ XUẤT, chưa triển khai.** Chờ bạn duyệt các điểm ở mục 7 trước khi viết code.
> Viết cho: người phát triển dự án (người mới với AI/agent).

## 1. Vấn đề và mục tiêu

- Hiện giao diện (mục 01 ghi âm, 02 chữ viết tay, 03 xét nghiệm, 04 gộp bản nháp, 05 duyệt & tải Word) là **lớp vỏ**: mỗi khối gọi một API riêng, và phần gộp gọi thẳng một model.
- Mục tiêu: đưa phần **lõi xử lý** vào một **chuỗi agent phía server**. Mỗi agent làm một việc nhỏ, dùng model phù hợp; kết quả cuối được trả về đúng các khối giao diện hiện có.
- Giao diện **không đổi** về hành vi: bác sĩ vẫn sửa, duyệt và tải Word như T27. Chỉ đổi nguồn dữ liệu phía sau.

## 2. Ràng buộc bắt buộc (từ AGENTS.md)

| Ràng buộc | Hệ quả với thiết kế |
| --- | --- |
| Tháng đầu 15/12/2026 – 14/1/2027: **không lưu ca khám vào DB** (trừ ghi chú chữ viết tay bác sĩ tự bấm lưu) | Hôm nay là 21/12/2026: **nội dung ca, lời khám, bản nháp, kết quả agent đều chỉ ở RAM**. Bảng DB chỉ được lưu **metadata vận hành** (xem ERD), không có văn bản y khoa. |
| Không lưu file âm thanh, ảnh, PDF gốc | Agent nhận dữ liệu qua bộ nhớ, không ghi tệp tạm. |
| Không log nội dung khám | Log chỉ ghi mã lỗi, thời lượng, số token, tên bước. |
| Khóa API chỉ ở server (`.env`) | Mọi model gọi từ server, trình duyệt không bao giờ cầm khóa model. |
| Bác sĩ chỉ xem ca của mình (1 hàm dùng chung, có test) | Mọi lệnh chạy agent đi qua `getCaseForUser` trước khi làm gì. |
| Không tự chẩn đoán, không tự kê đơn | Agent không được tạo chẩn đoán/liều; có bước guard kiểm tra lại (đã có `pii-and-rx-guard.js`). |
| Không thêm thư viện nếu chưa hỏi | Dùng `fetch` tới API hiện có; không kéo framework agent bên ngoài. |

## 3. Kiến trúc đề xuất

```mermaid
flowchart LR
  subgraph UI["Giao diện (đã có, giữ nguyên)"]
    A1[01 Ghi âm] --> O
    A2[02 Chữ viết tay] --> O
    A3[03 Xét nghiệm] --> O
    O[Nút Gộp]
  end

  O -->|POST /api/agent-runs| R[Route handler]
  R --> G{getCaseForUser<br/>+ kiểm tra vai trò}
  G -->|không đủ quyền| X[403/404]
  G -->|OK| Q[Orchestrator<br/>điều phối bước]

  Q --> S1[Agent 1<br/>Làm sạch lời khám<br/>Claude]
  Q --> S2[Agent 2<br/>Đọc phiếu xét nghiệm<br/>Gemini]
  Q --> S3[Agent 3<br/>Đọc chữ viết tay<br/>Gemini]
  S1 --> M[Agent 4<br/>Gộp bản nháp<br/>Claude]
  S2 --> M
  S3 --> M
  M --> V[Agent 5<br/>Soát an toàn<br/>PII + kê đơn<br/>code thuần + Claude]
  V --> OUT[Bản nháp + cảnh báo]
  OUT -->|JSON trả về| UI
```

### 3.1 Nguyên tắc
- **Orchestrator là code thường**, không phải model: quyết định thứ tự, song song, thử lại, dừng khi lỗi.
- **Mỗi agent có hợp đồng JSON vào/ra**, không truyền lịch sử hội thoại giữa các agent. Việc làm được bằng code (regex PII, BMI, xếp hạng xét nghiệm) thì dùng code.
- **Agent soát an toàn (A5) luôn chạy cuối**, kể cả khi bước trước lỗi.

### 3.2 Phân việc theo model (đề xuất, để bạn chỉnh)

| Agent | Việc | Model đề xuất | Lý do |
| --- | --- | --- | --- |
| A1 Làm sạch lời khám | Tách lời khám thành các ý, bỏ lặp, giữ `[Nguồn: ghi âm]` | Claude (Sonnet) | Tiếng Việt tốt, giữ nguyên nội dung |
| A2 Đọc xét nghiệm | Tách bảng chỉ số từ văn bản OCR | Gemini | Đã dùng cho OCR trong T25 |
| A3 Đọc chữ viết tay | Đọc ảnh chữ viết tay, đánh dấu `[... ?]` | Gemini (vision) | Đã dùng trong T25 |
| A4 Gộp bản nháp | Ghép các phần vào mục 1–6 Việt Y | Claude (Opus cho chất lượng) | Bước quan trọng nhất |
| A5 Soát an toàn | Regex PII + kiểm tra chẩn đoán/kê đơn | Code + Claude (kiểm chéo) | Chốt chặn cuối |

Bản chất: model nào cũng chỉ là **tham số trong cấu hình**, đổi được mà không sửa code điều phối.

## 4. ERD (dữ liệu vận hành, không chứa nội dung khám)

Chỉ các bảng dưới đây được **lưu DB** và chỉ khi bạn duyệt. Nội dung ca, lời khám, bản nháp nằm trong RAM theo mục 2.

```mermaid
erDiagram
  USER ||--o{ AGENT_RUN : "khởi chạy"
  AGENT_RUN ||--|{ AGENT_STEP : "gồm các bước"
  MODEL_PROFILE ||--o{ AGENT_STEP : "dùng model"
  PROMPT_VERSION ||--o{ AGENT_STEP : "dùng prompt"
  AGENT_RUN ||--o| REVIEW_DECISION : "bác sĩ duyệt"
  USER ||--o{ REVIEW_DECISION : "ký duyệt"

  USER {
    text id PK
    text role "doctor | admin"
  }
  AGENT_RUN {
    uuid id PK
    text case_ref "mã ca giả, ví dụ CA-001"
    text user_id FK
    text status "queued | running | done | failed | blocked"
    int total_ms
    timestamp started_at
    timestamp finished_at
    text error_code "mã lỗi, không có nội dung"
  }
  AGENT_STEP {
    uuid id PK
    uuid run_id FK
    text step_name "A1..A5"
    text status "ok | failed | skipped"
    text model_id FK
    int input_tokens
    int output_tokens
    int duration_ms
    text prompt_version_id FK
  }
  MODEL_PROFILE {
    text model_id PK "ví dụ claude-sonnet-5-5"
    text provider "claude | gemini"
    text role "A1 | A2 | A3 | A4 | A5"
    bool enabled
  }
  PROMPT_VERSION {
    text id PK "ví dụ a4-merge-v3"
    text sha256 "hash nội dung prompt"
    timestamp created_at
  }
  REVIEW_DECISION {
    uuid id PK
    uuid run_id FK
    text user_id FK
    text decision "approved | returned"
    timestamp decided_at
  }
```

Ghi chú: không có cột văn bản y khoa; `prompt_version` chỉ lưu hash; `CASE` không phải bảng (vẫn trong RAM đến 14/1/2027). Nếu sau tháng đầu muốn lưu bản nháp, cần thêm `DRAFT_VERSION` và đủ thủ tục mục 2.

## 5. Quy trình chạy (từ bấm nút đến màn hình)

```mermaid
sequenceDiagram
  autonumber
  participant B as Bác sĩ (trình duyệt)
  participant API as /api/agent-runs
  participant AUTH as getCaseForUser
  participant ORC as Orchestrator
  participant AG as Agents (A1..A5)
  participant DB as DB (metadata)

  B->>API: Bấm "Gộp" (caseId + dữ liệu đã có trên RAM)
  API->>AUTH: Kiểm tra quyền bác sĩ với ca
  alt không đủ quyền
    AUTH-->>API: 403/404
    API-->>B: Từ chối (không chạy gì)
  else đủ quyền
    API->>DB: INSERT agent_run (status=queued)
    API->>ORC: start(run, input)
    par A2 + A3 song song
      ORC->>AG: A2 đọc xét nghiệm
      ORC->>AG: A3 đọc chữ viết tay
    end
    ORC->>AG: A1 làm sạch lời khám
    ORC->>AG: A4 gộp bản nháp (cần A1..A3)
    ORC->>AG: A5 soát an toàn (luôn chạy)
    ORC->>DB: UPDATE agent_step / agent_run (status, ms, token)
    ORC-->>API: { draft, warnings, steps }
    API-->>B: Hiển thị bản nháp trên Tờ mẫu Word (T27)
    B->>B: Sửa, bấm Duyệt
    B->>API: Duyệt (run_id)
    API->>DB: INSERT review_decision
  end
```

Trạng thái một lần chạy: `queued → running → done | blocked | failed`. `blocked` khi A5 phát hiện lỗi nghiêm trọng; bác sĩ sửa đầu vào rồi chạy lại.

### 5.2 Xử lý lỗi
- Mỗi agent có **timeout**, thử lại 1 lần khi lỗi tạm thời (429, 5xx), không thử lại khi lỗi xác thực.
- A2/A3 lỗi thì A4 vẫn chạy kèm **cảnh báo** "thiếu nguồn X". A5 lỗi thì **không** trả bản nháp.
- Trình duyệt chỉ nhận mã lỗi chung, không nhận thông báo thô từ model.

## 6. Các bước thực hiện (mỗi bước một nhánh, một PR, có test)

1. **Hợp đồng dữ liệu** JSON vào/ra cho từng agent (`lib/agents/contracts.js`).
2. **Orchestrator với model giả** chạy được A1→A5: thứ tự, song song, timeout.
3. **Agent thật từng cái**, bắt đầu từ A4 (đang làm trong `merge-service.js`), so kết quả với đường cũ.
4. **Bảng `agent_run`, `agent_step`** (chỉ metadata) + migration Drizzle.
5. **Nối giao diện:** nút Gộp gọi `/api/agent-runs`, giữ nguyên Tờ mẫu Word.
6. **Giám sát** cho quản trị: thời lượng, token, tỉ lệ lỗi theo agent.

## 7. Quyết định đã chốt (21/12/2026)

1. **Lưu metadata agent** (`agent_run`, `agent_step`): có. **Không lưu nội dung khám** để Claude tự học: không hợp lệ trong tháng đầu (xem mục 2). Nếu sau này muốn học từ ca thật, cần đề xuất riêng có thời hạn tự xóa và duyệt pháp lý.
2. **Model:** Claude cho cả A1, A4, A5. A2, A3 dùng Claude trước; Gemini là dự phòng OCR, đổi bằng `model_profile`.
3. **Gemini:** gọi API trực tiếp từ server. Không dùng `agy` làm đường chạy.
4. **A2 và A3:** chạy song song.
5. **Giới hạn:** tổng 60 giây mỗi lần chạy. Token ra tối đa: A1 2.048, A2/A3 8.192, A4 4.096, A5 1.024. Timeout từng bước: A1 15 giây, A2/A3 30 giây, A4 20 giây, A5 10 giây. Chạy tuần tự thì tổng timeout từng bước là 75 giây, nên orchestrator phải áp trần chung 60 giây (`GLOBAL_RUN_BUDGET_MS`). Nếu hay timeout thì nâng trần lên 90 giây.
6. **Chạy lại:** bản đầu chỉ có **"chạy lại cả chuỗi"**. Chạy lại từng bước làm sau, khi có dữ liệu bước nào hay lỗi.

## 8. Rủi ro

| Rủi ro | Giảm thiểu |
| --- | --- |
| Model bịa thông tin lâm sàng | Chỉ cho phép agent ghép từ nguồn có nhãn; A5 kiểm lại; bác sĩ duyệt bắt buộc |
| Chi phí tăng khi nhiều agent | Ngân sách token mỗi lần; chỉ chạy lại bước lỗi; bảng `agent_step` để theo dõi |
| Chậm khi chuỗi dài | Song song A2/A3; timeout; hiển thị tiến độ từng bước |
| Lộ dữ liệu qua log | Chỉ log mã lỗi và số liệu; có test quét log như T26 |
| Model ngừng hoặc đổi ID | `model_profile.enabled`, đổi model không cần sửa code |
