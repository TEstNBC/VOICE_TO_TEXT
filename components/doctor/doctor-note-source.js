"use client";

// Khối nguồn 04: Ghi chú bổ sung trực tiếp do bác sĩ nhập trong buổi khám.
// Nhận props: doctorNote, isLocked, onFillSample, onChangeText.

import SourceCard from "@/components/ui/source-card";

export default function DoctorNoteSource({
  doctorNote,
  isLocked = false,
  onFillSample,
  onChangeText,
}) {
  const statusText = doctorNote.trim() ? "Đã có ghi chú" : "Chưa nhập";

  return (
    <SourceCard
      title="4 · Ghi chú bác sĩ"
      description="Thông tin bổ sung ngoài lời trao đổi và ghi chú ảnh."
      statusText={statusText}
    >
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onFillSample}
          disabled={isLocked}
          className={`min-h-11 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-semibold ${
            isLocked
              ? "cursor-not-allowed text-muted opacity-60"
              : "text-ink hover:border-brand"
          }`}
        >
          Điền mẫu
        </button>
      </div>

      <div className="mt-3 flex flex-1 flex-col gap-1.5">
        <label
          htmlFor="doctor-note"
          className="text-sm font-semibold text-muted"
        >
          NỘI DUNG BỔ SUNG
        </label>
        <textarea
          id="doctor-note"
          value={doctorNote}
          readOnly={isLocked}
          onChange={(event) => onChangeText(event.target.value)}
          placeholder="Diễn biến khám, thông tin cần lưu ý..."
          className={`min-h-[200px] w-full flex-1 resize-y rounded-lg border border-line p-2.5 text-base leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none sm:min-h-[220px] ${
            isLocked ? "bg-page" : "bg-paper"
          }`}
        />
      </div>
    </SourceCard>
  );
}
