"use client";

// Các bảng trực quan mô phỏng Tờ Mẫu Word Phòng khám Việt Y (Tiêu đề, Mục 1, Top 10 Mục 3, Nhiệt 4d, PI 4e, Phụ lục A/B).
// Bọc overflow-x-auto cho mọi bảng để hiển thị gọn trên màn hình 360px không tràn ngang.

import { partitionAndSortLabItems, splitLabSystemAndName } from "@/lib/labs/lab-priority";

// Trả về class tô màu ô bảng: hồng đỏ nếu ngoài ngưỡng, vàng kem nếu trống hoặc chưa chắc
function getCellTone(isOut, val) {
  if (isOut) return "bg-rose-100 text-rose-900 font-bold";
  const text = String(val ?? "");
  return text === "[trống]" || /(?:\?|không\s+rõ|chưa\s+có)/i.test(text) ? "bg-amber-100 text-amber-900 font-medium" : "text-slate-800";
}

// Khung quốc hiệu và chú thích màu sắc đầu Tờ Mẫu Word Phòng khám Việt Y
export function WordHeaderBanner({ currentCase }) {
  return (
    <header className="border-b-2 border-blue-900 pb-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-blue-900">CÔNG TY CỔ PHẦN ĐẦU TƯ VIỆT Y — PHÒNG KHÁM VIỆT Y</p>
          <p className="mt-0.5 text-[10px] text-slate-600">Số 61 đường Phạm Thị Tánh, Phường Chánh Hưng, TP. Hồ Chí Minh · phongkhamviety.com</p>
        </div>
        {currentCase?.id ? <span className="rounded border border-blue-300 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-900">Mã ca: {currentCase.id}</span> : null}
      </div>
      <h4 className="mt-2 text-center text-sm font-extrabold uppercase tracking-wide text-red-700 sm:text-base">BỆNH ÁN VÀ HƯỚNG DẪN ĐIỀU TRỊ</h4>
      <p className="mt-2 rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-900">
        Khung xanh = AI điền nháp (BS bấm vào sửa trực tiếp) · Nền vàng = chữ chưa chắc / chờ BS điền · Ô hồng = chỉ số ngoài chuẩn
      </p>
    </header>
  );
}

