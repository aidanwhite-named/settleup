# 여행 정산 실행: 서버가 꺼져 있으면 켜고, 기본 브라우저로 연다.
param([switch]$NoBrowser, [switch]$NoShortcut)
$url = 'http://localhost:5173/'
$root = Split-Path $PSScriptRoot
$log = Join-Path $env:TEMP 'settleup-server.log'

function Test-App {
  try { (Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 2).Content -match '/src/main\.tsx' } catch { $false }
}

function Show-Message($text) {
  (New-Object -ComObject WScript.Shell).Popup($text, 0, '여행 정산', 48) | Out-Null
}

# 깃에서 막 받은 폴더: 필요한 것을 설치하고 바탕 화면 아이콘과 단축키를 만든다
if (-not (Test-Path (Join-Path $root 'node_modules\vite'))) {
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    Show-Message "Node.js가 필요해요. https://nodejs.org 에서 설치한 뒤 다시 실행하세요."
    exit 1
  }
  $install = Start-Process cmd.exe -ArgumentList '/c', 'title settleup && npm ci' -WorkingDirectory $root -Wait -PassThru
  if ($install.ExitCode -ne 0) {
    Show-Message "설치하지 못했어요. 인터넷 연결을 확인하고 다시 실행하세요."
    exit 1
  }
  if (-not $NoShortcut) { & (Join-Path $PSScriptRoot 'make-shortcut.ps1') | Out-Null }
}

$ready = Test-App
if (-not $ready) {
  $server = Start-Process node -ArgumentList 'node_modules/vite/bin/vite.js', '--port', '5173', '--strictPort' `
    -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardError $log -PassThru
  for ($i = 0; $i -lt 40 -and -not $ready -and -not $server.HasExited; $i++) {
    Start-Sleep -Milliseconds 500
    $ready = Test-App
  }
}
if (-not $ready) {
  Show-Message "여행 정산을 켜지 못했어요.`n기록: $log"
  exit 1
}
if (-not $NoBrowser) { Start-Process $url }