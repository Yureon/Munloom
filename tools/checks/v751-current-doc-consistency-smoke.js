#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
for(const rel of ['README.md','docs/handoff.md','docs/project-status-roadmap.md','txt_reader_v751_change_report.md']) {
 const s=fs.readFileSync(path.join(root,rel),'utf8');
 assert(s.includes('`v751` / `7.51.0` / `rebuild-v751`'),`${rel} current version`);
 assert(s.includes('v751 장시간 bulk 재시작 복구·남은 UX 세부계약 정리'),`${rel} summary`);
}
const check=spawnSync(process.execPath,['tools/sync_current_release_docs.js','--check'],{cwd:root,encoding:'utf8'}); assert.equal(check.status,0,check.stderr||check.stdout);
console.log(JSON.stringify({pass:'v751-current-doc-consistency-pass'}));
