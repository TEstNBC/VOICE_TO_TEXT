// Thanh điều hướng nhanh cố định ở đáy màn hình nhỏ (dưới 1024px): nhảy tới Nguồn, Nháp, Duyệt.
// Từ 1024px nguồn và nháp nằm cạnh nhau nên ẩn thanh này. Chỉ là liên kết neo, không giữ state.

import { QUICK_NAV_ITEMS } from "@/lib/ui/quick-nav-items";

export default function WorkspaceQuickNav() {
  return (
    <nav
      aria-label="Chuyển nhanh trong phiên khám"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 px-3 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto flex max-w-md gap-2 py-2">
        {QUICK_NAV_ITEMS.map((item) => (
          <li key={item.id} className="min-w-0 flex-1">
            <a
              href={`#${item.id}`}
              className="flex h-11 items-center justify-center rounded-lg border border-line bg-brand-soft text-sm font-semibold text-ink"
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