// Bảng 1/ Thông tin cá nhân ẩn danh đúng bố cục mẫu Word Việt Y
export function WordPersonalInfoTable({ currentCase, metrics }) {
  const rows = [
    ["Ngày khám", metrics?.examDateText || "Theo phiên khám", "Mã ca & Hồ sơ", `${currentCase?.id || "—"} · ${currentCase?.recordCode || "—"}`],
    ["Giới tính", currentCase?.gender || "—", "Năm sinh / Tuổi", `${metrics?.birthYearText || "—"} · ${currentCase?.age ? `${currentCase.age} tuổi` : "—"}`],
    ["Thể trọng & BMI", `${metrics?.weightText || "—"} · BMI: ${metrics?.bmiText || "—"}`, "Chiều cao", metrics?.heightText || "—"],
  ];
  return (
    <div className="overflow-x-auto rounded border border-slate-300">
      <table className="w-full min-w-[460px] border-collapse text-[11px]">
        <tbody>
          {rows.map(([l1, v1, l2, v2]) => (
            <tr key={l1} className="border-b border-slate-200 last:border-b-0">
              <th className="w-[18%] bg-slate-100 px-2 py-1.5 text-left font-semibold text-slate-700">{l1}</th>
              <td className="w-[32%] px-2 py-1.5 text-slate-900">{v1}</td>
              <th className="w-[18%] border-l border-slate-200 bg-slate-100 px-2 py-1.5 text-left font-semibold text-slate-700">{l2}</th>
              <td className="w-[32%] px-2 py-1.5 text-slate-900">{v2}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Bảng 4(d) Nhiệt Lưu chuẩn 3 hàng và Bảng 4(e) PI 8 kinh × 5 cột với ô hồng ngoài ngưỡng & ô vàng trống
export function WordThermalAndPiTables({ tempRows = [], piRows = [], tempReferenceLines = [] }) {
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-[11px] font-bold text-blue-900">(d) Bảng Nhiệt Lưu chuẩn 3 vùng</p>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[480px] border-collapse text-[11px]">
            <thead><tr className="border-b border-slate-300 bg-slate-100 text-left text-slate-700"><th className="px-2 py-1.5">Vùng đo</th><th className="px-2 py-1.5">Chuẩn bình thường</th><th className="px-2 py-1.5">Kết quả đo</th><th className="px-2 py-1.5">YBS nhận xét</th></tr></thead>
            <tbody>
              {tempRows.map((row) => (
                <tr key={row.key} className="border-b border-slate-200 last:border-b-0">
                  <td className="px-2 py-1.5 font-medium text-slate-800">{row.label}</td>
                  <td className="px-2 py-1.5 text-slate-600">{row.normalText}</td>
                  <td className={`px-2 py-1.5 ${getCellTone(row.outOfRange, row.tempRaw)}`}>{row.tempRaw}</td>
                  <td className="px-2 py-1.5 text-slate-700">{row.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Nằm ngoài vùng cuộn ngang của bảng để chữ tự xuống dòng ở màn hình 360px */}
        {tempReferenceLines.length > 0 ? (
          <div className="mt-1 break-words rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700">
            {tempReferenceLines.map((line, idx) => <p key={idx}>{line}</p>)}
          </div>
        ) : null}
      </div>

      <div>
        <p className="mb-1 text-[11px] font-bold text-blue-900">(e) Bảng Lưu lượng thẩm thấu máu nuôi tế bào PI (8 kinh × 5 cột)</p>
        <div className="overflow-x-auto rounded border border-slate-300">
          <table className="w-full min-w-[520px] border-collapse text-[11px]">
            <thead><tr className="border-b border-slate-300 bg-slate-100 text-left text-slate-700"><th className="px-2 py-1.5">Kinh (Ngưỡng)</th><th className="px-2 py-1.5">PI (T)</th><th className="px-2 py-1.5">PI (P)</th><th className="px-2 py-1.5">PR (T)</th><th className="px-2 py-1.5">PR (P)</th><th className="px-2 py-1.5">Sóng</th></tr></thead>
            <tbody>
              {piRows.map((row) => (
                <tr key={row.key} className="border-b border-slate-200 last:border-b-0">
                  <td className="px-2 py-1 text-slate-800"><span className="font-semibold">{row.label}</span> <span className="text-[10px] text-slate-500">· {row.group}</span></td>
                  <td className={`px-2 py-1 ${getCellTone(row.piLeftOut, row.piLeft)}`}>{row.piLeft}</td>
                  <td className={`px-2 py-1 ${getCellTone(row.piRightOut, row.piRight)}`}>{row.piRight}</td>
                  <td className={`px-2 py-1 ${getCellTone(false, row.prLeft)}`}>{row.prLeft}</td>
                  <td className={`px-2 py-1 ${getCellTone(false, row.prRight)}`}>{row.prRight}</td>
                  <td className={`px-2 py-1 ${getCellTone(false, row.wave)}`}>{row.wave}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// Bảng Top 10 chỉ số xét nghiệm/thẻ máy lệch mạnh nhất (Mục 3) và tóm tắt Phụ lục A & B
export function WordTopLabsAndAppendices({ labItems = [], uncertainItems = [], section = "all" }) {
  const { priorityItems, normalItems, counts } = partitionAndSortLabItems(labItems);
  const topLabs = (priorityItems.length > 0 ? priorityItems : normalItems).slice(0, 10);

  return (
    <div className="space-y-3">
      {section !== "appendices" ? (
        <div className="space-y-1.5">
          <p className="text-[11px] text-slate-700">Tổng quan: <strong>{counts.total}</strong> chỉ số ({counts.abnormalCount} bất thường, {counts.borderlineCount} sát biên, {counts.normalHiddenCount} bình thường).</p>
          {topLabs.length > 0 ? (
            <div className="overflow-x-auto rounded border border-slate-300">
              <table className="w-full min-w-[460px] border-collapse text-[11px]">
                <thead><tr className="border-b border-slate-300 bg-slate-100 text-left text-slate-700"><th className="px-2 py-1.5">Top chỉ số (lệch mạnh nhất)</th><th className="px-2 py-1.5">Kết quả</th><th className="px-2 py-1.5">Tham chiếu</th><th className="px-2 py-1.5">Mức độ</th></tr></thead>
                <tbody>
                  {topLabs.map(({ item, flag, deviationPercent, isBorderline }, idx) => {
                    const { metricName } = splitLabSystemAndName(item.name);
                    const tone = flag === "high" ? "bg-rose-100 text-rose-900 font-bold" : flag === "low" ? "bg-blue-100 text-blue-900 font-bold" : isBorderline ? "bg-amber-100 text-amber-900" : "text-slate-700";
                    const label = flag === "high" ? `Cao${deviationPercent ? ` (+${deviationPercent}%)` : ""}` : flag === "low" ? `Thấp${deviationPercent ? ` (-${deviationPercent}%)` : ""}` : isBorderline ? "Sát biên" : "Bình thường";
                    return (
                      <tr key={`${item.name}-${idx}`} className="border-b border-slate-200 last:border-b-0">
                        <td className="px-2 py-1 font-medium text-slate-800">{metricName || item.name}</td>
                        <td className="px-2 py-1 text-slate-900">{item.value}{item.unit ? ` ${item.unit}` : ""}</td>
                        <td className="px-2 py-1 text-slate-600">{item.reference || "—"}</td>
                        <td className={`px-2 py-1 ${tone}`}>{label}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">Chưa đính kèm phiếu xét nghiệm / thẻ máy phân tích.</p>}
        </div>
      ) : null}

      {section !== "labs" ? (
        <div className="space-y-2 border-t border-slate-300 pt-3 text-[11px]">
          <div className="rounded border border-amber-300 bg-amber-50/70 p-2.5">
            <p className="font-bold text-amber-900">PHỤ LỤC A — CHỖ CHỮ VIẾT TAY CHƯA CHẮC ({uncertainItems.length})</p>
            {uncertainItems.length > 0 ? (
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-950">
                {uncertainItems.map((it, idx) => <li key={`${it.contextLabel}-${idx}`}>{it.contextLabel}: <span className="rounded bg-amber-200 px-1 font-semibold">{it.marker}</span></li>)}
              </ul>
            ) : <p className="mt-1 text-slate-700">Không ghi nhận thẻ chữ viết tay chưa chắc cần đối chiếu.</p>}
          </div>
          <div className="rounded border border-slate-300 bg-slate-50 p-2.5 text-slate-700">
            <p className="font-bold text-slate-900">PHỤ LỤC B — BẢNG ĐẦY ĐỦ CHỈ SỐ XÉT NGHIỆM &amp; THẺ MÁY</p>
            <p className="mt-0.5">Toàn bộ {counts.total} chỉ số (xếp theo % mức lệch giảm dần, tô hồng Cao / xanh Thấp) sẽ tự động đính kèm vào cuối file .docx khi tải xuống.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
