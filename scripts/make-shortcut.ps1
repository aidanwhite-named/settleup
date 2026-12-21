# 바탕 화면에 '여행 정산' 바로가기와 단축키(Ctrl+Alt+S)를 만든다. 다시 실행하면 새로 고친다.
param([string]$Hotkey = 'Ctrl+Alt+S')
$root = Split-Path $PSScriptRoot
$path = Join-Path ([Environment]::GetFolderPath('Desktop')) '여행 정산.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
$s.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSScriptRoot\launch.ps1`""
$s.WorkingDirectory = $root
$s.IconLocation = "$PSScriptRoot\settleup.ico"
$s.Hotkey = $Hotkey
$s.WindowStyle = 7
$s.Description = '여행 정산 열기'
$s.Save()
"$path ($($s.Hotkey))"