// Danh sách đúng 6 công cụ của connector: 5 công cụ đọc + 1 công cụ ghi bản nháp. Không có công cụ duyệt/xoá/đổi trạng thái.

import { danhSachCa } from "./danh-sach-ca.js";
import { ghiNhapHsba } from "./ghi-nhap-hsba.js";
import { layAnhGhiChu } from "./lay-anh-ghi-chu.js";
import { layKhungHsba } from "./lay-khung-hsba.js";
import { layLoiThoai } from "./lay-loi-thoai.js";
import { layPhieuXetNghiem } from "./lay-phieu-xet-nghiem.js";

export const MCP_TOOLS = [danhSachCa, layAnhGhiChu, layPhieuXetNghiem, layLoiThoai, layKhungHsba, ghiNhapHsba];
