# Drives the real wvlgcast.exe window with mouse clicks, the way a person would.
# Walks the Windows UI Automation tree, finds every clickable control and
# activates it, then reports anything that broke.
#
#   powershell -ExecutionPolicy Bypass -File tools/e2e/real-window.ps1
#   powershell -ExecutionPolicy Bypass -File tools/e2e/real-window.ps1 -Exe build\bin\wvlgcast.exe
#   powershell -ExecutionPolicy Bypass -File tools/e2e/real-window.ps1 -Keep
#
# Screenshots of the window go to tools/e2e/out/real/.
# NOTE: this file must stay ASCII-only. Cyrillic in a .ps1 breaks Windows
# PowerShell 5.1, which reads scripts using the system code page.

param(
  [string]$Exe = '',
  [switch]$Keep,
  [int]$Pause = 500
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -AssemblyName System.Drawing

$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not $Exe) { $Exe = Join-Path $repo 'build\bin\wvlgcast.exe' }
if (-not (Test-Path $Exe)) { throw "no such exe: $Exe" }

$outDir = Join-Path $PSScriptRoot ('out\real\' + (Get-Date -Format 'yyyy-MM-dd_HHmmss'))
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$problems = New-Object System.Collections.Generic.List[string]
$step = 0

# Cyrillic literals cannot appear in this file (see the note at the top), so the
# few Russian labels we need are kept as base64 and decoded at run time.
function Ru([string]$b64) { [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64)) }
$stopMirror = Ru '0J7RgdGC0LDQvdC+0LLQuNGC0Ywg0LfQtdGA0LrQsNC70L4='

function Note($msg) { Write-Host "   . $msg" }
function Problem($msg) {
  $script:problems.Add($msg)
  Write-Host "   ! $msg" -ForegroundColor Yellow
}

function Save-Window([string]$name) {
  $script:step++
  $file = Join-Path $outDir ('{0:00}-{1}.png' -f $script:step, ($name -replace '[^A-Za-z0-9_.-]', '_'))
  try {
    $bounds = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle).Current.BoundingRectangle
    $w = [int]$bounds.Width; $h = [int]$bounds.Height
    if ($w -le 0 -or $h -le 0) { return $null }
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen([int]$bounds.X, [int]$bounds.Y, 0, 0, (New-Object System.Drawing.Size $w, $h))
    $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
    return $file
  } catch {
    Problem ("could not save screenshot: " + $_.Exception.Message)
    return $null
  }
}

# --- start the app ---------------------------------------------------------
Get-Process wvlgcast -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 400

Write-Host "-> launching $Exe"
$p = Start-Process -FilePath $Exe -PassThru
Start-Sleep -Seconds 8
$p.Refresh()
if ($p.HasExited) { throw "the app exited right after launch (code $($p.ExitCode))" }

$root = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
if (-not $root) { throw "no window handle; the window did not appear" }
Write-Host ("-> window: '" + $root.Current.Name + "'")

# --- collect clickable controls -------------------------------------------
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker

# Clickable controls are re-read from the live tree every round: switching a
# view rebuilds the page, and references collected earlier go stale.
function Get-Clickables($el, $depth, $list) {
  if ($depth -gt 8) { return }
  $child = $walker.GetFirstChild($el)
  while ($child -ne $null) {
    try {
      $inv = $child.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
      if ($inv -ne $null) {
        $r = $child.Current.BoundingRectangle
        if ($r.Width -ge 2 -and $r.Height -ge 2) {
          $list.Add([pscustomobject]@{ Name = $child.Current.Name; El = $child })
        }
      }
    } catch {}
    Get-Clickables $child ($depth + 1) $list
    try { $child = $walker.GetNextSibling($child) } catch { $child = $null }
  }
}

$fresh = New-Object System.Collections.Generic.List[object]
Get-Clickables $root 0 $fresh
Write-Host ("-> clickable controls found: " + $fresh.Count)
Save-Window 'start' | Out-Null

