// T114/T116: phân tích câu trả lời của AI, chịu lỗi: lấy khối JSON đầu tiên cân ngoặc; hỏng thì coi cả chữ là ban_nhap.

// Tìm các khối {...} cân ngoặc (bỏ qua ngoặc trong chuỗi) theo thứ tự xuất hiện
function* balancedObjects(text) {
  for (let start = text.indexOf("{"); start >= 0; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i += 1) {
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') inString = true;
      else if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          yield text.slice(start, i + 1);
          break;
        }
      }
    }
  }
}

const asStringList = (value) =>
  Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim()) : [];

// Trả { banNhap, choChuaChac, canhBao } hoặc null khi không có bản nháp nào dùng được
export function parseDraftReply(text) {
  const raw = typeof text === "string" ? text.trim() : "";
  if (!raw) return null;
  for (const block of balancedObjects(raw)) {
    try {
      const data = JSON.parse(block);
      if (data && typeof data === "object" && !Array.isArray(data)) {
        const banNhap = typeof data.ban_nhap === "string" ? data.ban_nhap : "";
        if (!banNhap.trim()) return null;
        return { banNhap, choChuaChac: asStringList(data.cho_chua_chac), canhBao: asStringList(data.canh_bao) };
      }
    } catch {
      // khối này không phải JSON hợp lệ: thử khối kế tiếp, cuối cùng coi cả chữ là ban_nhap
    }
  }
  return { banNhap: raw, choChuaChac: [], canhBao: [] };
}
