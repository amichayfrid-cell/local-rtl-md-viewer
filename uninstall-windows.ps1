$ErrorActionPreference = 'SilentlyContinue'

foreach ($ext in @('.md', '.markdown')) {
    Remove-Item -Path "HKCU:\Software\Classes\SystemFileAssociations\$ext\shell\OpenInMDViewer" -Recurse -Force
}
Remove-Item -Path 'HKCU:\Software\Classes\LocalMDViewer.md' -Recurse -Force
Remove-ItemProperty -Path 'HKCU:\Software\Classes\.md\OpenWithProgids' -Name 'LocalMDViewer.md' -Force

Write-Host "Uninstalled Local MD Viewer Windows integration." -ForegroundColor Yellow
