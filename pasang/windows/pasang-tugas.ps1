# Daftar tugas "ScanPesan": mula bila laptop hidup (sebelum log masuk), tiada had masa,
# tetap jalan guna bateri, dan cuba semula jika gagal.
param([Parameter(Mandatory = $true)][string]$Root)
$bat = Join-Path $Root 'pasang\windows\mula.bat'
$action = New-ScheduledTaskAction -Execute $bat -WorkingDirectory $Root
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 999 `
  -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'ScanPesan' -Action $action -Trigger $trigger -Principal $principal `
  -Settings $settings -Force | Out-Null
Write-Host '  Tugas ScanPesan didaftarkan.'
