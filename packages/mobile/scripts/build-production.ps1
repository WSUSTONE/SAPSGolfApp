# SAPS Golf - Production Build Script (PowerShell)
Write-Host "🏌️ Building SAPS Golf for Production Environment..." -ForegroundColor Green

# Load production environment variables
if (Test-Path ".env.production") {
    Get-Content ".env.production" | ForEach-Object {
        if ($_ -match "^([^#][^=]+)=(.*)$") {
            [Environment]::SetEnvironmentVariable($matches[1], $matches[2], "Process")
        }
    }
}

Write-Host "📈 Incrementing version number..." -ForegroundColor Yellow
npm version patch --no-git-tag-version

Write-Host "📱 Building for both platforms..." -ForegroundColor Yellow
eas build --profile production --non-interactive

Write-Host "✅ Production build completed!" -ForegroundColor Green
Write-Host "📧 Check your email or EAS dashboard for build status" -ForegroundColor Cyan
Write-Host "🚀 Ready for App Store submission!" -ForegroundColor Magenta
