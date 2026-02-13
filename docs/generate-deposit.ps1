# SAPS Golf App - Copyright Deposit Generator
# Generates a single text file with title page + concatenated source code
# Then extracts first 25 + last 25 pages worth of content

$projectRoot = "c:\Users\justo\Code\SAPSGolfApp"
$outputFile = "$projectRoot\docs\copyright-deposit-full.txt"
$depositFile = "$projectRoot\docs\copyright-deposit-first-last-25.txt"

# Title page content
$titlePage = @"
================================================================================

                        SOURCE CODE DEPOSIT

                         SAPS GOLF APP
                        Version 1.2.5

          A Golf League Management Software Suite

    Author:              Juston Morgan
    Date of Creation:    May 2025
    Date of Deposit:     February 2026
    
    Case Number:         1-15086295991

    Description:         Full-stack golf league management platform
                         consisting of a web application, mobile
                         application (iOS/Android), shared library,
                         and backend services.

    Technology Stack:    React, TypeScript, React Native, Expo,
                         Supabase (PostgreSQL), Edge Functions

    Components:          packages/web     - Web application
                         packages/mobile  - Mobile application
                         packages/shared  - Shared business logic
                         supabase/        - Backend functions

================================================================================


"@

# Files to include in the deposit (representative selection across all packages)
$filesToInclude = @(
    # Copyright notice (REQUIRED by Circular 61)
    "LICENSE",

    # Shared - Types and core services
    "packages\shared\src\types\supabase.ts",
    "packages\shared\src\services\draftService.ts",
    "packages\shared\src\services\discordService.ts",
    "packages\shared\src\services\authService.ts",
    "packages\shared\src\services\ServiceFactory.ts",
    "packages\shared\src\index.ts",
    
    # Web - Core components
    "packages\web\src\App.jsx",
    "packages\web\src\contexts\AuthContext.tsx",
    "packages\web\src\contexts\SupabaseContext.tsx",
    "packages\web\src\components\draft\DraftBoard.tsx",
    "packages\web\src\components\Layout.tsx",
    "packages\web\src\pages\Dashboard.tsx",
    "packages\web\src\pages\Leaderboard.tsx",
    "packages\web\src\pages\MatchDetails.tsx",
    "packages\web\src\pages\Settings.tsx",
    "packages\web\src\pages\admin\BannerManagement.tsx",
    "packages\web\src\pages\admin\DraftView.tsx",
    "packages\web\src\pages\admin\SessionMatchScorecard.tsx",
    "packages\web\src\components\admin\PlayerImpersonationDialog.tsx",
    
    # Mobile - Core screens and config
    "packages\mobile\App.js",
    "packages\mobile\src\screens\DraftStatusScreen.js",
    "packages\mobile\src\screens\ScoringScreen.js",
    "packages\mobile\src\screens\DashboardScreen.js",
    "packages\mobile\src\screens\LeaderboardScreen.js",
    "packages\mobile\src\screens\TeamScreen.js",
    "packages\mobile\src\contexts\AuthContext.js",
    "packages\mobile\src\config\supabase.js",
    "packages\mobile\src\styles\CommonStyles.js",
    "packages\mobile\src\components\golf\ScorecardPhoto.js",
    
    # Backend - Edge Functions
    "supabase\functions\discord-webhook\index.ts",
    "supabase\functions\discord-banner-trigger\index.ts",
    "supabase\functions\schedule-match-reminders\index.ts",
    
    # Documentation
    "packages\shared\docs\db-schema.md",
    "packages\shared\docs\db-functions.md"
)

Write-Host "Generating copyright deposit file..."
Write-Host ""

# Start with title page
$titlePage | Out-File -FilePath $outputFile -Encoding utf8

$fileCount = 0
foreach ($relPath in $filesToInclude) {
    $fullPath = Join-Path $projectRoot $relPath
    if (Test-Path $fullPath) {
        $fileCount++
        $separator = @"

================================================================================
FILE: $relPath
================================================================================

"@
        $separator | Out-File -FilePath $outputFile -Append -Encoding utf8
        Get-Content $fullPath -Raw | Out-File -FilePath $outputFile -Append -Encoding utf8
        Write-Host "  Added: $relPath"
    } else {
        Write-Host "  SKIPPED (not found): $relPath"
    }
}

Write-Host ""
Write-Host "Full deposit file: $outputFile"
Write-Host "Files included: $fileCount"

# Count total lines
$totalLines = (Get-Content $outputFile).Count
Write-Host "Total lines: $totalLines"

# For the first 25 + last 25 pages deposit:
# Standard page = ~55 lines (Courier 10pt, standard margins)
$linesPerPage = 55
$pagesNeeded = 25
$firstLines = $linesPerPage * $pagesNeeded   # 1375 lines
$lastLines = $linesPerPage * $pagesNeeded     # 1375 lines

$allLines = Get-Content $outputFile

if ($totalLines -le ($firstLines + $lastLines)) {
    Write-Host ""
    Write-Host "Total content fits within 50 pages - submitting entire file (Option D)"
    Copy-Item $outputFile $depositFile
} else {
    $firstPart = $allLines[0..($firstLines - 1)]
    $lastPart = $allLines[($totalLines - $lastLines)..($totalLines - 1)]
    
    $depositHeader = @"
================================================================================
SAPS GOLF APP - SOURCE CODE DEPOSIT
First 25 Pages + Last 25 Pages (per 37 CFR 202.20)
Case Number: 1-15086295991
Author: Juston Morgan
================================================================================

--- FIRST 25 PAGES ---

"@
    
    $middleSeparator = @"

================================================================================
[... MIDDLE PORTION OMITTED PER 37 CFR 202.20(c)(2)(vii) ...]
[Total source file contains $totalLines lines across $fileCount files]
================================================================================

--- LAST 25 PAGES ---

"@
    
    $depositHeader | Out-File -FilePath $depositFile -Encoding utf8
    ($firstPart -join "`n") | Out-File -FilePath $depositFile -Append -Encoding utf8
    $middleSeparator | Out-File -FilePath $depositFile -Append -Encoding utf8
    ($lastPart -join "`n") | Out-File -FilePath $depositFile -Append -Encoding utf8
    
    $depositLines = (Get-Content $depositFile).Count
    Write-Host ""
    Write-Host "Deposit file (first 25 + last 25 pages): $depositFile"
    Write-Host "Deposit lines: $depositLines (approx $([math]::Ceiling($depositLines / $linesPerPage)) pages)"
}

Write-Host ""
Write-Host "NEXT STEPS:"
Write-Host "  1. Open the deposit file in a text editor or Word"
Write-Host "  2. Set font to Courier New, 10pt"
Write-Host "  3. Print/export to PDF"
Write-Host "  4. Upload the PDF to the eCO portal"
Write-Host ""
