#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const { assertBundledReleaseBaselineIntegrity, RELEASE_BASELINE_PACKAGE_INTEGRITY_PASS } = require('../package_rebuild');
const { createReleaseStateService } = require('../../server/services/release-state-service');
const { CURRENT_REBUILD_VERSION } = require('./current-rebuild-version');
const audit = assertBundledReleaseBaselineIntegrity(root);
assert.equal(audit.pass, RELEASE_BASELINE_PACKAGE_INTEGRITY_PASS);
assert(audit.files > 0, 'baseline integrity guard must inspect files');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v753-release-state-'));
try {
  const signal = path.join(tmp, 'accounts.json');
  fs.writeFileSync(signal, '{}');
  const service = createReleaseStateService({
    dataDir:tmp,
    packageBuild:CURRENT_REBUILD_VERSION,
    packagePublicDir:path.join(root, 'public'),
    bundledBaselinesDir:path.join(root, 'release-baselines'),
    existingInstallSignals:[signal],
    logger:{ info(){}, warn(){}, error(){} }
  });
  assert.doesNotThrow(() => service.initialize(), 'release state initialization must materialize bundled baseline without integrity mismatch');
  const baseline = JSON.parse(fs.readFileSync(path.join(root, 'release-baselines/rebuild-v731/baseline.json'), 'utf8'));
  const appearance = baseline.files.find(item => item.path === 'scripts/rebuild/features/settings/appearance.mjs');
  assert(appearance, 'v731 appearance entry missing');
  assert.equal(appearance.source, 'delta', 'modified current appearance must be stored in v731 delta baseline');
  console.log(JSON.stringify({ ok:true, pass:'v753-release-baseline-integrity-pass', checkedFiles:audit.files, appearanceSource:appearance.source }, null, 2));
} finally {
  fs.rmSync(tmp, { recursive:true, force:true });
}
