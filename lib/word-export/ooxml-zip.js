// Đọc / ghi tệp ZIP (OOXML .docx) hoàn toàn trên RAM bằng node:zlib, không thêm thư viện, không ghi đĩa.
// Dùng để nạp mẫu Word gốc Việt Y một lần, giữ nguyên mọi thành phần tĩnh và chỉ thay word/document.xml.

import { deflateRawSync, inflateRawSync } from "node:zlib";

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const MAX_ENTRIES = 512;
const MAX_UNZIPPED_BYTES = 64 * 1024 * 1024;

// Bảng CRC32 chuẩn (đa thức 0xEDB88320) tính một lần
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const TOO_LARGE_MESSAGE = "ZIP giải nén vượt giới hạn cho phép.";

// Giải nén một thành phần deflate nhưng không bao giờ sinh quá maxBytes (chặn "zip bomb" khai man kích thước)
export function inflateBounded(raw, maxBytes) {
  try {
    return inflateRawSync(raw, { maxOutputLength: Math.max(1, maxBytes) });
  } catch (error) {
    if (error?.code === "ERR_BUFFER_TOO_LARGE" || error instanceof RangeError) throw new Error(TOO_LARGE_MESSAGE);
    throw error;
  }
}

// Đọc toàn bộ thành phần của ZIP thành mảng { name, data } theo đúng thứ tự gốc
// options.maxUnzippedBytes chỉ để test hạ ngưỡng; mặc định 64MB tổng dung lượng sau giải nén
export function readZipEntries(zipBuffer, { maxUnzippedBytes = MAX_UNZIPPED_BYTES } = {}) {
  const buf = Buffer.isBuffer(zipBuffer) ? zipBuffer : Buffer.from(zipBuffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("ZIP không hợp lệ: thiếu End of Central Directory.");

  const count = buf.readUInt16LE(eocd + 10);
  if (count > MAX_ENTRIES) throw new Error("ZIP có quá nhiều thành phần.");
  let pos = buf.readUInt32LE(eocd + 16);
  let totalBytes = 0;
  const entries = [];

  for (let i = 0; i < count; i += 1) {
    // Kiểm biên từng phần trước khi đọc để tệp ZIP hỏng/cụt trả lỗi rõ ràng thay vì RangeError
    if (pos < 0 || pos + 46 > buf.length) throw new Error("ZIP không hợp lệ: Central Directory vượt quá tệp.");
    if (buf.readUInt32LE(pos) !== CD_SIG) throw new Error("ZIP không hợp lệ: Central Directory sai chữ ký.");
    const method = buf.readUInt16LE(pos + 10);
    if (method !== 0 && method !== 8) throw new Error("ZIP không hợp lệ: phương thức nén không hỗ trợ.");
    const compSize = buf.readUInt32LE(pos + 20);
    const declaredSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const entryEnd = pos + 46 + nameLen + extraLen + commentLen;
    if (entryEnd > buf.length) throw new Error("ZIP không hợp lệ: tên/chú thích thành phần vượt quá tệp.");
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");

    if (localOffset + 30 > buf.length) throw new Error("ZIP không hợp lệ: Local header vượt quá tệp.");
    if (buf.readUInt32LE(localOffset) !== LOCAL_SIG) throw new Error("ZIP không hợp lệ: Local header sai chữ ký.");
    const dataStart = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
    if (dataStart > buf.length || compSize > buf.length - dataStart) {
      throw new Error("ZIP không hợp lệ: dữ liệu thành phần vượt quá tệp.");
    }
    const raw = buf.subarray(dataStart, dataStart + compSize);
    // Kiểm kích thước khai báo trước khi giải nén; khi giải nén vẫn chặn cứng theo phần dung lượng còn lại
    const remaining = maxUnzippedBytes - totalBytes;
    if (declaredSize > remaining || (method === 0 && raw.length > remaining)) throw new Error(TOO_LARGE_MESSAGE);
    const data = method === 0 ? Buffer.from(raw) : inflateBounded(raw, remaining);
    totalBytes += data.length;
    if (totalBytes > maxUnzippedBytes) throw new Error(TOO_LARGE_MESSAGE);

    entries.push({ name, data });
    pos = entryEnd;
  }
  return entries;
}

// Đóng gói mảng { name, data } thành Buffer ZIP (method 8 deflate, tên UTF-8)
export function writeZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const body = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const packed = deflateRawSync(body);
    const crc = crc32(body);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(LOCAL_SIG, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(body.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    localParts.push(local, nameBuf, packed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(CD_SIG, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(body.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += 30 + nameBuf.length + packed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(EOCD_SIG, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralBuf, eocd]);
}
