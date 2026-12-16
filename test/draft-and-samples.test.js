import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_CASES } from "../lib/sample-cases.js";
import { buildMergedDraft, formatLabFlagLabel } from "../lib/draft-merger.js";

describe("SAMPLE_CASES", () => {
  test("không chứa trường tên bệnh nhân hay tên mẫu Trần Thị Mai", () => {
    const serialized = JSON.stringify(SAMPLE_CASES);
    assert.equal(serialized.includes("Trần Thị Mai"), false);

    for (const item of SAMPLE_CASES) {
      assert.equal("name" in item, false);
      assert.equal("patientName" in item, false);
      assert.equal("fullName" in item, false);
    }
  });

  test("mọi ca đều có đủ metadata lượt khám và 4 nguồn sampleSources hợp lệ", () => {
    assert.equal(SAMPLE_CASES.length, 5);

    for (const item of SAMPLE_CASES) {
      assert.match(item.recordCode, /^HS-2026-010[1-5]$/);
      assert.ok(typeof item.room === "string" && item.room.length > 0);
      assert.ok(item.visitType === "Khám mới" || item.visitType === "Tái khám");
      assert.match(item.visitTime, /^\d{2}:\d{2}$/);

      const sources = item.sampleSources;
      assert.ok(sources && typeof sources === "object");
      assert.ok(typeof sources.speech === "string" && sources.speech.trim().length > 0);
      assert.ok(
        typeof sources.handwriting === "string" &&
          sources.handwriting.trim().length > 0
      );
      assert.ok(
        typeof sources.doctorNote === "string" &&
          sources.doctorNote.trim().length > 0
      );

      assert.ok(Array.isArray(sources.labs) && sources.labs.length >= 3);
      const flags = new Set(sources.labs.map((lab) => lab.flag));
      assert.equal(flags.has("high"), true);
      assert.equal(flags.has("low"), true);
      assert.equal(flags.has("normal"), true);

      for (const lab of sources.labs) {
        assert.ok(typeof lab.name === "string" && lab.name.trim().length > 0);
        assert.ok(typeof lab.value === "string" && lab.value.trim().length > 0);
        assert.ok(typeof lab.unit === "string" && lab.unit.trim().length > 0);
        assert.ok(
          typeof lab.reference === "string" && lab.reference.trim().length > 0
        );
      }
    }
  });
});

describe("draft-merger (formatLabFlagLabel & buildMergedDraft)", () => {
  test("formatLabFlagLabel chuyển đổi đúng nhãn Cao, Thấp, Bình thường và Không so được", () => {
    assert.equal(formatLabFlagLabel("high"), "Cao");
    assert.equal(formatLabFlagLabel("low"), "Thấp");
    assert.equal(formatLabFlagLabel("normal"), "Bình thường");
    assert.equal(formatLabFlagLabel("unknown"), "Không so được");
    assert.equal(formatLabFlagLabel(undefined), "Không so được");
  });

  test("buildMergedDraft trả về chuỗi rỗng khi cả 4 nguồn đều trống", () => {
    assert.equal(
      buildMergedDraft({
        speechText: "",
        handwritingText: "",
        labItems: [],
        doctorNote: "",
      }),
      ""
    );
    assert.equal(buildMergedDraft(), "");
  });

  test("buildMergedDraft trả về chuỗi rỗng khi các nguồn chỉ chứa khoảng trắng", () => {
    assert.equal(
      buildMergedDraft({
        speechText: "   \n  ",
        handwritingText: "\t ",
        labItems: [],
        doctorNote: "  ",
      }),
      ""
    );
  });

  test("buildMergedDraft chỉ có 1 nguồn sẽ chỉ ghép đúng nguồn đó kèm nhãn [Nguồn: ...]", () => {
    const result = buildMergedDraft({
      speechText: "Ho khan 3 ngày, không sốt.",
      handwritingText: "",
      labItems: [],
      doctorNote: "",
    });

    assert.ok(
      result.includes("LỜI TRAO ĐỔI [Nguồn: ghi âm phiên khám · cần đối chiếu]")
    );
    assert.ok(result.includes("Ho khan 3 ngày, không sốt."));
    assert.equal(result.includes("GHI CHÚ VIẾT TAY"), false);
    assert.equal(result.includes("PHIẾU XÉT NGHIỆM"), false);
    assert.equal(result.includes("GHI CHÚ BÁC SĨ"), false);
  });

  test("buildMergedDraft đủ 4 nguồn ghép đúng thứ tự, đúng nhãn nguồn và mức độ xét nghiệm", () => {
    const sample = SAMPLE_CASES[0].sampleSources;
    const result = buildMergedDraft({
      speechText: sample.speech,
      handwritingText: sample.handwriting,
      labItems: sample.labs,
      doctorNote: sample.doctorNote,
    });

    const speechIndex = result.indexOf(
      "LỜI TRAO ĐỔI [Nguồn: ghi âm phiên khám · cần đối chiếu]"
    );
    const handwritingIndex = result.indexOf(
      "GHI CHÚ VIẾT TAY [Nguồn: ảnh ghi chú viết tay · OCR cần xác nhận]"
    );
    const labIndex = result.indexOf(
      "PHIẾU XÉT NGHIỆM [Nguồn: phiếu xét nghiệm · cần đối chiếu phiếu gốc]"
    );
    const doctorIndex = result.indexOf("GHI CHÚ BÁC SĨ [Nguồn: bác sĩ nhập]");

    assert.ok(speechIndex >= 0);
    assert.ok(handwritingIndex > speechIndex);
    assert.ok(labIndex > handwritingIndex);
    assert.ok(doctorIndex > labIndex);

    assert.ok(
      result.includes("- Bạch cầu (WBC): 11,2 G/L (tham chiếu 4,0–10,0) — Cao")
    );
    assert.ok(
      result.includes("- Hemoglobin (HGB): 126 g/L (tham chiếu 130–170) — Thấp")
    );
    assert.ok(
      result.includes(
        "- Glucose lúc đói: 5,3 mmol/L (tham chiếu 3,9–6,4) — Bình thường"
      )
    );
  });

  test("buildMergedDraft không tự sinh câu chẩn đoán hay đề xuất thuốc và giữ đúng nhãn Không so được", () => {
    const result = buildMergedDraft({
      speechText: "Mỏi khớp gối khi lên cầu thang.",
      handwritingText: "Không sưng nóng.",
      labItems: [
        {
          name: "Acid Uric",
          value: "465",
          unit: "µmol/L",
          reference: "200–420",
          flag: "high",
        },
        {
          name: "Định tính mẫu",
          value: "<0,5",
          unit: "mg/L",
          reference: "<5,0",
          flag: "unknown",
        },
      ],
      doctorNote: "Theo dõi thêm khi tái khám.",
    });

    assert.ok(
      result.includes("- Định tính mẫu: <0,5 mg/L (tham chiếu <5,0) — Không so được")
    );
    const lower = result.toLowerCase();
    assert.equal(lower.includes("chẩn đoán"), false);
    assert.equal(lower.includes("kê đơn"), false);
    assert.equal(lower.includes("toa thuốc"), false);
    assert.equal(lower.includes("đề xuất thuốc"), false);
  });
});
