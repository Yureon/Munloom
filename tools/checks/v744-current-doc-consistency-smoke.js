const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
for(const rel of ['README.md','docs/handoff.md','docs/project-status-roadmap.md','txt_reader_v744_change_report.md']) {
 const s=fs.readFileSync(path.join(root,rel),'utf8');assert(s.includes('`v744` / `7.44.0` / `rebuild-v744`'));assert(s.includes('v744 편집 상태 보존·수집 잠금·결과 집계 정확화'));
}
console.log('v744 docs PASS');
