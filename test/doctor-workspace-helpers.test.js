// Kiểm thử đơn vị cho các hàm thuần dùng trên màn hình làm việc bác sĩ.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyCaseDraft,
  formatCurrentTimeHHMM,
  formatFileSize,
  getDraftStatusMeta,
  getLabFlagBadgeClass,
  getShortCaseCode,
  getSourceStatusToneClass,
} from "../lib/doctor-workspace-helpers.js";

describe("doctor-workspace-helpers", () => {
  test("createEmptyCaseDraft trả về đúng các trường mặc định và không dùng chung tham chiếu mảng", () => {
    const draftA = createEmptyCaseDraft();
    const draftB = createEmptyCaseDraft();

    assert.equal(draftA.speechText, "");
    assert.equal(draftA.handwritingStatus, "Chưa có ảnh");
    assert.equal(draftA.labStatus, "Không bắt buộc");
    assert.deepEqual(draftA.labItems, []);
    assert.equal(draftA.draftStatus, "empty");
    assert.equal(draftA.savedAt, "");
    assert.notEqual(draftA.labItems, draftB.labItems);
  });

  test("formatFileSize xử lý đúng giá trị không hợp lệ, KB và MB", () => {
    assert.equal(formatFileSize(-10), "0 KB");
    assert.equal(formatFileSize(Number.NaN), "0 KB");
    assert.equal(formatFileSize("1024"), "0 KB");
    assert.equal(formatFileSize(100), "1 KB");
    assert.equal(formatFileSize(2048), "2 KB");
    assert.equal(formatFileSize(1048576), "1.0 MB");
    assert.equal(formatFileSize(2621440), "2.5 MB");
  });

  test("formatCurrentTimeHHMM định dạng đúng HH:MM có số 0 ở đầu", () => {
    const morning = new Date(2026, 11, 16, 8, 5);
    const afternoon = new Date(2026, 11, 16, 15, 42);

    assert.equal(formatCurrentTimeHHMM(morning), "08:05");
    assert.equal(formatCurrentTimeHHMM(afternoon), "15:42");
    assert.match(formatCurrentTimeHHMM(), /^\d{2}:\d{2}$/);
  });

  test("getShortCaseCode rút gọn tiền tố CA- và xử lý trường hợp đầu vào lạ", () => {
    assert.equal(getShortCaseCode("CA-001"), "001");
    assert.equal(getShortCaseCode("HS-09"), "HS-09");
    assert.equal(getShortCaseCode("CA-"), "CA-");
    assert.equal(getShortCaseCode(null), "CA");
    assert.equal(getShortCaseCode(123), "CA");
  });

  test("getLabFlagBadgeClass phân biệt màu cảnh báo cho high/low, màu xanh cho normal và màu xám cho unknown", () => {
    assert.equal(
      getLabFlagBadgeClass("high"),
      "border border-alert-line bg-alert-soft text-alert-ink"
    );
    assert.equal(
      getLabFlagBadgeClass("low"),
      "border border-alert-line bg-alert-soft text-alert-ink"
    );
    assert.equal(getLabFlagBadgeClass("normal"), "bg-ok-soft text-ok-ink");
    assert.equal(
      getLabFlagBadgeClass("unknown"),
      "border border-line bg-page text-muted"
    );
    assert.equal(
      getLabFlagBadgeClass(undefined),
      "border border-line bg-page text-muted"
    );
  });

  test("getDraftStatusMeta trả về đúng nhãn và class cho saved có và không có giờ lưu", () => {
    assert.deepEqual(getDraftStatusMeta("saved", "09:15"), {
      label: "Đã lưu nháp trong phiên · 09:15",
      className: "bg-ok-soft text-ok-ink",
    });
    assert.deepEqual(getDraftStatusMeta("saved", ""), {
      label: "Đã lưu nháp trong phiên",
      className: "bg-ok-soft text-ok-ink",
    });
  });

  test("getDraftStatusMeta trả về đúng nhãn và class cho submitted, editing và mặc định", () => {
    assert.deepEqual(getDraftStatusMeta("submitted", ""), {
      label: "Chờ duyệt (trong phiên)",
      className: "border border-alert-line bg-alert-soft text-alert-ink",
    });
    assert.deepEqual(getDraftStatusMeta("editing", ""), {
      label: "Đang chỉnh sửa",
      className: "border border-brand-soft-line bg-brand-soft text-brand-ink",
    });
    assert.deepEqual(getDraftStatusMeta("empty", ""), {
      label: "Chưa có bản nháp",
      className: "border border-line bg-page text-muted",
    });
  });

  test("getSourceStatusToneClass phân màu trạng thái thẻ nguồn: xám, cam, xanh", () => {
    // Chưa có dữ liệu hoặc không bắt buộc: xám
    for (const text of ["Chưa nhập", "Chưa có ảnh", "Không bắt buộc", "Sẵn sàng", "Đã dừng (Demo)", "", "   ", undefined, null, 42]) {
      assert.equal(getSourceStatusToneClass(text), "text-muted", `sai với ${String(text)}`);
    }
    // Đang xử lý, chờ bác sĩ xác nhận, đã chọn tệp nhưng chưa đọc: cam
    for (const text of ["Đang ghi", "Đang kết nối...", "Chờ bác sĩ xác nhận", "Đã chọn ảnh", "Đã chọn tệp"]) {
      assert.equal(getSourceStatusToneClass(text), "text-alert-ink", `sai với ${text}`);
    }
    // Đã có dữ liệu: xanh
    for (const text of ["Đã có văn bản", "Đã có ghi chú", "Đã điền mẫu", "Đã điền phiếu mẫu", "Đã chốt văn bản"]) {
      assert.equal(getSourceStatusToneClass(text), "text-ok", `sai với ${text}`);
    }
  });
});
