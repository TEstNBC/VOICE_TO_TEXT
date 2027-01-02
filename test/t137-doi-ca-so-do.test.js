import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SOURCES_GRID_PATH = path.resolve(CURRENT_DIR, "../components/doctor/sources-grid.js");

// Bỏ qua chuỗi nháy đơn/nháy kép có hỗ trợ ký tự thoát
function skipString(src, start) {
  const quote = src[start];
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === quote) return i + 1;
    i += 1;
  }
  return src.length;
}

// Bỏ qua template literal kể cả biểu thức ${...} bên trong
function skipTemplate(src, start) {
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === "\\") {
      i += 2;
      continue;
    }
    if (src[i] === "`") return i + 1;
    if (src[i] === "$" && src[i + 1] === "{") {
      i = skipBraced(src, i + 1);
      continue;
    }
    i += 1;
  }
  return src.length;
}

// Bỏ qua khối { ... } cân bằng ngoặc (dùng để bỏ qua prop như footer={...} và comment JSX)
function skipBraced(src, start) {
  let depth = 0;
  let i = start;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      i = skipString(src, i);
      continue;
    }
    if (ch === "`") {
      i = skipTemplate(src, i);
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i + 2);
      i = nl === -1 ? src.length : nl + 1;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end === -1 ? src.length : end + 2;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
    i += 1;
  }
  return src.length;
}

// Đọc một thẻ mở JSX và lấy biểu thức của prop key (nếu có) ở đúng cấp của thẻ đó
function parseOpeningTag(src, start) {
  let i = start + 1;
  const nameStart = i;
  while (i < src.length && /[A-Za-z0-9_$.-]/.test(src[i])) i += 1;
  const tagName = src.slice(nameStart, i);
  let keyExpr = null;

  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i])) i += 1;
    if (src.slice(i, i + 2) === "/>") {
      return { tagName, key: keyExpr, selfClosing: true, endIndex: i + 2 };
    }
    if (src[i] === ">") {
      return { tagName, key: keyExpr, selfClosing: false, endIndex: i + 1 };
    }
    if (src[i] === "{") {
      i = skipBraced(src, i);
      continue;
    }
    if (/[A-Za-z_$]/.test(src[i] ?? "")) {
      const attrStart = i;
      while (i < src.length && /[A-Za-z0-9_$-]/.test(src[i])) i += 1;
      const attrName = src.slice(attrStart, i);
      while (i < src.length && /\s/.test(src[i])) i += 1;
      if (src[i] === "=") {
        i += 1;
        while (i < src.length && /\s/.test(src[i])) i += 1;
        if (src[i] === "{") {
          const end = skipBraced(src, i);
          if (attrName === "key") {
            keyExpr = src.slice(i + 1, end - 1).trim();
          }
          i = end;
        } else if (src[i] === '"' || src[i] === "'") {
          const end = skipString(src, i);
          if (attrName === "key") {
            keyExpr = src.slice(i, end);
          }
          i = end;
        }
      }
      continue;
    }
    i += 1;
  }

  return { tagName, key: keyExpr, selfClosing: true, endIndex: src.length };
}

// Lấy danh sách các phần tử con TRỰC TIẾP của khung gốc trong return (...) của SourcesGrid
function extractDirectChildren(src) {
  const returnMatch = /return\s*\(\s*</.exec(src);
  assert.ok(returnMatch, "Không tìm thấy khung JSX trả về trong sources-grid.js");

  const rootOpenIndex = returnMatch.index + returnMatch[0].length - 1;
  const rootTag = parseOpeningTag(src, rootOpenIndex);
  assert.equal(rootTag.selfClosing, false, "Khung gốc của SourcesGrid phải là thẻ chứa con");

  const children = [];
  let depth = 0;
  let i = rootTag.endIndex;

  while (i < src.length) {
    if (src[i] === "{") {
      // Bỏ qua biểu thức hoặc comment JSX giữa các phần tử con
      i = skipBraced(src, i);
      continue;
    }
    if (src[i] === "<") {
      if (src.slice(i, i + 2) === "</") {
        const closeEnd = src.indexOf(">", i + 2);
        if (depth === 0) break;
        depth -= 1;
        i = closeEnd === -1 ? src.length : closeEnd + 1;
        continue;
      }
      if (src.slice(i, i + 2) === "<>") {
        depth += 1;
        i += 2;
        continue;
      }
      if (/[A-Za-z]/.test(src[i + 1] ?? "")) {
        const tag = parseOpeningTag(src, i);
        if (depth === 0) {
          children.push({ tagName: tag.tagName, key: tag.key });
        }
        if (!tag.selfClosing) depth += 1;
        i = tag.endIndex;
        continue;
      }
    }
    i += 1;
  }

  return children;
}

describe("T137 — đổi ca không giữ lại khối Số đo của ca cũ", () => {
  const source = readFileSync(SOURCES_GRID_PATH, "utf8");
  const directChildren = extractDirectChildren(source);
  const keyedChildren = directChildren.filter((child) => child.key !== null);

  it("các phần tử con trực tiếp trong khung SourcesGrid không có key trùng nhau", () => {
    // Đảm bảo chỉ xét phần tử con trực tiếp, không tính HandwritingNoteBar nằm trong prop footer
    assert.equal(
      directChildren.some((child) => child.tagName === "HandwritingNoteBar"),
      false,
      "Không được tính HandwritingNoteBar nằm trong footer"
    );
    assert.ok(keyedChildren.length >= 2, "Cần kiểm tra ít nhất 2 phần tử con trực tiếp có key");

    const seen = new Map();
    const duplicates = [];
    for (const child of keyedChildren) {
      if (seen.has(child.key)) {
        duplicates.push(`${child.key} (${seen.get(child.key)} và ${child.tagName})`);
      } else {
        seen.set(child.key, child.tagName);
      }
    }

    assert.deepEqual(
      duplicates,
      [],
      `Phát hiện key trùng nhau giữa các phần tử anh em trực tiếp: ${duplicates.join(", ")}`
    );
  });

  it("MeasuresPanel có key riêng chứa caseId và không trùng với TempSourceBar", () => {
    const measures = directChildren.find((child) => child.tagName === "MeasuresPanel");
    const tempBar = directChildren.find((child) => child.tagName === "TempSourceBar");

    assert.ok(measures?.key, "MeasuresPanel phải khai báo prop key");
    assert.match(
      measures.key,
      /\bcaseId\b/,
      "key của MeasuresPanel phải chứa caseId để đổi ca tạo lại khối mới"
    );
    assert.equal(tempBar?.key, "caseId", "TempSourceBar giữ nguyên key={caseId}");
    assert.notEqual(
      measures.key,
      tempBar.key,
      "key của MeasuresPanel phải khác key của TempSourceBar"
    );
  });
});
