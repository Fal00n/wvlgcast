# Скачивает scrcpy (в него уже входит adb) в папку bin/ для встраивания в приложение.
#
# Запуск из корня репозитория:
#   powershell -ExecutionPolicy Bypass -File tools\fetch-deps.ps1
#
# Проверяет архив по SHA-256, чтобы гарантировать подлинность файлов.

$ErrorActionPreference = 'Stop'

$version = '5.2'
$sha256  = 'f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa'
$url     = "https://github.com/Genymobile/scrcpy/releases/download/v$version/scrcpy-win64-v$version.zip"

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$bin  = Join-Path $root 'bin'
$zip  = Join-Path $env:TEMP "scrcpy-win64-v$version.zip"

Write-Host "Скачивание: $url"
Invoke-WebRequest -Uri $url -OutFile $zip

$hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
if ($hash -ne $sha256) {
    throw "Неверный SHA-256 архива: $hash (ожидался $sha256)"
}
Write-Host "SHA-256 совпал."

$extract = Join-Path $env:TEMP "scrcpy-$version-extract"
if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
Expand-Archive -Path $zip -DestinationPath $extract -Force

$src = Join-Path $extract "scrcpy-win64-v$version"
New-Item -ItemType Directory -Force -Path $bin | Out-Null

$files = @(
    'adb.exe', 'AdbWinApi.dll', 'AdbWinUsbApi.dll',
    'scrcpy.exe', 'scrcpy-server',
    'avcodec-63.dll', 'avformat-63.dll', 'avutil-61.dll',
    'SDL3.dll', 'libusb-1.0.dll', 'swresample-7.dll'
)
foreach ($f in $files) {
    Copy-Item (Join-Path $src $f) $bin -Force
}

Write-Host "Готово. Компоненты лежат в: $bin"
