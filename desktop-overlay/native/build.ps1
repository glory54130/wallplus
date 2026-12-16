# Build native ~134KB Windows WPF Wallplus Transparent Danmaku Helper (.NET Framework 4.8)
$wpf = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\WPF"
$fx = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
& "$fx\csc.exe" /nologo /target:winexe /optimize+ /utf8output `
  /win32icon:"$PSScriptRoot\..\icon.ico" `
  /out:"$PSScriptRoot\..\Wallplus-透明彈幕小幫手.exe" `
  /r:"$wpf\PresentationCore.dll" `
  /r:"$wpf\PresentationFramework.dll" `
  /r:"$wpf\WindowsBase.dll" `
  /r:"$fx\System.Xaml.dll" `
  /r:"$fx\System.Web.Extensions.dll" `
  /r:"$fx\System.Windows.Forms.dll" `
  /r:"$fx\System.Drawing.dll" `
  "$PSScriptRoot\WallplusOverlay.cs"
