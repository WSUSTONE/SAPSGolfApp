#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const packageJsonPath = path.join(__dirname, '..', 'package.json');
const rootPackageJsonPath = path.join(__dirname, '..', '..', '..', 'package.json');

function getCurrentVersion() {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  return packageJson.version;
}

function bumpVersion(type = 'patch') {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const rootPackageJson = JSON.parse(fs.readFileSync(rootPackageJsonPath, 'utf8'));
  
  const currentVersion = packageJson.version;
  const [major, minor, patch] = currentVersion.split('.').map(Number);
  
  let newVersion;
  switch (type) {
    case 'major':
      newVersion = `${major + 1}.0.0`;
      break;
    case 'minor':
      newVersion = `${major}.${minor + 1}.0`;
      break;
    case 'patch':
    default:
      newVersion = `${major}.${minor}.${patch + 1}`;
      break;
  }
  
  // Update web package.json
  packageJson.version = newVersion;
  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
  
  // Update root package.json to match
  rootPackageJson.version = newVersion;
  fs.writeFileSync(rootPackageJsonPath, JSON.stringify(rootPackageJson, null, 2) + '\n');
  
  console.log(`✅ Web version bumped from ${currentVersion} to ${newVersion}`);
  console.log(`✅ Root version updated to ${newVersion}`);
  
  // Create git tag
  try {
    execSync(`git add "${packageJsonPath}" "${rootPackageJsonPath}"`, { stdio: 'inherit' });
    execSync(`git commit -m "chore(web): bump version to ${newVersion}"`, { stdio: 'inherit' });
    execSync(`git tag web-v${newVersion}`, { stdio: 'inherit' });
    console.log(`✅ Created git tag web-v${newVersion}`);
  } catch (error) {
    console.log('⚠️ Git operations failed, but version was updated in package.json');
  }
  
  return newVersion;
}

// CLI usage
const type = process.argv[2] || 'patch';
if (!['major', 'minor', 'patch'].includes(type)) {
  console.error('Usage: node bump-version.cjs [major|minor|patch]');
  process.exit(1);
}

bumpVersion(type);
