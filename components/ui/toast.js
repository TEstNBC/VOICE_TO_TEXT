// Thông báo nhanh (toast) hiển thị góc dưới màn hình với role="status".
// Nhận prop message; tự ẩn khi message rỗng.

export default function Toast({ message }) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-3 right-3 z-50 rounded-lg bg-ink px-3.5 py-2.5 text-sm font-medium text-paper shadow-md sm:left-auto sm:right-5 lg:left-5 lg:right-auto sm:max-w-sm"
    >
      {message}
    </div>
  );
}
