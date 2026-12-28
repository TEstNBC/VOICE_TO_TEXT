"use client";

// Thanh công cụ dưới ô lời trao đổi: Sao chép, Tải xuống .txt và tóm tắt số người nói.
// Chỉ xử lý trên trình duyệt của bác sĩ; không gửi nội dung lên máy chủ và không lưu tệp.

import { useState } from "react";
import {
  buildTranscriptFileName,
  countSpeakers,
  summarizeSpeakers,
} from "@/lib/soniox/transcript-export";

// Sao chép văn bản vào bộ nhớ tạm; trả về true nếu thành công (trình duyệt có thể chặn quyền)
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Tải văn bản thành tệp .txt bằng Blob tạm trên trình duyệt
function downloadTxt(text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildTranscriptFileName();
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Hiển thị nút sao chép, tải .txt và danh sách số lượt nói theo người nói
export default function SpeechExportTools({ text }) {
  const [copyState, setCopyState] = useState("");
  const hasText = text.trim().length > 0;
  const speakerCount = countSpeakers(text);
  const speakerStats = summarizeSpeakers(text);

  // Bấm sao chép: báo "Đã chép" trong 2 giây, hoặc báo lỗi nếu trình duyệt chặn
  async function handleCopy() {
    const ok = await copyText(text);
    setCopyState(ok ? "Đã chép" : "Không chép được");
    setTimeout(() => setCopyState(""), 2000);
  }

  if (!hasText) return null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handleCopy}
          className="min-h-11 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm font-semibold text-ink hover:border-brand"
        >
          Sao chép
        </button>
        <button
          type="button"
          onClick={() => downloadTxt(text)}
          className="min-h-11 rounded-lg border border-line bg-paper px-2.5 py-1.5 text-sm font-semibold text-ink hover:border-brand"
        >
          Tải xuống .txt
        </button>
        {copyState && (
          <span role="status" className="text-sm text-muted">
            {copyState}
          </span>
        )}
      </div>

      {speakerCount > 0 && (
        <div className="rounded-lg border border-line bg-page p-2.5">
          <p className="text-sm font-semibold text-ink">
            Phát hiện {speakerCount} người nói
          </p>
          <ul className="mt-1 space-y-0.5">
            {speakerStats.map((s) => (
              <li key={s.label} className="break-words text-sm text-muted">
                Người nói {s.label}: {s.turns} lượt · {s.words} từ
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-muted">
            Nhãn người nói do máy tự tách, bác sĩ nên đối chiếu lại trước khi dùng.
          </p>
        </div>
      )}
    </>
  );
}
