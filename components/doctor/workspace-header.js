// Thanh đầu trang (tên phòng khám, thông tin bác sĩ, nút đăng xuất) và khối giới thiệu phiên khám.
// Nhận prop doctor ({ name, email }); không giữ state riêng.

import LogoutButton from "@/components/auth/logout-button";

export default function WorkspaceHeader({ doctor }) {
  return (
    <>
      {/* Thanh đầu trang */}
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3 sm:mb-7 sm:items-center">
        <div className="min-w-0">
          <p className="text-base font-bold text-ink">Phòng khám An Tâm</p>
          <p className="mt-0.5 text-sm text-muted">Phiên khám · Cơ sở 01</p>
        </div>

        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2.5 sm:w-auto sm:justify-end">
          <div className="min-w-0 text-left sm:text-right">
            {doctor?.name ? (
              <p className="truncate text-sm font-semibold text-ink">
                {doctor.name}
              </p>
            ) : null}
            <p className="break-all text-sm text-muted">{doctor?.email}</p>
          </div>
          <LogoutButton />
        </div>
      </header>

      {/* Khối giới thiệu */}
      <section className="mb-4 sm:mb-5">
        <p className="text-sm font-bold tracking-wider text-brand">
          PHIÊN KHÁM · GIAI ĐOẠN 1
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink sm:text-[26px]">
          Ghi nhận buổi khám
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted sm:text-base">
          Ghi âm lời trao đổi, thêm ảnh ghi chú và phiếu xét nghiệm. Sau đó ghép
          thành bản nháp để bác sĩ kiểm tra.
        </p>
      </section>
    </>
  );
}
