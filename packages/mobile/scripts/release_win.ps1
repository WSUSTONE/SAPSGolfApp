# ─────────────────────────────────────────────────────────────────────────────
# release_win.ps1 — SAPS Golf mobile release script (Windows)
#
# Generates release notes, bumps the version, creates a git tag, then kicks
# off an EAS build.
#
# Usage:
#   .\scripts\release_win.ps1 [profile] [platform] [bump-type]
#
#   profile   production | testing | preview   (default: production)
#   platform  all | android | ios             (default: all)
#   bump-type patch | minor | major           (default: patch)
#
# Examples:
#   .\scripts\release_win.ps1                          # production, all platforms, patch bump
#   .\scripts\release_win.ps1 production android       # production Android only
#   .\scripts\release_win.ps1 testing all patch        # testing build, patch bump
#   .\scripts\release_win.ps1 production all minor     # minor version bump
# ─────────────────────────────────────────────────────────────────────────────

$ErrorActionPreference = "Stop"

$PROFILE_ARG = if ($args.Count -ge 1) { $args[0] } else { "production" }
$PLATFORM_ARG = if ($args.Count -ge 2) { $args[1] } else { "all" }
$BUMP_TYPE_ARG = if ($args.Count -ge 3) { $args[2] } else { "patch" }

# ── Validate args ─────────────────────────────────────────────────────────────
$validProfiles = @("production", "testing", "preview", "development")
if ($validProfiles -notcontains $PROFILE_ARG) {
    Write-Host "[ERROR] Invalid profile: $PROFILE_ARG"
    Write-Host "   Valid profiles: production, testing, preview, development"
    exit 1
}

$validPlatforms = @("all", "android", "ios")
if ($validPlatforms -notcontains $PLATFORM_ARG) {
    Write-Host "[ERROR] Invalid platform: $PLATFORM_ARG"
    Write-Host "   Valid platforms: all, android, ios"
    exit 1
}

$validBumpTypes = @("patch", "minor", "major")
if ($validBumpTypes -notcontains $BUMP_TYPE_ARG) {
    Write-Host "[ERROR] Invalid bump type: $BUMP_TYPE_ARG"
    Write-Host "   Valid bump types: patch, minor, major"
    exit 1
}

$SCRIPT_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location "$SCRIPT_DIR\.."

Write-Host ""
Write-Host "[SAPS Golf Release]"
Write-Host "   Profile:  $PROFILE_ARG"
Write-Host "   Platform: $PLATFORM_ARG"
Write-Host "   Bump:     $BUMP_TYPE_ARG"
Write-Host ""

# ── Pre-flight checks ─────────────────────────────────────────────────────────
$gitStatus = git status --porcelain -- . ':!CHANGELOG.md' 2>&1
if ($LASTEXITCODE -eq 0 -and $gitStatus) {
    Write-Host "[ERROR] Uncommitted changes detected. Commit or stash before releasing."
    git status --short
    exit 1
}

# ── Generate notes + bump version + tag ───────────────────────────────────────
Write-Host "[INFO] Bumping version ($BUMP_TYPE_ARG)..."
node scripts/bump-version.js $BUMP_TYPE_ARG

$VERSION = node -p "require('./package.json').version"
Write-Host ""
Write-Host "[INFO] Tagged v$VERSION"

# ── EAS build ─────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "[INFO] Starting EAS build - profile: $PROFILE_ARG, platform: $PLATFORM_ARG"
Write-Host ""

if ($PLATFORM_ARG -eq "all") {
    eas build --profile $PROFILE_ARG --platform all --non-interactive
} elseif ($PLATFORM_ARG -eq "android") {
    eas build --profile $PROFILE_ARG --platform android --non-interactive
} elseif ($PLATFORM_ARG -eq "ios") {
    eas build --profile $PROFILE_ARG --platform ios --non-interactive
}

if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] EAS build failed with exit code $LASTEXITCODE"
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "[SUCCESS] Release v$VERSION submitted to EAS!"
Write-Host "   Check build status: https://expo.dev/accounts/sapsgolf/projects/saps-golf/builds"
Write-Host ""
Write-Host "[INFO] Release notes written to CHANGELOG.md"
