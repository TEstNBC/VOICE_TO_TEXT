# T106 bước 0: tạo 2 ảnh GIẢ (dữ liệu giả, mã ca CA-001) để thử API FPT đọc chữ viết tay và phiếu xét nghiệm.
# Ảnh ghi vào tmp/thu-fpt/ (đã nằm trong .gitignore). Dùng System.Drawing có sẵn của Windows, không cài thêm thư viện.
# Cách dùng: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/tao-anh-gia-fpt.ps1

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$Root = Split-Path -Parent $PSScriptRoot
$OutDir = Join-Path $Root "tmp\thu-fpt"
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

# Vẽ các dòng chữ lên nền trắng rồi lưu PNG
function New-FakeImage([string]$Path, [string[]]$Lines, [string]$FontName, [float]$Size, [int]$Width, [int]$Height) {
  $bmp = New-Object System.Drawing.Bitmap $Width, $Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $g.Clear([System.Drawing.Color]::White)
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
    $font = New-Object System.Drawing.Font $FontName, $Size
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(20, 30, 110))
    $y = 30
    foreach ($line in $Lines) {
      $g.DrawString($line, $font, $brush, 40, $y)
      $y += [int]($Size * 2.0)
    }
    $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $g.Dispose(); $bmp.Dispose()
  }
}

# Ảnh 1: ghi chú bác sĩ kiểu viết tay (font nghiêng giống chữ viết tay)
$noteVi = @(
  "CA-001  -  28/12",
  "Ho khan 3 ngày nay, sốt nhẹ về chiều",
  "Đau đầu vùng trán, ngủ kém",
  "HA: 130/85 mmHg   Mạch 78 l/p   SpO2 98%",
  "Trán 36,7°C - Lòng bàn tay 36,2°C",
  "Tiền sử tăng huyết áp 5 năm",
  "Đang dùng amlodipin"
)
$handFont = "Segoe Print"
if (-not ((New-Object System.Drawing.Text.InstalledFontCollection).Families.Name -contains $handFont)) { $handFont = "Comic Sans MS" }
New-FakeImage (Join-Path $OutDir "ghi-chu-gia.png") $noteVi $handFont 22 1100 560

# Ảnh 2: phiếu xét nghiệm dạng bảng chữ in
$lab = @(
  "PHIẾU KẾT QUẢ XÉT NGHIỆM (DỮ LIỆU GIẢ)      Mã ca: CA-001",
  "Tên xét nghiệm          Kết quả     Đơn vị        Tham chiếu",
  "Glucose (đói)           5,6         mmol/L        3,9 - 6,4",
  "WBC                     8,2         10^9/L        4,0 - 10,0",
  "Hemoglobin              128         g/L           130 - 170",
  "ALT                     45          U/L           < 40",
  "Creatinin               88          µmol/L        62 - 115"
)
New-FakeImage (Join-Path $OutDir "phieu-xn-gia.png") $lab "Consolas" 18 1100 420

Write-Output (Join-Path $OutDir "ghi-chu-gia.png")
Write-Output (Join-Path $OutDir "phieu-xn-gia.png")
