#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { RETIRED_FRONTEND_GUARDS } = require('./frontend-contract-partition.js');

const FRONTEND_HISTORICAL_GUARD_AUDIT_PASS = 'v758-frontend-historical-guard-audit-pass';

function runFrontendHistoricalGuardAudit(projectRoot = path.resolve(__dirname, '..', '..')) {
  const root = path.resolve(projectRoot);
  const currentRunner = fs.readFileSync(path.join(root, 'tools/check_rebuild_frontend.js'), 'utf8');
  assert(!currentRunner.includes('legacyBaselineReportOnlySteps'), 'current frontend runner must not contain report-only legacy guard set');
  assert(!currentRunner.includes('FRONTEND_CHECK_STRICT_LEGACY_GUARDS'), 'current frontend runner must not expose legacy strict toggle');
  const labels = new Set();
  for (const item of RETIRED_FRONTEND_GUARDS) {
    assert(item && item.label && item.script && item.reason && item.replacement, 'retired frontend guard entry incomplete');
    assert(!labels.has(item.label), `duplicate retired frontend guard: ${item.label}`);
    labels.add(item.label);
    assert(fs.existsSync(path.join(root, item.script)), `retired frontend guard source missing: ${item.script}`);
    assert(fs.existsSync(path.join(root, item.replacement)), `retired frontend guard replacement missing: ${item.replacement}`);
    assert(!currentRunner.includes(`await step('${item.label}'`), `retired frontend guard leaked into current runner: ${item.label}`);
  }
  return { pass:FRONTEND_HISTORICAL_GUARD_AUDIT_PASS, retired:RETIRED_FRONTEND_GUARDS.length };
}

if (require.main === module) console.log(JSON.stringify(runFrontendHistoricalGuardAudit()));
module.exports = { FRONTEND_HISTORICAL_GUARD_AUDIT_PASS, runFrontendHistoricalGuardAudit };
