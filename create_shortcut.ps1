$ws = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop 'USCIS Case Checker.lnk'
$s = $ws.CreateShortcut($shortcutPath)
$s.TargetPath = 'C:\Users\prati\Documents\Antigravity\Browser Automation\launcher.vbs'
$s.WorkingDirectory = 'C:\Users\prati\Documents\Antigravity\Browser Automation'
$s.Description = 'USCIS Case Status Checker'
$s.IconLocation = 'shell32.dll,13'
$s.Save()
Write-Host "Desktop shortcut created at: $shortcutPath"
