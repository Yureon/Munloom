const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
for(const rel of ['README.md','docs/handoff.md','docs/project-status-roadmap.md','txt_reader_v743_change_report.md']) {
 const s=fs.readFileSync(path.join(root,rel),'utf8');assert(s.includes('`v743` / `7.43.0` / `rebuild-v743`'));assert(s.includes('v743 작품별 작업 범위·일괄 작업 복구·메타데이터 비교'));
}
console.log('v743 docs PASS');
