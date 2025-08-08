# 🌳 SAPS Golf App - Git Branching Strategy

## Overview
This document outlines the Git branching strategy for the SAPS Golf App, designed to support automated EAS builds and seamless deployment workflows.

## Branch Structure

```
main (production)           # 🚀 App Store releases
├── staging                 # 🧪 Pre-production testing  
├── develop                 # 🔧 Integration branch
└── feature/feature-name    # ⚡ Individual features
```

## Branch Purposes

### 🚀 `main` Branch (Production)
- **Purpose**: Production-ready code for App Store releases
- **Protection**: Requires 1 PR review, no direct pushes
- **EAS Profile**: `production`
- **App Name**: "SAPS Golf"
- **Bundle ID**: `com.wsustone.saptsgolf.app`
- **Automation**: Builds production version (manual App Store submission)

### 🧪 `staging` Branch (Pre-Production)
- **Purpose**: Final testing before production release
- **EAS Profile**: `testing`
- **App Name**: "SAPS Golf (Testing)"
- **Bundle ID**: `com.wsustone.saptsgolf.app.testing`
- **Automation**: Auto-builds and submits to TestFlight

### 🔧 `develop` Branch (Integration)
- **Purpose**: Integration of completed features
- **EAS Profile**: `preview`
- **App Name**: "SAPS Golf (Preview)"
- **Bundle ID**: `com.wsustone.saptsgolf.app` (internal distribution)
- **Automation**: Auto-builds preview versions for internal testing

### ⚡ `feature/*` Branches
- **Purpose**: Individual feature development
- **EAS Profile**: `development` (manual builds only)
- **Naming**: `feature/description-of-feature`
- **Examples**: `feature/player-stats`, `feature/tournament-scoring`

## Workflow Process

### 1. Feature Development
```bash
# Create feature branch from develop
git checkout develop
git pull origin develop
git checkout -b feature/player-stats-enhancement

# Develop and test locally
# Optional: Build development version for testing
eas build --platform ios --profile development

# Create PR to develop when ready
```

### 2. Integration Testing
```bash
# Merge feature to develop (via PR)
# Auto-build preview version triggered by GitHub Actions
```

### 3. Staging Release
```bash
# Merge develop to staging (via PR)
# Auto-build testing version + submit to TestFlight
```

### 4. Production Release
```bash
# Merge staging to main (via PR)
# Build production version (manual submission to App Store)
eas build --platform all --profile production
eas submit --platform all --latest
```

## EAS Build Profiles

| Branch | Profile | App Variant | Distribution | Auto-Submit |
|--------|---------|-------------|--------------|-------------|
| `feature/*` | `development` | `development` | Internal | No |
| `develop` | `preview` | `preview` | Internal | No |
| `staging` | `testing` | `testing` | TestFlight | Yes |
| `main` | `production` | `production` | App Store | Manual |

## Version Management

- **Base Version**: 1.0.0
- **Testing**: 1.0.0-testing
- **Preview**: 1.0.0-preview
- **Production**: 1.0.0
- **Build Number**: Auto-incremented via GitHub Actions run number

## GitHub Actions Automation

### Automatic Triggers
- **Push to `develop`**: Builds preview version
- **Push to `staging`**: Builds testing version + submits to TestFlight
- **Push to `main`**: Builds production version (manual submission)

### Manual Triggers
- **Workflow Dispatch**: Manual builds with custom platform/profile selection

## Branch Protection Rules

### `main` Branch
- ✅ Require pull request reviews (1 reviewer)
- ✅ Require status checks to pass
- ✅ Require branches to be up to date before merging
- ❌ Allow force pushes
- ❌ Allow deletions

### `staging` Branch
- ✅ Require pull request reviews (1 reviewer)
- ✅ Require status checks to pass
- ❌ Allow force pushes

### `develop` Branch
- ✅ Require status checks to pass
- ❌ Require pull request reviews (for faster iteration)

## Setup Instructions

### 1. Create Branches
```bash
# From current main/master branch
git checkout -b develop
git push -u origin develop

git checkout main
git checkout -b staging  
git push -u origin staging
```

### 2. Configure GitHub Secrets
Add these secrets to your GitHub repository:
- `EXPO_TOKEN`: Your Expo access token

### 3. Set Up Branch Protection
Configure branch protection rules in GitHub repository settings.

### 4. First Feature Branch
```bash
git checkout develop
git checkout -b feature/your-first-feature
# Make changes and create PR to develop
```

## Best Practices

### Feature Development
- Always branch from `develop`
- Use descriptive branch names: `feature/description`
- Keep features small and focused
- Test locally before creating PR

### Pull Requests
- Provide clear descriptions
- Include testing instructions
- Link to related issues
- Request review from team lead

### Releases
- Test thoroughly in `staging` before merging to `main`
- Use semantic versioning for releases
- Tag production releases: `git tag v1.0.0`
- Write clear release notes

## Troubleshooting

### Build Failures
- Check EAS dashboard for detailed logs
- Verify environment variables are set correctly
- Ensure bundle identifiers match App Store Connect

### TestFlight Issues
- Verify Apple credentials are configured
- Check App Store Connect for processing status
- Ensure app exists in App Store Connect

### Branch Conflicts
- Regularly sync feature branches with develop
- Use `git rebase` for cleaner history
- Resolve conflicts locally before pushing

## Resources

- [EAS Build Documentation](https://docs.expo.dev/build/introduction/)
- [EAS Submit Documentation](https://docs.expo.dev/submit/introduction/)
- [GitHub Actions for Expo](https://github.com/expo/expo-github-action)
