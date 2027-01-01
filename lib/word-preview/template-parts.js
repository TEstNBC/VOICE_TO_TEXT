// CHỈ CHẠY Ở SERVER: đọc file mẫu Word gốc Việt Y và tách các phần cần để vẽ tờ giấy trên màn hình.
// Mẫu chỉ có khung trống, không có thông tin bệnh nhân; kết quả giữ trong RAM, không ghi đĩa.

import path from "node:path";
import { readBadtTemplateFile } from "../word-export/badt-docx-builder.js";
import { readTemplateFile } from "../word-export/docx-builder.js";
import { readZipEntries } from "../word-export/ooxml-zip.js";
import { attr, findDeep, parseXml } from "./docx-xml.js";

const PT_TO_PX = 96 / 72;
const FIXED_ONE = 65536;
const MIME_TYPES = { png: "image/png", jpeg: "image/jpeg", jpg: "image/jpeg", gif: "image/gif" };

function readRels(files, name) {
  const root = parseXml(files.get(name)?.toString("utf8") ?? "").children.find((node) => node.name === "Relationships");
  return (root?.children ?? []).map((node) => ({
    id: attr(node, "Id"),
    kind: attr(node, "Type")?.split("/").pop(),
    target: attr(node, "Target"),
    isExternal: attr(node, "TargetMode") === "External",
  }));
}

function imageDataUrl(files, rel) {
  if (rel?.kind !== "image" || rel.isExternal) return null;
  const data = files.get(path.posix.join("word", rel.target));
  const mime = MIME_TYPES[rel.target.split(".").pop().toLowerCase()];
  return data && mime ? `data:${mime};base64,${data.toString("base64")}` : null;
}

// Hệ số dạng "19661f" của VML là số thực nhân 65536
function fixedPoint(value, fallback) {
  const number = parseFloat(value ?? "");
  if (!Number.isFinite(number)) return fallback;
  return value.endsWith("f") ? number / FIXED_ONE : number;
}

// Hình chìm ở header mặc định. Word làm nhạt bằng gain + blacklevel; trên nền trắng tương đương opacity = gain
function readWatermark(files, documentXml, documentRels) {
  const headerId = documentXml.match(/<w:headerReference w:type="default" r:id="([^"]+)"/)?.[1];
  const header = documentRels.find((rel) => rel.id === headerId)?.target;
  if (!header) return null;
  const shape = findDeep(parseXml(files.get(`word/${header}`)?.toString("utf8") ?? ""), "v:shape");
  const image = findDeep(shape, "v:imagedata");
  const src = imageDataUrl(files, readRels(files, `word/_rels/${header}.rels`).find((rel) => rel.id === attr(image, "r:id")));
  const css = attr(shape, "style") ?? "";
  const size = (name) => Math.round(parseFloat(css.match(new RegExp(`(?:^|;)${name}:([\\d.]+)pt`))?.[1] ?? "0") * PT_TO_PX * 100) / 100;
  const [width, height] = [size("width"), size("height")];
  if (!src || !width || !height) return null;
  const opacity = Math.round(Math.min(1, Math.max(0, fixedPoint(attr(image, "gain"), 1))) * 100) / 100;
  return { src, width, height, opacity };
}

export function extractTemplateParts(docxBuffer) {
  const files = new Map(readZipEntries(docxBuffer).map((entry) => [entry.name, entry.data]));
  const text = (name) => files.get(name)?.toString("utf8") ?? "";
  const documentXml = text("word/document.xml");
  const rels = readRels(files, "word/_rels/document.xml.rels");
  const images = {};
  const links = {};
  for (const rel of rels) {
    if (rel.kind === "hyperlink" && /^https?:\/\//i.test(rel.target)) links[rel.id] = rel.target;
    // Chỉ gửi ảnh mà document.xml thật sự dùng
    const src = documentXml.includes(`r:embed="${rel.id}"`) ? imageDataUrl(files, rel) : null;
    if (src) images[rel.id] = src;
  }
  return {
    documentXml,
    stylesXml: text("word/styles.xml"),
    numberingXml: text("word/numbering.xml"),
    images,
    links,
    watermark: readWatermark(files, documentXml, rels),
  };
}

let partsPromise = null;
let badtPartsPromise = null;

// Đọc mẫu một lần cho cả tiến trình; đọc lỗi thì bỏ cache để lần sau thử lại
export function getTemplateParts() {
  partsPromise ??= readTemplateFile()
    .then(extractTemplateParts)
    .catch((error) => {
      partsPromise = null;
      throw error;
    });
  return partsPromise;
}

// T132: đọc form BADT mới một lần cho cả tiến trình, cache tách riêng với form cũ
export function getBadtTemplateParts() {
  badtPartsPromise ??= readBadtTemplateFile()
    .then(extractTemplateParts)
    .catch((error) => {
      badtPartsPromise = null;
      throw error;
    });
  return badtPartsPromise;
}
