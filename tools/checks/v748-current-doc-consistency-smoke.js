const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
for(const rel of ['README.md','docs/handoff.md','docs/project-status-roadmap.md','txt_reader_v748_change_report.md']) {
 const s=fs.readFileSync(path.join(root,rel),'utf8');
 assert(s.includes('`v748` / `7.48.0` / `rebuild-v748`'),`${rel} current version`);
 assert(s.includes('v748 장시간 작업 복구·오프라인/태그 안전성·휴지통/리더 UX'),`${rel} summary`);
}
console.log('v748 docs PASS');
