# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Builds this fork's Windows installer on this PC, the same way the fork's CI does:
# stable channel, module system on, updates from the fork's GitHub Pages feed. The result
# is fluxer_desktop\dist-electron\velopack\fluxer_desktop-win-Setup.exe, which installs over
# an existing Fluxer and keeps its sign-in.
#
# Needs Node 26 and pnpm (run `pnpm install` once at the repo root), Rust with the MSVC
# toolchain, the Visual Studio C++ build tools, LLVM in C:\Program Files\LLVM, Git for
# Windows and the .NET SDK. Run it from anywhere:
#   powershell -ExecutionPolicy Bypass -File .github\fork\build-installer.ps1

$ErrorActionPreference = 'Stop'
[System.Diagnostics.Process]::GetCurrentProcess().PriorityClass = 'BelowNormal'

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$desktop = Join-Path $repo 'fluxer_desktop'
$llvm = 'C:\Program Files\LLVM\bin'
$gitBash = 'C:\Program Files\Git\bin\bash.exe'
$vpkDir = Join-Path $env:LOCALAPPDATA 'fluxer-fork-tools\velopack'
$vpk = Join-Path $vpkDir 'vpk.exe'

function Invoke-Step([string]$Name, [scriptblock]$Command) {
	Write-Host "=== $Name ($(Get-Date -Format HH:mm:ss))"
	& $Command
	if ($LASTEXITCODE -ne 0) { throw "$Name failed with exit code $LASTEXITCODE" }
}

# A generator in fluxer_app compares CSS text byte for byte, so the checkout has to keep LF.
if ((git -C $repo config core.autocrlf) -ne 'false') {
	throw 'This checkout turns line endings into CRLF, which breaks the web app build. Run: git config core.autocrlf false; git rm --cached -r -q .; git reset --hard (this throws away uncommitted changes).'
}

$env:Path = "$env:Path;$llvm;$(Split-Path $gitBash)"
$env:LIBCLANG_PATH = $llvm
$env:CC_wasm32_unknown_unknown = Join-Path $llvm 'clang.exe'
$env:AR_wasm32_unknown_unknown = Join-Path $llvm 'llvm-ar.exe'
$env:CARGO_BUILD_JOBS = [string][math]::Max(1, [math]::Floor([Environment]::ProcessorCount / 2))
$env:pnpm_config_pm_on_fail = 'ignore'
# fluxer_app's package scripts use POSIX shell syntax (VAR=value cmd), so pnpm runs them with Git Bash.
$env:pnpm_config_script_shell = $gitBash
$env:npm_config_script_shell = $gitBash

$now = (Get-Date).ToUniversalTime()
$env:BUILD_VERSION = '{0}.{1}{2:D2}.{3}' -f $now.Year, $now.Month, $now.Day, ($now.Hour * 10000 + $now.Minute * 100 + $now.Second)
$env:BUILD_CHANNEL = 'stable'
$env:NODE_ENV = 'production'
$env:FLUXER_DESKTOP_PRODUCTION = 'true'
$env:FLUXER_MODULES = '1'
$env:ELECTRON_ARCH = 'x64'
Remove-Item Env:FLUXER_OFFLINE -ErrorAction SilentlyContinue

Write-Host "Building Fluxer $env:BUILD_VERSION from $repo"
Invoke-Step 'Rust wasm32 target' { rustup target add wasm32-unknown-unknown }
$bindgenLine = Select-String -Path (Join-Path $repo 'Cargo.lock') -Pattern '^name = "wasm-bindgen"$' -Context 0, 1 | Select-Object -First 1
$bindgenVersion = $bindgenLine.Context.PostContext[0] -replace '^version = "(.+)"$', '$1'
$bindgen = Get-Command wasm-bindgen -ErrorAction SilentlyContinue
if (-not $bindgen -or (& wasm-bindgen --version) -notmatch [regex]::Escape($bindgenVersion)) {
	Invoke-Step "wasm-bindgen-cli $bindgenVersion" { cargo install wasm-bindgen-cli --version $bindgenVersion --locked }
}
if (-not (Test-Path $vpk)) {
	Invoke-Step 'Velopack CLI 1.2.0' { dotnet tool install --tool-path $vpkDir vpk --version 1.2.0 }
}

Set-Location $repo
Invoke-Step 'Desktop app' { pnpm --filter fluxer_desktop package:dir }

Set-Location $desktop
Remove-Item 'dist-electron\velopack' -Recurse -Force -ErrorAction SilentlyContinue
Invoke-Step 'Velopack installer' {
	& $vpk --yes pack --packId fluxer_desktop --packVersion $env:BUILD_VERSION --packDir 'dist-electron\win-unpacked' `
		--mainExe 'Fluxer.exe' --packTitle 'Fluxer' --packAuthors 'Fluxer Platform AB' --shortcuts 'Desktop,StartMenu' `
		--runtime 'win-x64' --icon 'build_resources\icons-stable\icon.ico' --outputDir 'dist-electron\velopack' --delta None
}
Get-ChildItem 'dist-electron\velopack' | Select-Object Name, @{n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } }
Write-Host "=== Done ($(Get-Date -Format HH:mm:ss)): $desktop\dist-electron\velopack\fluxer_desktop-win-Setup.exe"
