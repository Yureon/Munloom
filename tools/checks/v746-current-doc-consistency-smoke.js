const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
for(const rel of ['README.md','docs/handoff.md','docs/project-status-roadmap.md','txt_reader_v746_change_report.md']) {
 const s=fs.readFileSync(path.join(root,rel),'utf8');assert(s.includes('`v746` / `7.46.0` / `rebuild-v746`'));assert(s.includes('v746 대량 선택·상태 피드백·대형 목록 UX 정리'));
}
console.log('v746 docs PASS');
