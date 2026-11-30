#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md'];
for(const rel of docs){const text=fs.readFileSync(path.join(root,rel),'utf8');assert(/^# .*v736/m.test(text),`${rel}: v736 heading missing`);assert(text.includes('`v736` / `7.36.0` / `rebuild-v736`'),`${rel}: tuple missing`);assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('v736 UX 계약 완결·접근성·대형 서재 필터 강화'),`${rel}: v736 summary missing`)}
const report=fs.readFileSync(path.join(root,'txt_reader_v736_change_report.md'),'utf8');
for(const token of ['bulk','filter-facets','draft','scrollTop','Reader','toast','Playwright','Arrow','44px','Confirm']) assert(report.includes(token),`change report missing ${token}`);
console.log(JSON.stringify({pass:'v736-current-doc-consistency-pass',docs:docs.length}));
