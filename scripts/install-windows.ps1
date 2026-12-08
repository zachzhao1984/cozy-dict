# Install the latest Cozydict release for the current Windows user.
$ErrorActionPreference = 'Stop'

if ($env:OS -ne 'Windows_NT') { throw 'This installer requires Windows.' }
$architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
if ($architecture -ne 'AMD64') { throw "Unsupported Windows architecture: $architecture. Cozydict provides an x86-64 installer." }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$repository = 'zachzhao1984/cozy-dict'
$headers = @{ 'User-Agent' = 'Cozydict-installer'; 'Accept' = 'application/vnd.github+json' }
$release = Invoke-RestMethod -Uri "https://api.github.com/repos/$repository/releases/latest" -Headers $headers
$tag = [string]$release.tag_name
if ($tag -notmatch '^v\d+\.\d+\.\d+$') { throw 'Latest release has an unsupported version tag.' }
$name = "Cozydict-$($tag.Substring(1))-windows-x86_64-setup.exe"
$assets = @($release.assets | Where-Object { $_.name -ceq $name })
if ($assets.Count -ne 1) { throw "Release does not contain $name." }
$asset = $assets[0]
$expectedUrl = "https://github.com/$repository/releases/download/$tag/$name"
if ($asset.browser_download_url -cne $expectedUrl -or $asset.digest -cnotmatch '^sha256:[0-9a-f]{64}$') {
    throw 'Release asset URL or SHA-256 is invalid.'
}
$tempDir = Join-Path ([IO.Path]::GetTempPath()) ("cozydict-install-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tempDir | Out-Null
try {
    $installer = Join-Path $tempDir $name
    Write-Host "Downloading Cozydict $tag..."
    Invoke-WebRequest -Uri $expectedUrl -Headers $headers -OutFile $installer -UseBasicParsing
    $actual = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -cne $asset.digest.Substring(7)) { throw 'Downloaded installer SHA-256 mismatch.' }
    Write-Host 'Opening the Cozydict installation wizard...'
    $process = Start-Process -FilePath $installer -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Installation did not complete (exit code $($process.ExitCode))." }
    Write-Host 'Cozydict installation completed.'
} finally {
    Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
}
