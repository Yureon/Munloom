#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const { ALL_GROUPS, uniqueTasks } = require('../run_smoke_tests.js');
const { HISTORICAL_ARCHIVED_CHECKS } = require('../historical-smoke-classification.js');
const { RELEASE_CURRENT_CHECKS, CRITICAL_CONTRACT_CHECKS, HISTORICAL_AUDIT_CHECKS } = require('../smoke-registry.js');

function labels(tasks) { return uniqueTasks(tasks).map(task => task.label); }
function assertSameProfile(name, actual, expected) {
  assert.deepStrictEqual(labels(actual), labels(expected), `${name} must be a canonical group composition`);
}

const domains = ['docs','cache','security','reader','search','settings','frontend','server'];
const quickExpected = [...ALL_GROUPS['critical-contract'], ...ALL_GROUPS['release-current']];
const standardExpected = [...quickExpected, ...domains.flatMap(name => ALL_GROUPS[name])];
const auditExpected = [...quickExpected, ...ALL_GROUPS['historical-audit']];
const fullExpected = [...standardExpected, ...ALL_GROUPS['historical-audit']];

assertSameProfile('quick', ALL_GROUPS.quick, quickExpected);
assertSameProfile('standard', ALL_GROUPS.standard, standardExpected);
assertSameProfile('audit', ALL_GROUPS.audit, auditExpected);
assertSameProfile('full', ALL_GROUPS.full, fullExpected);

const runnerSource = fs.readFileSync(path.join(root, 'tools/run_smoke_tests.js'), 'utf8');
const compositeSection = runnerSource.slice(runnerSource.indexOf('const COMPOSITE_GROUPS'), runnerSource.indexOf('const ALL_GROUPS'));
assert(!/nodeCmd\(['"]tools\/checks\//.test(compositeSection), 'composite profiles must not directly register versioned smoke scripts');
assert(!/\n\s+(?:quick|audit): Object\.freeze\(\[\s*nodeCmd/.test(runnerSource), 'quick/audit must not return to direct legacy lists');

assert.strictEqual(HISTORICAL_ARCHIVED_CHECKS.length, 25, 'archived historical manifest count changed unexpectedly');
for (const entry of HISTORICAL_ARCHIVED_CHECKS) {
  const target = path.join(root, entry.script);
  assert(!fs.existsSync(target), `archived smoke executable must be physically removed: ${entry.script}`);
}
const executable = new Set([...RELEASE_CURRENT_CHECKS, ...CRITICAL_CONTRACT_CHECKS, ...HISTORICAL_AUDIT_CHECKS].map(entry => entry.script));
for (const entry of HISTORICAL_ARCHIVED_CHECKS) assert(!executable.has(entry.script), `archived smoke must not be executable: ${entry.script}`);

const crossPlatform = fs.readFileSync(path.join(root, 'tools/checks/v674-cross-platform-gate-contract-smoke.js'), 'utf8');
assert(!crossPlatform.includes('package-archive-fallback-v610-smoke.js'), 'retained historical checks must not depend on removed archive smoke source');
assert(crossPlatform.includes('zip command is required to create a release ZIP; TAR fallback is not permitted'), 'retained cross-platform check must validate current release ZIP contract');

console.log(JSON.stringify({
  pass:'v764-smoke-profile-archive-consolidation-pass',
  profiles:{
    quick:labels(ALL_GROUPS.quick).length,
    standard:labels(ALL_GROUPS.standard).length,
    audit:labels(ALL_GROUPS.audit).length,
    full:labels(ALL_GROUPS.full).length
  },
  archivedRemoved:HISTORICAL_ARCHIVED_CHECKS.length,
  executableRegistryCount:executable.size
}));
