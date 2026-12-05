#!/usr/bin/env node

/**
 * CharcuterieShelf Version Bump & Upstream Base Tracker CLI
 *
 * Usage:
 *   node scripts/bump-version.js [--upstream <tag>] [--version <explicitVersion>] [--channel <beta|stable>] [--bump-code] [--dry-run]
 */

const fs = require('fs');
const path = require('path');

const STAGE_RANKS = {
  dev: 1,
  alpha: 2,
  a: 2,
  beta: 3,
  b: 3,
  preview: 4,
  rc: 5
};

function parseSemver(ver) {
  if (!ver) return { major: 0, minor: 0, patch: 0, pre: null, preTag: '', preNum: 0, raw: '' };
  const clean = String(ver).replace(/^v/, '').split('+')[0].trim();
  const dashIdx = clean.indexOf('-');
  const main = dashIdx === -1 ? clean : clean.slice(0, dashIdx);
  const pre = dashIdx === -1 ? null : clean.slice(dashIdx + 1);
  const [major, minor, patch] = (main || '').split('.').map((n) => parseInt(n, 10) || 0);
  let preNum = 0;
  let preTag = '';
  if (pre) {
    const match = pre.match(/\d+/);
    preNum = match ? parseInt(match[0], 10) : 0;
    preTag = pre.replace(/\d+.*$/, '').replace(/[\.-]+$/, '').toLowerCase();
  }
  return { major, minor, patch, pre: pre || null, preTag, preNum, raw: clean };
}

function isNewerVersion(currentVer, latestVer) {
  const c = parseSemver(currentVer);
  const l = parseSemver(latestVer);

  if (l.major !== c.major) return l.major > c.major;
  if (l.minor !== c.minor) return l.minor > c.minor;
  if (l.patch !== c.patch) return l.patch > c.patch;

  if (c.pre && !l.pre) return true;
  if (!c.pre && l.pre) return false;

  if (c.pre && l.pre) {
    const rankC = STAGE_RANKS[c.preTag] || 0;
    const rankL = STAGE_RANKS[l.preTag] || 0;

    if (rankC > 0 && rankL > 0) {
      if (rankL !== rankC) return rankL > rankC;
    } else if (c.preTag !== l.preTag) {
      const cmp = l.preTag.localeCompare(c.preTag);
      if (cmp !== 0) return cmp > 0;
    }

    if (l.preNum !== c.preNum) return l.preNum > c.preNum;
    return l.pre.localeCompare(c.pre) > 0;
  }

  return false;
}

function compareCoreTuple(a, b) {
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  return 0;
}

/**
 * Compute the next monotonically increasing CharcuterieShelf version.
 * Emits `-beta` or `-beta.N` prerelease suffixes compatible with `utils/semverUtils.js`.
 */
function computeNextForkVersion(currentForkVer, upstreamTag, channel = 'beta') {
  if (channel !== 'beta' && channel !== 'stable') {
    throw new Error(`Unsupported channel "${channel}". Expected "beta" or "stable".`);
  }
  if (!currentForkVer || !/^\d+\.\d+\.\d+/.test(String(currentForkVer).replace(/^v/, '').trim())) {
    throw new Error(`Invalid currentForkVer: "${currentForkVer}"`);
  }

  const c = parseSemver(currentForkVer);
  const hasUpstream = Boolean(upstreamTag && String(upstreamTag).trim());
  const u = hasUpstream ? parseSemver(upstreamTag) : null;

  let next;
  if (u && compareCoreTuple(u, c) > 0) {
    next = channel === 'stable'
      ? `${u.major}.${u.minor}.${u.patch}`
      : `${u.major}.${u.minor}.${u.patch}-beta.1`;
  } else if (channel === 'stable') {
    next = c.pre
      ? `${c.major}.${c.minor}.${c.patch}`
      : `${c.major}.${c.minor}.${c.patch + 1}`;
  } else {
    next = `${c.major}.${c.minor}.${c.patch + 1}-beta`;
  }

  if (!isNewerVersion(currentForkVer, next)) {
    throw new Error(`Computed version "${next}" is not strictly newer than "${currentForkVer}".`);
  }

  return next;
}

/**
 * Prepend `newVersion` to the `options:` list of a specific GitHub Issue Form dropdown (`id: <dropdownId>`).
 */
function prependIssueTemplateVersion(content, dropdownId, newVersion) {
  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const lines = content.split(/\r?\n/);
  const idPattern = new RegExp(`^\\s*id:\\s*${dropdownId}\\s*$`);
  const idIndex = lines.findIndex((line) => idPattern.test(line));
  if (idIndex === -1) {
    throw new Error(`Could not find dropdown "id: ${dropdownId}" in issue template.`);
  }

  let optionsIndex = -1;
  for (let i = idIndex + 1; i < lines.length; i++) {
    if (/^\s*-\s+type:/.test(lines[i])) break;
    if (/^\s*options:\s*$/.test(lines[i])) {
      optionsIndex = i;
      break;
    }
  }
  if (optionsIndex === -1) {
    throw new Error(`Could not find "options:" block for dropdown "id: ${dropdownId}".`);
  }

  const firstOptionLine = lines[optionsIndex + 1] || '';
  const indentMatch = firstOptionLine.match(/^(\s*)-\s+/);
  const optionIndent = indentMatch ? indentMatch[1] : '        ';
  const newEntry = `${optionIndent}- '${newVersion}'`;

  // Collect existing options in this dropdown block to avoid duplicate entries
  let alreadyExists = false;
  for (let i = optionsIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith(optionIndent) && line.trim() !== '') break;
    const valMatch = line.match(/^\s*-\s+['"]?([^'"]+)['"]?\s*$/);
    if (valMatch && valMatch[1] === newVersion) {
      alreadyExists = true;
      break;
    }
  }

  if (!alreadyExists) {
    lines.splice(optionsIndex + 1, 0, newEntry);
  }

  return lines.join(eol);
}

function writeFileAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  const tempPath = path.join(dir, `.${path.basename(filePath)}.tmp-${process.pid}`);
  fs.writeFileSync(tempPath, content, 'utf8');
  fs.renameSync(tempPath, filePath);
}

/**
 * Compute and optionally apply version updates across package.json, build.gradle,
 * .upstream-base, and GitHub issue templates.
 */
function applyVersionBump(options = {}) {
  const rootDir = options.rootDir ? path.resolve(options.rootDir) : path.resolve(__dirname, '..');
  const upstream = options.upstream ? String(options.upstream).trim() : null;
  const channel = options.channel || 'beta';
  const bumpCode = Boolean(options.bumpCode);
  const dryRun = Boolean(options.dryRun);

  const pkgPath = path.join(rootDir, 'package.json');
  const gradlePath = path.join(rootDir, 'android/app/build.gradle');
  const upstreamBasePath = path.join(rootDir, '.upstream-base');
  const bugReportPath = path.join(rootDir, '.github/ISSUE_TEMPLATE/bug_report.yml');
  const featureReqPath = path.join(rootDir, '.github/ISSUE_TEMPLATE/feature_request.yml');

  const pkgRaw = fs.readFileSync(pkgPath, 'utf8');
  const pkgJson = JSON.parse(pkgRaw);
  const previousVersion = pkgJson.version;

  const gradleRaw = fs.readFileSync(gradlePath, 'utf8');
  const codeMatch = gradleRaw.match(/versionCode\s+(\d+)/);
  const nameMatch = gradleRaw.match(/versionName\s+"([^"]+)"/);
  if (!codeMatch || !nameMatch) {
    throw new Error('Could not locate versionCode and versionName in android/app/build.gradle');
  }
  const previousVersionCode = parseInt(codeMatch[1], 10);

  let nextVersion;
  if (options.version) {
    const cleaned = String(options.version).replace(/^v/, '').trim();
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(cleaned)) {
      throw new Error(`Invalid explicit --version "${options.version}"`);
    }
    nextVersion = cleaned;
  } else {
    nextVersion = computeNextForkVersion(previousVersion, upstream, channel);
  }

  const nextVersionCode = bumpCode ? previousVersionCode + 1 : previousVersionCode;

  // Prepare all file updates before writing anything
  const pkgEol = pkgRaw.includes('\r\n') ? '\r\n' : '\n';
  pkgJson.version = nextVersion;
  const nextPkgRaw = JSON.stringify(pkgJson, null, 2).replace(/\n/g, pkgEol) + pkgEol;

  let nextGradleRaw = gradleRaw.replace(/versionName\s+"[^"]+"/, `versionName "${nextVersion}"`);
  if (bumpCode) {
    nextGradleRaw = nextGradleRaw.replace(/versionCode\s+\d+/, `versionCode ${nextVersionCode}`);
  }

  const bugRaw = fs.readFileSync(bugReportPath, 'utf8');
  const nextBugRaw = prependIssueTemplateVersion(bugRaw, 'app-version', nextVersion);

  const featRaw = fs.readFileSync(featureReqPath, 'utf8');
  const nextFeatRaw = prependIssueTemplateVersion(featRaw, 'version', nextVersion);

  const writes = [
    { rel: 'package.json', abs: pkgPath, content: nextPkgRaw },
    { rel: 'android/app/build.gradle', abs: gradlePath, content: nextGradleRaw },
    { rel: '.github/ISSUE_TEMPLATE/bug_report.yml', abs: bugReportPath, content: nextBugRaw },
    { rel: '.github/ISSUE_TEMPLATE/feature_request.yml', abs: featureReqPath, content: nextFeatRaw }
  ];

  if (upstream) {
    writes.push({ rel: '.upstream-base', abs: upstreamBasePath, content: `${upstream}\n` });
  }

  if (!dryRun) {
    for (const item of writes) {
      writeFileAtomic(item.abs, item.content);
    }
  }

  return {
    dryRun,
    previousVersion,
    nextVersion,
    previousVersionCode,
    nextVersionCode,
    upstream,
    channel,
    updatedFiles: writes.map((w) => w.rel)
  };
}

function parseCliArgs(argv) {
  const opts = {
    upstream: null,
    version: null,
    channel: 'beta',
    bumpCode: false,
    dryRun: false,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--bump-code') {
      opts.bumpCode = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--upstream') {
      if (i + 1 >= argv.length) throw new Error('Missing value for --upstream');
      opts.upstream = argv[++i];
    } else if (arg.startsWith('--upstream=')) {
      opts.upstream = arg.slice('--upstream='.length);
    } else if (arg === '--version') {
      if (i + 1 >= argv.length) throw new Error('Missing value for --version');
      opts.version = argv[++i];
    } else if (arg.startsWith('--version=')) {
      opts.version = arg.slice('--version='.length);
    } else if (arg === '--channel') {
      if (i + 1 >= argv.length) throw new Error('Missing value for --channel');
      opts.channel = argv[++i];
    } else if (arg.startsWith('--channel=')) {
      opts.channel = arg.slice('--channel='.length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

if (require.main === module) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(
        'Usage: node scripts/bump-version.js [--upstream <tag>] [--version <explicitVersion>] [--channel <beta|stable>] [--bump-code] [--dry-run]'
      );
      process.exit(0);
    }
    const result = applyVersionBump(opts);
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

module.exports = {
  parseSemver,
  isNewerVersion,
  computeNextForkVersion,
  applyVersionBump,
  parseCliArgs
};
