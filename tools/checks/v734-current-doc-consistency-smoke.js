#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md'];
for(const rel of docs){const text=fs.readFileSync(path.join(root,rel),'utf8');assert(/^# .*v734/m.test(text),`${rel}: v734 heading missing`);assert(text.includes('`v734` / `7.34.0` / `rebuild-v734`'),`${rel}: tuple missing`);assert(text.includes('CURRENT_RELEASE_SUMMARY_START')&&text.includes('v734 서재 UX 연속성 강화'),`${rel}: v734 summary missing`)}
const report=fs.readFileSync(path.join(root,'txt_reader_v734_change_report.md'),'utf8');
for(const token of ['메타데이터','dirty','뷰별','220ms','focus','빠른','권한']) assert(report.includes(token),`change report missing ${token}`);
console.log(JSON.stringify({pass:'v734-current-doc-consistency-pass',docs:docs.length}));
