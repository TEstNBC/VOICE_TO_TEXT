// Đồ dùng chung cho test MCP (T71): user giả, kho tạm giả, kho bản nháp giả, bộ ghi nhật ký giả. Không DB, không mạng.

export const DOCTOR1 = { id: "user_bacsi1_demo", role: "doctor" };
export const ADMIN = { id: "user_admin_demo", role: "admin" };
export const ALL_SCOPES = ["hsba:doc", "hsba:ghi-nhap"];
export const LOG_KEYS = ["caseRef", "durationMs", "status", "tool", "userId"];

const future = () => new Date(Date.now() + 60 * 60 * 1000);

// Kho tạm giả: rows = [{ userId, caseId, kind, seq, mime, bytes }]
export function makeTempStore(rows = []) {
  const pick = (userId, caseId, kind) =>
    rows
      .filter((row) => row.userId === userId && row.caseId === caseId && (!kind || row.kind === kind))
      .map((row) => ({ ...row, byteSize: row.bytes.byteLength, expiresAt: row.expiresAt ?? future() }));
  return {
    async purgeExpired() {
      return 0;
    },
    async listSources({ userId, caseId }) {
      return pick(userId, caseId).map((row) => ({ kind: row.kind, seq: row.seq, mime: row.mime, byteSize: row.byteSize, expiresAt: row.expiresAt }));
    },
    async readSources({ userId, caseId, kind }) {
      return pick(userId, caseId, kind);
    },
  };
}

// Kho bản nháp giả ghi nhớ payload đã lưu
export function makeDraftStore() {
  const saved = [];
  return {
    saved,
    async upsertDraft({ userId, caseId, payload }) {
      saved.push({ userId, caseId, payload });
      return { id: `hd_mock_${saved.length}`, expiresAt: future() };
    },
  };
}

// deps đủ cho callToolDirect; logs gom mọi dòng mcp_call
export function makeDeps({ tempRows = [], checkRate } = {}) {
  const logs = [];
  return {
    logs,
    deps: {
      tempStore: makeTempStore(tempRows),
      draftStore: makeDraftStore(),
      logCall: async (entry) => logs.push(entry),
      checkRate: checkRate ?? (() => ({ ok: true })),
    },
  };
}

export const bytesOf = (text) => new TextEncoder().encode(text);
export const textOf = (result) => result.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
