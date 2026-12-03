param([string]$deck, [string]$outDir)
$deck = (Resolve-Path $deck).Path
New-Item -ItemType Directory -Force $outDir | Out-Null
$outDir = (Resolve-Path $outDir).Path
Get-ChildItem $outDir -Filter 'slide-*.png' | Remove-Item -Force
$pp = New-Object -ComObject PowerPoint.Application
try {
  $p = $pp.Presentations.Open($deck, $true, $false, $false)
  foreach ($s in $p.Slides) { $s.Export((Join-Path $outDir ("slide-{0}.png" -f $s.SlideIndex)), "PNG", 1600, 900) }
  $p.Close()
} finally { $pp.Quit() }
Get-ChildItem $outDir -Filter 'slide-*.png' | ForEach-Object { $_.FullName }
