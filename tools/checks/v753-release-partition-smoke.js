#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'tools/run_smoke_tests.js'), 'utf8');
const currentMatch = source.match(/'release-current': Object\.freeze\(\[([\s\S]*?)\n  \]\),\n  'critical-contract'/);
const historicalMatch = source.match(/'historical-audit': Object\.freeze\(\[([\s\S]*?)\n  \]\)(?:,)?/);
assert(currentMatch, 'release-current group missing');
assert(historicalMatch, 'historical-audit group missing');
const current = currentMatch[1];
const historical = historicalMatch[1];
const currentCount = (current.match(/nodeCmd\(/g) || []).length;
const historicalCount = (historical.match(/nodeCmd\(/g) || []).length;
assert(currentCount <= 30, `release-current should remain bounded, got ${currentCount}`);
for (const required of [
  'v753-metadata-dialog-style-smoke.js',
  'v753-settings-account-sync-smoke.mjs',
  'v757-release-baseline-pack-smoke.js',
  'v753-release-partition-smoke.js',
  'v752-bulk-split-journal-smoke.js',
  'v752-trash-index-pagination-smoke.js',
  'v752-naver-author-sanitization-smoke.js',
  'v752-naver-saved-site-author-smoke.js',
  'v754-action-submenu-anchor-animation-smoke.mjs',
  'v755-file-picker-cover-language-smoke.mjs',
  'v756-remote-position-ui-removal-smoke.mjs',
  'v752-extension-shortcut-settings-smoke.js',
  'v752-playwright-release-gate.js',
  'smoke_server_http.js'
]) assert(current.includes(required), `release-current missing ${required}`);
assert(historical.includes('v752-settings-persistence-smoke.mjs'), 'superseded v752 settings persistence check should move to historical-audit');
assert(historical.includes('v752-release-partition-smoke.js'), 'v752 release partition check should move to historical-audit');
assert(historical.includes('v750-novelpia-saved-adult-page-smoke.js'), 'v750 boundary should be historical');
assert(historical.includes('v751-ux-followup-smoke.mjs'), 'superseded v751 UX followup should move to historical-audit');
assert(!historical.includes('v751-bulk-durable-journal-smoke.js'), 'superseded v751 journal implementation check must not remain in historical-audit');
assert(source.includes("return String(process.env.SMOKE_ACTIVE_GROUP || '') !== 'release-current'"), 'release-current dependency blocks must be strict by default');
console.log(JSON.stringify({ pass:'v753-release-partition-smoke-pass', currentCount, historicalCount }));
