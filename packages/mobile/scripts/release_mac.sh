#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# release.sh — SAPS Golf mobile release script
#
# Generates release notes, bumps the version, creates a git tag, then kicks
# off an EAS build.
#
# Usage:
#   ./scripts/release.sh [profile] [platform] [bump-type]
#
#   profile   production | testing | preview   (default: production)
#   platform  all | android | ios             (default: all)
#   bump-type patch | minor | major           (default: patch)
#
# Examples:
#   ./scripts/release.sh                          # production, all platforms, patch bump
#   ./scripts/release.sh production android       # production Android only
#   ./scripts/release.sh testing all patch        # testing build, patch bump
#   ./scripts/release.sh production all minor     # minor version bump
# ─────────────────────────────────────────────────────────────────────────────

set -e

PROFILE=${1:-production}
PLATFORM=${2:-all}
BUMP_TYPE=${3:-patch}

# ── Validate args ─────────────────────────────────────────────────────────────
if [[ ! "$PROFILE" =~ ^(production|testing|preview|development)$ ]]; then
  echo "❌ Invalid profile: $PROFILE"
  echo "   Valid profiles: production, testing, preview, development"
  exit 1
fi

if [[ ! "$PLATFORM" =~ ^(all|android|ios)$ ]]; then
  echo "❌ Invalid platform: $PLATFORM"
  echo "   Valid platforms: all, android, ios"
  exit 1
fi

if [[ ! "$BUMP_TYPE" =~ ^(patch|minor|major)$ ]]; then
  echo "❌ Invalid bump type: $BUMP_TYPE"
  echo "   Valid bump types: patch, minor, major"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/.."

echo ""
echo "🏌️  SAPS Golf Release"
echo "   Profile:  $PROFILE"
echo "   Platform: $PLATFORM"
echo "   Bump:     $BUMP_TYPE"
echo ""

# ── Pre-flight checks ─────────────────────────────────────────────────────────
if [[ -n "$(git status --porcelain -- . ':!CHANGELOG.md')" ]]; then
  echo "❌ Uncommitted changes detected. Commit or stash before releasing."
  git status --short
  exit 1
fi

# ── Generate notes + bump version + tag ───────────────────────────────────────
echo "📈 Bumping version ($BUMP_TYPE)..."
node scripts/bump-version.js "$BUMP_TYPE"

VERSION=$(node -p "require('./package.json').version")
echo ""
echo "🏷️  Tagged v$VERSION"

# ── EAS build ─────────────────────────────────────────────────────────────────
echo ""
echo "📱 Starting EAS build — profile: $PROFILE, platform: $PLATFORM"
echo ""

if [[ "$PLATFORM" == "all" ]]; then
  eas build --profile "$PROFILE" --platform all --non-interactive
elif [[ "$PLATFORM" == "android" ]]; then
  eas build --profile "$PROFILE" --platform android --non-interactive
elif [[ "$PLATFORM" == "ios" ]]; then
  eas build --profile "$PROFILE" --platform ios --non-interactive
fi

echo ""
echo "✅ Release v$VERSION submitted to EAS!"
echo "   Check build status: https://expo.dev/accounts/sapsgolf/projects/saps-golf/builds"
echo ""
echo "📋 Release notes written to CHANGELOG.md"
