// Kiểm thử trực tiếp 3 hàm dựng mục bản nháp Bệnh án Việt Y: buildSection1Lines, buildSection3Lines, buildSection4Lines.
// Chỉ dùng dữ liệu giả (CA-001...), không tên bệnh nhân thật, không gọi mạng hay DB.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSection1Lines,
  buildSection3Lines,
  buildSection4Lines,
} from "../lib/merge/viet-y-draft-sections.js";

// Tạo dữ liệu khung tối thiểu cho Mục 4/ để ghi đè từng nhánh trong test
function makeSection4Data(overrides = {}) {
  const btOverrides = overrides.boTuChuan ?? {};
  return {
    boTuChuan: {
      bpLeft: "", bpRight: "", bpGeneral: "",
      hrLeft: "", hrRight: "", hrGeneral: "",
      spo2: "", phUrine: "", phSaliva: "",
      glucose: null, glucoseExtra: [],
      thermals: { forehead: null, palm: null, sole: null },
      piMeridians: [],
      ...btOverrides,
    },
    riskPriority: overrides.riskPriority ?? { text: "" },
    references: overrides.references ?? [],
  };
}

describe("buildSection1Lines", () => {
  test("đủ trường, đúng thứ tự dòng và chèn Ngày khám khi có examDate", () => {
    const lines = buildSection1Lines(
      { id: "CA-001", recordCode: "HS-01", visitType: "Tái khám", room: "P.102", visitTime: "08:30", department: "Nội tổng hợp", gender: "Nam", age: 42 },
      { birthYear: "1984", heightDisplay: "1,70 m", weightDisplay: "65 kg", bmi: "22,5" },
      "29/12/2026"
    );
    assert.deepEqual(lines, [
      "1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)",
      "  Mã ca khám: CA-001 | Mã hồ sơ: HS-01",
      "  Phiên khám: Tái khám · P.102 · 08:30 · Chuyên khoa: Nội tổng hợp",
      "  Ngày khám: 29/12/2026",
      "  Giới tính: Nam | Tuổi: 42 tuổi | Năm sinh: 1984",
      "  Chiều cao: 1,70 m | Cân nặng: 65 kg | BMI: 22,5 kg/m²",
    ]);
  });

  test("thiếu trường, rỗng, tuổi không hợp lệ (NaN/chuỗi), không có examDate", () => {
    const lines = buildSection1Lines({ age: "42", gender: "   " }, {}, "");
    assert.deepEqual(lines, [
      "1/ THÔNG TIN CÁ NHÂN (MÃ CA ẨN DANH)",
      "  Mã ca khám: [chưa có trong nguồn] | Mã hồ sơ: [chưa có trong nguồn]",
      "  Phiên khám: Khám · — · — · Chuyên khoa: —",
      "  Giới tính: [chưa có trong nguồn] | Tuổi: [chưa có trong nguồn] | Năm sinh: [chưa có trong nguồn]",
      "  Chiều cao: [chưa có trong nguồn] | Cân nặng: [chưa có trong nguồn] | BMI: [chưa có trong nguồn]",
    ]);
    // Tuổi 0 là số hữu hạn nên hiển thị "0 tuổi"; NaN/Infinity rơi về mặc định
    assert.match(buildSection1Lines({ age: 0 }, {}, "")[3], /Tuổi: 0 tuổi/);
    assert.match(buildSection1Lines({ age: Number.NaN }, {}, "")[3], /Tuổi: \[chưa có trong nguồn\]/);
  });

  test("che PII sót trong trường ca khám và giữ nguyên ký tự lạ không phải PII", () => {
    const lines = buildSection1Lines(
      { id: "CA-009", recordCode: "HS#9<>&", room: "P.0912345678", department: "Nội/Đông-Tây ★" },
      {},
      ""
    );
    assert.equal(lines[1], "  Mã ca khám: CA-009 | Mã hồ sơ: HS#9<>&");
    assert.doesNotMatch(lines[2], /0912345678/);
    assert.match(lines[2], /Chuyên khoa: Nội\/Đông-Tây ★/);
  });
});

