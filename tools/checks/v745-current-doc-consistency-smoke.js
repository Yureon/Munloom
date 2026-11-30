const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
for(const rel of ['README.md','docs/handoff.md','docs/project-status-roadmap.md','txt_reader_v745_change_report.md']) {
 const s=fs.readFileSync(path.join(root,rel),'utf8');assert(s.includes('`v745` / `7.45.0` / `rebuild-v745`'));assert(s.includes('v745 모달·서재 탐색·모바일 접근성 UX 통합'));
}
console.log('v745 docs PASS');
