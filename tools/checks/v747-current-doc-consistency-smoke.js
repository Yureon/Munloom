const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
for(const rel of ['README.md','docs/handoff.md','docs/project-status-roadmap.md','txt_reader_v747_change_report.md']) {
 const s=fs.readFileSync(path.join(root,rel),'utf8');
 assert(s.includes('`v747` / `7.47.0` / `rebuild-v747`'),`${rel} current version`);
 assert(s.includes('v747 설정 안전성·서버 범위 일괄 작업·작업 이력 UX 정리'),`${rel} summary`);
}
console.log('v747 docs PASS');
