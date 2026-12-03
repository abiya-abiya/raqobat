param([string]$deck, [string]$pdf)
$deck = (Resolve-Path $deck).Path
$pdf = [System.IO.Path]::GetFullPath($pdf)
$pp = New-Object -ComObject PowerPoint.Application
try {
  $p = $pp.Presentations.Open($deck, $true, $false, $false)
  $p.SaveAs($pdf, 32)
  $p.Close()
} finally { $pp.Quit() }
$pdf
