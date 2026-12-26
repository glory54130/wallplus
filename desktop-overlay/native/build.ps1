# Build native Windows WPF WallPlus 主控台 (.NET Framework 4.8)
$ErrorActionPreference = "Stop"
$wpf = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\WPF"
$fx = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
$outExe = "$PSScriptRoot\..\WallPlus 主控台.exe"

& "$fx\csc.exe" /nologo /target:winexe /optimize+ /utf8output /warn:4 `
  /win32icon:"$PSScriptRoot\..\icon.ico" `
  /out:"$outExe" `
  /r:"$wpf\PresentationCore.dll" `
  /r:"$wpf\PresentationFramework.dll" `
  /r:"$wpf\WindowsBase.dll" `
  /r:"$fx\System.Xaml.dll" `
  /r:"$fx\System.Web.Extensions.dll" `
  /r:"$fx\System.Windows.Forms.dll" `
  /r:"$fx\System.Drawing.dll" `
  /r:"$fx\System.Security.dll" `
  "$PSScriptRoot\WallplusOverlay.cs"

if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

$item = Get-Item $outExe
$kb = [Math]::Round($item.Length / 1024, 1)
$hash = (Get-FileHash -Algorithm SHA256 -Path $outExe).Hash
Write-Host "Built: $($item.Name) ($kb KB, $($item.Length) bytes)"
Write-Host "SHA-256: $hash"
