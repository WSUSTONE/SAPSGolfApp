# SAPS Golf - Testing Build Script (PowerShell)
Write-Host "🏌️ Building SAPS Golf for Testing Environment..." -ForegroundColor Green

# Load testing environment variables
if (Test-Path ".env.testing") {
    Get-Content ".env.testing" | ForEach-Object {
        if ($_ -match "^([^#][^=]+)=(.*)$") {
            [Environment]::SetEnvironmentVariable($matches[1], $matches[2], "Process")
        }
    }
}

Write-Host "📱 Building for both platforms..." -ForegroundColor Yellow
eas build --profile testing --non-interactive

Write-Host "✅ Testing build completed!" -ForegroundColor Green
Write-Host "📧 Check your email or EAS dashboard for build status" -ForegroundColor Cyan
