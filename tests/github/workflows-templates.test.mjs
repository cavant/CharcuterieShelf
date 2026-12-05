import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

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

  test('Android build workflows make gradlew executable and use Java 21', () => {
    const androidWorkflows = ['build-apk.yml', 'deploy-apk.yml', 'upstream-sync.yml', 'release-apk.yml'];

    for (const file of androidWorkflows) {
      const content = fs.readFileSync(path.join(workflowsDir, file), 'utf8');
      assert.ok(content.includes('chmod +x ./android/gradlew'), `${file} must make gradlew executable`);
      assert.ok(content.includes('java-version: 21'), `${file} must use Java 21`);
      assert.ok(content.includes('run-qa-harness.js'), `${file} must execute QA test harness`);
    }
  });

  test('upstream-sync.yml isolates upstream tags, preserves merge=ours, emits SHA256SUMS, and cleans up keystore', () => {
    const upstreamSync = fs.readFileSync(path.join(workflowsDir, 'upstream-sync.yml'), 'utf8');

    assert.ok(upstreamSync.includes('merge.ours.driver'), 'upstream-sync must configure merge.ours.driver');
    assert.ok(upstreamSync.includes('refs/upstream-tags'), 'upstream-sync must isolate tags into refs/upstream-tags');
    assert.ok(upstreamSync.includes('remote.upstream.tagOpt --no-tags'), 'upstream-sync must disable automatic upstream tag import');
    assert.ok(upstreamSync.includes('scripts/bump-version.js'), 'upstream-sync must invoke scripts/bump-version.js');
    assert.ok(upstreamSync.includes('scripts/upstream-conflict-runbook.md'), 'upstream-sync must reference upstream-conflict-runbook.md on conflict');
    assert.ok(upstreamSync.includes('SHA256SUMS.txt'), 'upstream-sync must emit SHA256SUMS.txt');
    assert.ok(upstreamSync.includes('if: always()'), 'upstream-sync must clean up release-key.jks with if: always()');
    assert.ok(upstreamSync.includes('rm -f android/app/release-key.jks'), 'upstream-sync must remove release-key.jks');
  });

  test('release-apk.yml signs APK/AAB, generates SHA256SUMS.txt, cleans up keystore, and supports Play publish', () => {
    const releaseApk = fs.readFileSync(path.join(workflowsDir, 'release-apk.yml'), 'utf8');

    assert.ok(releaseApk.includes('assembleRelease'), 'release-apk must build release APK');
    assert.ok(releaseApk.includes('bundleRelease'), 'release-apk must build release AAB');
    assert.ok(releaseApk.includes('SHA256SUMS.txt'), 'release-apk must generate SHA256SUMS.txt');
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
});
