#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const { createReleaseStateService } = require('../../server/services/release-state-service');
const { CURRENT_REBUILD_VERSION } = require('./current-rebuild-version');

function createService(dataDir, signals = []) {
  return createReleaseStateService({
    dataDir,
    packageBuild:CURRENT_REBUILD_VERSION,
    packagePublicDir:path.join(root, 'public'),
    bundledBaselinePacksDir:path.join(root, 'server', 'release'),
    existingInstallSignals:signals,
    logger:{ info(){}, warn(){}, error(){} }
  });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v759-lazy-baseline-'));
try {
  const freshDir = path.join(tmp, 'fresh');
  fs.mkdirSync(freshDir, { recursive:true });
  const fresh = createService(freshDir);
  const freshStatus = fresh.initialize();
  assert.equal(freshStatus.activeBuild, CURRENT_REBUILD_VERSION);
  assert(freshStatus.bundledBaselineBuilds.includes('rebuild-v731'), 'bundled v731 must be registered without materializing it');
  const freshBaseline = path.join(freshDir, 'system-releases', 'rebuild-v731', 'public');
  assert(!fs.existsSync(freshBaseline), 'rollback baseline must stay compressed on a normal cold start');
  assert(!freshStatus.materializedBuilds.includes('rebuild-v731'), 'status must report v731 as not materialized');

  const health = fresh.health('rebuild-v731');
  assert.equal(health.ok, true, 'explicit baseline health must materialize and verify the baseline on demand');
  assert(fs.existsSync(path.join(freshBaseline, 'version.json')), 'on-demand health must create the persisted v731 snapshot');
  const afterHealth = fresh.status();
  assert(afterHealth.materializedBuilds.includes('rebuild-v731'), 'materialized baseline must become registered after first demand');

  const upgradeDir = path.join(tmp, 'upgrade');
  fs.mkdirSync(upgradeDir, { recursive:true });
  const signal = path.join(upgradeDir, 'accounts.json');
  fs.writeFileSync(signal, '{"existing":true}\n');
  const upgrade = createService(upgradeDir, [signal]);
  const upgradeStatus = upgrade.initialize();
  assert.equal(upgradeStatus.activeBuild, 'rebuild-v731', 'an existing installation without release state still needs the preserved baseline as active');
  assert.equal(upgradeStatus.pendingBuild, CURRENT_REBUILD_VERSION);
  assert(fs.existsSync(path.join(upgradeDir, 'system-releases', 'rebuild-v731', 'public', 'version.json')), 'active fallback baseline must materialize during startup');

  console.log(JSON.stringify({
    pass:'v759-release-baseline-lazy-materialization-pass',
    coldStartMaterialized:false,
    demandMaterialized:true,
    existingInstallMaterialized:true,
    bundled:afterHealth.bundledBaselineBuilds
  }));
} finally {
  fs.rmSync(tmp, { recursive:true, force:true });
}
