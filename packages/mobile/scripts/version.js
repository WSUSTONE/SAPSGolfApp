const fs = require('fs');
const { execSync } = require('child_process');
const path = require('path');

// Get the next version based on the latest git tag
function getNextVersion() {
  try {
    // Get the latest tag
    const latestTag = execSync('git describe --tags --abbrev=0 2>/dev/null || echo ""').toString().trim();
    
    if (latestTag) {
      // Remove 'v' prefix if present
      const version = latestTag.startsWith('v') ? latestTag.slice(1) : latestTag;
      
      // Increment patch version
      const [major, minor, patch] = version.split('.').map(Number);
      return `${major}.${minor}.${patch + 1}`;
    }
    
    // Fallback to package.json version if no tags found
    const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
    if (packageJson.version) {
      return packageJson.version;
    }
    
    return '0.0.1';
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
