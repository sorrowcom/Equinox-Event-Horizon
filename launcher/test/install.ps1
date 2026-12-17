# Tests the real Windows files on a throwaway machine (CI only: it installs and uninstalls software).
#  1. Installs Equinox Launcher 3.0.0 from its release, checked against its SHA256SUMS.
#  2. Seeds 3.0-style data: settings on port 8123 and a wallpaper, in the Equinox Launcher folder.
#  3. Installs this build over it and checks it upgrades in place and keeps that data.
#  4. Uninstalls and checks the app is gone but the user's data stays.
#  5. Runs the portable file with a "Shirasaya Data" folder next to it and checks it uses that folder.
# Usage: pwsh launcher/test/install.ps1 <folder with the built .exe files>
param([Parameter(Mandatory)] [string] $Out)
$ErrorActionPreference = "Stop"
$setup = Get-ChildItem $Out -Filter "Shirasaya-*-setup-x64.exe" | Select-Object -First 1
$portable = Get-ChildItem $Out -Filter "Shirasaya-*-portable-x64.exe" | Select-Object -First 1
$version = ($setup.Name -replace "^Shirasaya-|-setup-x64\.exe$", "")
$work = Join-Path $env:RUNNER_TEMP "install-test"
New-Item -ItemType Directory -Force $work | Out-Null

function Wait-Server([int] $Port, [string] $Want) {
	foreach ($i in 1..60) {
		Start-Sleep -Seconds 1
		try {
			$body = (Invoke-WebRequest "http://127.0.0.1:$Port$Want" -UseBasicParsing -TimeoutSec 2).Content
			if ($body) { return $body }
		} catch {}
	}
	throw "Nothing answered on port $Port within 60 seconds."
}
function Stop-Launcher { Get-Process "Shirasaya Launcher", "Shirasaya-*" -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep -Seconds 2 }
function Get-Entries { Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*" -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -match "Equinox|Shirasaya" } }

# 1. Equinox 3.0.0, as people really have it.
$old = "https://github.com/sorrowcom/Equinox-Event-Horizon/releases/download/v3.0.0"
Invoke-WebRequest "$old/Equinox-Launcher-3.0.0-setup-x64.exe" -OutFile "$work\old-setup.exe" -UseBasicParsing
Invoke-WebRequest "$old/SHA256SUMS.txt" -OutFile "$work\old-sums.txt" -UseBasicParsing
$want = ((Get-Content "$work\old-sums.txt" | Where-Object { $_ -match "Equinox-Launcher-3.0.0-setup-x64.exe" }) -split "\s+")[0]
if ((Get-FileHash "$work\old-setup.exe").Hash -ne $want) { throw "The 3.0.0 installer doesn't match its published checksum." }
Start-Process "$work\old-setup.exe" -ArgumentList "/S" -Wait
if (-not (Get-Entries)) { throw "Equinox 3.0.0 didn't install." }
"3.0.0 installed"

# 2. 3.0-style data.
$legacy = Join-Path $env:APPDATA "Equinox Launcher"
New-Item -ItemType Directory -Force "$legacy\wallpapers" | Out-Null
'{"port":8123,"autoStart":true,"checkUpdates":false,"openOnStart":false}' | Set-Content "$legacy\settings.json" -Encoding ascii
[IO.File]::WriteAllBytes("$legacy\wallpapers\carried-over.jpg", [byte[]](0xFF, 0xD8, 0xFF, 0xD9))

# 3. Update to this build.
Start-Process $setup.FullName -ArgumentList "/S" -Wait
$entries = @(Get-Entries)
if ($entries.Count -ne 1) { throw "Expected one entry in Installed apps after updating, found $($entries.Count): $($entries.DisplayName -join ', ')" }
$exe = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Depth 2 -Filter "Shirasaya Launcher.exe" | Select-Object -First 1
if (-not $exe) { throw "Shirasaya Launcher.exe wasn't installed." }
Start-Process $exe.FullName
$health = Wait-Server 8123 "/api/health" | ConvertFrom-Json
if ($health.version -ne $version) { throw "The server on 8123 reports $($health.version), expected $version." }
$walls = Wait-Server 8123 "/api/wallpapers"
if ($walls -notmatch "carried-over") { throw "The wallpaper from the Equinox folder didn't carry over: $walls" }
"Updated over 3.0.0: one Installed apps entry, settings and wallpapers kept, version $version"
Stop-Launcher

# 4. Uninstall.
$uninstaller = Get-ChildItem $exe.DirectoryName -Filter "Uninstall*.exe" | Select-Object -First 1
Start-Process $uninstaller.FullName -ArgumentList "/S" -Wait
Start-Sleep -Seconds 5
if (Test-Path $exe.FullName) { throw "The app is still there after uninstalling." }
if (Get-Entries) { throw "Installed apps still lists Shirasaya after uninstalling." }
if (-not (Test-Path "$legacy\settings.json")) { throw "Uninstalling removed the user's settings." }
"Uninstalled; user data kept"

# 5. Portable, with its own data folder.
$pdir = Join-Path $work "portable"
New-Item -ItemType Directory -Force "$pdir\Shirasaya Data" | Out-Null
Copy-Item $portable.FullName $pdir
'{"port":8124,"autoStart":true,"checkUpdates":false,"openOnStart":false}' | Set-Content "$pdir\Shirasaya Data\settings.json" -Encoding ascii
Start-Process (Join-Path $pdir $portable.Name)
$health = Wait-Server 8124 "/api/health" | ConvertFrom-Json
if ($health.version -ne $version) { throw "The portable server reports $($health.version), expected $version." }
if (-not (Test-Path "$pdir\Shirasaya Data\logs")) { throw "The portable launcher didn't use its Shirasaya Data folder." }
"Portable uses its own folder, version $version"
Stop-Launcher
"INSTALL TEST: PASS"
