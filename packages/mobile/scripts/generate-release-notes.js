#!/usr/bin/env node
'use strict';

/**
 * generate-release-notes.js
 *
 * Generates mobile release notes from conventional commits between two git refs.
 * Filters to commits that are mobile-relevant (scope includes "mobile" or "core").
 * Writes/prepends to CHANGELOG.md and stages it for the next commit.
 *
 * Usage:
 *   node scripts/generate-release-notes.js [--from <ref>] [--to <ref>] [--dry-run]
 *
 * Options:
 *   --from <ref>   Start ref (default: last git tag)
 *   --to <ref>     End ref (default: HEAD)
 *   --dry-run      Print to stdout only, don't write CHANGELOG.md or git add
 *   --version <v>  Override version label (default: read from package.json)
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// ─── Config ──────────────────────────────────────────────────────────────────

const MOBILE_DIR = path.join(__dirname, '..');
const REPO_ROOT = path.join(MOBILE_DIR, '../../');
const CHANGELOG_PATH = path.join(MOBILE_DIR, 'CHANGELOG.md');

// Section labels ordered for output
const SECTIONS = [
  { type: 'feat',     label: 'Features' },
  { type: 'fix',      label: 'Bug Fixes' },
  { type: 'perf',     label: 'Performance' },
  { type: 'refactor', label: 'Improvements' },
  { type: 'test',     label: 'Tests' },
  { type: 'chore',    label: 'Maintenance' },
  { type: 'other',    label: 'Other Changes' },
];

// A commit is mobile-relevant when its scope includes one of these tokens.
// "web" alone is excluded.
const MOBILE_SCOPE_TOKENS = new Set(['mobile', 'core']);

// ─── Helpers ─────────────────────────────────────────────────────────────────

function run(cmd, opts = {}) {
  return execSync(cmd, { encoding: 'utf8', cwd: REPO_ROOT, ...opts }).trim();
}

function getLastTag() {
  try {
    return run('git describe --tags --abbrev=0');
  } catch {
    return null;
  }
}

function getPreviousTag(currentTag) {
  try {
    return run(`git describe --tags --abbrev=0 ${currentTag}^`);
  } catch {
    return null;
  }
}

function getVersion() {
  return JSON.parse(fs.readFileSync(path.join(MOBILE_DIR, 'package.json'), 'utf8')).version;
}

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { from: null, to: 'HEAD', dryRun: false, version: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--from') opts.from = args[++i];
    else if (args[i] === '--to') opts.to = args[++i];
    else if (args[i] === '--dry-run') opts.dryRun = true;
    else if (args[i] === '--version') opts.version = args[++i];
  }
  return opts;
}

// ─── Commit parsing ──────────────────────────────────────────────────────────

function getCommits(from, to) {
  const range = from ? `${from}..${to}` : to;
  let log;
  try {
    log = run(`git log ${range} --pretty=format:"%H|||%s" --no-merges`);
  } catch {
    return [];
  }
  if (!log) return [];
  return log.split('\n').map(line => {
    const sep = line.indexOf('|||');
    return {
      hash: line.substring(0, 7),
      subject: sep >= 0 ? line.slice(sep + 3) : line.slice(8),
    };
  }).filter(c => c.subject);
}

/**
 * Parse a conventional commit subject.
 * Returns { type, scope, breaking, description } or null if not conventional.
 */
function parseConventional(subject) {
  const m = subject.match(/^(\w+)(?:\(([^)]+)\))?(!?):\s*(.+)$/);
  if (!m) return null;
  return {
    type: m[1].toLowerCase(),
    scope: m[2] ? m[2].toLowerCase() : null,
    breaking: m[3] === '!',
    description: m[4].trim(),
  };
}

/**
 * Returns true when a commit scope includes a mobile-relevant token.
 * No scope → include (general change).
 * Web-only scope → exclude.
 */
function isMobileRelevant(scope) {
  if (!scope) return true; // unscoped — treat as general
  const tokens = scope.split(/[,/]/).map(t => t.trim());
  // Exclude if every token is "web" or "ci" or other non-mobile scopes
  return tokens.some(t => MOBILE_SCOPE_TOKENS.has(t));
}

// ─── Markdown generation ─────────────────────────────────────────────────────

function buildMarkdown(version, date, grouped, from) {
  const rangeNote = from ? `_Changes since ${from}_` : '_Initial release_';
  const lines = [`## v${version} — ${date}`, '', rangeNote, ''];

  for (const { type, label } of SECTIONS) {
    const items = grouped[type];
    if (!items || items.length === 0) continue;
    lines.push(`### ${label}`);
    for (const { description, breaking } of items) {
      const breakingTag = breaking ? ' **[BREAKING]**' : '';
      lines.push(`- ${description}${breakingTag}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ─── Main ────────────────────────────────────────────────────────────────────

function main(overrides = {}) {
  const opts = { ...parseArgs(), ...overrides };

  const lastTag = opts.from || getLastTag();
  const version = opts.version || getVersion();
  const date = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });

  if (lastTag) {
    console.log(`📋 Generating release notes: ${lastTag} → ${opts.to}`);
  } else {
    console.log('📋 Generating release notes: (no previous tag — all commits)');
  }

  const commits = getCommits(lastTag, opts.to);
  console.log(`   Found ${commits.length} commits`);

  // Group commits by type, filtered to mobile-relevant
  const grouped = {};
  let included = 0;

  for (const commit of commits) {
    const parsed = parseConventional(commit.subject);
    let type, description;

    if (parsed) {
      if (!isMobileRelevant(parsed.scope)) continue;
      type = SECTIONS.some(s => s.type === parsed.type) ? parsed.type : 'other';
      description = parsed.description;
      // Capitalise first letter
      description = description.charAt(0).toUpperCase() + description.slice(1);
    } else {
      // Non-conventional commit — include as "other" (unfiltered, likely intentional)
      type = 'other';
      description = commit.subject;
    }

    if (!grouped[type]) grouped[type] = [];
    grouped[type].push({ description, hash: commit.hash, breaking: parsed?.breaking ?? false });
    included++;
  }

  if (included === 0) {
    console.log('   No mobile-relevant commits found — skipping CHANGELOG update.');
    return '';
  }

  console.log(`   ${included} mobile-relevant commits included`);

  const markdown = buildMarkdown(version, date, grouped, lastTag);

  if (opts.dryRun) {
    console.log('\n' + '─'.repeat(60));
    console.log(markdown);
    console.log('─'.repeat(60));
    console.log('\n(dry run — CHANGELOG.md not modified)');
    return markdown;
  }

  // Prepend to CHANGELOG.md
  const existing = fs.existsSync(CHANGELOG_PATH)
    ? fs.readFileSync(CHANGELOG_PATH, 'utf8')
    : '';
  const separator = existing ? '\n---\n\n' : '';
  fs.writeFileSync(CHANGELOG_PATH, markdown + separator + existing);
  console.log(`✅ CHANGELOG.md updated`);

  // Stage for the upcoming version-bump commit
  try {
    run(`git add ${CHANGELOG_PATH}`);
    console.log('✅ CHANGELOG.md staged');
  } catch {
    console.warn('⚠️  Could not git add CHANGELOG.md');
  }

  return markdown;
}

module.exports = { main };

if (require.main === module) {
  main();
}
