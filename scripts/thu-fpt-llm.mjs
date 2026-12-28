// T106 bước 0: thử nhanh API FPT (chuẩn OpenAI Chat Completions) với 2 ảnh GIẢ trước khi viết code cho web.
// Người dùng tự chạy với key của mình; script KHÔNG in key, KHÔNG đọc .env, chỉ gửi ảnh giả trong tmp/thu-fpt/.
//
// Cách dùng (PowerShell):
//   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/tao-anh-gia-fpt.ps1
//   $env:FPT_LLM_API_KEY = "<key của bạn>"
//   node scripts/thu-fpt-llm.mjs                 # chỉ liệt kê model
//   $env:FPT_LLM_MODEL = "<tên model đọc ảnh>"
//   node scripts/thu-fpt-llm.mjs                 # thử đọc 2 ảnh giả
// Biến tuỳ chọn: FPT_LLM_URL (mặc định https://token-api.fpt.ai/v1).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HANDWRITING_OCR_PROMPT } from "../lib/ocr/ocr-prompt.js";
import { LAB_OCR_PROMPT } from "../lib/labs/constants.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = String(process.env.FPT_LLM_URL || "https://token-api.fpt.ai/v1").replace(/\/+$/, "");
const KEY = String(process.env.FPT_LLM_API_KEY || "").trim();
const MODEL = String(process.env.FPT_LLM_MODEL || "").trim();
const TIMEOUT_MS = 90_000;
const prompt = (value) => (Array.isArray(value) ? value.join("\n") : String(value));

// Mỗi ảnh giả kèm các ý phải đọc ra được để chấm điểm thô
const CASES = [
  {
    label: "Mục 2 – ảnh ghi chú viết tay",
    file: "tmp/thu-fpt/ghi-chu-gia.png",
    prompt: prompt(HANDWRITING_OCR_PROMPT),
    expect: ["CA-001", "ho khan", "sốt", "130/85", "78", "98", "36,7", "36,2", "tăng huyết áp", "amlodipin"],
  },
  {
    label: "Mục 3 – ảnh phiếu xét nghiệm",
    file: "tmp/thu-fpt/phieu-xn-gia.png",
    prompt: prompt(LAB_OCR_PROMPT),
    expect: ["glucose", "5,6", "wbc", "8,2", "hemoglobin", "128", "alt", "45", "creatinin", "88"],
  },
];

if (!BASE.startsWith("https://")) {
  console.error("FPT_LLM_URL phải bắt đầu bằng https://");
  process.exit(1);
}
if (!KEY) {
  console.error("Thiếu FPT_LLM_API_KEY. Đặt bằng: $env:FPT_LLM_API_KEY = \"<key>\" rồi chạy lại.");
  process.exit(1);
}

// Gọi API có timeout, không theo chuyển hướng (tránh lộ key sang máy khác)
async function call(method, urlPath, body) {
  const started = Date.now();
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* phản hồi không phải JSON */ }
  return { status: res.status, ms: Date.now() - started, json, text };
}

// In lỗi ngắn gọn, cắt bớt và che mọi chuỗi giống key
function showError(step, r) {
  const raw = (r.json?.error?.message || r.json?.message || r.text || "").slice(0, 300);
  console.log(`  ✖ ${step}: HTTP ${r.status} (${r.ms} ms) ${raw.split(KEY).join("[key]")}`);
}

function score(reply, expect) {
  const lower = reply.toLowerCase();
  const hit = expect.filter((word) => lower.includes(word.toLowerCase()));
  return { hit: hit.length, total: expect.length, miss: expect.filter((w) => !hit.includes(w)) };
}

console.log(`Máy chủ: ${BASE}`);
// Chỉ in hình dạng key (độ dài, ký tự lạ) để dò lỗi dán sai, không bao giờ in chính key
const odd = [];
if (/["'`]/.test(KEY)) odd.push("có dấu nháy");
if (/[<>]/.test(KEY)) odd.push("còn dấu < >");
if (/\s/.test(KEY)) odd.push("có dấu cách/xuống dòng ở giữa");
if (/[^\x21-\x7e]/.test(KEY)) odd.push("có ký tự ngoài ASCII");
console.log(`Key: dài ${KEY.length} ký tự${odd.length ? `, LỖI DÁN: ${odd.join(", ")}` : ", không thấy ký tự lạ"}`);
console.log("1) Danh sách model (GET /models)");
const models = await call("GET", "/models").catch((e) => ({ status: 0, ms: 0, text: e.message }));
if (models.status === 200 && Array.isArray(models.json?.data)) {
  for (const m of models.json.data) console.log(`  - ${m.id}`);
} else {
  showError("Không lấy được danh sách model", models);
}

if (!MODEL) {
  console.log("\nChưa đặt FPT_LLM_MODEL. Chọn 1 model đọc ảnh ở danh sách trên (tên thường có VL / vision), đặt");
  console.log("  $env:FPT_LLM_MODEL = \"<tên model>\"  rồi chạy lại để thử đọc 2 ảnh giả.");
  process.exit(0);
}

console.log(`\n2) Thử câu chữ ngắn với model ${MODEL}`);
const ping = await call("POST", "/chat/completions", {
  model: MODEL,
  max_tokens: 20,
  messages: [{ role: "user", content: "Trả lời đúng một từ: xin chào" }],
}).catch((e) => ({ status: 0, ms: 0, text: e.message }));
if (ping.status !== 200) {
  showError("Câu chữ ngắn lỗi", ping);
  process.exit(1);
}
console.log(`  ✔ HTTP 200 (${ping.ms} ms): ${String(ping.json?.choices?.[0]?.message?.content ?? "").slice(0, 80)}`);

console.log("\n3) Thử đọc 2 ảnh giả");
for (const c of CASES) {
  const file = path.join(ROOT, c.file);
  if (!fs.existsSync(file)) {
    console.log(`  ✖ ${c.label}: chưa có ${c.file}. Chạy scripts/tao-anh-gia-fpt.ps1 trước.`);
    continue;
  }
  const dataUrl = `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
  const r = await call("POST", "/chat/completions", {
    model: MODEL,
    max_tokens: 2000,
    temperature: 0,
    messages: [{ role: "user", content: [
      { type: "text", text: c.prompt },
      { type: "image_url", image_url: { url: dataUrl } },
    ] }],
  }).catch((e) => ({ status: 0, ms: 0, text: e.message }));
  console.log(`\n--- ${c.label} ---`);
  if (r.status !== 200) { showError("Đọc ảnh lỗi", r); continue; }
  const reply = String(r.json?.choices?.[0]?.message?.content ?? "");
  const s = score(reply, c.expect);
  const usage = r.json?.usage ? `token vào ${r.json.usage.prompt_tokens}, ra ${r.json.usage.completion_tokens}` : "không có số token";
  console.log(`  ✔ HTTP 200, ${r.ms} ms, ${usage}`);
  console.log(`  Đọc đúng ${s.hit}/${s.total} ý${s.miss.length ? `; thiếu: ${s.miss.join(", ")}` : ""}`);
  console.log("  Trả lời (ảnh giả, 1200 ký tự đầu):");
  console.log(reply.slice(0, 1200).split("\n").map((line) => `    ${line}`).join("\n"));
}
console.log("\nXong. Gửi lại kết quả này cho Claude (không gửi key).");
