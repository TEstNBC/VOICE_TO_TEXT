// Kiểm thử hồi quy T69 vòng 3 (reviewer vòng 2 trả lại): bộ chặn dùng chung giữ như main,
// bộ lọc riêng nháp Claude chặn lách thuốc/chẩn đoán, chữ Hy Lạp mã xét nghiệm, controller xoá cả ca, script dọn và tài liệu.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { containsUnauthorisedDiagnosisOrRx } from "../lib/merge/pii-and-rx-guard.js";
import { sanitizeAndValidateMergedBullets } from "../lib/merge/bullet-sanitizer.js";
import { filterSingleLine, hasMixedCyrillicOrGreek } from "../lib/claude-draft/draft-line-filter.js";
import { createClaudeDraftController } from "../lib/claude-draft/draft-controller.js";
import { main as purgeMain } from "../scripts/xoa-nguon-tam.mjs";

const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const DRAFT = { id: "d1", status: "moi", banNhap: "x", expiresAt: new Date(Date.now() + 3600e3).toISOString() };

describe("T69 vòng 3 — mục 1: bộ chặn dùng chung giữ đúng hành vi của main", () => {
  test("containsUnauthorisedDiagnosisOrRx không chặn tiền sử, tiền sử gia đình, dị ứng, thói quen", () => {
    const keep = [
      "Bệnh nhân bị tăng huyết áp 5 năm nay", "Mẹ bị đái tháo đường", "Dị ứng thuốc: penicillin",
      "Hút thuốc: 1 gói/ngày", "Điều trị: chưa", "Tôi bị rối loạn tiền đình mấy năm", "Bệnh: không rõ",
      "Bố bị tăng huyết áp", "Gợi ý: nghỉ ngơi",
    ];
    for (const line of keep) assert.equal(containsUnauthorisedDiagnosisOrRx(line), false, `Bộ chung chặn nhầm: ${line}`);
  });

  test("sanitizeAndValidateMergedBullets (AI gộp) giữ đủ 4 dòng nguồn ghi âm như main", () => {
    const raw = "Bệnh nhân bị tăng huyết áp 5 năm nay. Mẹ bị đái tháo đường. Dị ứng thuốc: penicillin. Đau đầu 3 ngày.";
    const lines = ["Bệnh nhân bị tăng huyết áp 5 năm nay", "Mẹ bị đái tháo đường", "Dị ứng thuốc: penicillin", "Đau đầu 3 ngày"];
    const aiText = lines.map((l) => `- ${l} [Nguồn: ghi âm]`).join("\n");
    const res = sanitizeAndValidateMergedBullets({ aiText, activeSources: new Set(["ghi âm"]), rawCombinedInput: raw });
    assert.equal(res.bulletCount, 4);
    for (const l of lines) assert.ok(res.draft.includes(l), `AI gộp làm mất dòng: ${l}`);
  });
});

describe("T69 vòng 3 — mục 1, 2, 3: bộ lọc riêng của nháp Claude", () => {
  test("bỏ thuốc kèm liều/tần suất và cụm chẩn đoán lách bộ lọc", () => {
    const blocked = [
      "Amlodipin ngày 2 lần", "Amlodipin sáng 1 lần", "Amlodipin 2 lần/ngày", "Amlodipine5mg", "Insulin 10 đơn vị",
      "Insulin 10 U", "Có thể viêm phổi", "Khả năng viêm phổi", "Nghĩ tới viêm phổi", "Phù hợp với viêm phổi",
      "Hướng tới tăng huyết áp", "Ấn tượng: viêm phổi", "Diagnosis: pneumonia", "Impression: pneumonia",
      "Assessment: pneumonia", "Bệnh nhân bị tăng huyết áp độ 2", "Bệnh: tăng huyết áp độ 2", "Thuốc: Amlodipin",
      "Rx amoxicillin", "Amlοdipin 5mg",
    ];
    for (const line of blocked) assert.equal(filterSingleLine(`- ${line} [Nguồn: ghi âm]`, "sec2a"), null, `Phải bỏ: ${line}`);
  });

  test("giữ số đo, xét nghiệm, lời kể, tiền sử và dị ứng", () => {
    const kept = [
      "Glucose: 7,2 mmol/L", "WBC 12,4 × 10⁹/L", "Hb 13,5 g/dL", "ALT 40 U/L", "Creatinin 80 µmol/L", "HBA1C 6,5%",
      "Áp huyết: T: 128/82 / P: 126/80 mmHg", "BN kể đau đầu 3 ngày, sốt nhẹ về chiều", "Trán (36,50–36,90°C): 36,7",
      "Phổi (TAY >3,5–<9): PI(T): 4,2 | PI(P): 4,5", "Uống nước 2 lít/ngày", "Ngủ 6 tiếng mỗi tối",
      "γGT 80 U/L", "αFP 5 ng/mL",
    ];
    for (const line of kept) assert.notEqual(filterSingleLine(`  ${line}`, "sec3"), null, `Phải giữ: ${line}`);
    for (const block of ["sec2a", "sec4fg"]) {
      for (const line of ["Tiền sử tăng huyết áp 5 năm", "Dị ứng thuốc: penicillin", "Mẹ bị đái tháo đường"]) {
        assert.notEqual(filterSingleLine(`- ${line} [Nguồn: ghi âm]`, block), null, `Phải giữ ở ${block}: ${line}`);
      }
    }
  });

  test("chữ Hy Lạp đầu mã xét nghiệm hợp lệ, chữ Hy Lạp giữa từ vẫn bị chặn", () => {
    assert.equal(hasMixedCyrillicOrGreek("γGT 80 U/L"), false);
    assert.equal(hasMixedCyrillicOrGreek("αFP 5 ng/mL"), false);
    assert.equal(hasMixedCyrillicOrGreek("Aml\u03BFdipin"), true);
    assert.equal(hasMixedCyrillicOrGreek("\u0394x: viêm phổi"), true);
  });
});

