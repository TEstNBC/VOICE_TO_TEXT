# Đóng gói skill Claude nháp HSBA Việt Y (T72) thành tệp zip để tải lên mục Skills của Claude.
# Cách dùng: powershell -File scripts/dong-goi-skill-claude.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

$SourcePath = Join-Path $Root "docs\05-mau\skill-claude-hsba.md"
$OutRoot = Join-Path $Root "tmp\skill-claude-hsba"
$SkillDir = Join-Path $OutRoot "hsba-viet-y"
$SkillFile = Join-Path $SkillDir "SKILL.md"
$ZipPath = Join-Path $OutRoot "hsba-viet-y.zip"

if (-not (Test-Path -LiteralPath $SourcePath)) {
  throw "Không tìm thấy tệp nguồn skill: $SourcePath"
}

# Tạo mới thư mục đóng gói sạch và ghi SKILL.md chuẩn UTF-8 không BOM
if (Test-Path -LiteralPath $SkillDir) {
  Remove-Item -LiteralPath $SkillDir -Recurse -Force
}
New-Item -ItemType Directory -Path $SkillDir -Force | Out-Null

$Utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$Content = [System.IO.File]::ReadAllText($SourcePath, $Utf8NoBom)
[System.IO.File]::WriteAllText($SkillFile, $Content, $Utf8NoBom)

# Nén thành tmp/skill-claude-hsba/hsba-viet-y.zip. Không dùng Compress-Archive vì PowerShell 5.1
# ghi đường dẫn trong zip bằng dấu \ (hsba-viet-y\SKILL.md); Claude cần dấu / (hsba-viet-y/SKILL.md)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }
$Zip = [System.IO.Compression.ZipFile]::Open($ZipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($Zip, $SkillFile, "hsba-viet-y/SKILL.md") | Out-Null
} finally {
  $Zip.Dispose()
}

Write-Output $ZipPath