describe("buildSection3Lines", () => {
  test("rỗng hoặc sai kiểu: dùng fallbackLabBullets nếu có, ngược lại trả câu chưa đính kèm", () => {
    assert.deepEqual(buildSection3Lines([], []), [
      "3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & THẺ MÁY PHÂN TÍCH",
      "  Chưa đính kèm phiếu xét nghiệm / thẻ máy phân tích.",
    ]);
    // Mục thiếu name hoặc value bị lọc bỏ -> rơi về nhánh fallback
    const withFallback = buildSection3Lines([{ name: "WBC", value: "" }, null], ["  - Ghi nhận từ phiếu cũ"]);
    assert.deepEqual(withFallback, [
      "3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & THẺ MÁY PHÂN TÍCH",
      "  - Ghi nhận từ phiếu cũ",
    ]);
    assert.equal(buildSection3Lines(null, []).length, 2);
  });

  test("xếp nhóm lệch mạnh lên đầu, đủ thống kê cao/thấp/sát biên/không so được/bình thường", () => {
    const labs = [
      { name: "ALT", value: "25", unit: "U/L", reference: "0-40" }, // bình thường
      { name: "Hb", value: "10", unit: "g/dL", reference: "12-16" }, // thấp, lệch 50%
      { name: "WBC", value: "20", unit: "G/L", reference: "4-10" }, // cao, lệch 167%
      { name: "Glucose", value: "5.9", unit: "mmol/L", reference: "3.9-6.0" }, // sát biên
      { name: "CRP", value: "âm tính", unit: "", reference: "" }, // không so được
    ];
    const lines = buildSection3Lines(labs, []);
    assert.equal(lines[0], "3/ HIỆN TRẠNG TỪ XÉT NGHIỆM & THẺ MÁY PHÂN TÍCH");
    assert.equal(
      lines[1],
      "  Tổng quan: 5 chỉ số (2 bất thường (1 cao, 1 thấp), 1 sát biên, 1 không so được, 1 bình thường) | Mức lệch cao nhất: 167%; xếp nhóm lệch mạnh nhất lên đầu."
    );
    // Thứ tự ưu tiên: WBC (lệch 167%) -> Hb (lệch 50%) -> Glucose (sát biên) -> CRP (không so được) -> ALT (bình thường)
    const names = lines.slice(2).map((l) => l.match(/^- ([^:]+):/)?.[1]);
    assert.deepEqual(names, ["WBC", "Hb", "Glucose", "CRP", "ALT"]);
  });

  test("thêm dòng lưu ý thẻ máy phân tích khi >= 5 chỉ số và ít nhất một nửa không có đơn vị", () => {
    const labs = [
      { name: "Mục A", value: "10", unit: "", reference: "5-15" },
      { name: "Mục B", value: "10", unit: "", reference: "5-15" },
      { name: "Mục C", value: "10", unit: "", reference: "5-15" },
      { name: "Mục D", value: "10", unit: "mg/L", reference: "5-15" },
      { name: "Mục E", value: "10", unit: "mg/L", reference: "5-15" },
    ];
    const lines = buildSection3Lines(labs, []);
    assert.equal(lines[1], "  Tổng quan: 5 chỉ số (0 bất thường, 5 bình thường); xếp nhóm lệch mạnh nhất lên đầu.");
    assert.equal(
      lines[2],
      "  Lưu ý thẻ máy phân tích: nhiều chỉ số không có đơn vị; chỉ dùng sàng lọc tham khảo đối chiếu."
    );
    assert.equal(lines.length, 8);
  });
});