# --- click each one --------------------------------------------------------
$clicked = 0
$skipped = 0
$done = @{}
$order = @()
$unnamed = 0
$unnamedKinds = @{}

for ($round = 0; $round -lt 80; $round++) {
  $p.Refresh()
  if ($p.HasExited) { Problem 'the app closed while clicking'; break }

  $controls = New-Object System.Collections.Generic.List[object]
  Get-Clickables $root 0 $controls

  $target = $null
  $targetName = $null
  foreach ($c in $controls) {
    $n = $c.Name
    if ([string]::IsNullOrWhiteSpace($n)) {
      $unnamed++
      $kind = $c.El.Current.ControlType.ProgrammaticName -replace 'ControlType\.', ''
      $key = $kind + '/' + $c.El.Current.ClassName
      if (-not $unnamedKinds.ContainsKey($key)) { $unnamedKinds[$key] = 0 }
      $unnamedKinds[$key]++
      continue
    }
    if (-not $done.ContainsKey($n)) { $target = $c; $targetName = $n; break }
  }
  if (-not $target) { break }

  $done[$targetName] = $true
  $order += $targetName

  # A disabled button cannot be pressed — that is normal (the form asks for
  # input first), so we note it instead of calling it a failure.
  if (-not $target.El.Current.IsEnabled) {
    Note ("skipped (disabled): " + $targetName)
    $skipped++
    continue
  }

  try {
    $inv = $target.El.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
    $inv.Invoke()
    $clicked++
    Note ("clicked: " + $targetName)
  } catch {
    # The view may have redrawn between collecting and pressing. Try once more
    # with a freshly read element before calling it a real problem.
    Start-Sleep -Milliseconds 250
    $again = $null
    $retry = New-Object System.Collections.Generic.List[object]
    Get-Clickables $root 0 $retry
    foreach ($c in $retry) { if ($c.Name -eq $targetName) { $again = $c; break } }
    if ($again) {
      try {
        $again.El.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
        $clicked++
        Note ("clicked (after redraw): " + $targetName)
      } catch {
        Problem ("could not click '" + $targetName + "': " + $_.Exception.Message)
      }
    } else {
      Note ("gone before the press (transient): " + $targetName)
    }
  }
  Start-Sleep -Milliseconds $Pause
}

if ($unnamed -gt 0) {
  Note ("unnamed clickable controls seen: " + $unnamed + " (no name for screen readers)")
  foreach ($k in $unnamedKinds.Keys) { Note ("   " + $k + " x" + $unnamedKinds[$k]) }
}

# A mirror run may have started; make sure it is stopped before we leave.
$p.Refresh()
if (-not $p.HasExited) {
  try {
    $stop = $root.FindFirst(
      [System.Windows.Automation.TreeScope]::Descendants,
      (New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::NameProperty, $stopMirror)))
    if ($stop) {
      $stop.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      Note 'stopped the mirror before exit'
      Start-Sleep -Milliseconds 800
    }
  } catch {}
  Save-Window 'after-clicks' | Out-Null
}

# --- report ----------------------------------------------------------------
$p.Refresh()
if ($p.HasExited) { Problem 'the app is no longer running at the end of the run' }

$report = [pscustomobject]@{
  when     = (Get-Date).ToString('o')
  exe      = $Exe
  controls = $clicked
  clicked  = $clicked
  skipped  = $skipped
  names    = $order
  unnamed  = $unnamed
  unnamedKinds = $unnamedKinds
  problems = $problems
}
$report | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 (Join-Path $outDir 'report.json')

Write-Host ''
Write-Host '----------------------------------------'
Write-Host ("clicked: " + $clicked + ", skipped (disabled): " + $skipped +
            ", unnamed: " + $unnamed + ", problems: " + $problems.Count)
foreach ($m in $problems) { Write-Host ("  - " + $m) }
Write-Host ("report and screenshots: " + $outDir)

if (-not $Keep) {
  Get-Process wvlgcast -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Write-Host 'the app was closed'
} else {
  Write-Host 'the app is left running (-Keep)'
}

if ($problems.Count -gt 0) { exit 1 }
exit 0
