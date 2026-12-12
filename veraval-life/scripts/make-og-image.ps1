$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$width = 1200
$height = 630
$bitmap = New-Object System.Drawing.Bitmap $width, $height
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$graphics.Clear([System.Drawing.Color]::FromArgb(255, 7, 6, 12))

function Fill-Mark($originX, $originY, $scale, $flat, $brush) {
  $count = $flat.Count / 2
  $points = New-Object System.Drawing.PointF[] $count
  for ($i = 0; $i -lt $count; $i++) {
    $x = [single]($originX + [double]$flat[$i * 2] * $scale)
    $y = [single]($originY + [double]$flat[$i * 2 + 1] * $scale)
    $points[$i] = New-Object System.Drawing.PointF $x, $y
  }
  $graphics.FillPolygon($brush, $points)
}

$cyan = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 46, 242, 255))
$magenta = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 43, 214))
$orange = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 106, 26))
$paper = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 244, 236))

Fill-Mark 86 128 12 @(5, 27, 13, 5, 18, 5, 10, 27) $cyan
Fill-Mark 86 128 12 @(13, 27, 21, 5, 27, 5, 19, 27) $magenta
$graphics.FillRectangle($orange, 0, ($height - 16), $width, 16)

$eyebrow = New-Object System.Drawing.Font 'Segoe UI', 20, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$title = New-Object System.Drawing.Font 'Impact', 108, ([System.Drawing.FontStyle]::Italic), ([System.Drawing.GraphicsUnit]::Pixel)
$city = New-Object System.Drawing.Font 'Impact', 62, ([System.Drawing.FontStyle]::Italic), ([System.Drawing.GraphicsUnit]::Pixel)
$lead = New-Object System.Drawing.Font 'Segoe UI', 28, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$credit = New-Object System.Drawing.Font 'Segoe UI', 18, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)

$textX = 470
$graphics.DrawString('VERAVAL, GUJARAT', $eyebrow, $cyan, $textX, 132)
$graphics.DrawString('VERAVAL', $title, $cyan, ($textX - 8), 176)
$graphics.DrawString('VERAVAL', $title, $magenta, $textX, 168)
$graphics.DrawString('CITY', $city, $cyan, ($textX + 96), 286)
$graphics.DrawString('CITY', $city, $magenta, ($textX + 104), 278)
$graphics.FillRectangle($orange, $textX, 368, 430, 8)
$graphics.DrawString('Walk a mapped kilometre of the coast.', $lead, $paper, $textX, 400)
$graphics.DrawString('FREE IN THE BROWSER    @gohelboy', $credit, $cyan, $textX, 470)

$out = Join-Path $PSScriptRoot '..\public\og.png'
$bitmap.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$bitmap.Dispose()
$cyan.Dispose()
$magenta.Dispose()
$orange.Dispose()
$paper.Dispose()
