// Hàm thuần ghép dữ liệu từ 4 nguồn thành bản nháp hồ sơ có gắn nhãn nguồn để bác sĩ kiểm tra.
// Hệ thống chỉ sắp xếp chữ, không chẩn đoán hay đề xuất toa thuốc.

// Chuyển mã cờ chỉ số xét nghiệm sang nhãn tiếng Việt dễ đọc (mặc định "Không so được" nếu thiếu/unknown)
export function formatLabFlagLabel(flag) {
  if (flag === "high") {
    return "Cao";
  }
  if (flag === "low") {
    return "Thấp";
  }
  if (flag === "normal") {
    return "Bình thường";
  }
  return "Không so được";
}

// Chuẩn hóa chuỗi văn bản an toàn, cắt khoảng trắng thừa ở hai đầu
function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

// Ghép các nguồn dữ liệu đã thu thập thành bản nháp có gắn rõ nhãn nguồn; không tự chẩn đoán hay kê thuốc
export function buildMergedDraft(input) {
  const {
    speechText = "",
    handwritingText = "",
    labItems = [],
    doctorNote = "",
  } = input ?? {};

  const sections = [];

  const cleanSpeech = normalizeText(speechText);
  if (cleanSpeech) {
    sections.push(
      `LỜI TRAO ĐỔI [Nguồn: ghi âm phiên khám · cần đối chiếu]\n${cleanSpeech}`
    );
  }

  const cleanHandwriting = normalizeText(handwritingText);
  if (cleanHandwriting) {
    sections.push(
      `GHI CHÚ VIẾT TAY [Nguồn: ảnh ghi chú viết tay · OCR cần xác nhận]\n${cleanHandwriting}`
    );
  }

  const validLabs = Array.isArray(labItems)
    ? labItems.filter(
        (item) =>
          item &&
          typeof item === "object" &&
          normalizeText(item.name) &&
          normalizeText(item.value)
      )
    : [];

  if (validLabs.length > 0) {
    const labLines = validLabs.map((item) => {
      const valueWithUnit = [normalizeText(item.value), normalizeText(item.unit)]
        .filter(Boolean)
        .join(" ");
      const reference = normalizeText(item.reference) || "chưa rõ";
      const flagLabel = formatLabFlagLabel(item.flag);
      return `- ${normalizeText(item.name)}: ${valueWithUnit} (tham chiếu ${reference}) — ${flagLabel}`;
    });

    sections.push(
      `PHIẾU XÉT NGHIỆM [Nguồn: phiếu xét nghiệm · cần đối chiếu phiếu gốc]\n${labLines.join("\n")}`
    );
  }

  const cleanDoctorNote = normalizeText(doctorNote);
  if (cleanDoctorNote) {
    sections.push(
      `GHI CHÚ BÁC SĨ [Nguồn: bác sĩ nhập]\n${cleanDoctorNote}`
    );
  }

  if (sections.length === 0) {
    return "";
  }

  return sections.join("\n\n──────────────────\n\n");
}
