param(
  [string]$CloudUrl = '',
  [string]$Version = '0.1.0'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Step($msg) { Write-Host ''; Write-Host "==> $msg" -ForegroundColor Cyan }
function Check($what) { if ($LASTEXITCODE -ne 0) { throw "$what deshtoi (kodi $LASTEXITCODE)." } }

# Fshirje me disa prova; nuk e ndalon build-in nese dështon
function Remove-Retry([string]$path) {
  for ($i = 0; $i -lt 6; $i++) {
    try {
      if (Test-Path $path) { Remove-Item $path -Recurse -Force -ErrorAction Stop }
      return
    } catch {
      Start-Sleep -Milliseconds 700
    }
  }
  Write-Warning "Nuk u fshi $path (mund ta fshish me dore me vone)."
}

$root  = Split-Path $PSScriptRoot -Parent
$agent = Join-Path $root 'agent'
$dist  = Join-Path $PSScriptRoot 'dist'
$stage = Join-Path $dist 'DeskConnect'
$app   = Join-Path $stage 'agent'

# ---------- 0. Kontrollet ----------
Step 'Kontrollo Node.js dhe parametrat'
if ($CloudUrl) {
  $CloudUrl = $CloudUrl.Trim().TrimEnd('/')
  if ($CloudUrl -notmatch '^https://[A-Za-z0-9.-]+(:\d+)?$') {
    throw 'CloudUrl duhet te jete si https://deskconnect.vercel.app'
  }
}
$nodeSrc  = (& node -p 'process.execPath').Trim()
$nodeVer  = (& node -p 'process.version').Trim()
$nodeArch = (& node -p 'process.arch').Trim()
if (-not (Test-Path $nodeSrc)) { throw 'Nuk u gjet node.exe' }
if ($nodeArch -ne 'x64') { Write-Warning "Node eshte $nodeArch, jo x64. Paketa mund te mos punoje ne PC te tjera." }
Write-Host "Node $nodeVer ($nodeArch): $nodeSrc"
if ($CloudUrl) { Write-Host "Cloud: $CloudUrl" } else { Write-Host 'Cloud: pa adrese (ciftimi online do te jete i fikur)' }

# ---------- 1. Folderi ----------
Step 'Pergatit folderin'
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path $stage, $app, (Join-Path $stage 'node') | Out-Null

# ---------- 2. Node + kodi i Agent-it ----------
Step 'Kopjo Node.js dhe kodin e Agent-it'
Copy-Item $nodeSrc (Join-Path $stage 'node\node.exe')
Copy-Item (Join-Path $agent 'src') $app -Recurse
Copy-Item (Join-Path $agent 'public') $app -Recurse
Copy-Item (Join-Path $agent 'package.json') $app
$lock = Join-Path $agent 'package-lock.json'
if (Test-Path $lock) { Copy-Item $lock $app }

Step 'Instalo varesite (vetem production)'
Push-Location $app
try {
  $ok = $false
  if (Test-Path 'package-lock.json') {
    & npm ci --omit=dev --no-audit --no-fund
    $ok = ($LASTEXITCODE -eq 0)
  }
  if (-not $ok) {
    & npm install --omit=dev --no-audit --no-fund
    Check 'npm install'
  }
} finally {
  Pop-Location
}

Step 'Kontrollo qe varesite jane instaluar'
$required = @('express', 'ws', 'qrcode', 'qrcode-terminal', '@nut-tree-fork/nut-js', 'clipboardy', 'systeminformation', 'pdf-lib', 'pdfjs-dist')
$missing = @()
foreach ($m in $required) {
  if (-not (Test-Path (Join-Path $app ('node_modules\' + $m)))) { $missing += $m }
}
if ($missing.Count -gt 0) {
  Write-Host ('Mungojne: ' + ($missing -join ', ')) -ForegroundColor Red
  $pj = Get-Content (Join-Path $agent 'package.json') -Raw | ConvertFrom-Json
  if ($pj.dependencies) {
    Write-Host ('package.json i agent-it ka keto varesi: ' + (($pj.dependencies.PSObject.Properties.Name) -join ', '))
  } else {
    Write-Host 'package.json i agent-it NUK ka asnje varesi te shenuar.'
  }
  throw 'Varesite nuk u instaluan te paketa. Ekzekuto "npm install" te folderi agent dhe provo perseri.'
}
Write-Host 'OK: te gjitha varesite jane aty.' -ForegroundColor Green

Step 'Pastro file-at e panevojshme (pdfjs)'
$pdfjs = Join-Path $app 'node_modules\pdfjs-dist'
foreach ($n in 'legacy', 'web', 'image_decoders', 'types') {
  $d = Join-Path $pdfjs $n
  if (Test-Path $d) { Remove-Item $d -Recurse -Force }
}
Get-ChildItem (Join-Path $pdfjs 'build') -Filter '*.map' -ErrorAction SilentlyContinue | Remove-Item -Force
foreach ($f in 'build\pdf.min.js', 'build\pdf.worker.min.js', 'cmaps', 'standard_fonts') {
  if (-not (Test-Path (Join-Path $pdfjs $f))) { throw "Mungon pdfjs-dist\$f" }
}

if ($CloudUrl) {
  Set-Content -Path (Join-Path $stage 'cloud-url.txt') -Value $CloudUrl -Encoding Ascii
}

# ---------- 3. Ikona ----------
Step 'Krijo ikonen'
Add-Type -AssemblyName System.Drawing
$ico = Join-Path $dist 'deskconnect.ico'
$sz = 256
$bmp = New-Object System.Drawing.Bitmap($sz, $sz, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)

$rad = 60
$gp = New-Object System.Drawing.Drawing2D.GraphicsPath
$gp.AddArc(0, 0, $rad, $rad, 180, 90)
$gp.AddArc($sz - $rad - 1, 0, $rad, $rad, 270, 90)
$gp.AddArc($sz - $rad - 1, $sz - $rad - 1, $rad, $rad, 0, 90)
$gp.AddArc(0, $sz - $rad - 1, $rad, $rad, 90, 90)
$gp.CloseFigure()

$rect = New-Object System.Drawing.Rectangle(0, 0, $sz, $sz)
$c1 = [System.Drawing.Color]::FromArgb(91, 140, 255)
$c2 = [System.Drawing.Color]::FromArgb(139, 92, 246)
$brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, 45.0)
$g.FillPath($brush, $gp)

$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 14)
$pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
$g.DrawRectangle($pen, 56, 66, 144, 96)
$g.DrawLine($pen, 128, 162, 128, 192)
$g.DrawLine($pen, 90, 196, 166, 196)
$g.Dispose()

$ms = New-Object System.IO.MemoryStream
$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
$png = $ms.ToArray()
$bmp.Dispose()

$fs = [System.IO.File]::Create($ico)
$bw = New-Object System.IO.BinaryWriter($fs)
$bw.Write([UInt16]0)
$bw.Write([UInt16]1)
$bw.Write([UInt16]1)
$bw.Write([byte]0)
$bw.Write([byte]0)
$bw.Write([byte]0)
$bw.Write([byte]0)
$bw.Write([UInt16]1)
$bw.Write([UInt16]32)
$bw.Write([UInt32]$png.Length)
$bw.Write([UInt32]22)
$bw.Write($png)
$bw.Close()

# ---------- 4. DeskConnect.exe ----------
Step 'Kompilo DeskConnect.exe'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
if (-not (Test-Path $csc)) { throw 'Nuk u gjet csc.exe (.NET Framework 4)' }

$exe = Join-Path $stage 'DeskConnect.exe'
$src = Join-Path $PSScriptRoot 'Launcher.cs'
$baseArgs = @('/nologo', '/target:winexe', '/optimize+', '/platform:anycpu', '/codepage:65001',
              "/out:$exe", '/r:System.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll')

& $csc @baseArgs "/win32icon:$ico" $src
if ($LASTEXITCODE -ne 0) {
  Write-Warning 'Kompilimi me ikone deshtoi, po provoj pa ikone...'
  & $csc @baseArgs $src
  Check 'Kompilimi i DeskConnect.exe'
}

# ---------- 5. Test i izoluar ----------
# Paketa kopjohet te %TEMP% (folder unik), qe asnje node_modules i folderave mbi te te mos e ndihmoje
Step 'Test i shpejte i paketes (kopje te izoluar, porta 45999)'

# mbyll nje test te vjeter qe mund te kete mbetur dhe pastro folderet e vjetra
try {
  Get-Process node -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -like "$env:TEMP\deskconnect-smoke*" } |
    Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 500
} catch { }
Get-ChildItem $env:TEMP -Directory -Filter 'deskconnect-smoke*' -ErrorAction SilentlyContinue |
  ForEach-Object { Remove-Retry $_.FullName }

$testPort = 45999
$smoke = Join-Path $env:TEMP ('deskconnect-smoke-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
Copy-Item $stage $smoke -Recurse

$nodeDst = Join-Path $smoke 'node\node.exe'
$smokeApp = Join-Path $smoke 'agent'
$errFile = Join-Path $dist 'smoke-err.txt'
$outFile = Join-Path $dist 'smoke-out.txt'

$env:PORT = "$testPort"
$env:DESKCONNECT_CLOUD_URL = 'off'
$proc = Start-Process -FilePath $nodeDst -ArgumentList ('"' + (Join-Path $smokeApp 'src\index.js') + '"') `
  -WorkingDirectory $smokeApp -WindowStyle Hidden -PassThru `
  -RedirectStandardError $errFile -RedirectStandardOutput $outFile
Remove-Item Env:PORT
Remove-Item Env:DESKCONNECT_CLOUD_URL

$alive = $false
for ($i = 0; $i -lt 24; $i++) {
  Start-Sleep -Milliseconds 500
  if ($proc.HasExited) { break }
  try {
    $resp = Invoke-WebRequest "http://127.0.0.1:$testPort/health" -UseBasicParsing -TimeoutSec 2
    if ($resp.StatusCode -eq 200) { $alive = $true; break }
  } catch { }
}

if (-not $proc.HasExited) {
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  try { $proc.WaitForExit(5000) | Out-Null } catch { }
}
Start-Sleep -Milliseconds 800
Remove-Retry $smoke   # nese nuk fshihet, vetem paralajmerim

if (-not $alive) {
  if (Test-Path $errFile) { Write-Host (Get-Content $errFile -Raw) }
  throw 'Agent-i nuk u nis nga paketa. Shih gabimin me siper.'
}
Remove-Item $errFile, $outFile -ErrorAction SilentlyContinue
Write-Host 'OK: Agent-i niset nga paketa (e izoluar).' -ForegroundColor Green

# ---------- 6. ZIP ----------
Step 'Krijo ZIP portable'
$zip = Join-Path $dist 'DeskConnect-portable.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path $stage -DestinationPath $zip -Force

# ---------- 7. Installer (nese ka Inno Setup) ----------
Step 'Krijo installer-in'
$iscc = $null
$cmd = Get-Command iscc -ErrorAction SilentlyContinue
if ($cmd) { $iscc = $cmd.Source }
if (-not $iscc) {
  foreach ($p in @(
      "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
      "$env:ProgramFiles\Inno Setup 6\ISCC.exe",
      "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe")) {
    if (Test-Path $p) { $iscc = $p; break }
  }
}
if ($iscc) {
  & $iscc '/Q' "/DAppVersion=$Version" (Join-Path $PSScriptRoot 'installer.iss')
  Check 'Inno Setup'
} else {
  Write-Warning 'Inno Setup nuk u gjet. Per installer: winget install JRSoftware.InnoSetup'
}

# ---------- Perfundim ----------
Step 'Gati'
Get-ChildItem $dist -File | Where-Object { $_.Extension -in '.exe', '.zip' } | ForEach-Object {
  '{0}  ({1:N0} MB)' -f $_.FullName, ($_.Length / 1MB)
}
Write-Host ''
Write-Host "Per provim te shpejte: $exe"