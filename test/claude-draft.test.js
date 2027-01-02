// Kiểm thử nghiệp vụ và định dạng bản nháp HSBA từ Claude (T69): lọc an toàn, che PII, khung Việt Y, phân quyền, 400/409/503.
// Dùng kho lưu giả trong bộ nhớ, không chạm PostgreSQL thật khi chạy node --test.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { getCaseForUser } from "../lib/cases.js";
import { isDraftStructureBroken } from "../lib/auto-draft/draft-sync.js";
import { parseDraftForVietYTemplate } from "../lib/word-export/viet-y-draft-parser.js";
import { buildDraftSkeleton, sanitizeClaudeDraft } from "../lib/claude-draft/draft-format.js";
import { deleteClaudeDraft, loadClaudeDraft, markClaudeDraft, saveClaudeDraft } from "../lib/claude-draft/draft-service.js";

const DOCTOR1 = { id: "user_bacsi1_demo", role: "doctor" };
const ADMIN = { id: "user_admin_demo", role: "admin" };
const CA001 = getCaseForUser(DOCTOR1, "CA-001").body.case;

// Kho lưu giả trong bộ nhớ theo (userId, caseId) mô phỏng đúng hành vi draft-queries.js
function makeStore({ seedRow = null, failOn = "" } = {}) {
  const rows = new Map();
  const calls = [];
  let seq = 0;
  const key = (userId, caseId) => `${userId}|${caseId}`;
  if (seedRow) rows.set(key(seedRow.userId, seedRow.caseId), { ...seedRow });

  return {
    rows,
    calls,
    async upsertDraft({ userId, caseId, payload }) {
      calls.push("upsert");
      if (failOn === "upsert") throw new Error("db error");
      seq += 1;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 60_000);
      const id = `hd_mock_${seq}`;
      rows.set(key(userId, caseId), { id, userId, caseId, status: "cho_duyet", ...payload, createdAt: now, expiresAt });
      return { id, expiresAt };
    },
    async readDraft({ userId, caseId }) {
      calls.push("read");
      if (failOn === "read") throw new Error("db error");
      return rows.get(key(userId, caseId)) ?? null;
    },
    async updateStatus({ userId, caseId, id, status }) {
      calls.push("update");
      const row = rows.get(key(userId, caseId));
      if (!row || row.id !== id || new Date(row.expiresAt).getTime() <= Date.now()) return 0;
      row.status = status;
      return 1;
    },
    async deleteDraft({ userId, caseId, id }) {
      calls.push("delete");
      const row = rows.get(key(userId, caseId));
      if (!row || (id && row.id !== id)) return 0;
      rows.delete(key(userId, caseId));
      return 1;
    },
    async purgeExpiredDrafts() {
      calls.push("purge");
      if (failOn === "purge") throw new Error("db error");
      return 0;
    },
  };
}

