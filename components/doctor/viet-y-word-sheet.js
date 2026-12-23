"use client";

// Tờ giấy mẫu Word A4 trực quan theo form Bệnh án Phòng khám Việt Y, cho phép bác sĩ chỉnh sửa trực tiếp từng mục.
// Đồng bộ hai chiều với chuỗi mergedDraft qua viet-y-editor-sync và tự động tô màu lại bảng theo viet-y-draft-parser.

import { parseDraftForVietYTemplate } from "@/lib/word-export/viet-y-draft-parser";
import { extractEditableBlocksFromDraft, replaceEditableBlockInDraft } from "@/lib/merge/viet-y-editor-sync";
import {
  WordHeaderBanner,
  WordPersonalInfoTable,
  WordThermalAndPiTables,
  WordTopLabsAndAppendices,
} from "./viet-y-word-tables";

const PENDING_TAG_RE = /\[[^\]\n]*(?:\?|không\s+rõ|chưa\s+có|chờ\s+ghi\s+âm|BS\s*[^\]]*)[^\]\n]*\]/i;

// Khung xanh dương nhạt AI điền nháp, cho phép bác sĩ bấm vào sửa trực tiếp nội dung từng mục
function DraftSectionBox({ title, blockKey, value = "", rows = 3, readOnly = false, onEdit }) {
  const hasPendingTag = PENDING_TAG_RE.test(value);
  return (
    <div className="rounded-md border border-blue-200 border-l-4 border-l-blue-700 bg-blue-50/70 p-2.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <label htmlFor={`word-block-${blockKey}`} className="text-[11px] font-bold text-blue-900">
          {title}
        </label>
        <div className="flex flex-wrap items-center gap-1">
          {hasPendingTag ? (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
              Có chỗ chờ BS điền / rà soát
            </span>
          ) : null}
          <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
            {readOnly ? "Đang khóa" : "Sửa trực tiếp"}
          </span>
        </div>
      </div>
      <textarea
        id={`word-block-${blockKey}`}
        value={value}
        rows={rows}
        readOnly={readOnly}
        onChange={(event) => onEdit(blockKey, event.target.value)}
        className={`w-full resize-y rounded border border-blue-200 px-2.5 py-1.5 text-xs leading-relaxed focus:border-blue-600 focus:outline-none ${
          readOnly ? "bg-slate-50 text-slate-700" : "bg-white text-slate-900"
        }`}
      />
    </div>
  );
}

