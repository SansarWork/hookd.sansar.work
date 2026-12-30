# Install hookd from GitHub releases on Windows.
#
# Usage:
#   irm <install-script-url> | iex
#   .\install.ps1 [-Version VERSION] [-InstallDir DIR] [-NoPathUpdate]
#
# Environment:
#   HOOKD_VERSION      Release version to install (default: latest)
#   HOOKD_INSTALL_DIR  Directory for hookd.exe (default: $HOME\.local\bin)

[CmdletBinding()]
param(
    [string]$Version = $env:HOOKD_VERSION,
    [string]$InstallDir = $env:HOOKD_INSTALL_DIR,
    [switch]$NoPathUpdate,
    [switch]$Help
)

if ($Help) {
    @"
hookd installer for Windows

Usage:
  irm <install-script-url> | iex
  .\install.ps1 [-Version VERSION] [-InstallDir DIR] [-NoPathUpdate]

Options:
  -Version VERSION   Release version to install (default: latest)
  -InstallDir DIR    Install directory (default: `$HOME\.local\bin)
  -NoPathUpdate      Do not add the install directory to the user PATH
  -Help              Show this help

Environment:
  HOOKD_VERSION      Same as -Version
  HOOKD_INSTALL_DIR  Same as -InstallDir
"@ | Write-Host
    return
}

$HookdPreviousErrorAction = $ErrorActionPreference
$ErrorActionPreference = 'Stop'
$HookdTmp = $null

function Get-HookdFile {
    param(
        [string]$Uri,
        [string]$OutFile
    )
    if ($PSVersionTable.PSVersion.Major -ge 6) {
        Invoke-WebRequest -Uri $Uri -OutFile $OutFile
    } else {
        Invoke-WebRequest -Uri $Uri -OutFile $OutFile -UseBasicParsing
    }
}

try {
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    } catch {
        # TLS 1.2 is already the default on modern PowerShell/.NET.
    }

    $HookdRepo = if ($env:HOOKD_REPO) { $env:HOOKD_REPO } else { 'SansarWork/hookd' }
    $HookdVersion = "$Version".Trim().TrimStart([char]'v')
    if ($HookdVersion -ieq 'latest') { $HookdVersion = '' }
    if ($HookdVersion -and $HookdVersion -notmatch '^[0-9A-Za-z._-]+$') {
        throw "Invalid version '$Version'"
    }
    $HookdReleaseUrl = if ($HookdVersion) {
        "https://github.com/$HookdRepo/releases/download/v$HookdVersion"
    } else {
        "https://github.com/$HookdRepo/releases/latest/download"
    }

    $HookdArch = $null
    try {
        $HookdArch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
    } catch {
        $HookdArch = $null
    }
    if ([string]::IsNullOrWhiteSpace($HookdArch)) {
        $HookdArch = $env:PROCESSOR_ARCHITECTURE
        if ($env:PROCESSOR_ARCHITEW6432) { $HookdArch = $env:PROCESSOR_ARCHITEW6432 }
    }
    if ([string]::IsNullOrWhiteSpace($HookdArch)) { $HookdArch = 'unknown' }

    $HookdAsset = $null
    switch ($HookdArch.ToLowerInvariant()) {
        'x64' {
            $HookdAsset = 'hookd-windows-x64.exe'
        }
        'amd64' {
            $HookdAsset = 'hookd-windows-x64.exe'
        }
        'arm64' {
            $HookdAsset = 'hookd-windows-arm64.exe'
        }
        default {
            throw "Unsupported Windows architecture '$HookdArch' (supported: x64 and arm64)"
        }
    }

    if ([string]::IsNullOrWhiteSpace($InstallDir)) {
        $HookdHome = $null
        if ($HOME) { $HookdHome = $HOME }
        if ([string]::IsNullOrWhiteSpace($HookdHome) -and $env:USERPROFILE) { $HookdHome = $env:USERPROFILE }
        if ([string]::IsNullOrWhiteSpace($HookdHome)) {
            try { $HookdHome = [Environment]::GetFolderPath('UserProfile') } catch { $HookdHome = $null }
        }
        if ([string]::IsNullOrWhiteSpace($HookdHome)) { throw 'Cannot determine a home directory; pass -InstallDir DIR' }
        $InstallDir = Join-Path $HookdHome '.local\bin'
    }
    $HookdInstallDir = [System.IO.Path]::GetFullPath($InstallDir)
    $HookdCompareDir = $HookdInstallDir.TrimEnd([char[]]@('\', '/'))
    New-Item -ItemType Directory -Force -Path $HookdInstallDir | Out-Null

    $HookdTmp = Join-Path ([System.IO.Path]::GetTempPath()) ('hookd-install-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $HookdTmp -Force | Out-Null
    $HookdSumPath = Join-Path $HookdTmp ($HookdAsset + '.sha256')
    $HookdBinPath = Join-Path $HookdTmp $HookdAsset

    $HookdLabel = if ($HookdVersion) { $HookdVersion } else { 'latest' }
    Write-Host "Downloading hookd ($HookdLabel) for Windows $HookdArch..."
    Get-HookdFile -Uri "$HookdReleaseUrl/${HookdAsset}.sha256" -OutFile $HookdSumPath
    Get-HookdFile -Uri "$HookdReleaseUrl/$HookdAsset" -OutFile $HookdBinPath

    $HookdSumText = [System.IO.File]::ReadAllText($HookdSumPath)
    $HookdExpected = (($HookdSumText.Trim() -split '\s+')[0]).ToLowerInvariant()
    if ($HookdExpected -notmatch '^[0-9a-f]{64}$') {
        throw "Invalid checksum file for $HookdAsset"
    }
    $HookdActual = (Get-FileHash -LiteralPath $HookdBinPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($HookdActual -ne $HookdExpected) {
        throw "Checksum mismatch for $HookdAsset (expected $HookdExpected, got $HookdActual)"
    }

    $HookdTarget = Join-Path $HookdInstallDir 'hookd.exe'
    $HookdStaging = Join-Path $HookdInstallDir ('.hookd-' + [Guid]::NewGuid().ToString('N') + '.exe')
    Copy-Item -LiteralPath $HookdBinPath -Destination $HookdStaging -Force
    try {
        Move-Item -LiteralPath $HookdStaging -Destination $HookdTarget -Force
    } catch {
        # Move-Item -Force cannot always replace an existing file on Windows PowerShell 5.1.
        try {
            [System.IO.File]::Copy($HookdStaging, $HookdTarget, $true)
        } finally {
            Remove-Item -LiteralPath $HookdStaging -Force -ErrorAction SilentlyContinue
        }
    }

    if (-not $NoPathUpdate) {
        $HookdUserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
        $HookdInUserPath = $false
        if ($HookdUserPath) {
            foreach ($HookdEntry in ($HookdUserPath -split ';')) {
                if ($HookdEntry.TrimEnd([char[]]@('\', '/')) -ieq $HookdCompareDir) {
                    $HookdInUserPath = $true
                    break
                }
            }
        }
        if (-not $HookdInUserPath) {
            $HookdNewUserPath = if ([string]::IsNullOrWhiteSpace($HookdUserPath)) {
                $HookdInstallDir
            } else {
                "$HookdUserPath;$HookdInstallDir"
            }
            [Environment]::SetEnvironmentVariable('Path', $HookdNewUserPath, 'User')
            Write-Host "Added $HookdInstallDir to your user PATH. Open a new terminal to use it."
        }
        $HookdInProcessPath = $false
        foreach ($HookdEntry in ($env:Path -split ';')) {
            if ($HookdEntry.TrimEnd([char[]]@('\', '/')) -ieq $HookdCompareDir) {
                $HookdInProcessPath = $true
                break
            }
        }
        if (-not $HookdInProcessPath) {
            $env:Path = "$HookdInstallDir;$env:Path"
        }
    }

    Write-Host "Installed hookd to $HookdTarget"
    try {
        $HookdVersionOutput = & $HookdTarget --version 2>$null
        if ($LASTEXITCODE -eq 0 -and $HookdVersionOutput) {
            Write-Host $HookdVersionOutput
        }
    } catch {
        # The binary is installed; a version probe failure is not fatal.
    }

    Write-Host ''
    Write-Host 'Next: hookd init'
} catch {
    Write-Host "hookd-install: error: $($_.Exception.Message)" -ForegroundColor Red
    throw
} finally {
    if ($HookdTmp -and (Test-Path -LiteralPath $HookdTmp)) {
        Remove-Item -LiteralPath $HookdTmp -Recurse -Force -ErrorAction SilentlyContinue
    }
    $ErrorActionPreference = $HookdPreviousErrorAction
}
