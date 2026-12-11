param(
    [switch]$SetAsDefault
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$vbsPath = Join-Path $scriptDir 'open-md.vbs'
$commandValue = "wscript.exe `"$vbsPath`" `"%1`""

# 1. Right-click context menu for .md and .markdown files (HKCU - no admin needed)
foreach ($ext in @('.md', '.markdown')) {
    $shellKey = "HKCU:\Software\Classes\SystemFileAssociations\$ext\shell\OpenInMDViewer"
    $cmdKey   = "$shellKey\command"
    New-Item -Path $cmdKey -Force | Out-Null
    Set-ItemProperty -Path $shellKey -Name '(Default)' -Value 'פתח ב-MD Viewer'
    Set-ItemProperty -Path $shellKey -Name 'Icon' -Value 'imageres.dll,-102'
    Set-ItemProperty -Path $cmdKey   -Name '(Default)' -Value $commandValue
}

# 2. Register ProgID using Microsoft-signed wscript.exe (compatible with Windows Smart App Control)
$progIdKey = 'HKCU:\Software\Classes\LocalMDViewer.md'
New-Item -Path "$progIdKey\shell\open\command" -Force | Out-Null
New-Item -Path "$progIdKey\DefaultIcon" -Force | Out-Null
Set-ItemProperty -Path $progIdKey -Name '(Default)' -Value 'MD Viewer'
Set-ItemProperty -Path $progIdKey -Name 'FriendlyTypeName' -Value 'Markdown Document'
Set-ItemProperty -Path "$progIdKey\DefaultIcon" -Name '(Default)' -Value 'imageres.dll,-102'
Set-ItemProperty -Path "$progIdKey\shell\open" -Name 'FriendlyAppName' -Value 'MD Viewer'
Set-ItemProperty -Path "$progIdKey\shell\open\command" -Name '(Default)' -Value $commandValue

# Clean up old unsigned exe registration if present
Remove-Item -Path 'HKCU:\Software\Classes\Applications\MDViewer.exe' -Recurse -Force -ErrorAction SilentlyContinue

# Register in OpenWithProgids for .md
$openWithKey = 'HKCU:\Software\Classes\.md\OpenWithProgids'
New-Item -Path $openWithKey -Force | Out-Null
New-ItemProperty -Path $openWithKey -Name 'LocalMDViewer.md' -Value '' -PropertyType String -Force | Out-Null

if ($SetAsDefault) {
    # Note: On Windows 11, UserChoice hash protects default overrides if already set,
    # so we set HKCU:\Software\Classes\.md default as fallback.
    Set-ItemProperty -Path 'HKCU:\Software\Classes\.md' -Name '(Default)' -Value 'LocalMDViewer.md'
}

Write-Host "Installed Local MD Viewer context menu successfully!" -ForegroundColor Green
Write-Host "Command: $commandValue"