// Hiển thị trọn vẹn Tờ Mẫu Word Bệnh án Phòng khám Việt Y và đồng bộ thay đổi vào mergedDraft
export default function VietYWordSheet({
  mergedDraft = "",
  currentCase = null,
  labItems = [],
  readOnly = false,
  onChangeMergedDraft,
}) {
  const parsed = parseDraftForVietYTemplate(String(mergedDraft || "").split(/\r?\n/));
  const { hasVietYBlocks, blocks } = extractEditableBlocksFromDraft(mergedDraft);

  // Cập nhật đúng một khối mục trong mergedDraft khi bác sĩ sửa trong ô tương ứng
  function handleEditBlock(blockKey, nextContent) {
    if (readOnly || !onChangeMergedDraft) return;
    onChangeMergedDraft(replaceEditableBlockInDraft(mergedDraft, blockKey, nextContent));
  }

  return (
    <div className="rounded-lg border-2 border-blue-200 bg-white p-3 shadow-sm sm:p-5">
      <div className="space-y-4">
        <WordHeaderBanner currentCase={currentCase} />

        {!hasVietYBlocks ? (
          <div className="space-y-3">
            <WordPersonalInfoTable currentCase={currentCase} metrics={parsed.metrics} />
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
              Bản nháp hiện tại chưa có cấu trúc mục <strong>1/ → 6/</strong> của Phòng khám Việt Y. Hãy bấm{" "}
              <strong>&quot;✦ Gộp vào mẫu Word&quot;</strong> ở trên để hệ thống điền tự động vào từng bảng mẫu, hoặc chuyển sang tab{" "}
              <strong>Văn bản thuần</strong> để chỉnh sửa tự do.
            </div>
          </div>
        ) : (
          <>
            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase text-blue-900">1/ Thông tin cá nhân</h5>
              <WordPersonalInfoTable currentCase={currentCase} metrics={parsed.metrics} />
              {blocks.sec1 !== undefined ? (
                <DraftSectionBox
                  title="Thông số nhân trắc & phiên khám (Mục 1)"
                  blockKey="sec1"
                  value={blocks.sec1}
                  rows={4}
                  readOnly={readOnly}
                  onEdit={handleEditBlock}
                />
              ) : null}
            </section>

            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase text-blue-900">2/ Hiện trạng bệnh chứng và xét chẩn</h5>
              <DraftSectionBox title="(a) Nguyên nhân đến khám & diễn biến" blockKey="sec2a" value={blocks.sec2a ?? ""} rows={4} readOnly={readOnly} onEdit={handleEditBlock} />
              <DraftSectionBox title="(b) Đề nghị / Quý BN quan tâm" blockKey="sec2b" value={blocks.sec2b ?? ""} rows={2} readOnly={readOnly} onEdit={handleEditBlock} />
              <DraftSectionBox title="(c) Bảng Stick tiếp nhận (1)–(56)" blockKey="sec2c" value={blocks.sec2c ?? ""} rows={2} readOnly={readOnly} onEdit={handleEditBlock} />
            </section>

            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase text-blue-900">3/ Hiện trạng từ xét nghiệm &amp; thẻ máy phân tích</h5>
              <WordTopLabsAndAppendices labItems={labItems} uncertainItems={parsed.uncertainItems} section="labs" />
              {blocks.sec3 !== undefined ? (
                <DraftSectionBox title="Ghi chú tổng hợp xét nghiệm (Mục 3)" blockKey="sec3" value={blocks.sec3} rows={3} readOnly={readOnly} onEdit={handleEditBlock} />
              ) : null}
            </section>

            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase text-blue-900">4/ Tổng hợp hiện trạng sức khỏe (Bộ tứ chuẩn Việt Y)</h5>
              <DraftSectionBox title="(a) Áp huyết – Nhịp tim – SpO2" blockKey="sec4a" value={blocks.sec4a ?? ""} rows={3} readOnly={readOnly} onEdit={handleEditBlock} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <DraftSectionBox title="(b) pH nước tiểu & pH nước bọt" blockKey="sec4b" value={blocks.sec4b ?? ""} rows={2} readOnly={readOnly} onEdit={handleEditBlock} />
                <DraftSectionBox title="(c) Glucose huyết" blockKey="sec4c" value={blocks.sec4c ?? ""} rows={2} readOnly={readOnly} onEdit={handleEditBlock} />
              </div>
              <WordThermalAndPiTables tempRows={parsed.tempRows} piRows={parsed.piRows} tempReferenceLines={parsed.tempReferenceLines} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <DraftSectionBox title="(d) Sửa số liệu Nhiệt lưu 3 vùng" blockKey="sec4d" value={blocks.sec4d ?? ""} rows={3} readOnly={readOnly} onEdit={handleEditBlock} />
                <DraftSectionBox title="(e) Sửa số liệu PI 8 kinh" blockKey="sec4e" value={blocks.sec4e ?? ""} rows={4} readOnly={readOnly} onEdit={handleEditBlock} />
              </div>
              {blocks.sec4f !== undefined ? (
                <DraftSectionBox title="(f) Tiêm chủng / F0" blockKey="sec4f" value={blocks.sec4f} rows={2} readOnly={readOnly} onEdit={handleEditBlock} />
              ) : null}
              <DraftSectionBox title="(g) Tiền sử, ưu tiên cắt nguy cơ & ghi chú bác sĩ" blockKey="sec4fg" value={blocks.sec4fg ?? ""} rows={3} readOnly={readOnly} onEdit={handleEditBlock} />
            </section>

            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase text-blue-900">5/ Nội năng sinh học — Mạch lý (BS điều trị)</h5>
              <DraftSectionBox title="Định danh mạch & ghi chú Bảng Lục bộ (Thốn – Quan – Xích)" blockKey="sec5" value={blocks.sec5 ?? ""} rows={3} readOnly={readOnly} onEdit={handleEditBlock} />
            </section>

            <section className="space-y-2">
              <h5 className="text-xs font-extrabold uppercase text-blue-900">6/ Định hướng điều trị (0)</h5>
              <DraftSectionBox title="(0) Ưu tiên cắt nguy cơ & định hướng (1)–(10)" blockKey="sec6" value={blocks.sec6 ?? ""} rows={3} readOnly={readOnly} onEdit={handleEditBlock} />
            </section>

            <div className="rounded-md border border-emerald-300 bg-emerald-50/70 p-2.5 text-[11px] leading-relaxed text-emerald-950">
              <strong>Giữ nguyên 100% khung mẫu gốc Phòng khám Việt Y:</strong> Mục <strong>7/ → 12/</strong>, Logo, Watermark chìm, QR Zalo và{" "}
              <em>Tham khảo Dinh dưỡng &quot;Cá Đồng&quot;</em> sẽ được giữ nguyên vẹn trong file <code>.docx</code> tải xuống để bác sĩ chọn phác đồ &amp; in ấn.
            </div>

            <WordTopLabsAndAppendices labItems={labItems} uncertainItems={parsed.uncertainItems} section="appendices" />
          </>
        )}
      </div>
    </div>
  );
}
