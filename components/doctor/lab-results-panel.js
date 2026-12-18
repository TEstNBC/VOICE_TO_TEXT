"use client";

// Bảng hiển thị kết quả xét nghiệm ưu tiên chỉ số bất thường theo % mức lệch, nhận diện sát biên và mặc định ẩn chỉ số bình thường.
// Tự reset trạng thái mở/đóng phần bình thường khi đổi ca (key={caseId}) hoặc khi danh sách labItems thay đổi trong cùng ca.

import { useState } from "react";
import { LAB_DEFAULT_NOTE } from "@/lib/labs/constants";
import { partitionAndSortLabItems, splitLabSystemAndName } from "@/lib/labs/lab-priority";
import { formatLabFlagLabel } from "@/lib/draft-merger";
import { getLabFlagBadgeClass } from "@/lib/doctor-workspace-helpers";
import StatusBadge from "@/components/ui/status-badge";

// Ghép giá trị đo và đơn vị mà vẫn giữ nguyên giá trị số 0
function formatValueWithUnit(value, unit) {
  return [value, unit]
    .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
    .map((v) => String(v).trim())
    .join(" ");
}

// Định dạng nhãn cờ kèm % mức lệch cho dòng bất thường hoặc nhãn sát cận cho dòng sát biên
function formatPriorityFlagLabel(entry) {
  if (entry.flag === "high") {
    return entry.deviationPercent !== null ? `Cao · lệch ${entry.deviationPercent}%` : "Cao";
  }
  if (entry.flag === "low") {
    return entry.deviationPercent !== null ? `Thấp · lệch ${entry.deviationPercent}%` : "Thấp";
  }
  if (entry.isBorderline) {
    return entry.borderlineSide === "high" ? "Sát cận trên" : "Sát cận dưới";
  }
  return formatLabFlagLabel(entry.flag);
}

// Chọn bộ màu badge phù hợp cho dòng sát biên hoặc cờ chuẩn
function getPriorityBadgeTone(entry) {
  if (entry.isBorderline) {
    return "border border-brand-soft-line bg-brand-soft text-brand-ink";
  }
  return getLabFlagBadgeClass(entry.flag);
}

// Hiển thị tên nhóm hệ thống (nếu có) thành nhãn phụ nhỏ phía trên tên chỉ số chính để màn 360px không tràn ngang
function LabNameCell({ rawName, strong = false }) {
  const { systemLabel, metricName } = splitLabSystemAndName(rawName);
  return (
    <>
      {systemLabel ? (
        <span className="block break-words text-[10px] font-medium text-muted">{systemLabel}</span>
      ) : null}
      <span className={`block break-words ${strong ? "font-semibold" : "font-medium"} text-ink`}>
        {metricName || rawName}
      </span>
    </>
  );
}

const EMPTY_LAB_ITEMS = [];

// Khung kết quả xét nghiệm có thanh tóm tắt, nút Hiện/Ẩn chỉ số bình thường và danh sách/bảng responsive
export default function LabResultsPanel({ labItems = EMPTY_LAB_ITEMS, labNote = "" }) {
  const [prevItems, setPrevItems] = useState(labItems);
  const [showNormal, setShowNormal] = useState(false);
  if (prevItems !== labItems) {
    setPrevItems(labItems);
    setShowNormal(false);
  }

  const { priorityItems, normalItems, counts } = partitionAndSortLabItems(labItems);
  const visibleItems = showNormal ? [...priorityItems, ...normalItems] : priorityItems;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
          <span className="font-semibold text-ink">{counts.total} chỉ số:</span>
          <span className="font-semibold text-alert-ink">{counts.highCount} Cao</span>
          <span className="text-muted">·</span>
          <span className="font-semibold text-alert-ink">{counts.lowCount} Thấp</span>
          {counts.borderlineCount > 0 ? (
            <>
              <span className="text-muted">·</span>
              <span className="font-semibold text-brand-ink">{counts.borderlineCount} Sát biên</span>
            </>
          ) : null}
          <span className="text-muted">·</span>
          <span className="font-semibold text-ok-ink">{counts.totalNormalCount} Bình thường</span>
          {counts.unknownCount > 0 ? (
            <>
              <span className="text-muted">·</span>
              <span className="text-muted">{counts.unknownCount} Không so được</span>
            </>
          ) : null}
        </div>

        {normalItems.length > 0 ? (
          <button
            type="button"
            onClick={() => setShowNormal((prev) => !prev)}
            className="min-h-9 rounded-md border border-line bg-paper px-3 py-1.5 text-[11px] font-semibold text-ink hover:border-brand"
          >
            {showNormal
              ? `Ẩn ${normalItems.length} chỉ số bình thường`
              : `Hiển thị ${normalItems.length} chỉ số bình thường`}
          </button>
        ) : (
          <p className="text-[11px] font-medium text-alert-ink">
            0 chỉ số bình thường — đang hiển thị toàn bộ {counts.total} chỉ số cần chú ý
          </p>
        )}
      </div>

      {visibleItems.length === 0 ? (
        <p className="mt-2.5 rounded-lg border border-line bg-paper px-2.5 py-2 text-[11px] text-muted">
          Tất cả chỉ số đều nằm trong khoảng tham chiếu bình thường. Bấm nút ở trên để xem chi tiết.
        </p>
      ) : (
        <>
          {/* Màn hình hẹp (<640px): hiển thị thẻ 2 tầng gọn gàng, không tràn ngang */}
          <ul className="mt-2.5 space-y-2 sm:hidden">
            {visibleItems.map((entry, index) => (
              <li key={`${entry.item?.name}-${index}`} className="rounded-lg border border-line bg-paper p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <LabNameCell rawName={entry.item?.name} strong />
                  </div>
                  <StatusBadge variant="flag" className="shrink-0" toneClassName={getPriorityBadgeTone(entry)}>
                    {formatPriorityFlagLabel(entry)}
                  </StatusBadge>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-muted">
                  <span className="min-w-0 break-words font-semibold text-ink">
                    {formatValueWithUnit(entry.item?.value, entry.item?.unit)}
                  </span>
                  <span className="min-w-0 max-w-full break-words [overflow-wrap:anywhere]">
                    Tham chiếu: {entry.item?.reference || "—"}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {/* Từ màn hình sm trở lên: hiển thị bảng 4 cột */}
          <div className="mt-2.5 hidden overflow-x-auto sm:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[11px] text-muted">
                  <th className="py-1.5 pr-2 font-semibold">Chỉ số</th>
                  <th className="px-2 py-1.5 font-semibold">Kết quả</th>
                  <th className="px-2 py-1.5 font-semibold">Tham chiếu</th>
                  <th className="py-1.5 pl-2 text-right font-semibold">Mức độ</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((entry, index) => (
                  <tr key={`${entry.item?.name}-${index}`} className="border-b border-line last:border-b-0">
                    <td className="py-2 pr-2">
                      <LabNameCell rawName={entry.item?.name} />
                    </td>
                    <td className="px-2 py-2 font-semibold text-ink">
                      {formatValueWithUnit(entry.item?.value, entry.item?.unit)}
                    </td>
                    <td className="px-2 py-2 text-muted">{entry.item?.reference || "—"}</td>
                    <td className="py-2 pl-2 text-right">
                      <StatusBadge variant="flag" className="inline-block" toneClassName={getPriorityBadgeTone(entry)}>
                        {formatPriorityFlagLabel(entry)}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="mt-2.5 text-[11px] leading-relaxed text-muted">{labNote || LAB_DEFAULT_NOTE}</p>
    </>
  );
}
