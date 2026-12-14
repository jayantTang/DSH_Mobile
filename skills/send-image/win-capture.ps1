param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('screenshot', 'clipboard', 'region')]
  [string]$Mode,
  [Parameter(Mandatory = $true)]
  [string]$Out
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public static class DshDpi {
  [DllImport("user32.dll")]
  public static extern bool SetProcessDPIAware();
}
"@
try { [DshDpi]::SetProcessDPIAware() | Out-Null } catch { }

function Save-Png([System.Drawing.Bitmap]$bitmap, [string]$target) {
  $bitmap.Save([System.IO.Path]::GetFullPath($target), [System.Drawing.Imaging.ImageFormat]::Png)
}

try {
  if ($Mode -eq 'clipboard') {
    if (-not [System.Windows.Forms.Clipboard]::ContainsImage()) {
      [Console]::Error.WriteLine('clipboard has no image')
      exit 4
    }
    $image = [System.Windows.Forms.Clipboard]::GetImage()
    if ($null -eq $image) {
      [Console]::Error.WriteLine('clipboard image is unavailable')
      exit 4
    }
    try {
      $bitmap = New-Object -TypeName System.Drawing.Bitmap -ArgumentList @(
        $image.Width,
        $image.Height
      )
      try {
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try { $graphics.DrawImageUnscaled($image, 0, 0) } finally { $graphics.Dispose() }
        Save-Png $bitmap $Out
      } finally {
        $bitmap.Dispose()
      }
    } finally {
      $image.Dispose()
    }
    exit 0
  }

  $bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
  if ($Mode -eq 'screenshot') {
    $bitmap = New-Object -TypeName System.Drawing.Bitmap -ArgumentList @(
      $bounds.Width,
      $bounds.Height
    )
    try {
      $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $graphics.CopyFromScreen($bounds.Left, $bounds.Top, 0, 0, $bounds.Size)
      } finally {
        $graphics.Dispose()
      }
      Save-Png $bitmap $Out
    } finally {
      $bitmap.Dispose()
    }
    exit 0
  }

  $script:form = New-Object System.Windows.Forms.Form
  $script:form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
  $script:form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
  $script:form.Bounds = $bounds
  $script:form.TopMost = $true
  $script:form.ShowInTaskbar = $false
  $script:form.BackColor = [System.Drawing.Color]::Black
  $script:form.Opacity = 0.35
  $script:form.Cursor = [System.Windows.Forms.Cursors]::Cross
  $script:form.KeyPreview = $true
  $script:start = $null
  $script:end = $null
  $script:cancelled = $false

  $script:form.Add_MouseDown({
    param($sender, $event)
    if ($event.Button -eq [System.Windows.Forms.MouseButtons]::Left) {
      $script:start = $event.Location
      $script:end = $event.Location
    }
  })
  $script:form.Add_MouseMove({
    param($sender, $event)
    if ($null -ne $script:start) {
      $script:end = $event.Location
      $script:form.Invalidate()
    }
  })
  $script:form.Add_MouseUp({
    param($sender, $event)
    if ($null -ne $script:start) {
      $script:end = $event.Location
      $script:form.Close()
    }
  })
  $script:form.Add_KeyDown({
    param($sender, $event)
    if ($event.KeyCode -eq [System.Windows.Forms.Keys]::Escape) {
      $script:cancelled = $true
      $script:form.Close()
    }
  })
  $script:form.Add_Paint({
    param($sender, $event)
    if ($null -ne $script:start -and $null -ne $script:end) {
      $x = [Math]::Min($script:start.X, $script:end.X)
      $y = [Math]::Min($script:start.Y, $script:end.Y)
      $w = [Math]::Abs($script:end.X - $script:start.X)
      $h = [Math]::Abs($script:end.Y - $script:start.Y)
      $pen = New-Object -TypeName System.Drawing.Pen -ArgumentList @(
        [System.Drawing.Color]::FromArgb(255, 65, 118, 230),
        2
      )
      try {
        $event.Graphics.DrawRectangle($pen, $x, $y, $w, $h)
      } finally {
        $pen.Dispose()
      }
    }
  })
  [void]$script:form.ShowDialog()
  $script:form.Dispose()

  if ($script:cancelled -or $null -eq $script:start -or $null -eq $script:end) { exit 2 }
  $x = [Math]::Min($script:start.X, $script:end.X)
  $y = [Math]::Min($script:start.Y, $script:end.Y)
  $width = [Math]::Abs($script:end.X - $script:start.X)
  $height = [Math]::Abs($script:end.Y - $script:start.Y)
  if ($width -lt 1 -or $height -lt 1) { exit 2 }

  $bitmap = New-Object -TypeName System.Drawing.Bitmap -ArgumentList @($width, $height)
  try {
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
      $target = New-Object -TypeName System.Drawing.Size -ArgumentList @($width, $height)
      $graphics.CopyFromScreen($bounds.Left + $x, $bounds.Top + $y, 0, 0, $target)
    } finally {
      $graphics.Dispose()
    }
    Save-Png $bitmap $Out
  } finally {
    $bitmap.Dispose()
  }
  exit 0
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