describe("buildSection4Lines", () => {
  test("dữ liệu rỗng: đủ thứ tự 4a..4g với giá trị mặc định và thông báo chưa có PI 8 kinh", () => {
    const lines = buildSection4Lines(makeSection4Data(), []);
    assert.equal(lines[0], "4/ TỔNG HỢP HIỆN TRẠNG SỨC KHỎE (BỘ TỨ CHUẨN VIỆT Y)");
    assert.match(lines[1], /^\(a\) Áp huyết – Nhịp tim – SpO2\n  Áp huyết: \[chưa có trong nguồn\] \| Nhịp tim: \[chưa có trong nguồn\] \| SpO2: \[chưa có trong nguồn\]\n  YBS kết luận: \[BS điền\]$/);
    assert.match(lines[2], /^\(b\) pH nước tiểu & pH nước bọt\n  pH nước tiểu: \[chưa có trong nguồn\] \| pH nước bọt: \[chưa có trong nguồn\]/);
    assert.match(lines[3], /^\(c\) Glucose huyết\n  Glucose huyết: \[chưa có trong nguồn\]/);
    assert.equal(lines[4], "(d) Nhiệt lưu chuẩn 3 vùng");
    assert.equal(lines[5], "  Trán (36,50–36,90°C): [chưa có trong nguồn]");
    assert.equal(lines[6], "  Lòng bàn tay (36,00–36,40°C): [chưa có trong nguồn]");
    assert.equal(lines[7], "  Lòng bàn chân (35,70–36,00°C): [chưa có trong nguồn]");
    assert.equal(lines[8], "(e) Lưu lượng thẩm thấu máu nuôi tế bào PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7)");
    assert.equal(lines[9], "  Chưa ghi nhận bảng PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7).");
    assert.equal(lines[10], "(f) Tiêm chủng / F0\n  [BS điền khi thăm khám]");
    assert.equal(lines[11], "(g) Tiền sử, ưu tiên cắt nguy cơ & ghi chú bác sĩ");
    assert.equal(lines[12], "  [chưa có trong nguồn]");
  });

  test("đủ trường 4a–4g: T/P, glucose mg/dL sau ăn, nhiệt lưu đủ trạng thái, tham chiếu, PI 8 kinh và ưu tiên cắt nguy cơ", () => {
    const data = makeSection4Data({
      boTuChuan: {
        bpLeft: "120/80", bpRight: "", hrGeneral: "76", spo2: "98%",
        phUrine: "6,5", phSaliva: "7,0",
        glucose: { value: "145", unit: "mg/dL", context: "sau ăn 2h", isPostprandial: true },
        glucoseExtra: [{ value: "5,4", unit: "mmol/L", label: "đói" }],
        thermals: {
          forehead: { display: "36,70°C", status: "normal" },
          palm: { display: "35,80°C", status: "low", note: "lạnh tay" },
          sole: { display: "[36,2?]", status: "uncertain" },
        },
        piMeridians: [
          {
            key: "phoi",
            left: { display: "2,1", status: "low" },
            right: { display: "9,5", status: "high" },
            prLeft: "72", prRight: "", irregularWave: "nhiễu nhẹ",
          },
          { key: "mat", left: { status: "empty" }, right: { display: "[4?]", status: "uncertain" } },
        ],
      },
      riskPriority: { text: "Theo dõi đường huyết đói" },
      references: [
        { kind: "bp", side: "T", value: "130/85", unit: "mmHg" },
        { kind: "forehead", side: "", value: "36,6", unit: "oC" },
        { kind: "temp", side: "", value: "37,0", unit: "C" },
      ],
    });
    const lines = buildSection4Lines(data, ["  - Ghi chú bác sĩ [Nguồn: bác sĩ]"]);
    assert.match(lines[1], /Áp huyết: T: 120\/80 \/ P: \[chưa có\] mmHg \| Nhịp tim: 76 l\/p \| SpO2: 98%/);
    assert.match(lines[1], /Tham chiếu ghi trong nguồn \(để so sánh, không phải số đo\): Áp huyết T 130\/85 mmHg/);
    assert.match(lines[3], /145 mg\/dL \(sau ăn 2h\); 5,4 mmol\/L \(đói\) \(mg\/dL, chưa quy đổi\) — Cảnh báo: đo sau ăn/);
    // Nhiệt lưu: Trán trong chuẩn + dòng tham chiếu Trán ngay dưới; Lòng bàn tay ngoài chuẩn (< min) + note; Lòng bàn chân uncertain; temp sau sole
    assert.equal(lines[5], "  Trán (36,50–36,90°C): 36,70°C | trong chuẩn");
    assert.equal(lines[6], "  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): Trán 36,6°C");
    assert.equal(lines[7], "  Lòng bàn tay (36,00–36,40°C): 35,80°C | ngoài chuẩn (< min) (lạnh tay)");
    assert.equal(lines[8], "  Lòng bàn chân (35,70–36,00°C): [36,2?]");
    assert.equal(lines[9], "  Tham chiếu ghi trong nguồn (để so sánh, không phải số đo): Nhiệt độ 37,0°C");
    // PI luôn đủ 8 dòng đúng thứ tự kinh: Phổi đầu, Mật cuối, kinh thiếu ghi [chưa có trong nguồn]
    const piStart = lines.indexOf("(e) Lưu lượng thẩm thấu máu nuôi tế bào PI 8 kinh (Tay >3,5–<9 | Chân >2,5–<7)") + 1;
    const piBlock = lines.slice(piStart, piStart + 8);
    assert.equal(piBlock[0], "  Phổi (Tay >3,5–<9): PI(T): 2,1 [ngoài chuẩn < min] | PI(P): 9,5 [ngoài chuẩn > max] | PR(T): 72 | PR(P): (trống) | Sóng: nhiễu nhẹ");
    assert.equal(piBlock[1], "  Tâm bào (Tay >3,5–<9): [chưa có trong nguồn]");
    assert.equal(piBlock[7], "  Mật (Chân >2,5–<7): PI(T): (trống) | PI(P): [4?]");
    // Mục 4(g): bullet bác sĩ đứng trước ưu tiên cắt nguy cơ
    assert.deepEqual(lines.slice(-3), [
      "(g) Tiền sử, ưu tiên cắt nguy cơ & ghi chú bác sĩ",
      "  - Ghi chú bác sĩ [Nguồn: bác sĩ]",
      "  Ưu tiên cắt nguy cơ: Theo dõi đường huyết đói",
    ]);
  });
});
