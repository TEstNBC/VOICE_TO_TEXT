# Giao một việc cho Antigravity (agy) chạy không tương tác, với quyền chạy lệnh bị giới hạn.
# Cách dùng:  powershell -File scripts/agy-giao-viec.ps1 -Brief docs/giao-viec/<viec>.md -Branch <ten-nhanh> [-Model <model>] [-TiepTuc]
#   -TiepTuc: làm tiếp phần sửa dở của lượt trước (bỏ qua kiểm tra còn thay đổi chưa commit)
#
# Thiết kế an toàn:
# - agy chỉ được chạy ĐÚNG các lệnh trong danh sách $AllowedCommands (luật của agy chỉ khớp chính xác từng lệnh).
# - agy được gọi công cụ MCP codex_delegate (Agent Router; chế độ đọc/sửa do bảng điều khiển Agent Router quyết định, mặc định read-only).
# - --settings chặn cứng read_file vào các file .env để agy không đọc khóa bí mật đưa sang prompt.
# - agy được sửa file (accept-edits) nhưng KHÔNG được commit, push, tạo PR, xóa file/worktree hay đụng database.
# - Luật cho phép truyền bằng --settings (chỉ áp dụng cho phiên này, không lưu vào cài đặt của agy).
# - Sau khi agy chạy xong, người review (Claude Code) kiểm tra diff, chạy lại lint/test/build rồi mới commit và push.
param(
  [Parameter(Mandatory = $true)][string]$Brief,
  [Parameter(Mandatory = $true)][string]$Branch,
  # Model Gemini trong danh sách của agy (ví dụ gemini-4-neon-medium). Để trống thì dùng model mặc định của agy
  [string]$Model = "",
  # Làm tiếp phần sửa dở của lượt trước (dùng bởi giao-viec-tu-chuyen.mjs): bỏ qua kiểm tra còn thay đổi chưa commit
  [switch]$TiepTuc
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

# Các lệnh agy được phép chạy (khớp chính xác, không dùng ký tự đại diện)
$AllowedCommands = @(
  "git status --short",
  "git diff",
  "git diff --stat",
  "git log --oneline -5",
  "git branch --show-current",
  "npm run lint",
  "npm test",
  "npm run build"
)

# Cho phép gọi công cụ MCP codex_delegate (Agent Router) ở chế độ tự động agy -p
$AllowedMcp = @(
  "mcp(codex-router_codex-router/codex_delegate)"
)

if (-not (Test-Path $Brief)) { throw "Khong tim thay file brief: $Brief" }
if ($Branch -in @("main", "master")) { throw "Khong duoc lam viec truc tiep tren nhanh main." }
if (-not (Get-Command agy -ErrorAction SilentlyContinue)) { throw "Khong tim thay lenh agy trong PATH." }

# Chỉ cho chạy khi các file đã theo dõi chưa bị sửa dở (file chưa theo dõi thì bỏ qua)
if (-not $TiepTuc) {
  git diff --quiet; if ($LASTEXITCODE -ne 0) { throw "Con thay doi chua commit trong file da theo doi. Hay commit hoac cat lai truoc." }
  git diff --cached --quiet; if ($LASTEXITCODE -ne 0) { throw "Con thay doi da stage chua commit. Hay commit truoc." }
}

# Tạo nhánh việc từ origin/main MỚI NHẤT (không dùng main local vì có thể cũ), hoặc chuyển sang nếu nhánh đã có
git fetch origin main --quiet
if ($LASTEXITCODE -ne 0) { throw "Khong fetch duoc origin/main (kiem tra mang)." }
git rev-parse --verify --quiet "refs/heads/$Branch" *> $null
if ($LASTEXITCODE -eq 0) { git checkout $Branch } else { git checkout -b $Branch origin/main --no-track }
if ($LASTEXITCODE -ne 0) { throw "Khong chuyen/tao duoc nhanh $Branch" }

# Ghi luật cho phép ra file tạm (tránh lỗi trích dẫn JSON khi truyền qua dòng lệnh)
$allowRules = @($AllowedCommands | ForEach-Object { "command($_)" }) + $AllowedMcp
$deniedEnvReads = @(".env", ".env.local", ".env.production", ".env.development") | ForEach-Object {
  "read_file($_)"
  "read_file($(Join-Path $Root $_))"
}
$denyRules = @(
  "command(git push *)",
  "command(gh *)",
  "command(git commit *)",
  "command(git checkout *)",
  "command(rm *)"
) + $deniedEnvReads
$settings = @{
  permissions = @{
    allow = $allowRules
    deny  = $denyRules
  }
} | ConvertTo-Json -Depth 5
$settingsFile = Join-Path $env:TEMP "agy-settings-$([guid]::NewGuid().ToString('N')).json"
Set-Content -Path $settingsFile -Value $settings -Encoding utf8

$cmdList = ($AllowedCommands | ForEach-Object { "'$_'" }) -join ", "
# Prompt chỉ dùng ASCII để không bị lỗi mã hóa khi truyền qua dòng lệnh; nội dung chi tiết nằm trong file brief
$prompt = "Read AGENTS.md and $Brief in the current directory, then carry out that brief exactly on the current git branch ($Branch). " +
  "You may edit and create files. You may run ONLY these exact shell commands and nothing else: $cmdList. " +
  "You may also call the codex_delegate MCP tool (if enabled; its read/write mode is controlled by the user's Agent Router panel, default read-only) for analysis or drafting, but never include .env, secrets, API keys, or patient data in its prompt, and always verify its output and citations. " +
  "Running any other command aborts the whole run, so do not try (no git add, no git commit, no git push, no gh, no docker, no db:push, no node scripts). " +
  "Do not commit; leave all changes uncommitted in the working tree. " +
  "When finished, run npm run lint, npm test and npm run build. " +
  "Reply in Vietnamese with a short final report: files changed, results of lint/test/build, what you could not verify."

$log = Join-Path $env:TEMP "agy-$($Branch -replace '[^A-Za-z0-9_-]','_').log"
Write-Host "Nhanh: $Branch | Brief: $Brief | Log: $log"
try {
  # agy in thông báo tiến độ ra stderr; để "Stop" thì PowerShell coi đó là lỗi và cắt ngang lúc agy đang chạy test
  $ErrorActionPreference = "Continue"
  if ($Model) {
    agy --mode accept-edits --settings $settingsFile --model $Model -p $prompt 2>&1 | Tee-Object -FilePath $log
  } else {
    agy --mode accept-edits --settings $settingsFile -p $prompt 2>&1 | Tee-Object -FilePath $log
  }
} finally {
  Remove-Item $settingsFile -ErrorAction SilentlyContinue
}
$agyExit = $LASTEXITCODE
$ErrorActionPreference = "Stop"
if ($agyExit -ne 0) { Write-Host "CANH BAO: agy ket thuc voi ma loi $agyExit, xem log: $log" }

Write-Host "`n=== Trang thai sau khi agy chay ==="
git status --short
git diff --stat
Write-Host "`nViec tiep theo: review doc lap diff, chay lai lint/test/build, roi moi commit va push (agy khong duoc commit)."
