# SAPS Golf App - Branch Setup Script
# This script sets up the Git branching strategy

Write-Host "🌳 Setting up SAPS Golf App branching strategy..." -ForegroundColor Green

# Ensure we're in the right directory
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

# Check if we're in a git repository
if (-not (Test-Path ".git")) {
    Write-Host "❌ Error: Not in a Git repository!" -ForegroundColor Red
    exit 1
}

# Get current branch
$currentBranch = git branch --show-current
Write-Host "📍 Current branch: $currentBranch" -ForegroundColor Yellow

# Ensure we're on main/master
if ($currentBranch -ne "main" -and $currentBranch -ne "master") {
    Write-Host "⚠️  Warning: Not on main/master branch. Switching to main..." -ForegroundColor Yellow
    git checkout main 2>$null
    if ($LASTEXITCODE -ne 0) {
        git checkout master 2>$null
        if ($LASTEXITCODE -ne 0) {
            Write-Host "❌ Error: Could not find main or master branch!" -ForegroundColor Red
            exit 1
        }
        $mainBranch = "master"
    } else {
        $mainBranch = "main"
    }
} else {
    $mainBranch = $currentBranch
}

Write-Host "✅ Using '$mainBranch' as the main branch" -ForegroundColor Green

# Pull latest changes
Write-Host "📥 Pulling latest changes..." -ForegroundColor Blue
git pull origin $mainBranch

# Create develop branch
Write-Host "🔧 Creating develop branch..." -ForegroundColor Blue
git checkout -b develop 2>$null
if ($LASTEXITCODE -eq 0) {
    git push -u origin develop
    Write-Host "✅ Created and pushed develop branch" -ForegroundColor Green
} else {
    Write-Host "⚠️  Develop branch already exists, switching to it..." -ForegroundColor Yellow
    git checkout develop
    git pull origin develop
}

# Create staging branch
Write-Host "🧪 Creating staging branch..." -ForegroundColor Blue
git checkout $mainBranch
git checkout -b staging 2>$null
if ($LASTEXITCODE -eq 0) {
    git push -u origin staging
    Write-Host "✅ Created and pushed staging branch" -ForegroundColor Green
} else {
    Write-Host "⚠️  Staging branch already exists, switching to it..." -ForegroundColor Yellow
    git checkout staging
    git pull origin staging
}

# Return to main branch
git checkout $mainBranch

Write-Host ""
Write-Host "🎉 Branch setup complete!" -ForegroundColor Green
Write-Host ""
Write-Host "📋 Branch structure:" -ForegroundColor Cyan
Write-Host "  $mainBranch (production) - App Store releases" -ForegroundColor White
Write-Host "  staging (pre-production) - TestFlight testing" -ForegroundColor White
Write-Host "  develop (integration) - Feature integration" -ForegroundColor White
Write-Host ""
Write-Host "🔧 Next steps:" -ForegroundColor Cyan
Write-Host "1. Set up GitHub branch protection rules (see instructions below)" -ForegroundColor White
Write-Host "2. Add EXPO_TOKEN secret to GitHub repository" -ForegroundColor White
Write-Host "3. Create your first feature branch: git checkout -b feature/your-feature" -ForegroundColor White
Write-Host ""
Write-Host "🔒 GitHub Branch Protection Setup:" -ForegroundColor Cyan
Write-Host "Go to: https://github.com/YOUR_USERNAME/SAPSGolfApp/settings/branches" -ForegroundColor White
Write-Host ""
Write-Host "For '$mainBranch' branch:" -ForegroundColor Yellow
Write-Host "  ✅ Require a pull request before merging" -ForegroundColor White
Write-Host "  ✅ Require approvals: 1" -ForegroundColor White
Write-Host "  ✅ Require status checks to pass before merging" -ForegroundColor White
Write-Host "  ✅ Require branches to be up to date before merging" -ForegroundColor White
Write-Host "  ❌ Allow force pushes" -ForegroundColor White
Write-Host ""
Write-Host "For 'staging' branch:" -ForegroundColor Yellow
Write-Host "  ✅ Require a pull request before merging" -ForegroundColor White
Write-Host "  ✅ Require approvals: 1" -ForegroundColor White
Write-Host "  ✅ Require status checks to pass before merging" -ForegroundColor White
Write-Host ""
Write-Host "📱 EAS Build Profiles:" -ForegroundColor Cyan
Write-Host "  develop → preview (internal distribution)" -ForegroundColor White
Write-Host "  staging → testing (TestFlight)" -ForegroundColor White
Write-Host "  $mainBranch → production (App Store)" -ForegroundColor White
