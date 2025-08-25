const fs = require('fs');
const { execSync } = require('child_process');
const path = require('path');

// Get the next version based on the highest SemVer tag in the repo
function getNextVersion() {
  try {
    // List all tags and find the highest SemVer (consider both vX.Y.Z and X.Y.Z)
    const allTagsRaw = execSync('git tag --list').toString();
    const allTags = allTagsRaw
      .split('\n')
      .map(t => t.trim())
      .filter(Boolean);

    const parseSemver = (tag) => {
      const t = tag.startsWith('v') ? tag.slice(1) : tag;
      const m = t.match(/^(\d+)\.(\d+)\.(\d+)$/);
      if (!m) return null;
      return { major: +m[1], minor: +m[2], patch: +m[3], raw: t };
    };

    const valid = allTags
      .map(parseSemver)
      .filter(Boolean);

    let baseVersion;
    if (valid.length) {
      // Sort descending by major, minor, patch
      valid.sort((a, b) =>
        b.major - a.major || b.minor - a.minor || b.patch - a.patch
      );
      const top = valid[0];
      baseVersion = `${top.major}.${top.minor}.${top.patch + 1}`;
    } else {
      // Fallback: package.json version or 0.0.1
      const packageJson = JSON.parse(
        fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')
      );
      baseVersion = packageJson.version || '0.0.1';
    }

    // Ensure the suggested version is not already tagged; if it is, bump patch until free
    const tagExists = (v) => allTags.includes(`v${v}`) || allTags.includes(v);
    const [maj, min, startPat] = baseVersion.split('.').map(Number);
    let pat = startPat;
    while (tagExists(`${maj}.${min}.${pat}`)) {
      pat += 1;
    }
    return `${maj}.${min}.${pat}`;
  } catch (error) {
    console.error('Error getting version, using default:', error.message);
    return '0.0.1';
  }
}

// Get current git commit hash (short)
function getGitCommitHash() {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch (error) {
    console.warn('Error getting git commit hash:', error.message);
    return 'unknown';
  }
}

// Get current branch name
function getGitBranch() {
  try {
    return execSync('git rev-parse --abbrev-ref HEAD').toString().trim();
  } catch (error) {
    console.warn('Error getting git branch:', error.message);
    return 'unknown';
  }
}

// Generate environment variables for the build
function generateEnvVars() {
  const version = process.env.VERSION || getNextVersion();
  const commitHash = getGitCommitHash();
  const branch = getGitBranch();
  const buildDate = new Date().toISOString();
  
  // For CI/CD, we'll output these as environment variables
  if (process.env.CI) {
    console.log(`::set-output name=APP_VERSION::${version}`);
    console.log(`::set-output name=BUILD_INFO::${version}+${commitHash} (${branch})`);
  }
  
  return {
    VERSION: version,
    COMMIT_HASH: commitHash,
    BRANCH: branch,
    BUILD_DATE: buildDate,
  };
}

module.exports = {
  getNextVersion,
  getGitCommitHash,
  getGitBranch,
  generateEnvVars,
};

// If run directly, output the version info
if (require.main === module) {
  const envVars = generateEnvVars();
  console.log('Version Info:');
  console.log(JSON.stringify(envVars, null, 2));
  
  // For CI/CD, output the version in a GitHub Actions-friendly way
  if (process.env.CI) {
    console.log(`::set-output name=version::${envVars.VERSION}`);
  }
}
