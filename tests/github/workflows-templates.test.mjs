import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

describe('GitHub Actions CI/CD Workflows & Issue Templates Integrity', () => {
  const workflowsDir = path.resolve('.github/workflows');
  const issueTemplatesDir = path.resolve('.github/ISSUE_TEMPLATE');

  test('All workflow files exist and declare explicit permissions', () => {
    const requiredWorkflows = [
      'build-apk.yml',
      'deploy-apk.yml',
      'upstream-sync.yml',
      'release-apk.yml',
      'i18n-check.yml',
      'close_blank_issues.yaml',
      'close-issues-on-release.yml'
    ];

    for (const file of requiredWorkflows) {
      const filePath = path.join(workflowsDir, file);
      assert.ok(fs.existsSync(filePath), `Workflow file "${file}" must exist`);

      const content = fs.readFileSync(filePath, 'utf8');
      assert.ok(
        content.includes('permissions:'),
        `Workflow "${file}" must define explicit permissions for security and consistency`
      );
    }
  });

  test('Android build workflows make gradlew executable, use Java 21, and avoid hardcoded Windows JDK override', () => {
    const androidWorkflows = ['build-apk.yml', 'deploy-apk.yml', 'upstream-sync.yml', 'release-apk.yml'];

    for (const file of androidWorkflows) {
      const content = fs.readFileSync(path.join(workflowsDir, file), 'utf8');
      assert.ok(content.includes('chmod +x ./android/gradlew'), `${file} must make gradlew executable`);
      assert.ok(content.includes('java-version: 21'), `${file} must use Java 21`);
      assert.ok(content.includes('run-qa-harness.js'), `${file} must execute QA test harness`);
      assert.ok(
        content.includes('-Dorg.gradle.java.home="$JAVA_HOME"'),
        `${file} must pass -Dorg.gradle.java.home="$JAVA_HOME" for Linux CI portability`
      );
    }

    const gradleProps = fs.readFileSync(path.resolve('android/gradle.properties'), 'utf8');
    assert.ok(
      !/^\s*org\.gradle\.java\.home\s*=/m.test(gradleProps),
      'android/gradle.properties must not hardcode a machine-specific org.gradle.java.home path'
    );
  });

  test('upstream-sync.yml isolates upstream tags, preserves merge=ours, emits SHA256SUMS, and cleans up keystore', () => {
    const upstreamSync = fs.readFileSync(path.join(workflowsDir, 'upstream-sync.yml'), 'utf8');

    assert.ok(upstreamSync.includes('merge.ours.driver'), 'upstream-sync must configure merge.ours.driver');
    assert.ok(upstreamSync.includes('refs/upstream-tags'), 'upstream-sync must isolate tags into refs/upstream-tags');
    assert.ok(upstreamSync.includes('remote.upstream.tagOpt --no-tags'), 'upstream-sync must disable automatic upstream tag import');
    assert.ok(upstreamSync.includes('scripts/bump-version.js'), 'upstream-sync must invoke scripts/bump-version.js');
    assert.ok(
      upstreamSync.includes('/blob/master/scripts/upstream-conflict-runbook.md'),
      'upstream-sync must link upstream-conflict-runbook.md via full GitHub blob URL'
    );
    assert.ok(
      fs.existsSync(path.resolve('scripts/upstream-conflict-runbook.md')),
      'scripts/upstream-conflict-runbook.md must exist in the repository'
    );
    assert.ok(upstreamSync.includes('is-ancestor'), 'upstream-sync must guard against already-merged upstream tags');
    assert.ok(upstreamSync.includes('SHA256SUMS.txt'), 'upstream-sync must emit SHA256SUMS.txt');
    assert.ok(upstreamSync.includes('if: always()'), 'upstream-sync must clean up release-key.jks with if: always()');
    assert.ok(upstreamSync.includes('rm -f android/app/release-key.jks'), 'upstream-sync must remove release-key.jks');
  });

  test('release-apk.yml signs APK/AAB, generates SHA256SUMS.txt, cleans up keystore, and supports Play publish', () => {
    const releaseApk = fs.readFileSync(path.join(workflowsDir, 'release-apk.yml'), 'utf8');

    assert.ok(releaseApk.includes('assembleRelease'), 'release-apk must build release APK');
    assert.ok(releaseApk.includes('bundleRelease'), 'release-apk must build release AAB');
    assert.ok(releaseApk.includes('SHA256SUMS.txt'), 'release-apk must generate SHA256SUMS.txt');
    assert.ok(/\[\s*!?\s*-s\s+android\/app\/release-key\.jks\s*\]/.test(releaseApk), 'release-apk must verify non-empty decoded keystore');
    assert.ok(releaseApk.includes('if: always()'), 'release-apk must clean up secrets/keystore with if: always()');
    assert.ok(releaseApk.includes('rm -f android/app/release-key.jks'), 'release-apk must remove release-key.jks');
    assert.ok(releaseApk.includes('scripts/publish_to_play_store.py'), 'release-apk must invoke publish_to_play_store.py');
    assert.ok(releaseApk.includes('PLAY_SERVICE_ACCOUNT_JSON'), 'release-apk must guard Play upload on PLAY_SERVICE_ACCOUNT_JSON');
  });

  test('deploy-apk.yml uses delimiter-safe sed syntax and emits latest.json and latest-beta.json', () => {
    const deployApk = fs.readFileSync(path.join(workflowsDir, 'deploy-apk.yml'), 'utf8');
    assert.ok(
      deployApk.includes('s|__DATE__|') || deployApk.includes('s/__DATE__/'),
      'deploy-apk must substitute __DATE__'
    );
    assert.ok(
      deployApk.includes('s|__COMMIT__|') || deployApk.includes('s/__COMMIT__/'),
      'deploy-apk must substitute __COMMIT__'
    );
    assert.ok(deployApk.includes('ghpages/index.html'), 'deploy-apk must copy template to ghpages/index.html');
    assert.ok(deployApk.includes('workflow_dispatch:'), 'deploy-apk must support workflow_dispatch');
    assert.ok(deployApk.includes('per_page=100'), 'deploy-apk must query per_page=100 releases');
    assert.ok(deployApk.includes('/releases/latest'), 'deploy-apk must fall back to /releases/latest for stable manifest');
    assert.ok(deployApk.includes('ghpages/latest.json'), 'deploy-apk must emit ghpages/latest.json');
    assert.ok(deployApk.includes('ghpages/latest-beta.json'), 'deploy-apk must emit ghpages/latest-beta.json');
  });

  test('close_blank_issues.yaml whitelists closed test requests from being auto-closed', () => {
    const closeBlank = fs.readFileSync(path.join(workflowsDir, 'close_blank_issues.yaml'), 'utf8');
    assert.ok(
      closeBlank.toLowerCase().includes('tester request'),
      'close_blank_issues.yaml must whitelist "tester request"'
    );
    assert.ok(
      closeBlank.includes('tester-request'),
      'close_blank_issues.yaml must recognize "tester-request" label'
    );
  });

  test('Dedicated Google Play tester_request.yml issue template exists and contains email field', () => {
    const testerTemplatePath = path.join(issueTemplatesDir, 'tester_request.yml');
    assert.ok(fs.existsSync(testerTemplatePath), 'tester_request.yml template must exist');

    const content = fs.readFileSync(testerTemplatePath, 'utf8');
    assert.ok(content.includes('id: email'), 'Tester request template must collect Google Play email');
    assert.ok(content.includes('tester-request'), 'Tester request template must have tester-request label');
  });

  test('Bug report and feature request templates reference CharcuterieShelf versions', () => {
    const bugReport = fs.readFileSync(path.join(issueTemplatesDir, 'bug_report.yml'), 'utf8');
    const featureReq = fs.readFileSync(path.join(issueTemplatesDir, 'feature_request.yml'), 'utf8');

    assert.ok(bugReport.includes('0.14.14-beta'), 'bug_report.yml must list current version 0.14.14-beta');
    assert.ok(featureReq.includes('0.14.14-beta'), 'feature_request.yml must list current version 0.14.14-beta');
  });

  test('ISSUE_TEMPLATE/config.yml provides direct support email and live portal link', () => {
    const configYml = fs.readFileSync(path.join(issueTemplatesDir, 'config.yml'), 'utf8');
    assert.ok(
      configYml.includes('support@themagicsalami.net'),
      'config.yml must direct users to support@themagicsalami.net'
    );
    assert.ok(
      configYml.includes('https://cavant.github.io/CharcuterieShelf/'),
      'config.yml must link to the live tester portal'
    );
  });

  test('All workflow files are valid YAML with explicit timeouts and Node 24-compatible actions', () => {
    const workflowFiles = fs
      .readdirSync(workflowsDir)
      .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
    assert.ok(workflowFiles.length > 0, 'Expected workflow files in .github/workflows');

    const deprecatedActions = [
      'actions/checkout@v4',
      'actions/setup-node@v4',
      'actions/setup-java@v4',
      'actions/upload-artifact@v4',
      'actions/deploy-pages@v4',
      'actions/github-script@v6'
    ];

    const timedWorkflows = new Set(['build-apk.yml', 'deploy-apk.yml', 'upstream-sync.yml', 'release-apk.yml']);

    for (const file of workflowFiles) {
      const content = fs.readFileSync(path.join(workflowsDir, file), 'utf8');
      const parsed = YAML.parse(content);
      assert.ok(parsed && typeof parsed === 'object', `${file} must parse as a YAML object`);
      assert.ok(parsed.on, `${file} must define trigger(s) under "on"`);
      assert.ok(parsed.jobs && Object.keys(parsed.jobs).length > 0, `${file} must define at least one job`);

      for (const deprecated of deprecatedActions) {
        assert.ok(
          !content.includes(deprecated),
          `${file} must not use deprecated Node 20 action "${deprecated}"`
        );
      }

      if (timedWorkflows.has(file)) {
        for (const [jobName, jobDef] of Object.entries(parsed.jobs)) {
          if (jobDef && !jobDef.uses) {
            assert.ok(
              typeof jobDef['timeout-minutes'] === 'number' && jobDef['timeout-minutes'] > 0,
              `${file} job "${jobName}" must declare timeout-minutes to prevent hung CI runners`
            );
          }
        }
      }
    }
  });

  test('Every workflow invoking gh CLI explicitly pins GH_REPO to github.repository', () => {
    const workflowFiles = fs
      .readdirSync(workflowsDir)
      .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));

    for (const file of workflowFiles) {
      const content = fs.readFileSync(path.join(workflowsDir, file), 'utf8');
      if (/\bgh\s+(?:issue|pr|release|label|workflow|api)\b/.test(content)) {
        assert.ok(
          /GH_REPO:\s*\$\{\{\s*github\.repository\s*\}\}/.test(content),
          `${file} invokes gh CLI and MUST pin GH_REPO: \${{ github.repository }} so fork remotes (e.g. upstream) are never targeted`
        );
      }
    }
  });

  test('upstream-sync.yml does not swallow label creation errors and deduplicates repeated conflict comments', () => {
    const upstreamSync = fs.readFileSync(path.join(workflowsDir, 'upstream-sync.yml'), 'utf8');
    assert.ok(
      !/gh\s+label\s+create[^\n]*\|\|\s*true/.test(upstreamSync),
      'upstream-sync.yml must not mask gh label create failures with || true (use --force directly)'
    );
    assert.ok(
      upstreamSync.includes('upstream-sync-head:'),
      'upstream-sync.yml must embed a head-SHA marker to avoid spamming duplicate conflict comments on unchanged retries'
    );
  });

  test('deploy-apk.yml serializes GitHub Pages deployments via concurrency group and prevents SHA collision on release bumps', () => {
    const raw = fs.readFileSync(path.join(workflowsDir, 'deploy-apk.yml'), 'utf8');
    const deployApk = YAML.parse(raw);
    assert.ok(deployApk.concurrency, 'deploy-apk.yml must define a concurrency group to prevent Pages deploy races');
    assert.equal(
      deployApk.concurrency['cancel-in-progress'],
      false,
      'deploy-apk.yml concurrency must set cancel-in-progress: false so active Pages deploys finish cleanly'
    );
    assert.ok(
      raw.includes('should_deploy') && raw.includes('isNewerVersion(latestPublished, pkgVersion)'),
      'deploy-apk.yml must skip premature master push Pages deploy when package.json is ahead of latest published release (prevents pages_build_version SHA collision)'
    );
  });

  test('close_blank_issues.yaml whitelists automated upstream-sync issues', () => {
    const closeBlank = fs.readFileSync(path.join(workflowsDir, 'close_blank_issues.yaml'), 'utf8');
    assert.ok(
      closeBlank.includes('upstream-sync'),
      'close_blank_issues.yaml must whitelist "upstream-sync" labeled issues from auto-closure'
    );
  });
});
