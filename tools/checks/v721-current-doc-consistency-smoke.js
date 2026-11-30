#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const {spawnSync}=require('child_process');
const root=path.resolve(__dirname,'../..');
const required=['manualGroups','long press','Shift+F10','다른 작품','전체 라이브러리 접근'];
const docs=['README.md','docs/README.md','docs/api-contract.md','docs/deployment-guide.md','docs/handoff.md','docs/next-session-handoff-prompt.md','docs/operations-checklist.md','docs/performance-cache.md','docs/production-diagnostics.md','docs/project-status-roadmap.md','docs/pwa-offline.md','docs/release-notes.md','docs/security.md','docs/storage-architecture.md','docs/user-data-isolation.md','docs/web-metadata.md','docs/release-history.md','docs/audit-resolution.md'];
for(const rel of docs){
 const text=fs.readFileSync(path.join(root,rel),'utf8');
 assert(/^# .*v721/m.test(text),`${rel}: first/current heading must identify v721`);
 assert(text.includes('`v721` / `7.21.0` / `rebuild-v721`'),`${rel}: deployment tuple missing`);
 for(const token of required) assert(text.includes(token),`${rel}: synchronized summary missing ${token}`);
}
const check=spawnSync(process.execPath,['tools/sync_current_release_docs.js','--check'],{cwd:root,encoding:'utf8'});
assert.equal(check.status,0,check.stderr||check.stdout);
console.log(JSON.stringify({pass:'v721-current-doc-consistency-pass',docs:docs.length,source:'txt_reader_v721_change_report.md'}));
