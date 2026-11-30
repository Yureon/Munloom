#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
const registry = require('../smoke-registry.js');
const { ALL_GROUPS } = require('../run_smoke_tests.js');

const versionAliases = Object.keys(pkg.scripts || {}).filter((name) => /^verify:v\d+:(?:targeted|static)$/u.test(name));
assert.deepEqual(versionAliases, [], 'version-specific verify aliases must not return');
const lockAliases = Object.keys(lock.packages?.['']?.scripts || {}).filter((name) => /^verify:v\d+:(?:targeted|static)$/u.test(name));
assert.deepEqual(lockAliases, [], 'package-lock must not retain version-specific verify aliases');
assert(Object.keys(pkg.scripts || {}).length <= 50, 'package scripts must remain consolidated');

assert.equal(pkg.scripts['smoke:release-current'], 'node tools/run_smoke_tests.js --release-current');
assert.equal(pkg.scripts['smoke:critical'], 'node tools/run_smoke_tests.js --critical-contract');
assert.equal(pkg.scripts['smoke:historical'], 'node tools/run_smoke_tests.js --historical-audit');

const summary = registry.assertRegistryIntegrity();
assert(summary.releaseCurrent >= 30, 'release-current registry unexpectedly small');
assert(summary.critical >= 10, 'critical registry unexpectedly small');
assert(summary.historical >= 150, 'historical registry unexpectedly small');
assert(registry.RELEASE_CURRENT_CHECKS.some((entry) => entry.script === 'tools/checks/v762-test-registry-consolidation-smoke.js'), 'v762 registry smoke must be fail-closed in release-current');
for (const entry of [...registry.RELEASE_CURRENT_CHECKS, ...registry.CRITICAL_CONTRACT_CHECKS, ...registry.HISTORICAL_AUDIT_CHECKS]) {
  assert(fs.existsSync(path.join(root, entry.script)), `registered smoke script missing: ${entry.script}`);
}

for (const groupName of ['release-current', 'critical-contract', 'historical-audit', 'audit', 'quick', 'full']) {
  const labels = (ALL_GROUPS[groupName] || []).map((entry) => String(entry.label || ''));
  assert(!labels.some((label) => /release-verify-current-coverage-v\d+-smoke\.js/u.test(label)), `${groupName} must not execute retired release registration checks`);
  assert(!labels.some((label) => /v\d+-active-check-registration-smoke\.js/u.test(label)), `${groupName} must not execute retired active-registration checks`);
}

const runner = read('tools/run_smoke_tests.js');
assert(runner.includes('registryTasks(RELEASE_CURRENT_CHECKS)'), 'runner must consume canonical current registry');
assert(runner.includes('registryTasks(CRITICAL_CONTRACT_CHECKS)'), 'runner must consume canonical critical registry');
assert(runner.includes('registryTasks(HISTORICAL_AUDIT_CHECKS)'), 'runner must consume canonical historical registry');

const verifier = read('tools/release_verify.js');
assert(verifier.includes("require(path.join(tmp, 'tools', 'smoke-registry.js'))"), 'release verifier must consume extracted package registry');
assert(!/release-verify-current-coverage-v\d+-smoke\.js/u.test(verifier), 'release verifier must not hardcode historical coverage checks');
assert(!/v\d+-active-check-registration-smoke\.js/u.test(verifier), 'release verifier must not hardcode historical registration checks');
assert.equal((verifier.match(/tools\/checks\//gu) || []).length, 0, 'release verifier must not duplicate individual check registrations');

console.log(JSON.stringify({
  pass:'v762-test-registry-consolidation-pass',
  packageScripts:Object.keys(pkg.scripts || {}).length,
  removedVersionAliases:128,
  releaseCurrent:summary.releaseCurrent,
  critical:summary.critical,
  historical:summary.historical,
  releaseVerifierDirectCheckRefs:0
}));
