"use client";

// Thẻ hiển thị mã ca khám hiện tại và ô chọn đổi ca trong danh sách được phân công cho bác sĩ.
// Nhận props: currentCase (ca đang mở), cases (danh sách ca đã lọc quyền ở server), onSelectCase.

import { getShortCaseCode } from "@/lib/doctor-workspace-helpers";

export default function CaseCard({ currentCase, cases, onSelectCase }) {
  return (
    /* Chỉ dùng mã ca và thông tin lượt khám giả, không dùng tên bệnh nhân */
    <section className="mb-3.5 flex flex-col gap-3 rounded-xl border border-line bg-paper p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
      <div className="flex min-w-0 items-center gap-3">
        <div
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-avatar-bg text-xs font-bold text-avatar-ink sm:size-11 sm:text-sm"
        >
          {getShortCaseCode(currentCase.id)}
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-ink sm:text-base">
            {currentCase.id} · {currentCase.age} tuổi · {currentCase.gender}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            {currentCase.recordCode} · {currentCase.room} ·{" "}
            {currentCase.visitType} · {currentCase.visitTime} ·{" "}
            {currentCase.department}
          </p>
        </div>
      </div>

      <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto sm:items-end">
        <label
          htmlFor="case-switcher"
          className="text-[11px] font-semibold text-muted"
        >
          Đổi ca khám
        </label>
        <select
          id="case-switcher"
          value={currentCase.id}
          onChange={(event) => onSelectCase(event.target.value)}
          className="w-full min-w-0 rounded-lg border border-line bg-paper px-3 py-2 text-xs font-semibold text-ink focus:border-brand focus:outline-none sm:w-auto"
        >
          {cases.map((item) => (
            <option key={item.id} value={item.id}>
              {item.id} · {item.department}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
