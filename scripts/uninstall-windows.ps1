# Open Cozydict's registered per-user uninstaller; keep user data.
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'This uninstaller requires Windows.' }
$appId = 'io.github.zachzhao1984.cozydict'
$key = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\${appId}_is1"
if (-not (Test-Path -LiteralPath $key)) { throw 'Cozydict was not found in the current user account. Portable ZIP installations must be removed manually.' }
$entry = Get-ItemProperty -LiteralPath $key
if ($entry.DisplayName -cne 'Cozydict' -or $entry.UninstallString -notmatch '^"([^"\r\n]+\\unins[0-9]{3}\.exe)"$') {
    throw 'Registered uninstall information does not match Cozydict.'
}
$uninstaller = $Matches[1]
$metadata = Join-Path ([IO.Path]::GetDirectoryName($uninstaller)) 'nsh\app.json'
if (-not (Test-Path -LiteralPath $uninstaller -PathType Leaf) -or -not (Test-Path -LiteralPath $metadata -PathType Leaf)) {
    throw 'Cozydict installation or uninstaller is missing.'
}
$app = Get-Content -LiteralPath $metadata -Raw | ConvertFrom-Json
if ($app.id -cne $appId -or $app.name -cne 'Cozydict') { throw 'Installation metadata does not match Cozydict.' }
Write-Host 'Opening the Cozydict uninstall wizard...'
$process = Start-Process -FilePath $uninstaller -Wait -PassThru
if ($process.ExitCode -ne 0) { throw "Uninstallation did not complete (exit code $($process.ExitCode))." }
Write-Host 'Cozydict was removed. User data and history were kept.'
