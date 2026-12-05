import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { isNewerVersion } from '../../utils/semverUtils.js';
import {
  computeNextForkVersion,
  applyVersionBump,
  parseCliArgs,
  prependIssueTemplateVersion
} from '../../scripts/bump-version.js';

function createTempWorkspace(lineEnding = '\n') {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-bump-test-'));
  fs.mkdirSync(path.join(tmpDir, 'android/app'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, '.github/ISSUE_TEMPLATE'), { recursive: true });

  const files = [
    'package.json',
    'android/app/build.gradle',
    '.github/ISSUE_TEMPLATE/bug_report.yml',
    '.github/ISSUE_TEMPLATE/feature_request.yml',
    '.upstream-base'
  ];

  for (const rel of files) {
    const raw = fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
    const converted = lineEnding === '\r\n' ? raw.replace(/\n/g, '\r\n') : raw;
    fs.writeFileSync(path.join(tmpDir, rel), converted, 'utf8');
  }

  return tmpDir;
}

describe('Version Bump Utility (computeNextForkVersion & applyVersionBump)', () => {
  test('increments fork patch monotonically when upstream has same or older major.minor (beta)', () => {
    const next = computeNextForkVersion('0.14.19-beta', 'v0.14.3-beta', 'beta');
    assert.strictEqual(next, '0.14.20-beta');
    assert.strictEqual(isNewerVersion('0.14.19-beta', next), true);

    const sameBase = computeNextForkVersion('0.14.19-beta', 'v0.14.19-beta', 'beta');
    assert.strictEqual(sameBase, '0.14.20-beta');
    assert.strictEqual(isNewerVersion('0.14.19-beta', sameBase), true);
  });

  test('adopts upstream version with -beta.1 when upstream jumps minor or major (beta)', () => {
    const nextMinor = computeNextForkVersion('0.14.19-beta', 'v0.15.0-beta', 'beta');
    assert.strictEqual(nextMinor, '0.15.0-beta.1');
    assert.strictEqual(isNewerVersion('0.14.19-beta', nextMinor), true);

    const nextMajor = computeNextForkVersion('0.14.19-beta', 'v1.0.0', 'beta');
    assert.strictEqual(nextMajor, '1.0.0-beta.1');
    assert.strictEqual(isNewerVersion('0.14.19-beta', nextMajor), true);
  });

  test('promotes beta to stable without -beta suffix when channel is stable', () => {
    const promoted = computeNextForkVersion('0.14.19-beta', 'v0.14.3-beta', 'stable');
    assert.strictEqual(promoted, '0.14.19');
    assert.strictEqual(promoted.includes('-beta'), false);
    assert.strictEqual(isNewerVersion('0.14.19-beta', promoted), true);

    const nextStable = computeNextForkVersion('0.14.19', 'v0.14.3-beta', 'stable');
    assert.strictEqual(nextStable, '0.14.20');
    assert.strictEqual(isNewerVersion('0.14.19', nextStable), true);

    const jumpedStable = computeNextForkVersion('0.14.19-beta', 'v0.15.0-beta', 'stable');
    assert.strictEqual(jumpedStable, '0.15.0');
    assert.strictEqual(isNewerVersion('0.14.19-beta', jumpedStable), true);
  });

  test('guarantees monotonically newer version when moving from stable back to beta', () => {
    const next = computeNextForkVersion('0.14.20', 'v0.14.3-beta', 'beta');
    assert.strictEqual(next, '0.14.21-beta');
    assert.strictEqual(isNewerVersion('0.14.20', next), true);
  });

  test('handles missing upstreamTag by bumping current fork version on chosen channel', () => {
    assert.strictEqual(computeNextForkVersion('0.14.19-beta', null, 'beta'), '0.14.20-beta');
    assert.strictEqual(computeNextForkVersion('0.14.19-beta', '', 'stable'), '0.14.19');
  });

  test('rejects invalid or malformed currentForkVer and upstreamTag values', () => {
    assert.throws(() => computeNextForkVersion('1.2.3foo', 'v0.14.3-beta', 'beta'), /Invalid currentForkVer/);
    assert.throws(() => computeNextForkVersion('not-semver', null, 'beta'), /Invalid currentForkVer/);
    assert.throws(() => computeNextForkVersion('0.14.19-beta', 'not-a-tag', 'beta'), /Invalid upstreamTag/);
    assert.throws(() => computeNextForkVersion('0.14.19-beta', 'v0.14.3beta_bad', 'beta'), /Invalid upstreamTag/);
    assert.throws(() => computeNextForkVersion('0.14.19-beta', '   ', 'beta'), /Invalid upstreamTag/);
  });

  test('parseCliArgs parses valid flags and rejects empty values or invalid channels', () => {
    const parsed = parseCliArgs([
      '--upstream', 'v0.15.0-beta',
      '--channel', 'beta',
      '--bump-code',
      '--dry-run'
    ]);
    assert.strictEqual(parsed.upstream, 'v0.15.0-beta');
    assert.strictEqual(parsed.channel, 'beta');
    assert.strictEqual(parsed.bumpCode, true);
    assert.strictEqual(parsed.dryRun, true);
    assert.strictEqual(parsed.version, null);

    const explicit = parseCliArgs(['--version=0.14.25-beta']);
    assert.strictEqual(explicit.version, '0.14.25-beta');

    assert.throws(() => parseCliArgs(['--channel=']), /Missing value for --channel/);
    assert.throws(() => parseCliArgs(['--version=']), /Missing value for --version/);
    assert.throws(() => parseCliArgs(['--upstream=']), /Missing value for --upstream/);
    assert.throws(() => parseCliArgs(['--channel', '']), /Missing value for --channel/);
    assert.throws(() => parseCliArgs(['--version', '--bump-code']), /Missing value for --version/);
    assert.throws(
      () => parseCliArgs(['--version', '0.14.20-beta', '--channel=invalid']),
      /Unsupported channel/
    );
  });

  test('CLI --dry-run reports planned bump without mutating workspace files or .upstream-base', () => {
    const pkgBefore = fs.readFileSync(path.resolve('package.json'), 'utf8');
    const gradleBefore = fs.readFileSync(path.resolve('android/app/build.gradle'), 'utf8');
    const upstreamBaseBefore = fs.readFileSync(path.resolve('.upstream-base'), 'utf8');
    const bugBefore = fs.readFileSync(path.resolve('.github/ISSUE_TEMPLATE/bug_report.yml'), 'utf8');
    const featBefore = fs.readFileSync(path.resolve('.github/ISSUE_TEMPLATE/feature_request.yml'), 'utf8');

    const stdout = execFileSync(
      process.execPath,
      [
        path.resolve('scripts/bump-version.js'),
        '--upstream', 'v0.14.2-beta',
        '--channel', 'beta',
        '--bump-code',
        '--dry-run'
      ],
      { encoding: 'utf8' }
    );

    const summary = JSON.parse(stdout);
    assert.strictEqual(summary.dryRun, true);
    assert.strictEqual(summary.previousVersion, JSON.parse(pkgBefore).version);
    assert.strictEqual(isNewerVersion(summary.previousVersion, summary.nextVersion), true);
    assert.strictEqual(summary.nextVersionCode, summary.previousVersionCode + 1);
    assert.strictEqual(summary.upstream, 'v0.14.2-beta');

    assert.strictEqual(fs.readFileSync(path.resolve('package.json'), 'utf8'), pkgBefore);
    assert.strictEqual(fs.readFileSync(path.resolve('android/app/build.gradle'), 'utf8'), gradleBefore);
    assert.strictEqual(fs.readFileSync(path.resolve('.upstream-base'), 'utf8'), upstreamBaseBefore);
    assert.strictEqual(fs.readFileSync(path.resolve('.github/ISSUE_TEMPLATE/bug_report.yml'), 'utf8'), bugBefore);
    assert.strictEqual(fs.readFileSync(path.resolve('.github/ISSUE_TEMPLATE/feature_request.yml'), 'utf8'), featBefore);
  });

  test('applyVersionBump atomically updates all target files in an isolated temp workspace', () => {
    const tmpDir = createTempWorkspace('\n');
    try {
      const result = applyVersionBump({
        rootDir: tmpDir,
        upstream: 'v0.15.0-beta',
        channel: 'beta',
        bumpCode: true,
        dryRun: false
      });

      assert.strictEqual(result.nextVersion, '0.15.0-beta.1');
      assert.strictEqual(result.nextVersionCode, result.previousVersionCode + 1);

      const updatedPkg = JSON.parse(fs.readFileSync(path.join(tmpDir, 'package.json'), 'utf8'));
      assert.strictEqual(updatedPkg.version, '0.15.0-beta.1');

      const updatedGradle = fs.readFileSync(path.join(tmpDir, 'android/app/build.gradle'), 'utf8');
      assert.ok(updatedGradle.includes('versionName "0.15.0-beta.1"'));
      assert.ok(updatedGradle.includes(`versionCode ${result.nextVersionCode}`));

      const updatedUpstreamBase = fs.readFileSync(path.join(tmpDir, '.upstream-base'), 'utf8');
      assert.strictEqual(updatedUpstreamBase, 'v0.15.0-beta\n');

      const updatedBug = fs.readFileSync(path.join(tmpDir, '.github/ISSUE_TEMPLATE/bug_report.yml'), 'utf8').replace(/\r\n/g, '\n');
      assert.ok(updatedBug.includes("options:\n        - '0.15.0-beta.1'\n"));
      assert.ok(updatedBug.includes("        - '0.14.14-beta'"));
      assert.ok(updatedBug.includes("id: confirm-check\n    attributes:\n      label: I have verified that the bug is not already reported in open issues\n      multiple: false\n      options:\n        - 'Yes'"));

      const updatedFeat = fs.readFileSync(path.join(tmpDir, '.github/ISSUE_TEMPLATE/feature_request.yml'), 'utf8').replace(/\r\n/g, '\n');
      assert.ok(updatedFeat.includes("id: version\n    attributes:\n      label: Current App Version You Use\n      multiple: false\n      options:\n        - '0.15.0-beta.1'\n"));
      assert.ok(updatedFeat.includes("        - '0.14.14-beta'"));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('applyVersionBump preserves CRLF vs LF line endings across templates, package.json, and gradle', () => {
    const tmpCrlf = createTempWorkspace('\r\n');
    const tmpLf = createTempWorkspace('\n');
    try {
      applyVersionBump({ rootDir: tmpCrlf, upstream: 'v0.15.0-beta', bumpCode: true });
      for (const rel of ['package.json', 'android/app/build.gradle', '.github/ISSUE_TEMPLATE/bug_report.yml', '.github/ISSUE_TEMPLATE/feature_request.yml']) {
        const content = fs.readFileSync(path.join(tmpCrlf, rel), 'utf8');
        assert.ok(content.includes('\r\n'), `${rel} should preserve CRLF`);
        assert.strictEqual(content.replace(/\r\n/g, '').includes('\n'), false, `${rel} should not introduce bare LF`);
      }

      applyVersionBump({ rootDir: tmpLf, upstream: 'v0.15.0-beta', bumpCode: true });
      for (const rel of ['package.json', 'android/app/build.gradle', '.github/ISSUE_TEMPLATE/bug_report.yml', '.github/ISSUE_TEMPLATE/feature_request.yml']) {
        const content = fs.readFileSync(path.join(tmpLf, rel), 'utf8');
        assert.strictEqual(content.includes('\r\n'), false, `${rel} should preserve LF`);
        assert.ok(content.includes('\n'), `${rel} should contain LF`);
      }
    } finally {
      fs.rmSync(tmpCrlf, { recursive: true, force: true });
      fs.rmSync(tmpLf, { recursive: true, force: true });
    }
  });

  test('applyVersionBump supports explicit --version, omitting --upstream, omitting --bump-code, and rejects invalid inputs', () => {
    const tmpDir = createTempWorkspace('\n');
    try {
      const result = applyVersionBump({
        rootDir: tmpDir,
        version: 'v0.14.99',
        bumpCode: false,
        dryRun: false
      });

      assert.strictEqual(result.nextVersion, '0.14.99');
      assert.strictEqual(result.nextVersionCode, result.previousVersionCode);
      assert.strictEqual(result.updatedFiles.includes('.upstream-base'), false);
      assert.strictEqual(fs.readFileSync(path.join(tmpDir, '.upstream-base'), 'utf8'), 'v0.14.0-beta\n');

      assert.throws(
        () => applyVersionBump({ rootDir: tmpDir, version: '0.14.20', channel: 'invalid' }),
        /Unsupported channel/
      );
      assert.throws(
        () => applyVersionBump({ rootDir: tmpDir, upstream: 'bad-tag' }),
        /Invalid upstream/
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('prependIssueTemplateVersion handles quoted IDs, regex metacharacters, sibling boundary, and moves existing entries to top', () => {
    const sample = [
      'body:',
      '  - type: dropdown',
      '    id: "app.version[1]"',
      '    attributes:',
      '      options:',
      "        - '0.14.14-beta'",
      "        - '0.14.13-beta'",
      '    validations:',
      '      required: true'
    ].join('\n');

    const moved = prependIssueTemplateVersion(sample, 'app.version[1]', '0.14.13-beta');
    assert.ok(moved.includes("options:\n        - '0.14.13-beta'\n        - '0.14.14-beta'\n    validations:"));
    assert.strictEqual(moved.match(/0\.14\.13-beta/g).length, 1);
  });
});
