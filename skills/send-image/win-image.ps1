param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('size', 'resize')]
  [string]$Mode,
  [Parameter(Mandatory = $true)]
  [string]$Path,
  [string]$Out,
  [int]$Edge = 2560,
  [int]$Quality = 85
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

try {
  $source = [System.Drawing.Image]::FromFile([System.IO.Path]::GetFullPath($Path))
  try {
    if ($Mode -eq 'size') {
      [Console]::Out.WriteLine("$($source.Width) $($source.Height)")
      exit 0
    }
    if ([string]::IsNullOrWhiteSpace($Out)) { throw 'missing Out' }
    $longest = [Math]::Max($source.Width, $source.Height)
    $ratio = if ($longest -gt $Edge) { $Edge / [double]$longest } else { 1.0 }
    $width = [Math]::Max(1, [int][Math]::Round($source.Width * $ratio))
    $height = [Math]::Max(1, [int][Math]::Round($source.Height * $ratio))
    $bitmap = New-Object -TypeName System.Drawing.Bitmap -ArgumentList @(
      $width,
      $height,
      [System.Drawing.Imaging.PixelFormat]::Format24bppRgb
    )
    try {
      $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.Clear([System.Drawing.Color]::White)
        $graphics.DrawImage($source, 0, 0, $width, $height)
      } finally {
        $graphics.Dispose()
      }
      $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
        Where-Object { $_.MimeType -eq 'image/jpeg' } |
        Select-Object -First 1
      if ($null -eq $codec) { throw 'jpeg encoder unavailable' }
      $parameters = New-Object -TypeName System.Drawing.Imaging.EncoderParameters -ArgumentList 1
      $parameters.Param[0] = New-Object -TypeName System.Drawing.Imaging.EncoderParameter -ArgumentList @(
        [System.Drawing.Imaging.Encoder]::Quality,
        [long]$Quality
      )
      $bitmap.Save([System.IO.Path]::GetFullPath($Out), $codec, $parameters)
    } finally {
      $bitmap.Dispose()
    }
  } finally {
    $source.Dispose()
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