describe("định dạng và lọc an toàn bản nháp Claude (draft-format)", () => {
  test("khung chuẩn qua sanitizeClaudeDraft giữ nguyên, removed rỗng và không gãy cấu trúc", () => {
    const skeleton = buildDraftSkeleton(CA001);
    const res = sanitizeClaudeDraft({ banNhap: skeleton, caseRecord: CA001 });
    assert.equal(res.ok, true);
    assert.equal(res.text, skeleton);
    assert.deepEqual(res.removed, []);
    assert.equal(isDraftStructureBroken(res.text), false);
  });

  test("khung có số đo áp huyết, nhiệt, PI đọc lại đúng qua parseDraftForVietYTemplate", () => {
    const draft = buildDraftSkeleton(CA001)
      .replace("Áp huyết: [chưa có trong nguồn]", "Áp huyết: T: 120/80 / P: 125/82 mmHg")
      .replace("Trán (36,50–36,90°C): [chưa có trong nguồn]", "Trán (36,50–36,90°C): 36,75°C | trong chuẩn")
      .replace("  Chưa ghi nhận bảng PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7).", "  Phổi (TAY >3,5–<9): PI(T): 5,2 | PI(P): 5,5");

    const res = sanitizeClaudeDraft({ banNhap: draft, caseRecord: CA001 });
    assert.equal(res.ok, true);
    const parsed = parseDraftForVietYTemplate(res.text.split("\n"));
    assert.ok(parsed.sec4a.some((line) => line.includes("120/80")));
    assert.equal(parsed.tempRows.find((r) => r.key === "head")?.tempRaw, "36,75°C");
    assert.equal(parsed.piRows.find((r) => r.key === "phoi")?.piLeft, "5,2");
    assert.equal(parsed.piRows.find((r) => r.key === "phoi")?.piRight, "5,5");
  });

  test("chặn 'Kê đơn: Paracetamol' cả dạng thường và fullwidth, gộp cảnh báo đúng mục và không lặp nội dung", async () => {
    const store = makeStore();
    const draft = buildDraftSkeleton(CA001).replace(
      "  [chưa có ý tóm tắt từ ghi âm/viết tay]",
      "- Ho khan 3 ngày [Nguồn: ghi âm]\n- Kê đơn: Paracetamol [Nguồn: ghi âm]\n- Ｋê đơn: Paracetamol [Nguồn: ghi âm]"
    );

    const saved = await saveClaudeDraft({ user: DOCTOR1, caseId: "CA-001", banNhap: draft, store });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.removed, [{ section: "Mục 2(a) · Nguyên nhân đến khám", count: 2 }]);

    const loaded = await loadClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store });
    assert.equal(loaded.body.draft.banNhap.includes("Paracetamol"), false);
    assert.ok(loaded.body.draft.canhBao.includes("Đã bỏ 2 dòng không an toàn ở Mục 2(a) · Nguyên nhân đến khám."));
    assert.equal(JSON.stringify(loaded.body.draft.canhBao).includes("Paracetamol"), false);
  });

  test("che SĐT giả ở cả 3 trường, giữ nguyên 10⁹/L và m², đổi nhãn xét nghiệm để Word giữ trong sec3Notes", async () => {
    const store = makeStore();
    const draft = buildDraftSkeleton(CA001)
      .replace("  [chưa có ý tóm tắt từ ghi âm/viết tay]", "- Liên hệ 0912345678, BMI 21,5 kg/m² [Nguồn: ghi âm]")
      .replace("  Chưa đính kèm phiếu xét nghiệm / thẻ máy phân tích.", "- WBC: 12,4 × 10⁹/L (Cao) [Nguồn: xét nghiệm]");

    const saved = await saveClaudeDraft({
      user: DOCTOR1, caseId: "CA-001", banNhap: draft,
      choChuaChac: ["Chữ mờ gần số 0912345678", "Gọi 0912–345–678"], canhBao: ["Gọi lại 0987654321 nếu cần"], store,
    });
    assert.equal(saved.status, 200);

    const loaded = await loadClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store });
    const d = loaded.body.draft;
    const checked = JSON.stringify([d.banNhap, d.choChuaChac, d.canhBao]);
    assert.equal(checked.includes("0912345678") || checked.includes("0987654321") || checked.includes("345"), false);
    assert.ok(d.banNhap.includes("10⁹/L") && d.banNhap.includes("m²"));
    assert.ok(d.banNhap.includes("[Nguồn: phiếu xét nghiệm, Claude đọc]"));
    assert.ok(parseDraftForVietYTemplate(d.banNhap.split("\n")).sec3Notes.some((l) => l.includes("WBC: 12,4 × 10⁹/L")));
  });
});

