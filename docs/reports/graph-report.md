# Graph Report - VOICE_CHAT_AI  (2026-12-17)

## Corpus Check
- 153 files · ~70,890 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: .zip 2, .example 1, (none) 1)

## Summary
- 602 nodes · 1458 edges · 22 communities (19 shown, 3 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 29 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- API gộp hồ sơ & xuất Word
- Khu Admin (trang & API)
- OCR chữ viết tay & xét nghiệm
- Đăng nhập & thẻ ca khám
- API ca khám (cases)
- Luật & quy trình dự án (docs)
- Xuất Word & cờ xét nghiệm
- Soniox ghi âm giọng nói
- Bảng nhật ký truy cập
- Nguồn nhập liệu (ghi chú/chữ tay/XN)
- Cấu hình OCR
- Cấu hình & devDependencies
- Docker & Postgres
- Truy vấn quản trị người dùng
- Better Auth & DB
- Dependencies
- Script kiểm tra
- Phân tích số & khoảng tham chiếu
- npm scripts
- jsconfig
- Next config
- Proxy (middleware)

## God Nodes (most connected - your core abstractions)
1. `DoctorWorkspace()` - 27 edges
2. `getSessionUser()` - 23 edges
3. `react` - 19 edges
4. `next` - 18 edges
5. `checkOcrDoctorAuth()` - 17 edges
6. `getCaseForUser()` - 15 edges
7. `maskResidualPii()` - 13 edges
8. `openSonioxLiveSession()` - 13 edges
9. `AdminWorkspace()` - 12 edges
10. `getAdminOverviewForUser()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Công nghệ đã chốt (Next.js, Tailwind v4, Drizzle, Better Auth, Soniox)` --semantically_similar_to--> `Quyết định đã chốt (phương án B, VPS Việt Nam, Postgres, Soniox)`  [INFERRED] [semantically similar]
  AGENTS.md → docs/architecture/bao-mat-va-rui-ro.md
- `Quy tắc Git: nhánh riêng, PR vào main, không tự merge` --conceptually_related_to--> `Skill /giao-viec (vòng khép kín kế hoạch-code-test-soát)`  [INFERRED]
  AGENTS.md → .claude/skills/giao-viec/SKILL.md
- `AdminAccessDeniedView()` --calls--> `LogoutButton()`  [EXTRACTED]
  app/admin/page.js → components/auth/logout-button.js
- `AdminContent()` --calls--> `AdminWorkspace()`  [EXTRACTED]
  app/admin/page.js → components/admin/admin-workspace.js
- `AdminContent()` --calls--> `getSessionUser()`  [EXTRACTED]
  app/admin/page.js → lib/session.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Kiểm soát truy cập admin T8** — docs_ke_hoach_can_access_admin, docs_ke_hoach_admin_api, docs_ke_hoach_dto_whitelist, docs_ke_hoach_permission_matrix [EXTRACTED 1.00]
- **Vòng giao việc: planner, tester, reviewer** — claude_agents_planner_planner, claude_agents_tester_tester, claude_agents_reviewer_reviewer, claude_skills_giao_viec_skill_giao_viec [EXTRACTED 1.00]
- **Luật dự án cốt lõi** — agents_agents_rules, agents_tech_stack, agents_security_rules, agents_git_workflow [EXTRACTED 1.00]

## Communities (22 total, 3 thin omitted)

### Community 0 - "API gộp hồ sơ & xuất Word"
Cohesion: 0.08
Nodes (50): jsonNoStore(), NO_STORE_HEADERS, POST(), jsonNoStore(), NO_STORE_HEADERS, POST(), ALLOWED_SOURCE_SET, buildDemoMergedBullets() (+42 more)

### Community 1 - "Khu Admin (trang & API)"
Cohesion: 0.10
Nodes (42): AdminAccessDeniedView(), AdminContent(), AdminPage(), metadata, GET(), handleAdminMutation(), jsonNoStore(), PATCH() (+34 more)

### Community 2 - "OCR chữ viết tay & xét nghiệm"
Cohesion: 0.07
Nodes (43): useHandwritingOcr(), useLabOcr(), extractValidLabItemsFromText(), findMatchingBracketIndex(), normalizeLabEntries(), parseAiLabJson(), sanitizeLabField(), LAB_ALLOWED_MIME_TYPES (+35 more)

### Community 3 - "Đăng nhập & thẻ ca khám"
Cohesion: 0.09
Nodes (33): LoginPage(), CaseCard(), DoctorWorkspace(), abortEditingStreams(), blockIfSourceBusy(), handleMergeDraft(), handleSaveDraft(), handleSelectCase() (+25 more)

### Community 4 - "API ca khám (cases)"
Cohesion: 0.10
Nodes (29): GET(), GET(), NO_STORE_HEADERS, POST(), NO_STORE_HEADERS, POST(), beVietnamPro, metadata (+21 more)

### Community 5 - "Luật & quy trình dự án (docs)"
Cohesion: 0.07
Nodes (46): Luật chung cho mọi AI, Quy tắc Git: nhánh riêng, PR vào main, không tự merge, Cảnh báo Next.js có breaking changes, Bảo mật bắt buộc (dữ liệu giả, key server, không lưu âm thanh), Công nghệ đã chốt (Next.js, Tailwind v4, Drizzle, Better Auth, Soniox), Agent planner (lập kế hoạch, không sửa file), Agent reviewer (soát code độc lập), Agent tester (lint, test, build, đối chiếu tiêu chí) (+38 more)

### Community 6 - "Xuất Word & cờ xét nghiệm"
Cohesion: 0.10
Nodes (34): attachComputedLabFlags(), CLINIC_HEADER_TITLE, DOCUMENT_MAIN_TITLE, WORD_COLORS, WORD_EXPORT_DISCLAIMER, WORD_FONT_FAMILY, WORD_MAX_APPROVED_AT_LEN, WORD_MAX_DRAFT_LEN (+26 more)

### Community 7 - "Soniox ghi âm giọng nói"
Cohesion: 0.11
Nodes (32): POST(), useSonioxRecorder(), buildSonioxStartConfig(), SONIOX_FINISH_TIMEOUT_MS, SONIOX_RECORDER_TIMESLICE_MS, SONIOX_TEMP_KEY_TTL_SECONDS, SONIOX_TEMP_KEY_URL, SONIOX_WS_SUBPROTOCOL (+24 more)

### Community 8 - "Bảng nhật ký truy cập"
Cohesion: 0.09
Nodes (27): AccessLogPanel(), CATEGORY_LABELS, formatTime(), getDotClass(), LOG_FILTERS, AccountIdentity(), AccountRowActions(), AccountsPanel() (+19 more)

### Community 9 - "Nguồn nhập liệu (ghi chú/chữ tay/XN)"
Cohesion: 0.18
Nodes (13): DoctorNoteSource(), HandwritingSource(), LabSource(), SourcesGrid(), getRecordButtonMeta(), getRecorderSubtitle(), SpeechSource(), WAVE_BAR_INDICES (+5 more)

### Community 10 - "Cấu hình OCR"
Cohesion: 0.21
Nodes (17): DEFAULT_ANTHROPIC_OCR_MODEL, DEFAULT_FPT_OCR_URL, DEFAULT_GEMINI_OCR_MODEL, HANDWRITING_OCR_PROMPT, OCR_PROVIDERS, OCR_TIMEOUT_MS, recognizeWithClaude(), extractFptText() (+9 more)

### Community 11 - "Cấu hình & devDependencies"
Cohesion: 0.14
Nodes (16): eslintConfig, devDependencies, drizzle-kit@^0.31.11, eslint@^10, eslint-config-next@16.5.2, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, name (+8 more)

### Community 12 - "Docker & Postgres"
Cohesion: 0.11
Nodes (17): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, timeout, environment (+9 more)

### Community 13 - "Truy vấn quản trị người dùng"
Cohesion: 0.20
Nodes (8): insertManagedUser(), isUniqueViolation(), account, session, user, verification, drizzle-orm@^0.45.4, drizzle-orm

### Community 14 - "Better Auth & DB"
Cohesion: 0.27
Nodes (7): GET, POST, auth, db, pool, better-auth, DEMO_USERS

### Community 15 - "Dependencies"
Cohesion: 0.20
Nodes (10): dependencies, better-auth@^1.7.30, docx@^9.17.0, next@16.5.2, pg@^8.23.1, react@19.3.1, react-dom@19.3.1, docx (+2 more)

### Community 16 - "Script kiểm tra"
Cohesion: 0.22
Nodes (4): BO_QUA, input, moiNhat(), st

### Community 17 - "Phân tích số & khoảng tham chiếu"
Cohesion: 0.64
Nodes (5): parseLabNumber(), classifyLabValue(), normalizeUnit(), parseReferenceRange(), parseTailUnit()

### Community 18 - "npm scripts"
Cohesion: 0.25
Nodes (8): scripts, build, db:push, db:seed, dev, lint, start, test

## Knowledge Gaps
- **7 isolated node(s):** `Tối đa 3 vòng sửa`, `Cảnh báo Next.js có breaking changes`, `CLAUDE.md (nhập AGENTS.md)`, `Vận hành VPS (sao lưu, firewall, Docker Compose)`, `Bảng rủi ro và cách giảm` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 135 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Đăng nhập & thẻ ca khám` to `Khu Admin (trang & API)`, `OCR chữ viết tay & xét nghiệm`, `API ca khám (cases)`, `Soniox ghi âm giọng nói`, `Bảng nhật ký truy cập`, `Cấu hình & devDependencies`, `Dependencies`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **What connects `Tối đa 3 vòng sửa`, `Cảnh báo Next.js có breaking changes`, `CLAUDE.md (nhập AGENTS.md)` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `API gộp hồ sơ & xuất Word` be split into smaller, more focused modules?**
  _Cohesion score 0.075990675990676 - nodes in this community are weakly interconnected._
- **Why does `next` connect `API ca khám (cases)` to `API gộp hồ sơ & xuất Word`, `Khu Admin (trang & API)`, `Đăng nhập & thẻ ca khám`, `Soniox ghi âm giọng nói`, `Bảng nhật ký truy cập`, `Cấu hình & devDependencies`, `Dependencies`, `Proxy (middleware)`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Should `Khu Admin (trang & API)` be split into smaller, more focused modules?**
  _Cohesion score 0.09899749373433583 - nodes in this community are weakly interconnected._
- **Why does `DoctorWorkspace()` connect `Đăng nhập & thẻ ca khám` to `OCR chữ viết tay & xét nghiệm`, `API ca khám (cases)`, `Soniox ghi âm giọng nói`, `Bảng nhật ký truy cập`, `Nguồn nhập liệu (ghi chú/chữ tay/XN)`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `OCR chữ viết tay & xét nghiệm` be split into smaller, more focused modules?**
  _Cohesion score 0.07402597402597402 - nodes in this community are weakly interconnected._