describe("T69 vòng 3 — mục 4, 5, 6: controller, script dọn, tài liệu", () => {
  test("đã gài cờ xoá cả ca thì vẫn xoá dù component đã gỡ", async () => {
    const calls = [];
    const ctrl = createClaudeDraftController({
      fetchImpl: async (url, init = {}) => {
        const method = init.method || "GET";
        calls.push(`${method} ${init.body || ""}`);
        if (method === "GET") return jsonRes(200, { draft: DRAFT });
        await new Promise((r) => setTimeout(r, 10));
        return jsonRes(200, { ok: true });
      },
    });
    await ctrl.loadCase("CA-001");
    const p = ctrl.discard("CA-001");
    ctrl.remove("CA-001");
    ctrl.setMounted(false);
    await p;
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(calls.filter((c) => c.startsWith("DELETE")).length, 2);
  });

  test("lỗi Bỏ không ghi đè thông báo chưa xoá được khi duyệt", async () => {
    let step = 0;
    const ctrl = createClaudeDraftController({
      fetchImpl: async (url, init = {}) => {
        if ((init.method || "GET") === "GET") return jsonRes(200, { draft: DRAFT });
        step += 1;
        return jsonRes(500, { error: step === 1 ? "LỖI DUYỆT" : "LỖI BỎ" });
      },
    });
    await ctrl.loadCase("CA-001");
    await ctrl.remove("CA-001");
    await ctrl.discard("CA-001");
    const st = ctrl.getState("CA-001");
    assert.equal(step, 2);
    assert.equal(st.needsRemove, true);
    assert.equal(st.errorMessage, "LỖI DUYỆT");
  });

  test("script dọn: lỗi nạp module in gọn, trả 1; đã mở pool thì luôn đóng", async () => {
    const errs = [];
    const code = await purgeMain({
      env: { DATABASE_URL: "postgres://mock" },
      loadModules: async () => { throw new Error("sql secret stack"); },
      error: (m) => errs.push(m),
    });
    assert.equal(code, 1);
    assert.equal(errs.length, 1);
    assert.equal(errs[0].includes("secret"), false);

    let ended = 0;
    const code2 = await purgeMain({
      env: { DATABASE_URL: "postgres://mock" },
      loadModules: async () => [
        { pool: { end: async () => { ended += 1; } } },
        { purgeExpired: async () => 1 },
        { purgeExpiredDrafts: async () => { throw new Error("x"); } },
      ],
      error: () => {},
    });
    assert.equal(code2, 1);
    assert.equal(ended, 1);
    assert.equal(await purgeMain({ env: {}, error: () => {} }), 1);
  });

  test("tài liệu ghi rõ Claude không ghi liều/tần suất, kể cả thuốc ở tiền sử; tệp mới < 200 dòng", () => {
    const doc = readFileSync(new URL("../docs/02-ky-thuat/dinh-dang-nhap-claude.md", import.meta.url), "utf8");
    assert.match(doc, /Claude KHÔNG ghi liều hay tần suất/);
    assert.match(doc, /kể cả thuốc bệnh nhân đang dùng ở tiền sử/);
    for (const rel of ["lib/claude-draft/claude-rx-patterns.js", "lib/claude-draft/draft-line-filter.js", "test/claude-draft-vong-3.test.js"]) {
      const count = readFileSync(new URL(`../${rel}`, import.meta.url), "utf8").split(/\r?\n/).length;
      assert.ok(count < 200, `Quá 200 dòng (${count}): ${rel}`);
    }
  });
});