describe("nghiệp vụ bản nháp Claude (draft-service): đầu vào, phân quyền và trạng thái", () => {
  test("thiếu mục 5, sai mã ca, quá dài, mảng 51 mục đều trả 400 và không gọi store", async () => {
    const store = makeStore();
    const skeleton = buildDraftSkeleton(CA001);
    const missingSec5 = skeleton.replace(/5\/ NỘI NĂNG[\s\S]*?(?=6\/ ĐỊNH HƯỚNG)/, "");
    const wrongCase = skeleton.replace("Mã ca khám: CA-001", "Mã ca khám: CA-002");
    const tooLongClean = skeleton.replace("  [chưa có ý tóm tắt từ ghi âm/viết tay]", `- ${"a".repeat(11_100)} [Nguồn: ghi âm]`);
    const tooManyItems = Array.from({ length: 51 }, (_, i) => `Mục ${i}`);

    for (const payload of [
      { banNhap: "   " }, { banNhap: missingSec5 }, { banNhap: wrongCase }, { banNhap: tooLongClean },
      { banNhap: "x".repeat(60_001) }, { banNhap: skeleton, choChuaChac: tooManyItems }, { banNhap: skeleton, canhBao: tooManyItems },
    ]) {
      assert.equal((await saveClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store, ...payload })).status, 400);
    }
    assert.equal(store.calls.length, 0);
  });

  test("phân quyền: bacsi1 với CA-004 (403), admin (403), chưa đăng nhập (401), CA-999 (404) đều không gọi store", async () => {
    const store = makeStore();
    const skeleton = buildDraftSkeleton(CA001);
    for (const [user, caseId, status] of [[DOCTOR1, "CA-004", 403], [ADMIN, "CA-001", 403], [null, "CA-001", 401], [DOCTOR1, "CA-999", 404]]) {
      assert.equal((await saveClaudeDraft({ user, caseId, banNhap: skeleton, store })).status, status);
      assert.equal((await loadClaudeDraft({ user, caseId, store })).status, status);
      assert.equal((await markClaudeDraft({ user, caseId, id: "hd_1", status: "da_nhan", store })).status, status);
      assert.equal((await deleteClaudeDraft({ user, caseId, store })).status, status);
    }
    assert.equal(store.calls.length, 0);
  });

  test("hết hạn trả null; bản da_nhan vẫn trả ra; PATCH/DELETE sai id trả 409; DELETE không id khi rỗng trả 200", async () => {
    const expiredStore = makeStore({
      seedRow: {
        id: "hd_old", userId: DOCTOR1.id, caseId: "CA-001", status: "cho_duyet", banNhap: "x",
        choChuaChac: [], canhBao: [], createdAt: new Date(Date.now() - 5000), expiresAt: new Date(Date.now() - 1000),
      },
    });
    assert.deepEqual((await loadClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store: expiredStore })).body, { draft: null });

    const store = makeStore();
    await saveClaudeDraft({ user: DOCTOR1, caseId: "CA-001", banNhap: buildDraftSkeleton(CA001), store });
    const first = (await loadClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store })).body.draft;

    assert.equal((await markClaudeDraft({ user: DOCTOR1, caseId: "CA-001", id: first.id, status: "bo", store })).status, 400);
    assert.equal((await markClaudeDraft({ user: DOCTOR1, caseId: "CA-001", id: "hd_khac", status: "da_nhan", store })).status, 409);
    assert.equal((await markClaudeDraft({ user: DOCTOR1, caseId: "CA-001", id: first.id, status: "da_nhan", store })).status, 200);
    assert.equal((await loadClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store })).body.draft.status, "da_nhan");

    assert.equal((await deleteClaudeDraft({ user: DOCTOR1, caseId: "CA-001", id: "hd_khac", store })).status, 409);
    assert.equal((await deleteClaudeDraft({ user: DOCTOR1, caseId: "CA-001", id: first.id, store })).status, 200);
    assert.deepEqual((await deleteClaudeDraft({ user: DOCTOR1, caseId: "CA-001", store })).body, { deletedCount: 0 });
  });
});
