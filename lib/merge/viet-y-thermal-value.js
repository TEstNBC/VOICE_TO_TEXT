// Đổi chữ đọc được ở một vùng nhiệt thành ô kết quả. "[35,9?]" giữ nguyên để bác sĩ xác nhận, không tính trong / ngoài chuẩn.

export function toThermal(raw, zone) {
  const uncertain = raw.startsWith("[");
  const value = Number(raw.replace(/[[\]?]/g, "").replace(",", "."));
  if (!Number.isFinite(value) || value < 25 || value > 45) return null;
  if (uncertain) return { value: null, display: raw, status: "uncertain" };
  return { value, display: `${raw}°C`, status: value < zone.min ? "low" : value > zone.max ? "high" : "normal" };
}
